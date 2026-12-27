import { createClientFromRequest } from 'npm:@base44/sdk@0.8.6';

const GS='6adcb7e767af19a8b23d2e0f';
const CORE=['MygsisProject','BidOpportunity','BidEstimate','BidDocument','BidRequirement','Contractor','Supplier','OwnerActionItem','Account','SalesInvoice','Expense','Submittal','RFI','DailyLog','Drawing','PhaseFile','PhaseRequirement'];
const PARENTS=['MygsisProject','BidOpportunity','BidEstimate','PhaseRequirement','PhaseFile'];
const LINKS=['project_id','gsis_project_id','linked_project_id','bid_opportunity_id','bid_id','linked_bid_id','linked_estimate_id','parent_requirement_id','parent_folder_id'];
const PRIMARY:Record<string,string>={PhaseFile:'project_id',PhaseRequirement:'project_id',Account:'project_id',DailyLog:'project_id',Expense:'project_id',RFI:'project_id',Submittal:'project_id',BidDocument:'bid_opportunity_id',BidEstimate:'bid_opportunity_id',BidRequirement:'bid_opportunity_id'};
const SYSTEM=new Set(['id','created_date','updated_date','created_by','created_by_id','updated_by','row_version','created_at','updated_at','deleted_at','_rehome','archive_reason','review_status','source_organization_id','source_organization_name','org_id']);
const PROJECT_CHILDREN=['Expense','Submittal','RFI','PhaseFile','PhaseRequirement'];
const KINDS=new Set(['contact','directory','email','bid','evidence']);
// Allowed lowercase enum values used to normalize incoming sync writes only.
const STATUS_ENUMS:Record<string,string[]>={BidOpportunity:['review','intake','off_pricing','no_bid','user_analyzing','estimated','submitted','won','lost','closed']};
function normalizeWrite(entity:string,data:any){
 if(Array.isArray(STATUS_ENUMS[entity])&&typeof data.status==='string'){
  const v=data.status.trim(),lv=v.toLowerCase();
  if(lv!==v&&STATUS_ENUMS[entity].includes(lv))data.status=lv;
 }
 if(entity==='OwnerActionItem'&&typeof data.sort_order==='string'){
  const t=data.sort_order.trim();
  if(/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(t)&&Number.isFinite(Number(t)))data.sort_order=Number(t);
 }
}

