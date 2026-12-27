(function () {
"use strict";
const CATS = {gc:"General Contractors",fire:"Fire Alarm Companies",marshal:"Fire Marshals",supplier:"Suppliers & Manufacturers",other:"Other Outreach"};
const FILTERS = {all:"All companies",needs:"Needs response from GSIS",contacted:"Contacted",responded:"Responded",noresponse:"No response",notcontacted:"Not contacted",failed:"Failed / bounced",unknown:"Contact status unknown"};
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const low = v => String(v == null ? "" : v).trim().toLowerCase();
function ckey(v){
  let w=low(v).replace(/&/g," and ").replace(/[^\p{L}\p{N}_]+/gu," ").trim().split(/\s+/);
  while(w.length>1 && ["inc","llc","incorporated","corp","corporation","ltd"].includes(w[w.length-1]))w.pop();
  return w.join(" ");
}
function stamp(v){
  if(!v)return "";
  const d=new Date(v);
  if(isNaN(d))return String(v);
  return d.toLocaleString("en-US",{timeZone:"America/Los_Angeles",year:"numeric",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"});
}
function dk(v){
  const s=String(v||"");
  const m=s.match(/(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?/);
  if(!m)return s;
  if(!m[2])return m[1];
  let h=+m[2];
  const ap=s.slice(m.index+m[0].length).match(/^(?::\d{2})?\s*([AP]M)/i);
  if(ap){if(ap[1].toUpperCase()==="PM"&&h<12)h+=12;if(ap[1].toUpperCase()==="AM"&&h===12)h=0;}
  return m[1]+" "+String(h).padStart(2,"0")+":"+m[3];
}
const uniq=a=>[...new Set(a.filter(x=>x!==undefined&&x!==null&&String(x).trim()!==""))];
const CSS="\n:host{all:initial;display:block;--navy:#0B1F3A;--navy2:#16335C;--gold:#C9A227;--bg:#f5f6f8;--text:#172338;--muted:#526075;--line:#dce1e8}\n*{box-sizing:border-box}button,input,select{font:inherit}\n.wrap{font-family:Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:var(--text);background:var(--bg);min-height:100vh;font-size:14px;line-height:1.45}\n.top{background:var(--navy);color:white;border-bottom:4px solid var(--gold);padding:24px 28px 0}\n.topinner,.main{max-width:1440px;margin:auto}.brand{color:#e5c766;font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}\n.head{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;flex-wrap:wrap;margin-bottom:20px}\nh1{font-size:28px;line-height:1.2;margin:5px 0 6px;font-weight:650}h2{font-size:18px;margin:0 0 12px;color:var(--navy)}h3{font-size:16px;margin:0 0 8px;color:var(--navy)}\n.top p{margin:0;color:#dce3ed}.actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}\nbutton,.btn{border:1px solid #cbd2dc;background:white;color:var(--navy);border-radius:8px;padding:8px 13px;min-height:38px;cursor:pointer;text-decoration:none;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:6px}\nbutton:hover,.btn:hover{border-color:var(--gold)}.primary{background:var(--gold);border-color:var(--gold);color:var(--navy)}\nbutton:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid #e0bd45;outline-offset:2px}\nbutton:disabled{opacity:.55;cursor:default}\nnav{display:flex;gap:4px;overflow-x:auto}nav button{background:transparent;border:0;border-bottom:3px solid transparent;border-radius:0;color:#e5eaf1;white-space:nowrap;padding:12px 14px}\nnav button.active{color:white;border-bottom-color:var(--gold);background:var(--navy2)}\n.main{padding:22px 28px 50px}.meta{color:var(--muted);font-size:12px;margin:0 0 16px}\n.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px;margin-bottom:20px}\n.card,.panel{background:white;border:1px solid var(--line);border-radius:12px;box-shadow:0 1px 3px rgba(11,31,58,.05)}\n.card{display:block;text-align:left;padding:15px 16px;width:100%;font-weight:400}.card .num{font-size:28px;font-weight:700;color:var(--navy);font-variant-numeric:tabular-nums;line-height:1.2}\n.card .lbl{color:var(--muted);font-size:12px;font-weight:600;margin-top:4px}.card.alert{border-top:4px solid #b45309;background:#fffaf0}\n.panel{padding:18px;margin-bottom:18px}.panel.flush{padding:0;overflow:hidden}.panel.flush>h2{padding:18px 18px 0}\n.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse;text-align:left}th{background:#edf0f4;color:var(--navy);font-size:12px;font-weight:700;padding:11px 12px;white-space:nowrap}\ntd{padding:12px;border-top:1px solid var(--line);vertical-align:top}tbody tr:hover{background:#faf9f4}\n.numcell{text-align:center;font-variant-numeric:tabular-nums}.link{border:0;background:none;padding:0;min-height:0;text-align:left;display:inline;color:var(--navy);font-weight:700;text-decoration:underline;text-decoration-color:var(--gold);text-underline-offset:3px}\n.sub{font-size:12px;color:var(--muted);margin-top:3px;overflow-wrap:anywhere}.clip{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-wrap;overflow-wrap:anywhere}\n.badge{display:inline-block;border-radius:999px;padding:3px 9px;font-size:12px;font-weight:650;background:#eaf0f7;color:var(--navy);margin:0 3px 4px 0}\n.need{background:#fff0c2;color:#754600;border:1px solid #e2bd55}.bad{background:#fde8e8;color:#9b1c1c}.good{background:#e3f3e9;color:#17643a}.neutral{background:#eef0f3;color:#4b5563}\n.toolbar{display:flex;gap:10px;flex-wrap:wrap;padding:14px;align-items:center;border-bottom:1px solid var(--line)}\ninput[type=search],select{border:1px solid #cbd2dc;border-radius:8px;background:white;color:var(--text);padding:8px 10px;min-height:40px;max-width:100%}\ninput[type=search]{flex:1;min-width:210px}.pager{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;color:var(--muted)}\n.empty{padding:28px;text-align:center;color:var(--muted)}.notice{padding:12px 14px;border-radius:8px;background:#fff8e5;border:1px solid #e8d49c;margin-bottom:14px;white-space:pre-wrap}\n.success{background:#e8f5ed;border-color:#b7dec5}.error{background:#fdecec;border-color:#efbcbc}\ndialog{border:0;border-radius:14px;padding:0;width:min(900px,94vw);max-height:90vh;color:var(--text);box-shadow:0 20px 60px #0005;font-family:Inter,system-ui,sans-serif;font-size:14px;line-height:1.45}\ndialog::backdrop{background:rgba(5,15,30,.6)}.dh{position:sticky;top:0;background:var(--navy);color:white;padding:16px 20px;display:flex;justify-content:space-between;gap:12px;align-items:center;z-index:1}\n.dh h2{color:white;margin:0}.db{padding:20px}.section{border:1px solid var(--line);border-radius:10px;padding:15px;margin-bottom:14px}\ndl{display:grid;grid-template-columns:150px 1fr;gap:7px 14px;margin:0}dt{font-weight:650;color:var(--muted)}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}\ndetails{margin-top:10px}summary{cursor:pointer;font-weight:650;color:var(--navy)}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;background:#f5f6f8;padding:12px;border-radius:8px}\n.two{display:grid;grid-template-columns:1fr 1fr;gap:18px}.needrow{background:#fffdf5}\n@media(max-width:767px){.top{padding:16px 14px 0}.main{padding:14px}h1{font-size:23px}.cards{grid-template-columns:repeat(2,1fr)}.two{grid-template-columns:1fr}button,.btn{min-height:44px}.link{min-height:32px}dl{grid-template-columns:1fr;gap:2px}dd{margin-bottom:8px}}\n";

function build(records){
  const groups=new Map(),byCompany=new Map();
  function group(cat,name){
    const key=cat+"|"+ckey(name);
    if(!groups.has(key)){
      const g={key,category:cat,company:name,records:[],logs:[]};
      groups.set(key,g);
      const ck=ckey(name);
      if(!byCompany.has(ck))byCompany.set(ck,[]);
      byCompany.get(ck).push(g);
    }
    return groups.get(key);
  }
  const contacts=records.filter(r=>r.kind==="contact");
  for(const r of contacts)group(r.category||"other",r.company).records.push(r);
  for(const r of records.filter(r=>r.kind==="directory")){
    const cat=r.category||"other",matches=byCompany.get(ckey(r.company))||[];
    if(!groups.has(cat+"|"+ckey(r.company))&&matches.length===1&&(cat==="other"||r.prospect)){matches[0].records.push(r);continue;}
    group(cat,r.company).records.push(r);
  }
  for(const e of records.filter(r=>r.kind==="email")){
    const matches=byCompany.get(ckey(e.company))||[];
    let g=e.category?groups.get(e.category+"|"+ckey(e.company)):null;
    if(!g)g=matches[0]||group(e.category||"other",e.company);
    g.logs.push(e);
  }
  for(const g of groups.values()){
    const audited=g.records.filter(r=>r.kind==="contact"&&r.audited);
    const legacy=g.records.filter(r=>r.kind==="contact"&&!r.audited);
    g.active=audited.length?audited:legacy;
    g.history=audited.length?legacy:[];
    g.directory=g.records.filter(r=>r.kind==="directory");
    const ordered=[...g.active,...g.directory.filter(r=>r.prospect),...g.directory.filter(r=>!r.prospect)];
    g.company=(ordered[0]||g).company;
    const events=new Map();
    function addSend(e){
      const time=e.key||dk(e.date);
      const key=e.message_id?"id:"+e.message_id:"time:"+time;
      if(!e.message_id){for(const x of events.values())if(x.time===time)return;}
      else{for(const [k,x] of events)if(!x.message_id&&x.time===time)events.delete(k);}
      if(!events.has(key))events.set(key,{...e,time});
    }
    for(const r of g.active)for(const e of r.sends||[])addSend(e);
    for(const e of g.logs)if(e.direction==="outbound"&&!/draft|not sent|unsent|queued|planned/i.test(e.status||""))
      addSend({date:e.date,key:dk(e.date),recipient:e.recipient,label:e.subject,message_id:e.message_id});
    g.sends=[...events.values()].sort((a,b)=>a.time.localeCompare(b.time));
    g.replied=g.active.some(r=>r.replied);
    g.failed=g.active.some(r=>r.failed)||g.logs.some(e=>/fail|bounce|undeliver/i.test(e.status||""));
    g.pending=[...g.active,...g.logs].filter(r=>r.needs_response&&!r.resolved);
    g.needs=g.pending.length>0;
    const statuses=g.active.map(r=>low(r.status));
    g.contacted=g.sends.length>0||g.replied||g.failed||statuses.some(s=>/^(sent|contacted|responded|replied|existing account)/.test(s));
    g.notcontacted=!g.contacted&&((g.active.length>0&&statuses.every(s=>/^(not contacted|not sent|ready|draft|unsent|never contacted|queued|planned)/.test(s)))||(!g.active.length&&g.directory.some(r=>r.prospect)));
    g.unknown=!g.contacted&&!g.notcontacted;
    g.noresponse=g.contacted&&!g.replied&&!g.failed;
    g.emails=uniq(ordered.flatMap(r=>String(r.email||"").split(/[;,]\s*/)));
    g.responses=uniq(g.active.filter(r=>r.replied||r.audited&&r.response).map(r=>r.response));
    const dist=ordered.find(r=>r.distributorship&&r.distributorship_state)||ordered.find(r=>r.distributorship_state&&r.distributorship_state!=="Unknown");
    g.dist=dist?dist.distributorship_state:"Unknown";
    g.distLabel=dist&&dist.distributorship?dist.distributorship:"Unknown";
    g.search=low(JSON.stringify(g.records)+" "+JSON.stringify(g.logs));
  }
  return [...groups.values()].sort((a,b)=>Number(b.needs)-Number(a.needs)||a.company.localeCompare(b.company));
}
function match(g,f){return f==="all"?true:f==="responded"?g.replied:!!g[f];}
function stats(gs){
  const ids=new Set();let anonymous=0;
  for(const g of gs)for(const e of g.sends){if(e.message_id)ids.add(e.message_id);else anonymous++;}
  return {companies:gs.length,emails:ids.size+anonymous,contacted:gs.filter(g=>g.contacted).length,
    responded:gs.filter(g=>g.replied).length,noresponse:gs.filter(g=>g.noresponse).length,
    notcontacted:gs.filter(g=>g.notcontacted).length,failed:gs.filter(g=>g.failed).length,
    needs:gs.filter(g=>g.needs).length,unknown:gs.filter(g=>g.unknown).length};
}
function badges(g){
  let out="";
  if(g.needs)out+='<span class="badge need">Needs response from GSIS</span>';
  if(g.replied)out+='<span class="badge good">Responded</span>';
  if(g.failed)out+='<span class="badge bad">Failed / bounced</span>';
  if(!g.replied&&!g.failed){
    if(g.contacted)out+='<span class="badge">No response recorded</span>';
    else if(g.notcontacted)out+='<span class="badge neutral">Not contacted</span>';
    else out+='<span class="badge neutral">Unknown</span>';
  }
  return out;
}
function distBadge(g){
  const cls=g.dist==="Active"?"good":g.dist==="Pending"?"need":g.dist==="Not active"?"bad":"neutral";
  return '<span class="badge '+cls+'">'+esc(g.distLabel)+'</span>';
}
const distName=d=>({Active:"Existing account / partnership",Pending:"Pending",Unknown:"Unknown","Not active":"Declined / not active"}[d]||d);

function mount(root,adapter){
  const shadow=root.shadowRoot||root.attachShadow({mode:"open"});
  shadow.innerHTML='<style>'+CSS+'</style><div class="wrap"></div><dialog></dialog><input type="file" id="file" accept=".xlsx,.csv,.json" hidden>';
  const wrap=shadow.querySelector(".wrap"),dialog=shadow.querySelector("dialog"),file=shadow.querySelector("#file");
  const initial=(location.hash||"").replace(/^#/,"");
  const state={tab:["overview","bids",...Object.keys(CATS)].includes(initial)?initial:"overview",filter:"all",q:"",dist:"all",page:0,data:null,groups:[],message:"",messageType:"",busy:false,pending:null};
  const $=s=>shadow.querySelector(s);
  function message(text,type=""){state.message=text;state.messageType=type;}
  async function load(){
    try{const d=await adapter.load();state.data=d;state.groups=build(d.records||[]);}
    catch(e){state.data=null;state.groups=[];message(e.message||"Unable to load dashboard.","error");}
    render();
  }
  function card(label,num,filter,alert){
    return '<button class="card '+(alert&&num?'alert':'')+'" data-filter="'+filter+'"><div class="num">'+num+'</div><div class="lbl">'+esc(label)+'</div></button>';
  }
  function cards(gs){
    const s=stats(gs);
    return '<div class="cards">'+card("Emails sent",s.emails,"contacted")+card("Companies",s.companies,"all")+
      card("Needs response from GSIS",s.needs,"needs",true)+card("Responded",s.responded,"responded")+
      card("No response",s.noresponse,"noresponse")+card("Not contacted",s.notcontacted,"notcontacted")+
      card("Failed / bounced",s.failed,"failed")+(s.unknown?card("Contact status unknown",s.unknown,"unknown"):"")+'</div>';
  }
  const companyLink=g=>'<button class="link" data-company="'+esc(g.key)+'">'+esc(g.company)+'</button>';
  function pager(total){
    const pages=Math.max(1,Math.ceil(total/50));state.page=Math.min(state.page,pages-1);
    return '<div class="pager"><span>'+(total?(state.page*50+1)+'–'+Math.min(total,state.page*50+50):'0')+' of '+total+'</span><div class="actions"><button data-page="-1" '+(state.page===0?"disabled":"")+'>Previous</button><button data-page="1" '+(state.page>=pages-1?"disabled":"")+'>Next</button></div></div>';
  }
  function overview(){
    const gs=state.groups;
    let h=cards(gs)+'<div class="panel flush"><h2>Outreach by category</h2><div class="scroll"><table><thead><tr><th>Category</th><th>Companies</th><th>Emails sent</th><th>Responded</th><th>No response</th><th>Not contacted</th><th>Failed / bounced</th><th>Needs response</th></tr></thead><tbody>';
    for(const [k,label] of Object.entries(CATS)){
      const list=gs.filter(g=>g.category===k);if(k==="other"&&!list.length)continue;
      const s=stats(list);
      h+='<tr><td><button class="link" data-tab="'+k+'">'+label+'</button></td>'+[s.companies,s.emails,s.responded,s.noresponse,s.notcontacted,s.failed].map(n=>'<td class="numcell">'+n+'</td>').join("")+'<td class="numcell"><button class="link" data-go="'+k+'" data-gf="needs">'+s.needs+'</button></td></tr>';
    }
    h+='</tbody></table></div></div>';
    const needs=gs.filter(g=>g.needs);
    h+='<div class="panel flush"><h2>Needs response from GSIS ('+needs.length+')</h2>';
    if(needs.length)h+='<div class="scroll"><table><thead><tr><th>Company</th><th>What they said</th><th>Next action</th></tr></thead><tbody>'+needs.map(g=>
      '<tr class="needrow"><td>'+companyLink(g)+'<div class="sub">'+esc(CATS[g.category])+'</div></td><td><div class="clip">'+esc(g.responses.join("\n")||"—")+'</div></td><td>'+esc(uniq(g.pending.map(r=>r.action||r.next_step||r.details)).join("\n")||"Review response")+'</td></tr>').join("")+'</tbody></table></div>';
    else h+='<div class="empty">No contacts are flagged as needing a response.</div>';
    h+='</div>';
    const sup=gs.filter(g=>g.category==="supplier"),bids=(state.data.records||[]).filter(r=>r.kind==="bid");
    h+='<div class="two"><div class="panel"><h2>Supplier accounts and partnerships</h2><p>'+
      ['Active','Pending','Unknown','Not active'].map(d=>'<span class="badge '+(d==="Active"?"good":d==="Pending"?"need":"neutral")+'">'+esc(distName(d))+': '+sup.filter(g=>g.dist===d).length+'</span>').join(" ")+
      '</p><button data-tab="supplier">View suppliers</button></div><div class="panel"><h2>Estimates &amp; bids</h2><p>'+bids.length+' recorded estimates and bids</p><button data-tab="bids">View estimates &amp; bids</button></div></div>';
    const imports=state.data.imports||[];
    h+='<div class="panel"><details><summary>Import history and counting rules</summary><p class="sub">Emails sent counts recorded outgoing emails, including emails that later bounced. Drafts and received emails are not counted. A company appearing in several campaigns is grouped within its category. Directory entries without outreach evidence remain unknown.</p>';
    if(imports.length)h+='<div class="scroll"><table><thead><tr><th>Imported</th><th>File</th><th>Entered by</th><th>Added</th><th>Updated</th><th>Unchanged</th></tr></thead><tbody>'+imports.map(i=>'<tr><td>'+esc(stamp(i.imported_at))+'</td><td>'+esc(i.filename)+'</td><td>'+esc(i.entered_by)+'</td><td>'+esc(i.added)+'</td><td>'+esc(i.updated)+'</td><td>'+esc(i.unchanged)+'</td></tr>').join("")+'</tbody></table></div>';
    return h+'</details></div>';
  }
  function visible(){
    return state.groups.filter(g=>(state.tab==="all"||g.category===state.tab)&&match(g,state.filter)&&(!state.q||g.search.includes(low(state.q)))&&(state.dist==="all"||g.dist===state.dist));
  }
  function categoryView(){
    const all=state.groups.filter(g=>state.tab==="all"||g.category===state.tab);
    let h=cards(all);
    if(state.tab==="all")h='<div class="actions" style="margin-bottom:14px"><button data-tab="overview">Back to overview</button><strong>All outreach categories</strong></div>'+h;
    if(state.tab==="supplier")h+='<div class="panel"><h2>Distributorships, dealer accounts and partnerships</h2><div class="actions">'+
      '<button data-dist="all">All '+all.length+'</button>'+['Active','Pending','Unknown','Not active'].map(d=>'<button data-dist="'+d+'" class="'+(state.dist===d?'primary':'')+'">'+esc(distName(d))+' ('+all.filter(g=>g.dist===d).length+')</button>').join("")+
      '</div><p class="sub">An existing customer account or partnership is shown as recorded. It does not necessarily mean GSIS has a distributorship. Open a supplier to see the evidence.</p></div>';
    h+='<div class="panel flush"><div class="toolbar"><input type="search" id="search" aria-label="Search companies" placeholder="Search company, contact, email or response" value="'+esc(state.q)+'"><select id="filter" aria-label="Filter by status">'+Object.entries(FILTERS).map(([k,v])=>'<option value="'+k+'" '+(state.filter===k?'selected':'')+'>'+v+'</option>').join("")+'</select></div><div id="results">'+companyTable(visible())+'</div></div>';
    return h;
  }
  function companyTable(list){
    if(!list.length)return '<div class="empty">No companies match this view.</div>';
    const pg=pager(list.length),rows=list.slice(state.page*50,state.page*50+50),sup=state.tab==="supplier";
    return '<div class="scroll"><table><thead><tr><th>Company / contact</th><th>Status</th><th>Emails sent</th><th>Response / details</th>'+(sup?'<th>Account / distributorship</th>':'')+'<th>Next action</th></tr></thead><tbody>'+
    rows.map(g=>{
      const last=g.sends[g.sends.length-1];
      const details=g.responses.join("\n")||uniq(g.active.map(r=>(r.audited&&r.audited.bounce_details)||(r.failed?r.response:""))).join("\n");
      return '<tr class="'+(g.needs?'needrow':'')+'"><td>'+companyLink(g)+(state.tab==="all"?'<div class="sub">'+esc(CATS[g.category])+'</div>':'')+'<div class="sub">'+esc(uniq(g.records.map(r=>r.contact_name)).slice(0,2).join(", "))+'</div><div class="sub">'+esc(g.emails[0]||"No email on file")+'</div></td><td>'+badges(g)+'</td><td>'+g.sends.length+(last?'<div class="sub">'+esc(last.date)+'</div>':'')+'</td><td style="min-width:220px;max-width:420px"><div class="clip">'+esc(details||"—")+'</div></td>'+
      (sup?'<td>'+distBadge(g)+'</td>':'')+'<td style="min-width:180px;max-width:320px"><div class="clip">'+esc(uniq(g.active.map(r=>r.action||r.next_step)).filter(x=>!/^none( now| required)?$/i.test(x)).join("\n")||"—")+'</div></td></tr>';
    }).join("")+'</tbody></table></div>'+pg;
  }
  function bidsView(){
    const all=(state.data.records||[]).filter(r=>r.kind==="bid");
    const list=all.filter(r=>!state.q||low(JSON.stringify(r)).includes(low(state.q))).sort((a,b)=>String(b.due_date||"").localeCompare(String(a.due_date||"")));
    const pg=pager(list.length);
    let h='<div class="panel flush"><div class="toolbar"><input type="search" id="search" aria-label="Search estimates and bids" placeholder="Search estimates and bids" value="'+esc(state.q)+'"></div>';
    if(!list.length)return h+'<div class="empty">No estimates or bids found for this organization.</div></div>';
    h+='<div class="scroll"><table><thead><tr><th>Project</th><th>Client</th><th>Type</th><th>Status</th><th>Due date</th><th>Amount</th><th>Follow-up</th></tr></thead><tbody>';
    for(const b of list.slice(state.page*50,state.page*50+50)){
      const url=adapter.bidUrl?adapter.bidUrl(b):"";
      let amount="—";
      if(b.amount!==null&&b.amount!==undefined&&b.amount!==""){
        const n=Number(b.amount);
        amount=Number.isFinite(n)?(n<0?"(":"")+Math.abs(n).toLocaleString("en-US",{style:"currency",currency:"USD"})+(n<0?")":""):String(b.amount);
      }
      h+='<tr><td>'+(url?'<a class="link" href="'+esc(url)+'">'+esc(b.title)+'</a>':esc(b.title))+'</td><td>'+esc(b.company||"—")+'</td><td>'+esc(b.entity||"")+'</td><td>'+esc(b.status||"Not recorded")+'</td><td>'+esc(b.due_date||"—")+'</td><td>'+esc(amount)+(b.amount_label?'<div class="sub">'+esc(b.amount_label)+'</div>':'')+'</td><td>'+esc(b.follow_up_date||"—")+'</td></tr>';
    }
    return h+'</tbody></table></div>'+pg+'</div>';
  }
  function render(){
    const active=shadow.activeElement,focus=active&&active.id==="search",pos=focus?active.selectionStart:0,d=state.data;
    let h='<header class="top"><div class="topinner"><div class="head"><div><div class="brand">'+esc(d&&d.organization_name||"MYGSIS")+' · Internal</div><h1>Sales &amp; Estimates</h1><p>Outreach, responses, supplier relationships and bids</p></div><div class="actions">';
    if(adapter.home)h+='<a class="btn" href="'+esc(adapter.home)+'">Back to MYGSIS</a>';
    if(d)h+='<button data-act="refresh">Refresh</button><button data-act="export">Export data</button><button class="primary" data-act="import">Import updated data</button>';
    h+='</div></div><nav aria-label="Sales and Estimates">'+Object.entries({overview:"Overview",...Object.fromEntries(Object.entries(CATS).filter(([k])=>k!=="other"||state.groups.some(g=>g.category==="other"))),bids:"Estimates & Bids"}).map(([k,v])=>'<button data-tab="'+k+'" class="'+(state.tab===k?'active':'')+'" '+(state.tab===k?'aria-current="page"':'')+'>'+v+'</button>').join("")+'</nav></div></header><main class="main">';
    if(state.message)h+='<div class="notice '+esc(state.messageType)+'" role="status">'+esc(state.message)+'</div>';
    if(d){
      const im=(d.imports||[])[0];
      const source=(d.imports||[]).find(i=>i.source_note&&!/^General contractor contact research/.test(i.source_note));
      h+='<p class="meta">'+(im?'Last data change: '+esc(stamp(im.imported_at)):'No outreach data imported yet.')+(source?' · '+esc(source.source_note):'')+'</p>';
      if(d.warning)h+='<div class="notice">'+esc(d.warning)+'</div>';
      h+=state.tab==="overview"?overview():state.tab==="bids"?bidsView():categoryView();
    }else if(!state.message)h+='<div class="empty">Loading…</div>';
    else if(adapter.login)h+='<a class="btn" href="'+esc(adapter.login)+'">Sign in to MYGSIS</a>';
    wrap.innerHTML=h+'</main>';
    if(focus){const el=$("#search");if(el){el.focus();try{el.setSelectionRange(pos,pos);}catch(e){}}}
  }
  const dl=pairs=>'<dl>'+pairs.filter(p=>p[1]!==undefined&&p[1]!==null&&p[1]!=="").map(p=>'<dt>'+esc(p[0])+'</dt><dd>'+esc(p[1])+'</dd>').join("")+'</dl>';
  const draftHtml=drafts=>(drafts||[]).map(p=>'<details><summary>Draft for review: '+esc(p.subject||"Untitled")+'</summary><p class="sub">'+esc(p.approval_status||"Draft")+(p.to?' · To: '+esc(p.to):'')+'</p><pre>'+esc(p.body)+'</pre></details>').join("");
  function recordHtml(r){
    let h='<div class="section"><h3>'+esc(r.campaign||r.source||"Record")+'</h3>';
    h+=dl([["Contact",r.contact_name],["Role",r.role],["Email",r.email],["Phone",r.phone],["Location",r.city],["Website",r.website],["Type",r.product_category||r.segment],["Recorded status",r.status],["Response / details",r.response],["Bounce details",r.audited&&r.audited.bounce_details],["Last activity",r.last_activity],["Action needed",r.action],["Next step",r.next_step],["Account / distributorship",r.distributorship],["Account evidence",r.distributorship_evidence],["Notes",r.notes],...Object.entries(r.extra||{}),["Source",r.source],["Entered by",(r.entered_by||"")+(r.entered_at?" · "+stamp(r.entered_at):"")]]);
    if(r.needs_response){
      if(r.resolved)h+='<p><span class="badge good">Marked handled</span> <span class="sub">'+esc(r.resolved_by||"")+' · '+esc(stamp(r.resolved_at))+'</span></p>';
      else h+='<p><span class="badge need">Needs response from GSIS</span> '+(adapter.resolve?'<button data-resolve="'+esc(r.id)+'">Mark as handled</button>':'')+'</p>';
    }
    return h+draftHtml(r.audited&&r.audited.proposed_replies)+draftHtml(r.proposed_replies)+'</div>';
  }
  let openKey=null;
  function detail(key){
    const g=state.groups.find(x=>x.key===key);if(!g)return;
    openKey=key;
    let timeline=[];
    for(const r of g.active){
      if(r.audited&&r.audited.emails)timeline.push(...r.audited.emails);
      else for(const e of r.sends||[])timeline.push({date:e.date,direction:"outbound",to:e.recipient,subject:e.label||""});
    }
    for(const e of g.logs)timeline.push({date:e.date,direction:e.direction,from:e.sender,to:e.recipient,subject:[e.subject,e.details,e.status].filter(Boolean).join(" — "),message_id:e.message_id});
    const seen=new Set();
    timeline=timeline.filter(e=>{const k=e.message_id||[e.direction,dk(e.date),e.to||""].join("|");if(seen.has(k))return false;seen.add(k);return true;});
    timeline.sort((a,b)=>dk(b.date).localeCompare(dk(a.date)));
    let h='<div class="dh"><h2>'+esc(g.company)+'</h2><button data-act="close">Close</button></div><div class="db"><p>'+esc(CATS[g.category])+'</p><p>'+badges(g)+(g.category==="supplier"?distBadge(g):"")+'</p>';
    h+='<div class="section"><h3>Email history ('+g.sends.length+' sent)</h3>';
    if(timeline.length)h+='<div class="scroll"><table><thead><tr><th>Date</th><th>Direction</th><th>Address</th><th>Subject / details</th></tr></thead><tbody>'+timeline.map(e=>'<tr><td>'+esc(e.date)+'</td><td>'+esc({outbound:"Sent by GSIS",inbound:"Received",draft:"Draft - not sent"}[e.direction]||e.direction)+'</td><td>'+esc(e.direction==="inbound"?e.from:e.to)+'</td><td>'+esc(e.subject||"—")+'</td></tr>').join("")+'</tbody></table></div>';
    else h+='<p class="sub">No email history recorded.</p>';
    h+='</div>'+g.active.map(recordHtml).join("");
    if(g.directory.length)h+='<details '+(g.active.length?'':'open')+'><summary>Directory and additional contact information ('+g.directory.length+')</summary>'+g.directory.map(recordHtml).join("")+'</details>';
    if(g.history.length)h+='<details><summary>Earlier campaign records ('+g.history.length+')</summary>'+g.history.map(recordHtml).join("")+'</details>';
    dialog.innerHTML=h+'</div>';
    if(!dialog.open)dialog.showModal();
  }
  function preview(){
    const p=state.pending;if(!p)return;const r=p.result;
    dialog.innerHTML='<div class="dh"><h2>Review import</h2><button data-act="close">Cancel</button></div><div class="db"><p><strong>'+esc(p.file.name)+'</strong></p><p>Organization: '+esc(state.data.organization_name||"")+'</p><div class="cards">'+
      [["New records",r.added],["Updated records",r.updated],["Unchanged",r.unchanged],["Existing records retained",r.retained]].map(x=>'<div class="card"><div class="num">'+esc(x[1])+'</div><div class="lbl">'+x[0]+'</div></div>').join("")+'</div>'+
      '<p>Importing updates matching records and keeps existing records that are absent from this file. No emails will be sent.</p>'+
      ((r.warnings||[]).length?'<details><summary>'+r.warnings.length+' import notes</summary><ul>'+r.warnings.slice(0,100).map(w=>'<li>'+esc(w)+'</li>').join("")+'</ul></details>':'')+
      '<p><button class="primary" data-act="commit">Confirm import</button></p><div id="import-error"></div></div>';
    if(!dialog.open)dialog.showModal();
  }
  file.addEventListener("change",async()=>{
    const f=file.files[0];file.value="";if(!f)return;
    try{
      message("Checking "+f.name+"…");render();
      const result=await adapter.importFile(f,true,state.data.organization_id);
      state.pending={file:f,result};message("");render();preview();
    }catch(e){message(e.message,"error");render();}
  });
  shadow.addEventListener("click",async ev=>{
    const b=ev.target.closest("button");if(!b||b.disabled)return;
    try{
      if(b.dataset.company){detail(b.dataset.company);return;}
      if(b.dataset.tab){state.tab=b.dataset.tab;state.filter="all";state.q="";state.dist="all";state.page=0;render();return;}
      if(b.dataset.go){state.tab=b.dataset.go;state.filter=b.dataset.gf||"all";state.q="";state.dist="all";state.page=0;render();return;}
      if(b.dataset.filter){if(state.tab==="overview")state.tab="all";state.filter=b.dataset.filter;state.page=0;render();return;}
      if(b.dataset.dist){state.dist=b.dataset.dist;state.page=0;render();return;}
      if(b.dataset.page){state.page+=Number(b.dataset.page);render();return;}
      if(b.dataset.resolve){
        const r=state.data.records.find(x=>x.id===b.dataset.resolve);b.disabled=true;
        await adapter.resolve(r,state.data.organization_id);await load();detail(openKey);return;
      }
      const act=b.dataset.act;
      if(act==="close"){dialog.close();state.pending=null;}
      if(act==="refresh"){message("");await load();}
      if(act==="import")file.click();
      if(act==="export"){
        const data=await adapter.exportData();
        const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
        const a=document.createElement("a");a.href=URL.createObjectURL(blob);
        a.download="GSIS_Sales_Estimates_"+new Date().toISOString().slice(0,10)+".json";
        document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      }
      if(act==="commit"&&state.pending&&!state.busy){
        state.busy=true;b.disabled=true;
        try{
          const r=await adapter.importFile(state.pending.file,false,state.data.organization_id);
          dialog.close();state.pending=null;
          message("Import complete: "+r.added+" added, "+r.updated+" updated, "+r.unchanged+" unchanged.","success");
          await load();
        }catch(e){const el=$("#import-error");if(el)el.innerHTML='<div class="notice error">'+esc(e.message)+'</div>';b.disabled=false;}
        finally{state.busy=false;}
      }
    }catch(e){message(e.message||String(e),"error");render();}
  });
  shadow.addEventListener("input",ev=>{if(ev.target.id==="search"){state.q=ev.target.value;state.page=0;render();}});
  shadow.addEventListener("change",ev=>{if(ev.target.id==="filter"){state.filter=ev.target.value;state.page=0;render();}});
  render();load();
  return {reload:load};
}
globalThis.GSISSalesUI={mount,build};
})();