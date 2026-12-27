import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const GS='6adcb7e767af19a8b23d2e0f';
const CORE=['MygsisProject','BidOpportunity','BidEstimate','BidDocument','BidRequirement','Contractor','Supplier','OwnerActionItem','Account','SalesInvoice','Expense','Submittal','RFI','DailyLog','Drawing','PhaseFile','PhaseRequirement'];
const PARENTS=['MygsisProject','BidOpportunity','BidEstimate','PhaseRequirement','PhaseFile'];
const LINKS=['project_id','gsis_project_id','linked_project_id','bid_opportunity_id','bid_id','linked_bid_id','linked_estimate_id','parent_requirement_id','parent_folder_id'];
const PRIMARY:Record<string,string>={PhaseFile:'project_id',PhaseRequirement:'project_id',Account:'project_id',DailyLog:'project_id',Expense:'project_id',RFI:'project_id',Submittal:'project_id',BidDocument:'bid_opportunity_id',BidEstimate:'bid_opportunity_id',BidRequirement:'bid_opportunity_id'};
const SYSTEM=new Set(['id','created_date','updated_date','created_by','created_by_id','updated_by','row_version','created_at','updated_at','deleted_at','_rehome','archive_reason','review_status','source_organization_id','source_organization_name','org_id']);
const KINDS=new Set(['contact','directory','email','bid','evidence']);