// Reviewed record identifiers only. Original records outside Golden State remain unchanged.
const REVIEWED:Record<string,Record<string,string>>={"Supplier": {"6ad023aef985b1401c8a8936": "", "6ad023bef0b3ab24e45b84f0": "", "6ad023bf00a698a79985bd71": "", "6ad023c1d498921df06ac476": "", "6ad023c39cb651e04462735d": "", "6ad023c4c4068031859b705f": "", "6ad023c6337629667e7c4571": "", "6ad023c8e93d28f5e2346ac6": "", "6ad023c9e55642746cbf0364": "", "6ad023d4d9ba36872f585808": "", "6ad023d511a2bbd4faac2711": "", "6ad023d7629d12da30f39a61": "", "6ad023d812691f53df557f36": "", "6ad023da63e72a7979cdd7e1": "", "6ad023db1ad896098dbac946": "", "6ad023dde26b2da5d1eda9d9": "", "6ad023deb7f906dc0694d7ef": "", "6ad023e0050ce83f508d088a": "", "6ad023e1e06fce3e9c994068": "", "6ad023ec463b8fe8a858f739": "", "6ad023ed952f7cdb537d8657": "", "6ad023ef3fef435384fd6c05": "", "6ad023f09f1a02ed53b4572b": "", "6ad023f281f4e418213cf343": "", "6ad023f3d5d9ad55ad0d9139": "", "6ad023f5e9b89b2ddcda6eed": "", "6ad023f6af9a7e7c7c725f6b": "", "6ad023f761b2016d9e291f0b": "", "6ad023f8e644741d12d6d796": "", "6ad023fa2b5b0a280093271f": "", "6ad024257e073e3a0b64a44f": "", "6ad02426810b7ae02b5bf100": "", "6ad0242f400ed3cf24c6b91c": "", "6ad02430236c6df993c5f193": "", "6ad0243202ae49dbf9e10b13": "", "6ad02433988306446d45f92e": "", "6ad024359b2e01f9f06a09be": "", "6ad02436483f109bf4488d93": "", "6ad0243f8a21d95ec1cb9685": "", "6ad02440f403357765beb2a8": "", "6ad02442dbb10731f875b760": "", "6ad02443a647153e33fd1285": "", "6ad024451b8f11303542923a": "", "6ad024467bbdedd1b26b11e2": "", "6ad0244d9847d7eec98bc60f": "", "6ad0244e6ba8f39c7d12adab": "", "6ad0244f016dc7ae817edd2c": "", "6ad024509ae7805db7aa0865": "", "6ad02452ba77f1fb3a04f823": "", "6ad02453c14726df49e9450f": "", "6ad0245b99fbe085b5bf13b9": "", "6ad0245c1fcd257daad49768": "", "6ad0245eec1dfe44663b1ee4": "", "6ad0245f411044aeed465b4e": "", "6ad02460cdb404a6ac9db168": "", "6ad024620fa9b484bdeb5272": "", "6ad024696c6c80d054a8c179": "", "6ad0246a623d1f32c40505f4": "", "6ad0246ccd14b39e2da83c40": ""}, "MygsisProject": {"69af20b401f256f23b9cfd48": "6988e8f66e1e1a6119603fe7", "6acfeee49b1a79e3b64946cd": ""}};
const HELD_PROJECTS=new Set<string>(["6983e48db019a586ee0efe2a", "6983e48db019a586ee0efe2b", "6983f74481db6178ca166998", "6987cb6d1ff685d7d79ba6be", "698930103af31de94efe61e0", "698950c234ae356aa50f287a", "699b7595d43cb59944d534d7", "699b7afe8c800c4319ee3906", "699b7c074168114000a94582", "699bde39058281ab6477c9f5", "699c9826370895b4aa886412", "699d0b490b5107bdb6b458b0", "699d399816d77d02b3e3175a", "699d53cbedf4f07e80798e66", "699f7f3c0a892e7edb4d8dbc", "69a126e5076523394737f17b", "69af6275341bb89d8337e957", "6acfef43e5b8f3bd6d73d02a", "6acff24502545c0e262b8883", "6acffaf8ebac2f1d1bc83298", "6acffb3182a9e9795d27562f", "6ad0163a38a1e2c11d20c1e9", "6ad018000f437c479dfba465", "6ad02f39f73f93dd33dbdead", "6ad03d97a647153e33fd50f9", "6ad063333a9cc9e0a46c0712", "6ad0d418361897b14e609fda", "6ad133733f36783ea91f8cdb", "6ad136e78966fe8442ae753b", "6afdf3a05c3b35391713a920"]);
const REHOME_TAG='rehome-2026-12-06-cos67';
function reviewedSource(entity:string,id:any):string|undefined{
 const group=REVIEWED[entity];
 return group&&Object.prototype.hasOwnProperty.call(group,String(id||''))?group[String(id)]:undefined;
}

