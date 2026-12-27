import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const GS = '6adcb7e767af19a8b23d2e0f';
const kinds = new Set(['contact','directory','email','bid','evidence']);
const json = (status: number, body: unknown) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
const stable = (v: any): string => {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k)+':'+stable(v[k])).join(',') + '}';
  return JSON.stringify(v ?? null);
};
const comparable = (r: any) => {
  const x={...r};
  for(const k of ['source','entered_by','entered_at','fingerprint','resolved','resolved_at','resolved_by','organization_id']) delete x[k];
  return stable(x);
};
async function fingerprint(r:any){
  const bytes=new TextEncoder().encode(stable([r.status,r.response,r.action,r.needs_response,r.last_activity,r.details]));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

Deno.serve(async(req:Request)=>{
 try{
  const base44=createClientFromRequest(req);
  const user=await base44.auth.me();
  if(!user)return json(401,{error:'Sign in to MYGSIS first.'});
  const org=user.organization_id || user.preferences?.mygsis?.organization_id;
  if(!org)return json(403,{error:'No organization is assigned to this account.'});
  const db=base44.asServiceRole.entities;
  const organization=await db.Organization.get(org);
  if(!organization)return json(403,{error:'Organization not found.'});
  const email=String(user.email||'').toLowerCase();
  const owner=!!email && String(organization.owner_email||'').toLowerCase()===email;
  if(!owner && user.role!=='admin')return json(403,{error:'This internal dashboard is available only to the organization owner or an administrator.'});
  if(org===GS && organization.name!=='Golden State Integrated Systems')return json(403,{error:'Golden State organization could not be verified.'});

  const body=await req.json();
  if(body.organization_id && body.organization_id!==org)return json(409,{error:'Your organization changed. Refresh the dashboard.'});
  const who=user.full_name||user.email||user.id;
  const now=new Date().toISOString();
  const E=db.SalesEstimatesRecord;

  async function all(entity:any,query:any){
   const out:any[]=[];
   for(let skip=0;;skip+=500){
    const page=await entity.filter(query,'created_date',500,skip);
    if(!Array.isArray(page))throw new Error('Unexpected data response.');
    out.push(...page.filter((r:any)=>r.organization_id===org));
    if(page.length<500)break;
   }
   return out;
  }
  const rows=await all(E,{organization_id:org});
  const stored=new Map<string,any>();
  for(const row of rows.filter(r=>r.entry_type==='record')){
   if(stored.has(row.record_key))throw new Error('Duplicate stored dashboard record detected. No changes were made.');
   stored.set(row.record_key,row);
  }
  const imports=rows.filter(r=>r.entry_type==='import').map(r=>JSON.parse(r.payload)).sort((a,b)=>String(b.imported_at).localeCompare(String(a.imported_at)));

  if(body.action==='load'||body.action==='export'){
   const records:any[]=[];
   for(const row of stored.values()){
    const r=JSON.parse(row.payload);
    if(body.action==='load'){
     r.entered_by=row.entered_by;r.entered_at=row.entered_at;
     r.fingerprint=await fingerprint(r);
     r.resolved=!!row.resolved_fingerprint && row.resolved_fingerprint===r.fingerprint;
     if(r.resolved){r.resolved_at=row.resolved_at;r.resolved_by=row.resolved_by;}
    }
    records.push(r);
   }
   if(body.action==='export')return json(200,{format:'gsis-sales-estimates',version:1,organization_id:org,exported_at:now,source_note:imports.find(i=>i.source_note)?.source_note||'',records});
   return json(200,{organization_id:org,organization_name:organization.name,records,imports:imports.slice(0,20)});
  }

  if(body.action==='import'){
   const b=body.bundle;
   if(!b||b.format!=='gsis-sales-estimates'||b.version!==1||!Array.isArray(b.records))return json(400,{error:'Invalid Sales & Estimates import.'});
   if(b.organization_id!==org)return json(403,{error:'This export belongs to a different organization.'});
   if(b.records.length>10000)return json(413,{error:'Too many records.'});
   const seen=new Set<string>();
   const added:any[]=[],updated:any[]=[];let unchanged=0;
   for(const raw of b.records){
    if(!raw||typeof raw!=='object'||typeof raw.id!=='string'||!raw.id||!kinds.has(raw.kind))return json(400,{error:'Import contains an invalid record.'});
    if(raw.organization_id && raw.organization_id!==org)return json(403,{error:'Import contains a record from a different organization.'});
    if(raw.is_sample===true||raw.is_test===true||raw.is_demo===true)return json(400,{error:'Sample and test records cannot be imported.'});
    if(seen.has(raw.id))return json(400,{error:'Import contains duplicate record identifiers.'});
    seen.add(raw.id);
    const r={...raw};
    for(const k of ['organization_id','entered_by','entered_at','fingerprint','resolved','resolved_at','resolved_by'])delete r[k];
    const prev=stored.get(r.id);
    if(!prev)added.push(r);
    else if(comparable(JSON.parse(prev.payload))!==comparable(r))updated.push(r);
    else unchanged++;
   }
   const incomingKinds=new Set(b.records.map((r:any)=>r.kind));
   let retained=0;
   for(const [id,row] of stored)if(!seen.has(id)&&incomingKinds.has(JSON.parse(row.payload).kind))retained++;
   const result={added:added.length,updated:updated.length,unchanged,retained,total:b.records.length,warnings:Array.isArray(b.warnings)?b.warnings:[],dry_run:body.preview!==false};
   if(body.preview!==false)return json(200,result);

   // Preserve previous versions before changing any existing record.
   const revisions=updated.map(r=>({organization_id:org,record_key:crypto.randomUUID(),entry_type:'revision',payload:JSON.stringify({record_key:r.id,previous:JSON.parse(stored.get(r.id).payload)}),entered_by:who,entered_at:now}));
   for(let i=0;i<revisions.length;i+=100)await E.bulkCreate(revisions.slice(i,i+100));
   const creates=added.map(r=>({organization_id:org,record_key:r.id,entry_type:'record',payload:JSON.stringify(r),entered_by:who,entered_at:now}));
   for(let i=0;i<creates.length;i+=100)await E.bulkCreate(creates.slice(i,i+100));
   for(let i=0;i<updated.length;i+=20){
    await Promise.all(updated.slice(i,i+20).map(r=>E.update(stored.get(r.id).id,{payload:JSON.stringify(r),entered_by:who,entered_at:now})));
   }
   if(added.length||updated.length){
    const log={imported_at:now,entered_by:who,filename:String(body.filename||'import.json'),source_note:String(b.source_note||''),added:added.length,updated:updated.length,unchanged,retained};
    await E.create({organization_id:org,record_key:crypto.randomUUID(),entry_type:'import',payload:JSON.stringify(log),entered_by:who,entered_at:now});
   }
   return json(200,result);
  }

  if(body.action==='resolve'){
   const row=stored.get(body.id);
   if(!row)return json(404,{error:'Record not found.'});
   const fp=await fingerprint(JSON.parse(row.payload));
   if(fp!==body.fingerprint)return json(409,{error:'This record changed. Refresh and review it again.'});
   await E.update(row.id,{resolved_fingerprint:fp,resolved_at:now,resolved_by:who});
   return json(200,{ok:true});
  }
  return json(400,{error:'Unknown action.'});
 }catch(e){
  return json(500,{error:e instanceof Error?e.message:'Unable to complete the request.'});
 }
});