class HttpError extends Error { status:number; constructor(status:number,message:string){super(message);this.status=status;} }
const fail=(status:number,message:string):never=>{throw new HttpError(status,message);};
const json=(status:number,body:unknown)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const stable=(v:any):string=>{
 if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
 return JSON.stringify(v??null);
};
async function hash(s:string){
 const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return [...new Uint8Array(h)].map(b=>b.toString(16).padStart(2,'0')).join('');
}
const version=(r:any)=>hash(stable(r));
const truth=(v:any)=>['1','true','yes','y'].includes(String(v??'').trim().toLowerCase());
const time=(v:any)=>{
 if(!v)return NaN;
 let s=String(v);
 if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)&&!/(Z|[+-]\d{2}:?\d{2})$/i.test(s))s+='Z';
 return Date.parse(s);
};
function ownReason(entity:string,r:any):string{
 if(!r||typeof r!=='object'||Array.isArray(r))return 'invalid';
 for(const k of ['organization_id','org_id'])if(r[k]!==undefined&&r[k]!==null&&r[k]!==''&&r[k]!==GS)return 'other_organization';
 if(r.source_organization_id&&r.source_organization_id!==GS)return 'old_organization';
 if(r.review_status==='online_archive_review'||r._rehome)return 'old_organization';
 for(const k of ['is_sample','is_test','is_demo','is_fake','is_deleted'])if(truth(r[k]))return 'sample_or_test';
 if(r.deleted_at)return 'deleted';
 if(/^(sample|test|demo|fake)$/i.test(String(r.status||'').trim()))return 'sample_or_test';
 if(entity==='BidOpportunity'){
  const src=[r.source,r.gsis_source,r.folder].map(x=>String(x||'')).join(' ');
  if(/(bid[ _-]?opportunity[ _-]?feed|scraped[ _-]?feed|15k[ _-]?bid|test[ _-]?feed|sample[ _-]?feed)/i.test(src))return 'test_feed';
 }
 if(['MygsisProject','BidOpportunity','BidEstimate','Contractor','Supplier','Account','BidDocument','dashboard'].includes(entity)){
  const names=[r.name,r.title,r.project_name,entity==='dashboard'?r.company:''].filter(x=>typeof x==='string');
  for(const n of names){
   if(/^\s*(?:\[(?:test|sample|demo|fake)\]|\((?:test|sample|demo|fake)\)|(?:test|demo|fake)(?:$|[\s_:.\-]))/i.test(n))return 'sample_or_test';
   if(/(?:^|[\s(\[-])(?:test project|test bid|test estimate|demo project|demo job|test data|sample data|fake data|delete[- ]me|delete later)(?:$|[\s)\].-])/i.test(n))return 'sample_or_test';
   if(/\(TEST\b|^ZZ[-_ ]/i.test(n))return 'sample_or_test';
   if(entity==='MygsisProject'&&/\s+test\s*$/i.test(n))return 'sample_or_test';
  }
 }
 return '';
}
function cleanDashboard(r:any){
 const x={...r};
 for(const k of ['organization_id','entered_by','entered_at','fingerprint','resolved','resolved_at','resolved_by'])delete x[k];
 return x;
}
function comparable(r:any){const x=cleanDashboard(r);delete x.source;return stable(x);}
async function fingerprint(r:any){return hash(stable([r.status,r.response,r.action,r.needs_response,r.last_activity,r.details]));}

async function all(entity:any,query:any){
 const out:any[]=[];
 for(let skip=0;;skip+=500){
  const page=await entity.filter(query,'created_date',500,skip);
  if(!Array.isArray(page))throw new Error('Unexpected data response.');
  out.push(...page);
  if(page.length<500)break;
 }
 return out;
}
async function byId(entity:any,id:string){
 const rows=await entity.filter({id},'created_date',2,0);
 if(!Array.isArray(rows))throw new Error('Unexpected data response.');
 return rows.find((r:any)=>String(r.id)===String(id))||null;
}
function userOrg(u:any){
 let p=u?.preferences||{};
 if(typeof p==='string'){try{p=JSON.parse(p);}catch{p={};}}
 return u?.organization_id||p?.mygsis?.organization_id;
}
async function authorizeUser(db:any,u:any){
 if(!u)return fail(401,'Sign in to MYGSIS first.');
 if(userOrg(u)!==GS)return fail(403,'Sync is available only for Golden State Integrated Systems.');
 const org=await db.Organization.get(GS);
 if(!org||org.name!=='Golden State Integrated Systems'||String(org.owner_email||'').toLowerCase()!=='gsisbids@gmail.com')return fail(403,'Golden State organization could not be verified.');
 const email=String(u.email||'').toLowerCase();
 if(u.role!=='admin'&&(!email||email!==String(org.owner_email||'').toLowerCase()))return fail(403,'An administrator is required.');
 return u;
}

Deno.serve(async(req:Request)=>{
 try{
  if(req.method!=='POST')return json(405,{error:'POST required.'});
  const base44=createClientFromRequest(req);
  const db=base44.asServiceRole.entities;
  const S=db.GSISSyncState;
  const token=req.headers.get('X-GSIS-Sync-Token')||'';
  let user:any=null;
  let connection:any=null;
  if(token){
   if(!/^gsis_sync_[a-f0-9]{64}$/.test(token))return json(401,{error:'Invalid sync connection.'});
   const key=await hash(token);
   const found=await S.filter({organization_id:GS,state_type:'connection',state_key:key},'created_date',2,0);
   if(!Array.isArray(found)||found.length!==1)return json(401,{error:'Invalid or revoked sync connection.'});
   connection=JSON.parse(found[0].payload);
   if(connection.revoked||!(time(connection.expires_at)>Date.now()))return json(401,{error:'Invalid or revoked sync connection.'});
   const issuer=await byId(db.User,connection.user_id);
   user=await authorizeUser(db,issuer);
  }else{
   user=await base44.auth.me().catch(()=>null);
   user=await authorizeUser(db,user);
  }
  const body=await req.json();
  if(!body||typeof body!=='object')return json(400,{error:'Invalid request.'});
  if(body.organization_id&&body.organization_id!==GS)return json(403,{error:'Different organization.'});
  const who=String(user.full_name||user.email||user.id);
  const now=new Date().toISOString();

  if(!token){
   if(body.action==='pair_create'){
    const bytes=crypto.getRandomValues(new Uint8Array(32));
    const secret='gsis_sync_'+[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
    const expires=new Date(Date.now()+90*86400000).toISOString();
    const row=await S.create({organization_id:GS,state_type:'connection',state_key:await hash(secret),payload:JSON.stringify({user_id:user.id,created_by:who,created_at:now,expires_at:expires,revoked:false,label:String(body.label||'Local MYGSIS').slice(0,80)})});
    return json(200,{connection_id:row.id,token:secret,expires_at:expires,organization_id:GS});
   }
   if(body.action==='pair_list'){
    const rows=await all(S,{organization_id:GS,state_type:'connection'});
    return json(200,{connections:rows.filter(r=>r.organization_id===GS).map(r=>{const p=JSON.parse(r.payload);return {id:r.id,label:p.label,created_at:p.created_at,expires_at:p.expires_at,revoked:!!p.revoked};})});
   }
   if(body.action==='pair_revoke'){
    const row=await byId(S,String(body.connection_id||''));
    if(!row||row.organization_id!==GS||row.state_type!=='connection')return json(404,{error:'Connection not found.'});
    const p=JSON.parse(row.payload);p.revoked=true;
    await S.update(row.id,{payload:JSON.stringify(p)});
    return json(200,{ok:true});
   }
   return json(401,{error:'A connected sync client is required.'});
  }

  const mappingRows=await all(S,{organization_id:GS,state_type:'mapping'});
  const mappings=mappingRows.filter(r=>r.organization_id===GS).map(r=>({row:r,...JSON.parse(r.payload)}));
  if(body.action==='hello')return json(200,{protocol:1,organization_id:GS,organization_name:'Golden State Integrated Systems',mappings:mappings.map(({entity,local_id,cloud_id,status})=>({entity,local_id,cloud_id:cloud_id||null,status}))});

  const cache=new Map<string,any>();
  const dashParents=new Map<string,any>();
  let parentsLoaded=false;
  async function loadParents(){
   if(parentsLoaded)return;
   parentsLoaded=true;
   for(const e of ['MygsisProject','BidOpportunity','BidEstimate']){
    const rows=await all(db[e],{organization_id:GS});
    for(const r of rows)if(!cache.has(String(r.id)))cache.set(String(r.id),{entity:e,record:r});
   }
  }
  async function parent(id:string){
   await loadParents();
   if(cache.has(id))return cache.get(id);
   for(const e of PARENTS){
    const r=await byId(db[e],id);
    if(r){const v={entity:e,record:r};cache.set(id,v);return v;}
   }
   cache.set(id,null);return null;
  }
  const reasonCache=new Map<string,string>();
  async function reason(entity:string,r:any,seen:Set<string>=new Set()):Promise<string>{
   const cacheable=entity!=='dashboard'&&r&&r.id&&PARENTS.includes(entity);
   const key=cacheable?entity+':'+String(r.id)+':'+stable([r.organization_id,r.updated_date]):'';
   // Only cache stored parent objects, never incoming write payloads.
   const stored=cacheable&&cache.get(String(r.id))?.record===r;
   if(stored&&reasonCache.has(key))return reasonCache.get(key)!;
   const result=await evaluateReason(entity,r,seen);
   if(stored)reasonCache.set(key,result);
   return result;
  }
  async function evaluateReason(entity:string,r:any,seen:Set<string>=new Set()):Promise<string>{
   const own=ownReason(entity,r);if(own)return own;
   if(entity==='dashboard'){
    if(r.entity&&r.entity_id){
     if(!CORE.includes(r.entity))return 'unverified_parent';
     const key='dashboard:'+r.entity+':'+String(r.entity_id);
     if(!dashParents.has(key)){
      if(['MygsisProject','BidOpportunity','BidEstimate'].includes(r.entity)){
       const p0=await parent(String(r.entity_id));
       dashParents.set(key,p0&&p0.entity===r.entity?p0.record:null);
      }else dashParents.set(key,await byId(db[r.entity],String(r.entity_id)));
     }
     const p=dashParents.get(key);
     if(!p)return 'unverified_parent';
     return reason(r.entity,p,seen);
    }
    return '';
   }
   const marker=entity+':'+String(r.id||'');
   if(r.id&&seen.has(marker))return '';
   const next=new Set(seen);next.add(marker);
   let inherited=false;
   for(const k of LINKS){
    const id=r[k];if(!id)continue;
    if(typeof id!=='string')return 'invalid_reference';
    const p=await parent(id);
    if(!p){
     if(PRIMARY[entity]===k)return 'unverified_parent';
     continue;
    }
    const why=await reason(p.entity,p.record,next);
    if(why)return 'parent_'+why;
    if(PRIMARY[entity]===k)inherited=true;
   }
   if(r.organization_id!==GS&&!inherited)return 'other_organization';
   return '';
  }

  if(body.action==='list'){
   const entity=String(body.entity||'');
   if(!CORE.includes(entity))return json(400,{error:'Entity is not allowed.'});
   const skip=Number(body.skip||0);
   if(!Number.isInteger(skip)||skip<0)return json(400,{error:'Invalid page.'});
   const limit=200;
   const page=await db[entity].filter({organization_id:GS},'created_date',limit,skip);
   if(!Array.isArray(page))throw new Error('Unexpected data response.');
   const records:any[]=[],excluded:string[]=[];
   for(const r of page){
    if(r.organization_id!==GS)continue;
    const why=await reason(entity,r);
    if(why){excluded.push(String(r.id));continue;}
    records.push({...r,_sync_version:await version(r)});
   }
   return json(200,{organization_id:GS,entity,records,excluded,next_skip:page.length===limit?skip+limit:null});
  }

  if(body.action==='write'){
   const entity=String(body.entity||'');
   if(!CORE.includes(entity))return json(400,{error:'Entity is not allowed.'});
   const localId=String(body.local_id||'');
   if(!localId||!body.data||typeof body.data!=='object'||Array.isArray(body.data))return json(400,{error:'Invalid record.'});
   const data={...body.data};
   if(data.organization_id!==GS)return json(403,{error:'Record does not belong to Golden State Integrated Systems.'});
   const why=await reason(entity,{...data,id:body.cloud_id||localId});
   if(why)return json(403,{error:'Record excluded from sync.',reason:why});
   const E=db[entity];
   const clean:any={};
   for(const [k,v] of Object.entries(data))if(!SYSTEM.has(k)&&!k.startsWith('_sync'))clean[k]=v;
   clean.organization_id=GS;

   if(body.cloud_id){
    const current=await byId(E,String(body.cloud_id));
    if(!current)return json(409,{error:'Online record no longer exists. It was not recreated.'});
    const currentWhy=await reason(entity,current);
    if(currentWhy)return json(403,{error:'Online record is excluded from sync.',reason:currentWhy});
    if(!body.expected_version||await version(current)!==body.expected_version)return json(409,{error:'Online record changed. Retry sync.'});
    const lt=time(body.local_updated_at),ct=time(current.updated_date||current.created_date);
    if(!Number.isFinite(lt)||!Number.isFinite(ct)||lt<=ct)return json(409,{error:'Local change is not newer than the online record.'});
    const changes:any={};
    for(const [k,v] of Object.entries(clean))if(stable(current[k])!==stable(v))changes[k]=v;
    if(!Object.keys(changes).length)return json(200,{record:{...current,_sync_version:await version(current)}});
    const q:any={id:current.id,organization_id:GS};
    if(current.updated_date)q.updated_date=current.updated_date;
    else return json(409,{error:'Online record has no version timestamp.'});
    const result=await E.updateMany(q,{$set:changes});
    if(!result||result.updated!==1)return json(409,{error:'Online record changed during sync.'});
    const saved=await byId(E,String(current.id));
    if(!saved||saved.organization_id!==GS)throw new Error('Unable to verify saved record.');
    const lost=Object.keys(changes).filter(k=>stable(saved[k])!==stable(changes[k]));
    return json(200,{record:{...saved,_sync_version:await version(saved)},unsaved_fields:lost});
   }

   const existingMap=mappings.find(m=>m.entity===entity&&m.local_id===localId);
   if(existingMap){
    if(existingMap.status!=='done'||!existingMap.cloud_id)return json(409,{error:'A previous creation has an uncertain result. Review it before retrying.'});
    const current=await byId(E,String(existingMap.cloud_id));
    if(!current||await reason(entity,current))return json(409,{error:'Previously created online record is unavailable.'});
    return json(200,{record:{...current,_sync_version:await version(current)},recovered:true});
   }
   if(await byId(E,localId))return json(409,{error:'An online record with this identifier already exists.'});
   const mapKey=entity+':'+localId;
   const map=await S.create({organization_id:GS,state_type:'mapping',state_key:mapKey,payload:JSON.stringify({entity,local_id:localId,status:'pending',created_at:now})});
   const created=await E.create(clean);
   if(!created||!created.id)throw new Error('Online creation was not confirmed.');
   await S.update(map.id,{payload:JSON.stringify({entity,local_id:localId,cloud_id:String(created.id),status:'done',created_at:now})});
   const saved=await byId(E,String(created.id));
   if(!saved||saved.organization_id!==GS)throw new Error('Created record could not be verified in the organization.');
   const lost=Object.keys(clean).filter(k=>clean[k]!==null&&clean[k]!==undefined&&stable(saved[k])!==stable(clean[k]));
   return json(200,{record:{...saved,_sync_version:await version(saved)},unsaved_fields:lost});
  }

  const E=db.SalesEstimatesRecord;
  async function dashboardView(row:any){
   const r=cleanDashboard(JSON.parse(row.payload));
   const fp=await fingerprint(r);
   const handled=!!row.resolved_fingerprint&&row.resolved_fingerprint===fp;
   return {id:row.record_key,record:r,handled,resolved_at:handled?String(row.resolved_at||''):'',resolved_by:handled?String(row.resolved_by||''):'',
    updated_at:String(row.entered_at||row.updated_date||row.created_date||''),version:await version({payload:row.payload,resolved_fingerprint:row.resolved_fingerprint||'',resolved_at:row.resolved_at||'',resolved_by:row.resolved_by||''})};
  }
  if(body.action==='dashboard_list'){
   const skip=Number(body.skip||0);
   if(!Number.isInteger(skip)||skip<0)return json(400,{error:'Invalid page.'});
   const limit=200;
   const page=await E.filter({organization_id:GS,entry_type:'record'},'created_date',limit,skip);
   if(!Array.isArray(page))throw new Error('Unexpected data response.');
   const records:any[]=[],excluded:string[]=[];
   for(const row of page){
    if(row.organization_id!==GS)continue;
    const r=JSON.parse(row.payload);
    if(r.id!==row.record_key)throw new Error('Dashboard record identifier mismatch.');
    if(await reason('dashboard',r)){excluded.push(row.record_key);continue;}
    records.push(await dashboardView(row));
   }
   return json(200,{organization_id:GS,records,excluded,next_skip:page.length===limit?skip+limit:null});
  }

  if(body.action==='dashboard_write'){
   if(!Array.isArray(body.items)||body.items.length>50)return json(400,{error:'Invalid dashboard batch.'});
   const results:any[]=[];
   const seen=new Set<string>();
   for(const item of body.items){
    const id=String(item?.id||'');
    try{
     if(!id||seen.has(id))fail(400,'Invalid or duplicate dashboard identifier.');
     seen.add(id);
     const r=item.record;
     if(!r||typeof r!=='object'||Array.isArray(r)||r.id!==id||!KINDS.has(r.kind))fail(400,'Invalid dashboard record.');
     const why=await reason('dashboard',r);
     if(why)fail(403,'Dashboard record excluded: '+why);
     const clean=cleanDashboard(r);
     const found=await E.filter({organization_id:GS,entry_type:'record',record_key:id},'created_date',2,0);
     if(!Array.isArray(found))throw new Error('Unexpected data response.');
     if(found.length>1)fail(409,'Duplicate dashboard records.');
     const row=found[0];
     if(row&&row.organization_id!==GS)fail(403,'Different organization.');
     const fp=await fingerprint(clean);
     const flag=item.handled===true?{resolved_fingerprint:fp,resolved_at:String(item.resolved_at||now),resolved_by:String(item.resolved_by||who)}:{};
     if(!row){
      if(item.expected_version)fail(409,'Online dashboard record no longer exists.');
      const created=await E.create({organization_id:GS,record_key:id,entry_type:'record',payload:JSON.stringify(clean),entered_by:who,entered_at:now,...flag});
      const saved=created?.id?await byId(E,String(created.id)):null;
      if(!saved)throw new Error('Dashboard creation was not confirmed.');
      results.push({id,ok:true,item:await dashboardView(saved)});continue;
     }
     const current=await dashboardView(row);
     if(await reason('dashboard',current.record))fail(403,'Online dashboard record is excluded.');
     if(!item.expected_version||item.expected_version!==current.version)fail(409,'Online dashboard record changed.');
     const same=comparable(current.record)===comparable(clean);
     let changes:any={};
     if(item.mode==='flag'){
      if(!same)fail(409,'Handled flag belongs to a different version of the record.');
      if(item.handled!==true)fail(400,'Only handled flags can be transferred.');
      changes=flag;
     }else if(item.mode==='update'){
      const lt=time(item.local_updated_at),ct=time(current.updated_at);
      if(!Number.isFinite(lt)||!Number.isFinite(ct)||lt<=ct)fail(409,'Local dashboard change is not newer than the online record.');
      await E.create({organization_id:GS,record_key:crypto.randomUUID(),entry_type:'revision',payload:JSON.stringify({record_key:id,previous:JSON.parse(row.payload),resolved_fingerprint:row.resolved_fingerprint||'',resolved_at:row.resolved_at||'',resolved_by:row.resolved_by||''}),entered_by:who,entered_at:now});
      changes={payload:JSON.stringify(clean),entered_by:who,entered_at:now,...flag};
     }else fail(400,'Invalid dashboard operation.');
     const q:any={id:row.id,organization_id:GS,payload:row.payload};
     if(row.updated_date)q.updated_date=row.updated_date;
     if(row.resolved_fingerprint)q.resolved_fingerprint=row.resolved_fingerprint;
     const result=await E.updateMany(q,{$set:changes});
     if(!result||result.updated!==1)fail(409,'Online dashboard record changed during sync.');
     const saved=await byId(E,String(row.id));
     if(!saved)throw new Error('Dashboard update was not confirmed.');
     results.push({id,ok:true,item:await dashboardView(saved)});
    }catch(e){
     results.push({id,ok:false,status:e instanceof HttpError?e.status:500,error:e instanceof Error?e.message:'Sync failed.'});
    }
   }
   return json(200,{organization_id:GS,results});
  }
  return json(400,{error:'Unknown action.'});
 }catch(e){
  if(e instanceof HttpError)return json(e.status,{error:e.message});
  return json(500,{error:'Sync request failed.'});
 }
});