class HttpError extends Error { status:number; constructor(status:number,message:string){super(message);this.status=status;} }
const fail=(status:number,message:string):never=>{throw new HttpError(status,message);};
const json=(status:number,body:unknown)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const stable=(v:any):string=>{
 if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
 if(v&&typeof v==='object')return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
 return JSON.stringify(v??null);
};
// A non-empty value sent by the local client must survive anywhere inside the saved object or array.
// Extra null or empty values added by the online schema are ignored.
const emptySent=(v:any)=>v===null||v===undefined||v==='';
function sentSaved(sent:any,saved:any):boolean{
 if(emptySent(sent))return true;
 if(Array.isArray(sent))return Array.isArray(saved)&&sent.every((v,i)=>i<saved.length&&sentSaved(v,saved[i]));
 if(typeof sent==='object'){
  if(!saved||typeof saved!=='object'||Array.isArray(saved))return false;
  return Object.keys(sent).every(k=>sentSaved(sent[k],saved[k]));
 }
 return stable(saved)===stable(sent);
}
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
 if(entity==='MygsisProject'&&HELD_PROJECTS.has(String(r.id||'')))return 'sample_or_test';
 const reviewed=reviewedSource(entity,r.id);
 const legacy=!!(r.source_organization_id&&r.source_organization_id!==GS)||r.review_status==='online_archive_review'||!!r._rehome;
 if(legacy){
  if(reviewed===undefined||r.organization_id!==GS)return 'old_organization';
  if(r.source_organization_id&&r.source_organization_id!==GS&&r.source_organization_id!==reviewed)return 'old_organization';
  if(r.review_status&&r.review_status!=='online_archive_review')return 'old_organization';
  if(r._rehome&&(typeof r._rehome!=='object'||r._rehome.tag!==REHOME_TAG))return 'old_organization';
 }
 for(const k of ['is_sample','is_test','is_demo','is_fake','is_deleted'])if(truth(r[k]))return 'sample_or_test';
 if(r.deleted_at)return 'deleted';
 if(/^(sample|test|demo|fake)$/i.test(String(r.status||'').trim()))return 'sample_or_test';
 if(entity==='SalesInvoice'){
  for(const k of ['customer_name','client_name','customer','client'])
   if(/^\s*(?:test|demo|sample|fake)(?:$|[\s_:.-])/i.test(String(r[k]||'')))return 'sample_or_test';
 }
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
 if(entity==='MygsisProject'){
  const description=String(r.description||'');
  if(/(?:\b(?:test|fake|sample|demo)\s+(?:data|record|project)\b|\b(?:this is|just)\s+a\s+test\b|\bnot a real job\b)/i.test(description))return 'sample_or_test';
  if(/^\s*(?:test|test customer llc)\s*$/i.test(String(r.client_name||'')))return 'sample_or_test';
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
 const out=await entity.filter(query,'created_date',5000,0);
 if(!Array.isArray(out))throw new Error('Unexpected data response.');
 if(out.length>=5000)throw new Error('Too many records to read a complete sync snapshot.');
 const ids=new Set<string>();
 for(const r of out){
  const id=String(r?.id||'');
  if(!id||ids.has(id))throw new Error('Duplicate or invalid record in sync snapshot.');
  ids.add(id);
 }
 return [...out].sort((a:any,b:any)=>String(a.created_date||'').localeCompare(String(b.created_date||''))||String(a.id).localeCompare(String(b.id)));
}
async function byId(entity:any,id:string){
 let rows:any;
 try{
  rows=await entity.filter({id},'created_date',2,0);
 }catch(error){
  const message=error instanceof Error?error.message:String(error);
  if(message.includes('id is not a valid record ID'))return null;
  throw error;
 }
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
 let authed=false;
 try{
  if(req.method!=='POST')return json(405,{error:'POST required.'});
  const base44=createClientFromRequest(req);
  const entities:any=base44.asServiceRole.entities;
  // Online MYGSIS stores construction projects as Project; the local PC calls them MygsisProject.
  const db:any=new Proxy(entities,{get(target,key){
   if(key==='MygsisProject')return target.Project;
   const value=target[key];
   return value;
  }});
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
  authed=true;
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

  // A Golden State record may still reference the original local identifier of a project, bid, or estimate
  // that sync copied under a new online identifier. Resolve only a unique completed mapping to an existing
  // Golden State record; ambiguous mappings or targets outside Golden State grant no access.
  const doneByLocal=new Map<string,any[]>();
  for(const m of mappings){
   if(m.status!=='done'||!m.cloud_id)continue;
   const lid=String(m.local_id||'');
   if(!lid)continue;
   if(!doneByLocal.has(lid))doneByLocal.set(lid,[]);
   doneByLocal.get(lid)!.push(m);
  }
  async function mappedRecord(id:string,allowed:string[]){
   const list=(doneByLocal.get(id)||[]).filter(m=>allowed.includes(String(m.entity||'')));
   if(!list.length)return {state:'none'};
   if(list.length!==1)return {state:'denied'};
   const e=String(list[0].entity||'');
   if(!db[e])return {state:'denied'};
   const record=await byId(db[e],String(list[0].cloud_id));
   if(!record||record.organization_id!==GS)return {state:'denied'};
   return {state:'ok',entity:e,record};
  }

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
   const mapped=await mappedRecord(id,PARENTS);
   if(mapped.state==='ok'){
    const v={entity:mapped.entity,record:mapped.record};
    cache.set(id,v);
    if(!cache.has(String(mapped.record.id)))cache.set(String(mapped.record.id),v);
    return v;
   }
   if(mapped.state==='denied'){cache.set(id,null);return null;}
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
      const mapped=await mappedRecord(String(r.entity_id),[r.entity]);
      if(mapped.state==='ok')dashParents.set(key,mapped.record);
      else if(mapped.state==='denied')dashParents.set(key,null);
      else if(['MygsisProject','BidOpportunity','BidEstimate'].includes(r.entity)){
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

  // PhaseRequirement records created before organization scoping may have no organization_id and
  // point directly at a verified Golden State project/bid, or at the local id of a completed project mapping.
  let phaseParentsReady=false;
  const verifiedParents=new Map<string,{entity:string,record:any}>();
  const mappedProjects=new Map<string,string>();
  const inheritedOrg=(r:any)=>r.organization_id===undefined||r.organization_id===null||r.organization_id==='';
  async function loadPhaseParents(){
   if(phaseParentsReady)return;
   phaseParentsReady=true;
   await loadParents();
   for(const v of cache.values()){
    if(!v||!['MygsisProject','BidOpportunity','BidEstimate'].includes(v.entity))continue;
    if(!v.record||v.record.organization_id!==GS)continue;
    if(await reason(v.entity,v.record))continue;
    verifiedParents.set(String(v.record.id),v);
   }
   for(const m of mappings){
    if(m.entity!=='MygsisProject'||m.status!=='done'||!m.cloud_id)continue;
    const cloud=verifiedParents.get(String(m.cloud_id));
    if(!cloud||cloud.entity!=='MygsisProject')continue;
    mappedProjects.set(String(m.local_id),String(m.cloud_id));
   }
  }
  async function phaseCheck(r:any){
   await loadPhaseParents();
   const raw=String(r.project_id||'');
   const mapped=mappedProjects.get(raw);
   const effective=mapped||raw;
   const parent=effective?verifiedParents.get(effective):null;
   if(!parent)return {why:'unverified_parent',effective};
   const why=await reason('PhaseRequirement',{...r,organization_id:GS,project_id:effective});
   return {why,effective};
  }

  if(body.action==='list'){
   const entity=String(body.entity||'');
   if(!CORE.includes(entity))return json(400,{error:'Entity is not allowed.'});
   const skip=Number(body.skip||0);
   if(!Number.isInteger(skip)||skip<0)return json(400,{error:'Invalid page.'});
   const limit=entity==='PhaseRequirement'?2000:200;
   if(entity==='PhaseRequirement'){
    await loadPhaseParents();
    const parentIds=[...verifiedParents.keys(),...mappedProjects.keys()];
    const candidates:any[]=[];
    for(const r of await all(db.PhaseRequirement,{organization_id:GS}))candidates.push(r);
    for(let i=0;i<parentIds.length;i+=100){
     const chunk=parentIds.slice(i,i+100);
     for(const r of await all(db.PhaseRequirement,{project_id:{$in:chunk}}))candidates.push(r);
    }
    const unique=new Map<string,any>();
    for(const r of candidates){const id=String(r?.id||'');if(id&&!unique.has(id))unique.set(id,r);}
    const combined=[...unique.values()].sort((a:any,b:any)=>String(a.created_date||'').localeCompare(String(b.created_date||''))||String(a.id).localeCompare(String(b.id)));
    const page=combined.slice(skip,skip+limit);
    const records:any[]=[],excluded:string[]=[];
    for(const r of page){
     if(r.organization_id===GS){
      const why=await reason(entity,r);
      if(why){excluded.push(String(r.id));continue;}
      records.push({...r,_sync_version:await version(r)});
      continue;
     }
     if(!inheritedOrg(r))continue;
     const check=await phaseCheck(r);
     if(check.why){excluded.push(String(r.id));continue;}
     const out:any={...r,organization_id:GS,_sync_version:await version(r)};
     const mapped=mappedProjects.get(String(r.project_id||''));
     if(mapped)out.project_id=mapped;
     records.push(out);
    }
    return json(200,{organization_id:GS,entity,records,excluded,next_skip:page.length===limit?skip+limit:null});
   }
   let page:any;
   try{
    page=(await all(db[entity],{organization_id:GS})).slice(skip,skip+limit);
   }catch(error){
    // Some child entities do not define organization_id. Read only children of
    // projects in Golden State, and still apply the normal organization checks.
    if(!PROJECT_CHILDREN.includes(entity))throw error;
    const children:any[]=[];
    const projects=await all(db.Project,{organization_id:GS});
    for(const project of projects){
     if(project.organization_id!==GS)continue;
     for(const child of await all(db[entity],{project_id:String(project.id)}))
      if(child.organization_id===GS)children.push(child);
    }
    // Bids can also own phase requirements.
    if(entity==='PhaseRequirement'||entity==='PhaseFile'){
     const bids=await all(db.BidOpportunity,{organization_id:GS});
     for(const bid of bids){
      if(bid.organization_id!==GS)continue;
      for(const child of await all(db[entity],{project_id:String(bid.id)}))
       if(child.organization_id===GS)children.push(child);
     }
    }
    children.sort((a,b)=>String(a.created_date||'').localeCompare(String(b.created_date||''))||String(a.id).localeCompare(String(b.id)));
    page=children.slice(skip,skip+limit);
   }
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
   const incoming={...data,id:body.cloud_id||localId};
   let why:string;
   if(entity==='PhaseRequirement'){
    await loadPhaseParents();
    why=mappedProjects.has(String(data.project_id||''))?(await phaseCheck(incoming)).why:await reason(entity,incoming);
   }else why=await reason(entity,incoming);
   if(why)return json(403,{error:'Record excluded from sync.',reason:why});
   if(entity==='MygsisProject'&&(HELD_PROJECTS.has(localId)||HELD_PROJECTS.has(String(body.cloud_id||''))))return json(403,{error:'Record excluded from sync.',reason:'sample_or_test'});
   const E=db[entity];
   const clean:any={};
   for(const [k,v] of Object.entries(data))if(!SYSTEM.has(k)&&!k.startsWith('_sync'))clean[k]=v;
   clean.organization_id=GS;
   normalizeWrite(entity,clean);

   if(body.cloud_id){
    const current=await byId(E,String(body.cloud_id));
    if(!current)return json(409,{error:'Online record no longer exists. It was not recreated.'});
    let currentWhy:string;
    if(entity==='PhaseRequirement'&&inheritedOrg(current))currentWhy=(await phaseCheck(current)).why;
    else currentWhy=await reason(entity,current);
    if(currentWhy)return json(403,{error:'Online record is excluded from sync.',reason:currentWhy});
    if(!body.expected_version||await version(current)!==body.expected_version)return json(409,{error:'Online record changed. Retry sync.'});
    const lt=time(body.local_updated_at),ct=time(current.updated_date||current.created_date);
    if(!Number.isFinite(lt)||!Number.isFinite(ct)||lt<=ct)return json(409,{error:'Local change is not newer than the online record.'});
    const changes:any={};
    for(const [k,v] of Object.entries(clean))if(stable(current[k])!==stable(v))changes[k]=v;
    if(entity==='PhaseRequirement'&&inheritedOrg(current)&&changes.project_id!==undefined){
     await loadPhaseParents();
     const mappedCloud=mappedProjects.get(String(current.project_id||''));
     if(mappedCloud&&(mappedProjects.get(String(clean.project_id||''))||String(clean.project_id||''))===mappedCloud)delete changes.project_id;
    }
    if(!Object.keys(changes).length)return json(200,{record:{...current,_sync_version:await version(current)}});
    if(!current.updated_date)return json(409,{error:'Online record has no version timestamp.'});
    const latest=await byId(E,String(current.id));
    if(!latest||(latest.organization_id!==GS&&!(entity==='PhaseRequirement'&&inheritedOrg(latest))))return json(409,{error:'Online record changed. Retry sync.'});
    if(await version(latest)!==body.expected_version)return json(409,{error:'Online record changed. Retry sync.'});
    await E.update(String(current.id),changes);
    const saved=await byId(E,String(current.id));
    if(!saved||saved.organization_id!==GS)throw new Error('Unable to verify saved record.');
    const lost=Object.keys(changes).filter(k=>!sentSaved(clean[k],saved[k]));
    return json(200,{record:{...saved,_sync_version:await version(saved)},unsaved_fields:lost});
   }

   const existingMap=mappings.find(m=>m.entity===entity&&m.local_id===localId);
   if(existingMap){
    if(existingMap.status!=='done'||!existingMap.cloud_id)return json(409,{error:'A previous creation has an uncertain result. Review it before retrying.'});
    const current=await byId(E,String(existingMap.cloud_id));
    if(!current||await reason(entity,current))return json(409,{error:'Previously created online record is unavailable.'});
    return json(200,{record:{...current,_sync_version:await version(current)},recovered:true});
   }
   const original=await byId(E,localId);
   const copySource=reviewedSource(entity,localId);
   if(copySource!==undefined){
    if(!original)return json(409,{error:'The original reviewed record is missing online. It was not recreated.'});
    if(original.organization_id===GS)return json(409,{error:'An online record with this identifier already exists.'});
    if(String(original.organization_id||'')!==copySource)return json(409,{error:'The original reviewed record is in an unexpected organization. Nothing was copied.'});
    const originalCheck={...original,organization_id:GS};
    delete originalCheck.org_id;
    const originalWhy=ownReason(entity,originalCheck);
    if(originalWhy)return json(403,{error:'Original record excluded from sync.',reason:originalWhy});
    const originalContent:any={},incomingContent:any={};
    for(const [k,v] of Object.entries(original))if(!SYSTEM.has(k)&&!k.startsWith('_sync')&&k!=='organization_id'&&v!==null)originalContent[k]=v;
    for(const [k,v] of Object.entries(clean))if(k!=='organization_id'&&v!==null)incomingContent[k]=v;
    for(const k of ['is_sample','is_test','is_demo','is_fake','is_deleted']){
     if(!truth(originalContent[k]))delete originalContent[k];
     if(!truth(incomingContent[k]))delete incomingContent[k];
    }
    if(stable(originalContent)!==stable(incomingContent)){
     const lt=time(body.local_updated_at),ct=time(original.updated_date||original.created_date);
     if(!Number.isFinite(lt)||!Number.isFinite(ct)||lt<=ct)return json(409,{error:'The original online record differs and may be newer. Nothing was copied; review both copies.'});
    }
    const norm=(v:any)=>String(v||'').trim().toLowerCase();
    const target=await all(E,{organization_id:GS});
    if(target.some((r:any)=>r.organization_id===GS&&norm(r.name)===norm(clean.name)))return json(409,{error:'A record with the same name already exists in Golden State Integrated Systems. No duplicate was created.'});
   }else if(original)return json(409,{error:'An online record with this identifier already exists.'});
   const mapKey=entity+':'+localId;
   const map=await S.create({organization_id:GS,state_type:'mapping',state_key:mapKey,payload:JSON.stringify({entity,local_id:localId,status:'pending',created_at:now})});
   const created=await E.create(clean);
   if(!created||!created.id)throw new Error('Online creation was not confirmed.');
   await S.update(map.id,{payload:JSON.stringify({entity,local_id:localId,cloud_id:String(created.id),status:'done',created_at:now})});
   const saved=await byId(E,String(created.id));
   if(!saved||saved.organization_id!==GS)throw new Error('Created record could not be verified in the organization.');
   const lost=Object.keys(clean).filter(k=>!sentSaved(clean[k],saved[k]));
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
   const page=(await all(E,{organization_id:GS,entry_type:'record'})).slice(skip,skip+limit);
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
     let revision:any=null;
     if(item.mode==='flag'){
      if(!same)fail(409,'Handled flag belongs to a different version of the record.');
      if(item.handled!==true)fail(400,'Only handled flags can be transferred.');
      changes=flag;
     }else if(item.mode==='update'){
      const lt=time(item.local_updated_at),ct=time(current.updated_at);
      if(!Number.isFinite(lt)||!Number.isFinite(ct)||lt<=ct)fail(409,'Local dashboard change is not newer than the online record.');
      revision={organization_id:GS,record_key:crypto.randomUUID(),entry_type:'revision',payload:JSON.stringify({record_key:id,previous:JSON.parse(row.payload),resolved_fingerprint:row.resolved_fingerprint||'',resolved_at:row.resolved_at||'',resolved_by:row.resolved_by||''}),entered_by:who,entered_at:now};
      changes={payload:JSON.stringify(clean),entered_by:who,entered_at:now,...flag};
     }else fail(400,'Invalid dashboard operation.');
     const latest=await byId(E,String(row.id));
     if(!latest||latest.organization_id!==GS)fail(409,'Online dashboard record changed during sync.');
     if((await dashboardView(latest)).version!==item.expected_version)fail(409,'Online dashboard record changed during sync.');
     if(revision)await E.create(revision);
     await E.update(String(row.id),changes);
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
  console.error('gsisLocalSync failed:',e instanceof Error?e.message:String(e));
  if(authed){
   const message=e instanceof Error?e.message:String(e||'Unknown error');
   return json(500,{error:('Sync request failed: '+(message||'Unknown error')).slice(0,180)});
  }
  return json(500,{error:'Sync request failed.'});
 }
});