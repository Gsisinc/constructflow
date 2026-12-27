(function(root){
const __defs={"src/util.js":function(__require){
class ExportError extends Error {
 constructor(message, status=400, code='invalid') { super(message); this.name='ExportError'; this.status=status; this.code=code; }
}
const fail=(message,status=400,code='invalid')=>{throw new ExportError(message,status,code);};
const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
function stable(v){
 if(Array.isArray(v)) return '['+v.map(x=>x===undefined?'null':stable(x)).join(',')+']';
 if(v&&typeof v==='object') return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
 return JSON.stringify(v===undefined?null:v);
}
// Synchronous deterministic content identifier (128-bit non-cryptographic FNV variants).
function fingerprint(v){
 const s=typeof v==='string'?v:stable(v);
 let out='';
 for(const seed of [0x811c9dc5,0x9e3779b9,0x85ebca6b,0xc2b2ae35]){
  let h=seed>>>0;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
  out+=h.toString(16).padStart(8,'0');
 }
 return out;
}
const cmp=(a,b)=>{a=String(a??'');b=String(b??'');return a<b?-1:a>b?1:0;};
const round=(n,p=4)=>{const f=10**p;return Math.round((n+Number.EPSILON)*f)/f;};
const money=n=>round(n,2);
function text(v){
 if(v===undefined||v===null)return null;
 if(typeof v!=='string'&&typeof v!=='number')return null;
 const s=String(v).trim();
 if(!s||/^(missing|unknown|tbd|n\/a|-|\[fill\])$/i.test(s))return null;
 return s;
}
function id(v,label='identifier'){
 const s=typeof v==='number'&&Number.isFinite(v)?String(v):typeof v==='string'?v.trim():'';
 if(!s||s.length>300)fail('Missing or invalid '+label+'.');
 return s;
}
function num(v,label){
 if(v===undefined||v===null||v==='')return null;
 if(typeof v!=='number'||!Number.isFinite(v)||v<0)fail('Invalid non-negative number for '+label+'.');
 return v;
}
const pick=(o,...keys)=>{
 if(!o||typeof o!=='object')return undefined;
 for(const k of keys)if(Object.prototype.hasOwnProperty.call(o,k)&&o[k]!==undefined&&o[k]!==null)return o[k];
 return undefined;
};
function arr(v,label){
 if(v===undefined||v===null)return [];
 if(!Array.isArray(v))fail(label+' must be an array.');
 return v;
}
const norm=v=>String(v??'').trim().toLowerCase().replace(/[\s-]+/g,'_');
function group(items,keyFn){
 const m=new Map();
 for(const x of items){const k=keyFn(x);if(!m.has(k))m.set(k,[]);m.get(k).push(x);}
 return m;
}
const sorted=a=>[...a].sort(cmp);
function sumKnown(values){
 let known=0,missing=0;
 for(const v of values){if(typeof v==='number'&&Number.isFinite(v))known+=v;else missing++;}
 return {known:round(known),total:missing?null:round(known),missing};
}
function checkSafe(v,depth=0){
 if(depth>60)fail('Input is nested too deeply.');
 if(typeof v==='number'&&!Number.isFinite(v))fail('Input contains a non-finite number.');
 if(Array.isArray(v)){for(const x of v)checkSafe(x,depth+1);return;}
 if(v&&typeof v==='object')for(const k of Object.keys(v)){
  if(k==='__proto__'||k==='constructor'||k==='prototype')fail('Input contains a forbidden key.');
  checkSafe(v[k],depth+1);
 }
}

return {ExportError,fail,clone,stable,fingerprint,cmp,round,money,text,id,num,pick,arr,norm,group,sorted,sumKnown,checkSafe};
},
"src/adapters.js":function(__require){
const {fail,text,id,num,pick,arr,norm,cmp,round,clone,stable} = __require("src/util.js");
const DRAWING_SCHEMA='gsis.drawing.v1';

function statusOf(v){
 const s=norm(v);
 if(!s||s==='unspecified')return 'unspecified';
 if(['proposed','new','install','to_install'].includes(s))return 'new';
 if(['existing','existing_to_remain','remain','reuse','existing_reuse','etr'].includes(s))return 'existing';
 if(['remove','removed','removal','demo','demolish','demolition','existing_to_remove'].includes(s))return 'remove';
 if(['relocate','relocated','move'].includes(s))return 'relocate';
 return 'unrecognized:'+String(v);
}
function discipline(v){const s=norm(v||'fire_alarm');return s==='fa'?'fire_alarm':s;}
function kindOf(v,cid){
 if(v===0||v===1)return v===0?'SLC':'NAC';
 const s=text(v);
 if(s){const u=s.toUpperCase();return u==='SPK'?'SPEAKER':u;}
 const c=String(cid||'').toUpperCase();
 for(const k of ['SLC','NAC','IDC','SPEAKER','RISER'])if(c.includes(k))return k;
 return null;
}
function circuitClass(v){const s=text(v);return s?s.toUpperCase().replace(/^CLASS\s*/,''):null;}
function cable(c){
 const direct=text(pick(c,'cableType','CableType','wire_type','WireType'));
 if(direct)return direct;
 const cb=pick(c,'cable','Cable');
 if(typeof cb==='string'&&text(cb))return text(cb);
 const awg=pick(cb||c,'gauge','Awg','awg');
 if(awg!==undefined&&awg!==null&&awg!==0){
  const o=cb||c,conductors=pick(o,'conductors','Conductors');
  return [awg+' AWG',conductors?conductors+'C':null,text(pick(o,'conductor')),text(pick(o,'rating','CableRating','cableRating')),o.shielded?'shielded':null].filter(Boolean).join(' ');
 }
 return null;
}
const floor=v=>v===undefined||v===null||v===''?null:String(v);

function device(d){
 if(!d||typeof d!=='object')fail('Invalid device.');
 const did=id(pick(d,'id','Id'),'device id');
 const quantity=num(pick(d,'quantity','Quantity'),'quantity of '+did);
 if(quantity===0)fail('Device '+did+' has quantity 0.');
 const mm=pick(d,'monitorModule','monitor_module','MonitorModule');
 const box=pick(d,'requiresBackBox','RequiresBackBox');
 const addr=pick(d,'addressable','Addressable');
 return {
  id:did,type:norm(pick(d,'type','Type'))||'unknown',
  label:text(pick(d,'label','Label')),
  manufacturer:text(pick(d,'manufacturer','Manufacturer','maker','Maker')),
  model:text(pick(d,'model','Model')),
  modelStatus:text(pick(d,'modelStatus','ModelStatus')),
  floor:floor(pick(d,'floor','Floor')),
  room:text(pick(d,'room','Room','room_id','RoomId','roomId')),
  circuit:text(pick(d,'circuit','Circuit')),
  address:text(pick(d,'address','Address')),
  discipline:discipline(pick(d,'discipline','Discipline')),
  status:typeof d.status==='string'&&d.status.startsWith('unrecognized:')?d.status:statusOf(pick(d,'status','Status','installation_status','InstallationStatus')),
  quantity:quantity??1,
  exterior:pick(d,'exterior','Exterior')===true,
  candela:num(pick(d,'candela','Candela'),'candela of '+did)||null,
  monitorModule:typeof mm==='string'?text(mm):null,
  sounderBase:pick(d,'sounderBase','SounderBase','sounder_base')===true,
  furnishedBy:text(pick(d,'furnishedBy','FurnishedBy','furnished_by')),
  requiresBackBox:typeof box==='boolean'?box:null,
  locationAssumed:pick(d,'locationAssumed','LocationAssumed','location_assumed')===true,
  addressable:typeof addr==='boolean'?addr:null
 };
}

function circuit(c){
 const cid=id(pick(c,'id','Id','CircuitId','circuitId'),'circuit id');
 return {
  id:cid,name:text(pick(c,'name','Name')),
  kind:kindOf(pick(c,'kind','Kind','type','Type'),cid),
  class:circuitClass(pick(c,'class','Class','pathwayClass','PathwayClass')),
  source:text(pick(c,'source','Source','sourceId','SourceId','source_device_id')),
  floor:floor(pick(c,'floor','Floor')),
  deviceIds:[...new Set(arr(pick(c,'deviceIds','DeviceIds','device_ids','Order'),'circuit devices').map(String))].sort(cmp),
  cableType:cable(c),
  lengthFt:num(pick(c,'lengthFt','LengthFt','length_ft'),'length of circuit '+cid),
  dropFt:num(pick(c,'dropFt','DropFt'),'drop of circuit '+cid),
  slackFt:num(pick(c,'slackFt','SlackFt'),'slack of circuit '+cid),
  totalFt:num(pick(c,'totalFt','TotalFt'),'total length of circuit '+cid),
  lengthBasis:text(pick(c,'lengthBasis','LengthBasis')),
  eolCount:num(pick(c,'eolCount','EolCount'),'EOL count of '+cid),
  eolDeviceId:text(pick(c,'eolDeviceId','EolDeviceId','eol_device_id')),
  eolValue:text(pick(c,'eolValue','EolValue','eol_value')),
  routing:text(pick(c,'routing','Routing')),
  note:text(pick(c,'note','Note'))
 };
}

function battery(b,key){
 const desc=text(pick(b,'batteries','Batteries','description'));
 let count=num(pick(b,'count','Count'),'battery count');
 if(count===null&&desc){const m=desc.match(/^\s*(\d+)\s*[×x]\s*/i);if(m)count=Number(m[1]);}
 const complete=pick(b,'complete','Complete');
 return {
  id:String(pick(b,'id','Id')??key),
  requiredAh:num(pick(b,'requiredAh','RequiredAh','required_ah'),'required battery capacity'),
  selectedAh:num(pick(b,'selectedAh','GsisSizeAh','gsisSizeAh','SelectedAh','selected_ah'),'selected battery capacity'),
  standbyMa:num(pick(b,'standbyMa','StandbyMa','standby_mA'),'standby current'),
  alarmMa:num(pick(b,'alarmMa','AlarmMa','alarm_mA'),'alarm current'),
  standbyHours:num(pick(b,'standbyHours','StandbyHours'),'standby hours'),
  alarmMinutes:num(pick(b,'alarmMinutes','AlarmMinutes'),'alarm minutes'),
  safetyFactor:num(pick(b,'safetyFactor','SafetyFactor'),'safety factor'),
  count,description:desc,
  complete:typeof complete==='boolean'?complete:null,
  warnings:arr(pick(b,'warnings','Warnings'),'battery warnings').map(String)
 };
}
function voltage(v,cid){
 const passes=pick(v,'passes','Passes','ok','Ok');
 const verified=pick(v,'verified','Verified');
 return {
  circuitId:String(pick(v,'circuitId','CircuitId','id','Id')??cid),
  sourceVolts:num(pick(v,'sourceVolts','SourceVolts'),'source voltage'),
  endVolts:num(pick(v,'endVolts','EolVolts','eolVolts','eol_v'),'end voltage'),
  dropVolts:num(pick(v,'dropVolts','DropVolts'),'voltage drop'),
  minVolts:num(pick(v,'minVolts','MinVolts'),'minimum voltage'),
  loadAmps:num(pick(v,'loadAmps','AlarmAmps','alarmAmps','totalA','load_a'),'circuit load'),
  passes:typeof passes==='boolean'?passes:null,
  verified:typeof verified==='boolean'?verified:null,
  notes:arr(pick(v,'notes','Notes','reasons'),'voltage notes').map(String)
 };
}

function detectFormat(input){
 if(!input||typeof input!=='object'||Array.isArray(input))fail('Drawing must be a JSON object.');
 if(input.schema===DRAWING_SCHEMA)return 'canonical';
 if(input.project&&typeof input.project==='object'&&Array.isArray(input.project.devices))return 'firecode';
 if(Array.isArray(input.devices)&&('circuits_meta' in input||'fa_panels' in input||'devices_meta' in input||Array.isArray(input.wires)||'occupancy_group' in input))return 'firecode';
 const p=pick(input,'Project','project');
 if(Array.isArray(pick(input,'Devices','devices'))&&p&&typeof p==='object'&&('ProjectName' in p||'projectName' in p||'JobNumber' in p||'jobNumber' in p))return 'revit';
 if(Array.isArray(pick(input,'Devices','devices'))&&('SchemaVersion' in input||'schemaVersion' in input)&&('Profile' in input||'profile' in input||'Routes' in input||'routes' in input))return 'autocad';
 if(input.design&&typeof input.design==='object')return detectFormat(input.design);
 fail('Unrecognized drawing format. Send AutoCAD DesignState, Revit GsisDesignTransfer, a FireCode project, or gsis.drawing.v1.');
}

function baseProject(o){
 return {
  name:text(o.name),address:text(o.address),owner:text(o.owner),jobNumber:text(o.jobNumber),
  jurisdiction:text(o.jurisdiction),revision:text(o.revision),occupancy:text(o.occupancy),
  code:text(o.code),jobType:text(o.jobType),
  elevators:o.elevators??null,sprinklered:typeof o.sprinklered==='boolean'?o.sprinklered:null,
  voiceEvac:typeof o.voiceEvac==='boolean'?o.voiceEvac:null
 };
}
function siteData(s={}){
 const out={};
 for(const k of ['backBoxes','connectors','supports','penetrations','labels','conduitFt','conduitConnectors','sleeves'])
  out[k]=num(pick(s||{},k,k[0].toUpperCase()+k.slice(1)),'site '+k);
 return out;
}
function fee(f){return {id:id(f.id,'fee id'),name:String(f.name||f.id),amount:num(f.amount,'fee '+f.id),kind:f.kind||'pass_through'};}
function material(m){return {id:id(m.id,'material id'),name:String(m.name||m.id),quantity:num(m.quantity,'material '+m.id),unit:String(m.unit||'EA'),model:text(m.model),manufacturer:text(m.manufacturer),furnishedBy:text(m.furnishedBy)};}
function slc(v){return {circuitId:String(pick(v,'CircuitId','circuitId','Id','id')),devices:num(pick(v,'Devices','devices'),'SLC devices'),capacity:num(pick(v,'Capacity','capacity'),'SLC capacity'),passes:typeof pick(v,'Passes','passes')==='boolean'?pick(v,'Passes','passes'):null};}
function rooms(v){return arr(v,'rooms').map((r,i)=>({id:String(pick(r,'Id','id')??i),name:text(pick(r,'Name','name')),floor:floor(pick(r,'Floor','floor')),ceilingFt:num(pick(r,'CeilingFt','ceilingFt','ceiling_height'),'ceiling height')}));}

function normalize(input,context={}){
 if(!input||typeof input!=='object')fail('Drawing is required.');
 let wrapper={};
 if(input.design&&typeof input.design==='object'&&input.schema!==DRAWING_SCHEMA){wrapper=input;input=input.design;}
 const format=detectFormat(input);
 const checks=[];
 const check=(code,message,severity='warning')=>checks.push({code,message,severity});
 let out;

 if(format==='canonical'){
  const d=clone(input),e=d.engineering||{};
  out={
   source:d.source||'canonical',drawingId:d.drawingId,project:baseProject(d.project||{}),isTest:d.isTest===true,
   devices:arr(d.devices,'devices').map(device),circuits:arr(d.circuits,'circuits').map(circuit),
   panels:arr(d.panels,'panels').map(p=>({id:String(p.id),model:text(p.model),manufacturer:text(p.manufacturer)})),
   floors:arr(d.floors,'floors').map(String),rooms:rooms(d.rooms),
   engineering:{batteries:arr(e.batteries,'batteries').map((b,i)=>battery(b,'battery-'+(i+1))),voltageDrops:arr(e.voltageDrops,'voltage drops').map(v=>voltage(v,v.circuitId)),slc:arr(e.slc,'SLC calculations').map(slc),calculatedAt:text(e.calculatedAt)},
   site:siteData(d.site),sheetCount:num(d.sheetCount,'sheet count'),
   checks:arr(d.checks,'internal checks').map(c=>({code:String(c.code||'CHECK'),message:String(c.message||''),severity:c.severity||'warning'})),
   fees:arr(d.fees,'fees').map(fee),additionalMaterials:arr(d.additionalMaterials,'additional materials').map(material)
  };
 }else if(format==='firecode'){
  const p=input.project&&Array.isArray(input.project.devices)?input.project:input;
  const eng=p.analysis_results?.engineering||{};
  const rawCircuits=arr(p.circuits,'circuits');
  const nac=new Map(arr(eng.nac?.circuits,'engineering NAC').map(c=>[String(c.id),c]));
  const circuits=rawCircuits.map(c=>{
   const n=circuit(c),e=nac.get(n.id);
   if(n.lengthFt!==null)n.lengthBasis=n.lengthBasis||'FireCode saved circuit length';
   else if(e?.routed?.totalFt!=null){
    n.lengthFt=num(e.routed.totalFt,'routed length of '+n.id);
    n.lengthBasis='FireCode engineering routed total';
    check('LENGTH_FROM_ENGINEERING','Circuit '+n.id+': saved circuit length is missing; using the stored engineering routed length of '+n.lengthFt+' ft.');
   }
   if(n.lengthFt!==null&&e?.routed?.totalFt!=null&&Math.abs(n.lengthFt-e.routed.totalFt)>1)
    check('LENGTH_CONFLICT','Circuit '+n.id+': saved circuit length '+n.lengthFt+' ft differs from stored engineering length '+e.routed.totalFt+' ft. The saved circuit length was used; verify before ordering.');
   return n;
  });
  const wires=arr(p.wires,'wires'),wireIds=new Set();let duplicates=0;
  for(const w of wires){const k=stable(w);if(wireIds.has(k))duplicates++;else wireIds.add(k);}
  if(duplicates)check('DUPLICATE_WIRE_RECORDS',duplicates+' duplicate wire records are present. Cable quantities use circuit lengths, not a sum of the wire records.');
  const known=new Set(circuits.map(c=>c.id));
  for(const w of wires)if(w.circuit&&!known.has(String(w.circuit))){
   check('ORPHAN_WIRE','Wire records refer to circuit '+w.circuit+', which is not in the circuit list.');known.add(String(w.circuit));
  }
  const batteries=[];
  if(eng.battery?.facp)batteries.push(battery(eng.battery.facp,'FACP'));
  for(const b of arr(eng.battery?.boosters,'booster batteries'))batteries.push(battery(b,'booster'));
  for(const b of arr(eng.battery?.amplifiers,'amplifier batteries'))batteries.push(battery(b,'amplifier'));
  const drops=[];
  for(const c of circuits){
   const e=nac.get(c.id),raw=rawCircuits.find(x=>String(x.id)===c.id);
   if(e?.voltageDrop){
    const v=voltage({...e.voltageDrop,circuitId:c.id},c.id);drops.push(v);
    if(raw?.eol_v!=null&&v.endVolts!==null&&Math.abs(raw.eol_v-v.endVolts)>0.05)
     check('VOLTAGE_CONFLICT','Circuit '+c.id+': saved circuit end voltage '+raw.eol_v+' V differs from stored engineering result '+v.endVolts+' V.');
   }else if(raw?.eol_v!=null)drops.push(voltage({circuitId:c.id,endVolts:raw.eol_v,loadAmps:raw.load_a??null},c.id));
  }
  for(const [cid,e] of nac)if(!circuits.some(c=>c.id===cid)&&e.voltageDrop){
   drops.push(voltage({...e.voltageDrop,circuitId:cid},cid));
   check('ORPHAN_CALCULATION','Stored voltage-drop result refers to circuit '+cid+', which is not in the circuit list.');
  }
  for(const e of [...arr(p.export_acks,'export acknowledgements'),...arr(p.export_overrides,'export overrides')])
   for(const b of arr(e.blockers,'export blockers'))check(String(b.code||'DESIGN_CHECK'),String(b.message||''));
  const sp=p.sprinkler_status;
  out={
   source:'firecode',drawingId:p.id!=null?String(p.id):null,
   project:baseProject({name:p.name,address:p.address,owner:p.owner_name,jobNumber:p.job_number,jurisdiction:p.ahj_contact,
    revision:p.revision,occupancy:p.occupancy_group,code:p.adopted_code_edition,jobType:p.job_type,elevators:p.elevator_count??null,
    sprinklered:typeof sp==='string'?(/^(none|no)\b/i.test(sp)?false:/full|partial|yes|nfpa/i.test(sp)?true:null):null,
    voiceEvac:p.analysis_results?.voiceEvacRequired}),
   isTest:p.is_test_project===true||p.is_sample===true||p.is_test===true||p.is_demo===true,
   devices:p.devices.map(device),circuits,
   panels:arr(p.fa_panels,'panels').map(x=>({id:id(x.id,'panel id'),model:text(x.model),manufacturer:text(x.manufacturer)})),
   floors:[],rooms:rooms(p.rooms),
   engineering:{batteries,voltageDrops:drops,slc:[],calculatedAt:text(eng.ranAt)},
   site:siteData(p.site_materials||p.site),
   sheetCount:num(p.fire_alarm_sheet_count,'fire alarm sheet count'),
   checks,fees:arr(p.fees,'fees').map(fee),additionalMaterials:arr(p.additional_materials,'additional materials').map(material)
  };
 }else if(format==='autocad'){
  const s=input,p=pick(s,'Project','project')||{};
  const calc=pick(wrapper,'calculations','Calculations')??pick(s,'Calculations','calculations');
  const takeoff=pick(wrapper,'takeoff','Takeoff')??pick(s,'Takeoff','takeoff');
  const routed=arr(pick(wrapper,'routedCircuits','RoutedCircuits')??pick(s,'RoutedCircuits','routedCircuits')??pick(calc,'Circuits','circuits'),'routed circuits');
  const rows=new Map(arr(pick(takeoff,'Cable','cable'),'cable takeoff').map(r=>[String(pick(r,'CircuitId','circuitId')),r]));
  const routes=arr(pick(s,'Routes','routes'),'routes'),stored=arr(pick(s,'Circuits','circuits'),'circuits');
  const cidOf=c=>String(pick(c,'Id','id'));
  const ids=[...new Set([...stored.map(cidOf),...routed.map(cidOf),...routes.map(r=>String(pick(r,'CircuitId','circuitId'))),...rows.keys()])];
  const circuits=ids.map(cid=>{
   const st=stored.find(c=>cidOf(c)===cid),rt=routed.find(c=>cidOf(c)===cid);
   const rs=routes.filter(r=>String(pick(r,'CircuitId','circuitId'))===cid);
   const n=circuit(st||{id:cid});
   if(rt){
    n.kind=kindOf(pick(rt,'Kind','kind'),cid);
    n.deviceIds=[...new Set(arr(pick(rt,'Order','order'),'routed devices').map(String))].sort(cmp);
    n.source=text(pick(rt,'SourceId','sourceId'))??n.source;
    n.floor=floor(pick(rt,'Floor','floor'))??n.floor;
    if(pick(rt,'Eol','eol')!=null){n.eolCount=1;n.eolValue=text(pick(rt,'EolValue','eolValue'));}
   }
   if(!n.cableType&&rs.length){
    const types=[...new Set(rs.map(cable).filter(Boolean))];
    if(types.length===1)n.cableType=types[0];
    else if(types.length>1)check('MIXED_CABLE','Circuit '+cid+' has several cable types in its stored routes.');
   }
   const row=rows.get(cid);
   if(row){
    n.lengthFt=num(pick(row,'HorizontalFt','horizontalFt'),'horizontal length');
    n.dropFt=num(pick(row,'DropFt','dropFt'),'drop length');
    n.slackFt=num(pick(row,'SlackFt','slackFt'),'slack length');
    n.totalFt=num(pick(row,'TotalFt','totalFt'),'total length');
    n.cableType=text(pick(row,'Cable','cable'))??n.cableType;
    n.lengthBasis='AutoCAD Takeoff: routed length, device drops and slack';
   }else if(rt){
    n.lengthFt=num(pick(rt,'LengthFt','lengthFt'),'routed length');n.lengthBasis='AutoCAD routed circuit';
   }else if(rs.length){
    const ls=rs.map(r=>num(pick(r,'LengthFt','lengthFt'),'route length'));
    n.lengthFt=ls.some(x=>x===null)?null:round(ls.reduce((a,b)=>a+b,0));
    n.lengthBasis=[...new Set(rs.map(r=>text(pick(r,'LengthBasis','lengthBasis'))).filter(Boolean))].join('; ')||'AutoCAD stored routes';
   }
   return n;
  });
  const b=pick(calc,'Battery','battery'),opt=pick(calc,'BatteryOptions','batteryOptions')||{};
  const batteries=b?[battery({
   id:'FACP',requiredAh:pick(b,'RequiredAh','requiredAh'),selectedAh:pick(b,'GsisSizeAh','gsisSizeAh'),
   standbyMa:pick(calc,'StandbyMa','standbyMa'),alarmMa:pick(calc,'AlarmMa','alarmMa'),
   standbyHours:pick(opt,'StandbyHours','standbyHours'),alarmMinutes:pick(opt,'AlarmMinutes','alarmMinutes'),
   safetyFactor:pick(opt,'SafetyFactor','safetyFactor'),complete:pick(b,'Complete','complete'),warnings:pick(b,'Warnings','warnings')||[]
  },'FACP')]:[];
  if(pick(calc,'UsesLibraryDefaults','usesLibraryDefaults'))check('LIBRARY_DEFAULTS','Electrical calculations use representative device-library values; confirm against manufacturer data sheets.');
  const prof=pick(s,'Profile','profile');
  out={
   source:'autocad',drawingId:text(pick(s,'DrawingId','drawingId')),
   project:baseProject({name:pick(p,'Name','name'),address:pick(p,'Address','address'),owner:pick(p,'Owner','owner'),
    jurisdiction:pick(p,'Jurisdiction','jurisdiction'),revision:pick(p,'Revision','revision'),
    occupancy:pick(p,'Occupancies','occupancies')||pick(prof,'Occupancy','occupancy'),code:pick(p,'AdoptedCode','adoptedCode'),
    elevators:pick(prof,'ElevatorCount','elevatorCount')??null,sprinklered:pick(prof,'Sprinklered','sprinklered'),voiceEvac:pick(prof,'VoiceEvac','voiceEvac')}),
   isTest:false,devices:arr(pick(s,'Devices','devices'),'devices').map(device),circuits,panels:[],
   floors:arr(pick(s,'Floors','floors'),'floors').map(f=>String(pick(f,'Number','number'))),
   rooms:rooms(pick(wrapper,'rooms','Rooms')??pick(s,'Rooms','rooms')),
   engineering:{batteries,voltageDrops:arr(pick(calc,'Nacs','nacs'),'NAC calculations').map(v=>voltage(v,pick(v,'Id','id'))),slc:arr(pick(calc,'Slcs','slcs'),'SLC calculations').map(slc),calculatedAt:null},
   site:siteData(pick(wrapper,'site','Site')??pick(s,'Site','site')),
   sheetCount:num(pick(wrapper,'sheetCount','SheetCount')??pick(s,'SheetCount','sheetCount'),'sheet count'),
   checks,fees:[],additionalMaterials:[]
  };
 }else if(format==='revit'){
  const s=input,p=pick(s,'Project','project')||{};
  const version=String(pick(s,'SchemaVersion','schemaVersion')??'1.0');
  if(!/^1(\.|$)/.test(version))fail('Unsupported Revit design transfer version '+version+'.');
  const eng=pick(s,'Engineering','engineering')||pick(wrapper,'engineering','Engineering')||{};
  const devs=arr(pick(s,'Devices','devices'),'devices').map(device);
  const circuits=arr(pick(s,'Circuits','circuits'),'circuits').map(circuit);
  const missing=[...new Set(devs.map(d=>d.circuit).filter(c=>c&&c.toUpperCase()!=='PANEL'&&!circuits.some(x=>x.id===c)))].sort(cmp);
  for(const cid of missing){
   circuits.push(circuit({id:cid,deviceIds:devs.filter(d=>d.circuit===cid).map(d=>d.id)}));
   check('CIRCUIT_FROM_DEVICES','Circuit '+cid+' was listed on devices but not in the Revit circuit export; its cable length is unknown.');
  }
  out={
   source:'revit',drawingId:text(pick(s,'DrawingId','drawingId')),
   project:baseProject({name:pick(p,'ProjectName','projectName'),address:pick(p,'Address','address'),owner:pick(p,'Owner','owner'),
    jobNumber:pick(p,'JobNumber','jobNumber'),jurisdiction:pick(p,'Jurisdiction','jurisdiction'),revision:pick(p,'Revision','revision'),
    occupancy:pick(p,'Occupancy','occupancy'),elevators:pick(p,'Elevators','elevators')??null,
    sprinklered:pick(p,'Sprinklered','sprinklered'),voiceEvac:pick(p,'VoiceEvac','voiceEvac')}),
   isTest:false,devices:devs,circuits,panels:[],
   floors:arr(pick(s,'Floors','floors'),'floors').map(f=>String(pick(f,'Floor','floor'))),
   rooms:rooms(pick(s,'Rooms','rooms')),
   engineering:{batteries:arr(pick(eng,'Batteries','batteries'),'batteries').map((b,i)=>battery(b,'battery-'+(i+1))),
    voltageDrops:arr(pick(eng,'VoltageDrops','voltageDrops'),'voltage drops').map(v=>voltage(v,pick(v,'Id','id'))),
    slc:arr(pick(eng,'Slc','slc'),'SLC calculations').map(slc),calculatedAt:null},
   site:siteData(pick(s,'Site','site')),sheetCount:num(pick(s,'SheetCount','sheetCount'),'sheet count'),
   checks,fees:[],additionalMaterials:[]
  };
 }
 for(const w of arr(wrapper.exportWarnings,'export warnings'))out.checks.push({code:'EXPORT_WARNING',message:String(w),severity:'warning'});
 return finish({schema:DRAWING_SCHEMA,...out},context);
}

function finish(d,context){
 if(context.drawingId!=null)d.drawingId=id(context.drawingId,'drawing id');
 d.drawingId=id(d.drawingId,'drawing id (pass a stable drawingId)');
 if(context.isTest===true)d.isTest=true;
 if(context.sheetCount!==undefined)d.sheetCount=num(context.sheetCount,'sheet count');
 if(context.site)d.site={...d.site,...Object.fromEntries(Object.entries(siteData(context.site)).filter(([,v])=>v!==null))};
 if(context.fees)d.fees=arr(context.fees,'fees').map(fee);
 for(const p of d.panels){
  const existing=d.devices.find(x=>x.id===p.id);
  if(existing){
   if(!existing.model&&p.model)existing.model=p.model;
   if(!existing.manufacturer&&p.manufacturer)existing.manufacturer=p.manufacturer;
   if(existing.model&&p.model&&existing.model!==p.model)d.checks.push({code:'PANEL_MODEL_CONFLICT',message:'Panel '+p.id+': device model '+existing.model+' differs from panel schedule model '+p.model+'.',severity:'warning'});
  }else{
   d.checks.push({code:'PANEL_NOT_PLACED',message:'Panel '+p.id+' is in the panel schedule but is not a placed device. It is included in the panel takeoff.',severity:'warning'});
   d.devices.push(device({id:p.id,type:'facp',model:p.model,manufacturer:p.manufacturer}));
  }
 }
 const seen=new Set();
 for(const x of d.devices){if(seen.has(x.id))fail('Duplicate device id '+x.id+' in drawing '+d.drawingId+'.');seen.add(x.id);}
 const cs=new Set();
 for(const c of d.circuits){if(cs.has(c.id))fail('Duplicate circuit id '+c.id+' in drawing '+d.drawingId+'.');cs.add(c.id);}
 d.devices.sort((a,b)=>cmp(a.id,b.id));
 d.circuits.sort((a,b)=>cmp(a.id,b.id));
 d.rooms.sort((a,b)=>cmp(a.id,b.id));
 d.panels.sort((a,b)=>cmp(a.id,b.id));
 d.floors=[...new Set([...d.floors,...d.devices.map(x=>x.floor).filter(x=>x!==null)])].sort(cmp);
 d.checks=[...new Map(d.checks.map(c=>[stable(c),c])).values()].sort((a,b)=>cmp(a.code,b.code)||cmp(a.message,b.message));
 return d;
}

return {DRAWING_SCHEMA,detectFormat,normalize};
},
"src/generate.js":function(__require){
const {DATA} = __require("src/data.js");
const {normalize} = __require("src/adapters.js");
const {fail,text,num,cmp,round,money,group,sorted,sumKnown,stable,fingerprint,norm} = __require("src/util.js");
const EXPORT_SCHEMA='gsis.project-export.v1';
const PANELS=new Set(['facp','nac_booster','power_supply','nac_panel','amplifier','voice_evac','door_controller','nvr']);
const MODULES=new Set(['monitor_module','control_module','relay_module','isolator_module','isolator','popit']);
const DETECTORS=new Set(['smoke_detector','heat_detector','smoke_alarm']);
const NOTIFICATION=new Set(['horn_strobe','strobe','horn','speaker','speaker_strobe','low_freq_sounder','bell']);
const SPRINKLER=new Set(['waterflow_switch','valve_tamper','tamper_switch','piv','sprinkler_switch']);
const LABOR={
 smoke_detector:'detector',heat_detector:'detector',smoke_alarm:'detector',duct_detector:'duct',pull_station:'pull',
 horn_strobe:'notification',strobe:'notification',horn:'notification',speaker:'notification',speaker_strobe:'notification',low_freq_sounder:'notification',
 monitor_module:'module',control_module:'module',relay_module:'module',popit:'module',isolator_module:'isolator',isolator:'isolator',
 door_holder:'door_holder',beam_detector:'beam',facp:'facp',nac_booster:'booster',power_supply:'booster',nac_panel:'booster',
 annunciator:'annunciator',communicator:'communicator',amplifier:'amplifier',voice_evac:'amplifier',
 camera_dome:'camera_dome',camera_wall:'camera_wall',camera_pole:'camera_pole',camera_ptz:'camera_ptz',nvr:'nvr',
 controlled_door:'controlled_door',door_controller:'door_controller',lock_power:'lock_power',data_drop:'data_drop',access_point:'access_point'
};
const label=t=>String(t).replaceAll('_',' ');
const category=t=>PANELS.has(t)?'panel':MODULES.has(t)?'module':SPRINKLER.has(t)?'interface':'device';
const installing=d=>d.status==='new'||d.status==='unspecified'||d.status.startsWith('unrecognized:');
const byOthers=d=>!!d.furnishedBy&&!['gsis','contractor','self'].includes(norm(d.furnishedBy));
const enc=encodeURIComponent;

function validateOptions(o={}){
 if(!o||typeof o!=='object'||Array.isArray(o))fail('Options must be an object.');
 const allowed=new Set(['conditions','crewSize','hoursPerDay','startDate','materialMarkup','contingencyPercent','initialLaborHours','prices','useCableAllowance','sheetCount','fireWatch','laborProfile','fees']);
 for(const k of Object.keys(o))if(!allowed.has(k))fail('Unknown option: '+k);
 for(const c of o.conditions||[])if(!['occupied','hard_ceilings','heights','after_hours'].includes(c))fail('Unknown labor condition: '+c);
 if(o.crewSize!=null&&(!Number.isInteger(o.crewSize)||o.crewSize<1))fail('crewSize must be a positive integer.');
 if(o.hoursPerDay!=null&&(typeof o.hoursPerDay!=='number'||o.hoursPerDay<=0||o.hoursPerDay>24))fail('hoursPerDay must be between 0 and 24.');
 if(o.startDate!=null){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(o.startDate)||Number.isNaN(Date.parse(o.startDate+'T00:00:00Z'))||new Date(o.startDate+'T00:00:00Z').toISOString().slice(0,10)!==o.startDate)fail('startDate must be YYYY-MM-DD.');
 }
 for(const k of ['materialMarkup','contingencyPercent','initialLaborHours','sheetCount'])num(o[k],k);
 if(o.laborProfile!=null&&!['gsis','rate_card'].includes(o.laborProfile))fail('Unknown labor profile.');
 if(o.prices!=null){
  if(typeof o.prices!=='object'||Array.isArray(o.prices))fail('prices must be an object keyed by material key.');
  for(const [k,p] of Object.entries(o.prices)){
   if(!p||typeof p!=='object'||num(p.unitCost,'price '+k)===null||!text(p.source))fail('Price '+k+' needs unitCost and source.');
  }
 }
 if(o.fees!=null){
  if(!Array.isArray(o.fees))fail('fees must be an array.');
  for(const f of o.fees){if(!f||!text(f.id)||!text(f.name))fail('Each fee needs id and name.');num(f.amount,'fee '+f.id);}
 }
 return o;
}

function laborUnit(type,d,o){
 let key=LABOR[type];
 if(NOTIFICATION.has(type)&&d?.exterior)key='exterior_notification';
 const rateKey=type==='smoke_detector'||type==='smoke_alarm'?'smoke':type==='heat_detector'?'heat':
  ['speaker','speaker_strobe'].includes(type)?'speaker':type==='monitor_module'||type==='popit'?'monitor':
  ['control_module','relay_module'].includes(type)?'control':key;
 const rate=DATA.rateLabor[rateKey];
 if(rate&&!(NOTIFICATION.has(type)&&d?.exterior)&&(rate.confirmed||o.laborProfile==='rate_card'))
  return {value:rate.value,tag:rate.confirmed?'[KEMAR]':'[RATE CARD PROPOSED]',source:rate.source};
 return key&&DATA.units[key]?DATA.units[key]:null;
}

function generate(input,context={}){
 const drawings=Array.isArray(input)?input.map(x=>normalize(x)):[normalize(input,context)];
 return generateDrawings(drawings,context.options||{});
}

function generateDrawings(inputDrawings,options={}){
 validateOptions(options);
 const drawings=[...inputDrawings].sort((a,b)=>cmp(a.drawingId,b.drawingId));
 if(!drawings.length)fail('At least one drawing is required.');
 const checks=[];
 const check=(code,message,severity='warning')=>checks.push({code,message,severity});
 const multi=drawings.length>1;
 const q=(drawing,v)=>multi?drawing+'::'+v:v;
 const devices=[],circuits=[],batteries=[],voltageDrops=[],slc=[];
 for(const d of drawings){
  for(const c of d.checks)check(c.code,(multi?'['+d.drawingId+'] ':'')+c.message,c.severity);
  for(const x of d.devices)devices.push({...x,drawingId:d.drawingId,key:q(d.drawingId,x.id)});
  for(const c of d.circuits)circuits.push({...c,drawingId:d.drawingId,key:q(d.drawingId,c.id)});
  for(const b of d.engineering.batteries)batteries.push({...b,drawingId:d.drawingId});
  for(const v of d.engineering.voltageDrops)voltageDrops.push({...v,drawingId:d.drawingId});
  for(const s of d.engineering.slc)slc.push({...s,drawingId:d.drawingId});
 }
 if(multi){
  const seen=new Map();
  for(const d of devices){
   if(seen.has(d.id))check('CROSS_DRAWING_DEVICE','Device id '+d.id+' appears in drawings '+seen.get(d.id)+' and '+d.drawingId+'. Both are counted; confirm they are separate devices.');
   else seen.set(d.id,d.drawingId);
  }
 }

 const project={...drawings[0].project};
 for(const d of drawings.slice(1))for(const [k,v] of Object.entries(d.project)){
  if(project[k]==null&&v!=null)project[k]=v;
  else if(v!=null&&project[k]!=null&&v!==project[k]&&['name','address','jobNumber'].includes(k))
   check('PROJECT_INFO_CONFLICT','Drawings disagree on project '+k+': '+project[k]+' / '+v+'.');
 }
 const floors=[...new Set(drawings.flatMap(d=>d.floors))].sort((a,b)=>{
  const x=Number(a),y=Number(b);return Number.isFinite(x)&&Number.isFinite(y)&&x!==y?x-y:cmp(a,b);
 });
 const divisions=[...new Set(devices.map(d=>d.discipline==='fire_alarm'?'FA':'LV'))].sort(cmp);
 if(!divisions.length)check('EMPTY_DRAWING','The drawing contains no devices.');

 // Equipment takeoff
 const equipment=[];
 for(const [k,items] of group(devices,d=>stable([d.discipline,category(d.type),d.type,d.manufacturer,d.model,d.modelStatus,d.status,d.furnishedBy,d.candela]))){
  const d=items[0],lib=DATA.library.find(l=>l.type===d.type);
  equipment.push({
   key:'equipment:'+fingerprint(k),category:category(d.type),type:d.type,discipline:d.discipline,
   manufacturer:d.manufacturer,model:d.model,modelStatus:d.model?(d.modelStatus||'specified'):'MISSING',
   suggestedModel:!d.model&&lib?{manufacturer:lib.manufacturer,model:lib.model,status:'library suggestion only; verify'}:null,
   candela:d.candela,status:d.status,furnishedBy:d.furnishedBy,
   quantity:round(items.reduce((s,x)=>s+x.quantity,0)),unit:'EA',
   deviceIds:items.map(x=>x.key).sort(cmp)
  });
 }
 equipment.sort((a,b)=>cmp(a.category,b.category)||cmp(a.type,b.type)||cmp(a.model,b.model)||cmp(a.key,b.key));
 const unknownModels=devices.filter(d=>installing(d)&&!d.model&&!byOthers(d));
 if(unknownModels.length)check('MODEL_MISSING',unknownModels.length+' device record(s) have no specified model.');
 const unspecified=devices.filter(d=>d.status==='unspecified');
 if(unspecified.length)check('STATUS_UNSPECIFIED',unspecified.length+' device record(s) have no installation status; they are counted as new installations.');
 for(const d of devices)if(d.status.startsWith('unrecognized:')||d.status==='relocate')
  check('STATUS_REVIEW','Device '+d.key+' has installation status '+d.status.replace('unrecognized:','')+'; review its labor and materials.');
 const assumed=devices.filter(d=>d.locationAssumed);
 if(assumed.length)check('LOCATION_ASSUMED',assumed.length+' device location(s) are marked as assumed.');

 // Circuits and cable
 const cable=[];
 for(const d of drawings){
  const ids=new Set(d.devices.map(x=>x.id));
  const assigned=new Set();
  for(const c of d.circuits){
   const members=new Set(c.deviceIds);
   for(const x of d.devices)if(x.circuit===c.id)members.add(x.id);
   const missing=[...members].filter(x=>!ids.has(x)).sort(cmp);
   if(missing.length)check('CIRCUIT_DEVICE_MISSING','Circuit '+q(d.drawingId,c.id)+' refers to '+missing.length+' device(s) not present in the drawing.');
   for(const x of members)assigned.add(x);
   let total=c.totalFt;
   if(total===null&&c.lengthFt!==null)total=round(c.lengthFt+(c.dropFt||0)+(c.slackFt||0));
   let basis=c.lengthBasis,allowance=false;
   if(total===null&&options.useCableAllowance){
    const n=[...members].filter(x=>ids.has(x)).length;
    if(n>0){total=n*DATA.units.wire_allowance.value;basis='[LABOR DEFAULT - allowance] '+DATA.units.wire_allowance.value+' ft per device';allowance=true;}
   }
   if(total===null)check('CABLE_LENGTH_MISSING','Circuit '+q(d.drawingId,c.id)+' has no cable length.');
   if(!c.cableType)check('CABLE_TYPE_MISSING','Circuit '+q(d.drawingId,c.id)+' has no cable type.');
   if(allowance)check('CABLE_ALLOWANCE','Circuit '+q(d.drawingId,c.id)+' uses the default cable allowance, not a measured length.');
   cable.push({
    key:q(d.drawingId,c.id),drawingId:d.drawingId,circuitId:c.id,name:c.name,kind:c.kind,class:c.class,
    source:c.source,floor:c.floor,routing:c.routing,cableType:c.cableType,
    deviceCount:[...members].filter(x=>ids.has(x)).length,missingDeviceCount:missing.length,
    lengthFt:c.lengthFt,dropFt:c.dropFt,slackFt:c.slackFt,totalFt:total,lengthBasis:basis,allowance,
    eolCount:c.eolCount,eolDeviceId:c.eolDeviceId,eolValue:c.eolValue,note:c.note
   });
  }
  const cids=new Set(d.circuits.map(c=>c.id));
  const unassigned=d.devices.filter(x=>x.status!=='remove'&&!PANELS.has(x.type)&&!assigned.has(x.id)&&!(x.circuit&&cids.has(x.circuit))&&norm(x.circuit)!=='panel');
  if(unassigned.length)check('DEVICE_UNASSIGNED',(multi?'['+d.drawingId+'] ':'')+unassigned.length+' device(s) are not assigned to a circuit: '+unassigned.slice(0,12).map(x=>x.label||x.id).join(', ')+(unassigned.length>12?', ...':''));
 }
 const cableTotals=[];
 for(const [k,items] of group(cable,c=>c.cableType??'')){
  const s=sumKnown(items.map(c=>c.totalFt));
  cableTotals.push({key:'cable:'+fingerprint(k),cableType:k||null,knownFt:s.known,totalFt:s.total,missingCircuits:s.missing,circuits:items.map(c=>c.key).sort(cmp)});
 }
 cableTotals.sort((a,b)=>cmp(a.cableType,b.cableType));

 // Implied materials
 const implied=[];
 function addImplied(key,name,quantity,unit,basis,status='derived',extra={}){
  implied.push({key:'implied:'+key,name,quantity:quantity==null?null:round(quantity),unit,basis,status:quantity==null?'MISSING':status,...extra});
 }
 const newDevices=devices.filter(installing);
 const count=a=>a.reduce((s,d)=>s+d.quantity,0);
 const detectors=newDevices.filter(d=>['smoke_detector','heat_detector'].includes(d.type));
 if(detectors.length){
  const sounders=detectors.filter(d=>d.sounderBase);
  if(sounders.length)addImplied('sounder_bases','Detector sounder bases',count(sounders),'EA','One per new detector marked with a sounder base.');
  if(detectors.length>sounders.length)addImplied('detector_bases','Detector bases',count(detectors.filter(d=>!d.sounderBase)),'EA','One per new smoke or heat detector; confirm whether the detector is supplied with its base.');
 }
 const monitored=newDevices.filter(d=>!MODULES.has(d.type)&&d.monitorModule);
 for(const [model,items] of [...group(monitored,d=>d.monitorModule)].sort((a,b)=>cmp(a[0],b[0])))
  addImplied('monitor:'+enc(model),'Monitor module '+model,count(items),'EA','One monitor module for each device whose drawing record specifies '+model+'.','derived',{model,category:'module'});
 const unmonitored=newDevices.filter(d=>SPRINKLER.has(d.type)&&!d.monitorModule);
 if(unmonitored.length)addImplied('monitor:unspecified','Monitor modules for sprinkler switches',null,'EA',count(unmonitored)+' sprinkler switch(es) do not specify a monitor module; confirm the required modules.');

 const field=newDevices.filter(d=>!PANELS.has(d.type));
 const site=(k)=>{
  const vals=drawings.map(d=>d.site[k]);
  return vals.every(v=>v!==null&&v!==undefined)?round(vals.reduce((a,b)=>a+b,0)):null;
 };
 const explicitBoxes=site('backBoxes');
 if(explicitBoxes!==null)addImplied('back_boxes','Back boxes',explicitBoxes,'EA','Quantity recorded for the drawing.','recorded');
 else{
  const yes=field.filter(d=>d.requiresBackBox===true),unknown=field.filter(d=>d.requiresBackBox===null);
  if(unknown.length)addImplied('back_boxes','Back boxes',null,'EA','Back-box requirements are not recorded for '+count(unknown)+' field device(s).','MISSING',{knownQuantity:count(yes),maximumCandidateQuantity:count(yes)+count(unknown)});
  else if(field.length)addImplied('back_boxes','Back boxes',count(yes),'EA','Devices recorded as requiring a back box.','recorded');
 }
 for(const [k,name,unit,basis] of [
  ['connectors','Wire connectors','EA','Connector quantity is not recorded in the drawing.'],
  ['supports','Cable supports','EA','Support quantity is not recorded in the drawing.'],
  ['penetrations','Firestop at rated penetrations','EA','Rated penetration count is not recorded in the drawing.'],
  ['sleeves','Sleeves','EA','Sleeve quantity is not recorded in the drawing.']
 ]){
  const v=site(k);
  addImplied(k,name,v,unit,v===null?basis:'Quantity recorded for the drawing.',v===null?'MISSING':'recorded');
 }
 const conduit=site('conduitFt');
 if(conduit!==null)addImplied('conduit','Conduit',conduit,'FT','Quantity recorded for the drawing.','recorded');
 else addImplied('conduit','Conduit',null,'FT','Conduit is included only where shown or required; no conduit quantity is recorded.');
 if(conduit!==null&&conduit>0){
  const cc=site('conduitConnectors');
  addImplied('conduit_connectors','Conduit connectors',cc,'EA',cc===null?'Conduit connector quantity is not recorded.':'Quantity recorded for the drawing.',cc===null?'MISSING':'recorded');
 }
 const labels=site('labels');
 if(labels!==null)addImplied('labels','Device and cable labels',labels,'EA','Quantity recorded for the drawing.','recorded');
 else addImplied('labels','Device and cable labels',count(newDevices)+2*cable.length,'EA','Planning rule: one label per new device and one at each of the two ends of every circuit.');

 let eol=0;const eolUnknown=[];
 for(const c of cable){
  if(c.eolCount!==null){eol+=c.eolCount;continue;}
  if(c.eolDeviceId){eol+=1;continue;}
  if(c.class==='A')continue;
  if(['NAC','SPEAKER','IDC'].includes(c.kind)){eolUnknown.push(c.key);continue;}
  if(c.kind!=='SLC'&&c.kind!=='RISER')eolUnknown.push(c.key);
 }
 if(cable.length){
  addImplied('eol','End-of-line resistors',eolUnknown.length?null:eol,'EA',
   eolUnknown.length?'EOL requirement is not recorded for circuit(s): '+eolUnknown.join(', ')+'.':'One EOL for each circuit that records an EOL device or EOL count.',
   'derived',{knownQuantity:eol,circuits:cable.filter(c=>(c.eolCount||0)>0||c.eolDeviceId).map(c=>({circuitId:c.key,deviceId:c.eolDeviceId,value:c.eolValue}))});
  const noValue=cable.filter(c=>((c.eolCount||0)>0||c.eolDeviceId)&&!c.eolValue);
  if(noValue.length)check('EOL_VALUE_MISSING','EOL resistor value is not recorded for '+noValue.map(c=>c.key).join(', ')+'.');
 }
 for(const [desc,items] of [...group(batteries,b=>b.description|| (b.selectedAh!=null?b.selectedAh+' Ah battery':'unknown'))].sort((a,b)=>cmp(a[0],b[0]))){
  const s=sumKnown(items.map(b=>b.count));
  addImplied('battery:'+fingerprint(desc),'Batteries'+(desc==='unknown'?'':' — '+desc),s.total,'EA',
   'From stored battery calculations for '+items.map(b=>q(b.drawingId,b.id)).join(', ')+'.',items.every(b=>b.complete===true)?'derived':'incomplete');
 }
 for(const d of drawings)for(const m of d.additionalMaterials)
  addImplied('additional:'+enc(q(d.drawingId,m.id)),m.name,m.quantity,m.unit,'Additional material recorded for the drawing.','recorded',{model:m.model,manufacturer:m.manufacturer,furnishedBy:m.furnishedBy});

 // Engineering checks
 const fa=devices.some(d=>d.discipline==='fire_alarm');
 if(fa&&!batteries.length)check('BATTERY_MISSING','No battery calculation was supplied.');
 for(const b of batteries){
  if(b.complete!==true)check('BATTERY_INCOMPLETE','Battery calculation for '+q(b.drawingId,b.id)+' is incomplete or unverified.');
  if(b.requiredAh===null||b.selectedAh===null)check('BATTERY_VALUE_MISSING','Battery calculation for '+q(b.drawingId,b.id)+' is missing a required or selected capacity.');
 }
 for(const c of cable.filter(c=>c.kind==='NAC')){
  if(!voltageDrops.some(v=>v.drawingId===c.drawingId&&v.circuitId===c.circuitId))check('VOLTAGE_DROP_MISSING','Circuit '+c.key+' has no voltage-drop result.');
 }
 for(const v of voltageDrops){
  if(v.passes===false||(v.endVolts!==null&&v.minVolts!==null&&v.endVolts<v.minVolts))check('VOLTAGE_DROP_FAILED','Circuit '+q(v.drawingId,v.circuitId)+' failed its voltage-drop check.','error');
  else if(v.verified===false)check('VOLTAGE_DROP_UNVERIFIED','Voltage-drop result for '+q(v.drawingId,v.circuitId)+' is not verified.');
 }
 for(const s of slc)if(s.passes===false)check('SLC_CAPACITY','SLC '+q(s.drawingId,s.circuitId)+' exceeds its capacity.','error');
 for(const d of drawings){
  const panels=d.devices.filter(x=>['facp','nac_booster','power_supply','nac_panel'].includes(x.type)&&installing(x));
  for(const p of panels){
   const found=d.engineering.batteries.some(b=>b.id===p.id||(p.type==='facp'&&b.id==='FACP'));
   if(!found&&d.engineering.batteries.length)check('PANEL_BATTERY_MISSING','No battery calculation was supplied for '+q(d.drawingId,p.id)+'.');
  }
 }

 // Workflow and labor
 const milestones=[
  ['preconstruction','Review and estimate'],
  ['funding','Contract and mobilization funding'],
  ['submittal','Submittal'],
  ['approval','AHJ approval and permit'],
  ['procurement','Procurement and mobilization'],
  ['rough_in','Rough-in'],
  ['trim','Trim and device installation'],
  ['programming','Programming'],
  ['pretest','Pre-test'],
  ['inspection','AHJ inspection'],
  ['closeout','Closeout']
 ].map(([id,name],i)=>({id,name,order:i+1}));
 const tasks=[];
 const multiplier=[...new Set(options.conditions||[])].sort(cmp).reduce((m,c)=>m*DATA.units[c].value,1);
 function task(id,milestone,name,role,dependsOn,parts=[],extra={}){
  const labor=parts.map(p=>{
   const u=p.unit;
   const qty=p.quantity;
   const factor=p.adjust?multiplier:1;
   const hours=u&&qty!==null&&qty!==undefined?round(qty*u.value*factor):null;
   return {description:p.description,quantity:qty??null,unitHours:u?u.value:null,conditionMultiplier:factor,hours,
    tag:u?u.tag:'MISSING',source:u?u.source:null,division:p.division|| (divisions.length===1?divisions[0]:'FA')};
  });
  const s=sumKnown(labor.map(l=>l.hours));
  const t={id,milestone,name,role,division:extra.division|| (labor[0]?.division)|| (divisions.length===1?divisions[0]:divisions.length?'FA':'FA'),
   dependsOn:[...new Set(dependsOn.filter(Boolean))],labor,
   laborHours:labor.length?s.total:null,knownLaborHours:s.known,
   durationBasis:labor.length?(s.missing?'incomplete labor':'quantity x labor unit'):'duration not specified in GSIS data',
   durationDays:null,startDay:null,finishDay:null,startDate:null,finishDate:null,...extra};
  tasks.push(t);return t;
 }
 const part=(description,quantity,key,adjust=false,division)=> {
  const unit=typeof key==='object'?key:DATA.units[key]||null;
  return {description,quantity,unit,adjust,division};
 };
 const ids=a=>a.map(t=>typeof t==='string'?t:t.id);

 task('review','preconstruction','Review drawing, quantities and internal checks','Project Manager',[]);
 task('estimate','preconstruction','Prepare and approve the project estimate','Sales / Estimating',['review']);
 task('contract','funding','Obtain signed contract and notice to proceed','Project Manager',['estimate']);
 task('mobilization_payment','funding','Collect mobilization payment covering all parts and initial labor, and advance funding for permit and fire watch fees','Accounting',['contract'],[],{gate:'funding'});

 const submittal=task('submittal','submittal','Prepare submittal with data sheets, battery calculations and voltage-drop calculations','Designer',['contract'],
  fa?[part('Submittal package',1,'submittal',false,'FA')]:[]);
 task('permit_funding','approval','Confirm permit and plan-check fees are funded','Accounting',['mobilization_payment'],[],{gate:'funding'});
 task('permit','approval','GSIS submits plans and pulls the permit','Project Manager',['submittal','permit_funding']);
 task('approval','approval','Receive AHJ approval and issued permit','Project Manager',['permit'],[],{gate:'approval'});
 task('purchase','procurement','Order materials after submittal approval and receipt of mobilization funds','Procurement',['approval','mobilization_payment'],[],{gate:'funding'});
 task('receive','procurement','Receive and check materials, and record shortages','Procurement',['purchase']);
 task('site_coordination','procurement','Coordinate site access, storage, work hours and equipment','Ops Manager',['approval','mobilization_payment']);

 const powerPanels=newDevices.filter(d=>['facp','nac_booster','power_supply','nac_panel','amplifier','voice_evac'].includes(d.type));
 if(powerPanels.length)task('power','procurement','Confirm dedicated 120V power by others for '+powerPanels.map(d=>d.label||d.id).join(', '),'Project Manager',['contract']);

 const high=drawings.flatMap(d=>d.rooms).filter(r=>r.ceilingFt!==null&&r.ceilingFt>12);
 if(high.length||(options.conditions||[]).includes('heights'))
  task('lift','procurement','Arrange lift access for elevated work','Ops Manager',['mobilization_payment','approval']);

 task('mobilize','rough_in','Mobilize and demobilize crew','Installer',['receive','site_coordination'],[part('Mobilization / demobilization',1,'mobilization')]);

 const removals=devices.filter(d=>d.status==='remove');
 const existing=devices.filter(d=>d.status==='existing');
 const retrofit=removals.length>0||existing.length>0||/retrofit|cutover/i.test(project.jobType||'');
 if(retrofit||options.fireWatch===true){
  task('impairment','rough_in','Coordinate system impairment with owner, monitoring company and AHJ; confirm fire watch funding if required','Project Manager',['mobilize','mobilization_payment']);
 }
 if(removals.length)task('removal','rough_in','Remove '+count(removals)+' existing device(s)','Installer',['impairment'],
  [part('Device removal',count(removals),'removal',true)]);

 const rough=[];
 if(conduit!==null&&conduit>0)rough.push(task('conduit','rough_in','Install '+conduit+' ft of conduit','Installer',['mobilize'],[part('3/4 in EMT conduit',conduit/100,'emt_100',true)]));
 for(const c of cable){
  const isFA=fa&&!['DATA','CAT6','NETWORK','FIBER'].includes(c.kind);
  const unit=isFA?DATA.units.fa_wire_100:null;
  rough.push(task('cable:'+enc(c.key),'rough_in','Pull, support and label cable for '+c.key+(c.totalFt!==null?' ('+c.totalFt+' ft)':' (length unknown)'),
   'Installer',['mobilize',...(conduit>0?['conduit']:[]),...(removals.length?['removal']:[])],
   [part('Cable '+c.key,c.totalFt===null?null:c.totalFt/100,unit,true,isFA?'FA':'LV')],{circuitId:c.key}));
 }
 if(cable.length||newDevices.length){
  const penetrations=site('penetrations');
  if(penetrations!==0)rough.push(task('firestop','rough_in','Firestop rated penetrations'+(penetrations!==null?' ('+penetrations+')':' (count unknown)'),
   'Installer',['mobilize',...ids(rough.filter(t=>t.id.startsWith('cable:')))],[part('Firestop penetrations',penetrations,'firestop',true)]));
 }
 const roughEnd=rough.length?ids(rough):['mobilize'];

 const panelTasks=[],installTasks=[];
 const installGroups=group(devices.filter(d=>installing(d)||d.status==='relocate'),d=>stable([d.floor,d.type,d.discipline,d.exterior,d.status==='relocate']));
 for(const [k,items] of [...installGroups].sort((a,b)=>cmp(a[0],b[0]))){
  const d=items[0],n=count(items),isPanel=PANELS.has(d.type);
  const division=d.discipline==='fire_alarm'?'FA':'LV';
  const memberKeys=new Set(items.map(x=>x.key));
  const related=cable.filter(c=>{
   const raw=circuits.find(x=>x.key===c.key);
   return items.some(x=>x.drawingId===c.drawingId&&(x.circuit===c.circuitId||raw.deviceIds.includes(x.id)));
  });
  const deps=isPanel?['mobilize',...(powerPanels.some(p=>memberKeys.has(p.key))?['power']:[])]:
   (related.length?related.map(c=>'cable:'+enc(c.key)):roughEnd);
  let parts;
  if(d.status==='relocate')parts=[part('Relocate '+label(d.type),n,null,true,division)];
  else if(d.type==='duct_test_station'){
   const ducts=newDevices.filter(x=>x.type==='duct_detector');
   parts=ducts.length?[]:[part('Install duct test station',n,null,true,division)];
  }else if(SPRINKLER.has(d.type)&&items.every(x=>x.monitorModule))parts=[];
  else parts=[part('Install '+label(d.type),n,laborUnit(d.type,d,options),true,division)];
  const tid='install:'+enc(d.floor??'unknown')+':'+enc(d.type)+':'+enc(d.discipline)+(d.exterior?':exterior':'')+(d.status==='relocate'?':relocate':'');
  const extra={floor:d.floor,deviceType:d.type,quantity:n,division};
  if((d.type==='duct_test_station'||SPRINKLER.has(d.type))&&parts.length===0){
   extra.durationBasis=d.type==='duct_test_station'?'included in duct detector labor':'included in monitor module labor';
   extra.includedIn=null;
  }
  const t=task(tid,'trim','Install '+n+' '+label(d.type)+(d.exterior?' (exterior)':'')+(d.floor!==null?' — floor '+d.floor:' — floor unknown'),
   isPanel?'Fire Alarm Technician':'Installer',deps,parts,extra);
  (isPanel?panelTasks:installTasks).push(t);
 }
 for(const t of tasks.filter(t=>t.durationBasis==='included in monitor module labor'))t.includedIn=['install:implied_monitors'];
 for(const t of tasks.filter(t=>t.deviceType==='duct_test_station'&&t.durationBasis==='included in duct detector labor')){
  const ducts=tasks.filter(x=>x.deviceType==='duct_detector');
  const same=ducts.filter(x=>x.floor===t.floor);
  t.includedIn=(same.length?same:ducts).map(x=>x.id);
 }
 if(monitored.length){
  const n=count(monitored);
  installTasks.push(task('install:implied_monitors','trim','Install '+n+' implied monitor module(s)','Installer',roughEnd,
   [part('Implied monitor modules',n,laborUnit('monitor_module',null,options),true,'FA')],{quantity:n,deviceType:'monitor_module'}));
 }
 if(eol>0||eolUnknown.length)installTasks.push(task('eol','trim','Install and verify end-of-line resistors','Installer',
  [...ids(installTasks.filter(t=>NOTIFICATION.has(t.deviceType))),...(installTasks.some(t=>NOTIFICATION.has(t.deviceType))?[]:roughEnd)]));

 if(powerPanels.length)panelTasks.push(task('batteries','trim','Install and connect standby batteries','Fire Alarm Technician',ids(panelTasks)));

 const installed=[...ids(panelTasks),...ids(installTasks)];
 const beforeProgram=installed.length?installed:roughEnd;
 const circuitKind=new Map(circuits.map(c=>[stable([c.drawingId,c.id]),c.kind]));
 const addressable=devices.filter(d=>{
  if(d.status==='remove'||d.discipline!=='fire_alarm'||PANELS.has(d.type))return false;
  if(d.addressable!==null)return d.addressable;
  if(d.circuit)return circuitKind.get(stable([d.drawingId,d.circuit]))==='SLC';
  return circuits.some(c=>c.kind==='SLC'&&c.drawingId===d.drawingId&&(c.deviceIds||[]).includes(d.id));
 });
 const programParts=[];
 if(fa)programParts.push(part('Addressable points',count(addressable),options.laborProfile==='rate_card'?{...DATA.rateLabor.programming,tag:'[RATE CARD PROPOSED]'}:'programming',false,'FA'));
 const doors=newDevices.filter(d=>d.type==='controlled_door');
 if(doors.length)programParts.push(part('Controlled doors',count(doors),'door_programming',false,'LV'));
 const cameras=newDevices.filter(d=>d.type.startsWith('camera_'));
 if(cameras.length)programParts.push(part('Cameras',count(cameras),'camera_config',false,'LV'));
 task('programming','programming','Program and label the system'+(fa?' ('+count(addressable)+' addressable point(s))':''),'Programmer',beforeProgram,programParts);

 const interfaces=[];
 if(devices.some(d=>SPRINKLER.has(d.type)))interfaces.push('sprinkler monitoring');
 if(devices.some(d=>d.type==='duct_detector'))interfaces.push('HVAC shutdown');
 if((project.elevators||0)>0)interfaces.push('elevator recall');
 if(devices.some(d=>d.type==='door_holder'))interfaces.push('door release');
 if(interfaces.length)task('interfaces','pretest','Test interfaces: '+interfaces.join(', '),'Fire Alarm Technician',['programming']);
 if(devices.some(d=>d.type==='communicator'))task('monitoring_test','pretest','Test signal transmission to the supervising station','Fire Alarm Technician',['programming']);

 const testDevices=devices.filter(d=>d.status!=='remove'&&!PANELS.has(d.type));
 const testParts=[];
 const faTests=testDevices.filter(d=>d.discipline==='fire_alarm');
 if(faTests.length)testParts.push(part('Pre-test fire alarm devices',count(faTests),'pretest',false,'FA'));
 if(doors.length)testParts.push(part('Test controlled doors',count(doors),'door_testing',false,'LV'));
 task('pretest','pretest','Pre-test all devices and record results','Fire Alarm Technician',
  ['programming',...(interfaces.length?['interfaces']:[]),...(devices.some(d=>d.type==='communicator')?['monitoring_test']:[])],testParts);
 task('corrections','pretest','Correct deficiencies found during pre-test','Installer',['pretest']);
 task('inspection','inspection',fa?'Attend AHJ final inspection':'Complete final inspection',fa?'Fire Alarm Technician':'Project Manager',['corrections'],
  fa?[part('AHJ final inspection, one visit',1,'inspection',false,'FA')]:[]);
 task('restore','inspection','Restore system to service and confirm normal conditions','Fire Alarm Technician',['inspection']);
 const sheetCount=options.sheetCount?? (drawings.every(d=>d.sheetCount!==null)?drawings.reduce((s,d)=>s+d.sheetCount,0):null);
 if(sheetCount===null)check('SHEET_COUNT_MISSING','Number of issued system drawing sheets is unknown; as-built labor is incomplete.');
 task('asbuilt','closeout','Prepare as-built drawings','Designer',['inspection'],[part('As-built drawing sheets',sheetCount,'asbuilt',false,divisions[0]||'FA')]);
 task('training','closeout','Train owner and obtain training sign-off','Fire Alarm Technician',['restore']);
 task('closeout','closeout','Deliver closeout package: as-builts, test reports, photos, warranty letter and training sign-off','Project Manager',
  ['asbuilt','training'],[part('Closeout package',1,'closeout',false,divisions[0]||'FA')]);
 task('final_invoice','closeout','Prepare final invoice','Accounting',['closeout']);
 task('service_offer','closeout','Prepare separate monitoring and inspection, testing and maintenance proposals','Sales / Estimating',['closeout']);

 const fieldMilestones=new Set(['rough_in','trim','programming','pretest','inspection']);
 const fieldLabor=tasks.filter(t=>fieldMilestones.has(t.milestone)).flatMap(t=>t.labor);
 for(const division of ['FA','LV']){
  const ls=fieldLabor.filter(l=>l.division===division);
  if(ls.length){
   const s=sumKnown(ls.map(l=>l.hours));
   const t=task('project_management'+(divisions.length>1?':'+division:''),'closeout','Project management ('+division+')','Project Manager',['contract'],
    [part('Project management, percentage of field labor',s.known,'project_management',false,division)],{division,spansProject:true});
   if(s.missing){t.laborHours=null;t.durationBasis='incomplete labor';t.labor[0].incomplete=true;}
  }
 }

 schedule(tasks,options);

 const laborLines=tasks.flatMap(t=>t.labor.map(l=>({taskId:t.id,...l})));
 const laborSum=sumKnown(laborLines.map(l=>l.hours));
 const laborConflicts=[];
 for(const type of [...new Set(newDevices.map(d=>d.type))].sort(cmp)){
  const used=laborUnit(type,null,options);
  const rk=type==='smoke_detector'||type==='smoke_alarm'?'smoke':type==='heat_detector'?'heat':['speaker','speaker_strobe'].includes(type)?'speaker':
   type==='monitor_module'?'monitor':type==='control_module'?'control':LABOR[type];
  const r=DATA.rateLabor[rk],base=DATA.units[LABOR[type]];
  if(used&&r&&base&&r.value!==base.value)laborConflicts.push({type,used:used.value,usedSource:used.source,laborUnits:base.value,rateCard:r.value,rateCardConfirmed:r.confirmed});
 }
 if(DATA.rateLabor.programming&&fa)laborConflicts.push({type:'programming',used:options.laborProfile==='rate_card'?DATA.rateLabor.programming.value:DATA.units.programming.value,
  usedSource:options.laborProfile==='rate_card'?DATA.rateLabor.programming.source:DATA.units.programming.source,laborUnits:DATA.units.programming.value,rateCard:DATA.rateLabor.programming.value,rateCardConfirmed:false});

 // Costs
 const prices=options.prices||{};
 const costLines=[];
 function cost(key,name,quantity,unit,extra={}){
  const p=Object.prototype.hasOwnProperty.call(prices,key)?prices[key]:null;
  const excluded=extra.excluded===true;
  const extended=excluded?0:p&&quantity!==null?money(p.unitCost*quantity):null;
  const markup=options.materialMarkup??null;
  costLines.push({key,name,quantity,unit,excluded,unitCost:excluded?null:p?p.unitCost:null,priceSource:excluded?null:p?p.source:null,
   cost:extended,sell:extended===null?null:markup===null?null:money(extended*(1+markup/100))});
 }
 for(const e of equipment)cost(e.key,label(e.type)+(e.model?' '+e.model:''),e.quantity,e.unit,{excluded:e.status==='existing'||e.status==='remove'||byOthers(e)});
 for(const c of cableTotals)cost(c.key,'Cable '+(c.cableType||'(type unknown)'),c.totalFt,'FT');
 for(const m of implied)cost(m.key,m.name,m.quantity,m.unit,{excluded:byOthers(m)});
 const materialCost=sumKnown(costLines.map(l=>l.cost));
 const materialSell=sumKnown(costLines.map(l=>l.sell));
 const laborBilling=laborLines.map(l=>{
  const rate=DATA.rates.loaded[l.division];
  return l.hours===null||rate==null?null:l.hours*rate;
 });
 const lb=sumKnown(laborBilling);
 const fees=[...drawings.flatMap(d=>d.fees.map(f=>({...f,id:q(d.drawingId,f.id)}))),...(options.fees||[]).map(f=>({id:String(f.id),name:String(f.name),amount:f.amount??null,kind:f.kind||'pass_through'}))];
 if(fa&&!fees.some(f=>/permit|plan.?check/i.test(f.id+' '+f.name)))fees.push({id:'permit',name:'Permit and plan-check fees',amount:null,kind:'pass_through'});
 if((options.fireWatch===true||retrofit)&&!fees.some(f=>/fire.?watch/i.test(f.id+' '+f.name)))
  fees.push({id:'fire_watch',name:'Fire watch',amount:null,kind:'pass_through',applicability:options.fireWatch===true?'required':'confirm if required'});
 const feeSum=sumKnown(fees.map(f=>f.amount));
 const initialHours=options.initialLaborHours??null;
 const initialDivision=divisions.length===1?divisions[0]:null;
 const initialLabor=initialHours!==null&&initialHours>0&&initialDivision?money(initialHours*DATA.rates.loaded[initialDivision]):null;
 const mobilizationKnown=money(materialCost.known+feeSum.known+(initialLabor||0));
 const mobilizationComplete=materialCost.total!==null&&feeSum.total!==null&&initialLabor!==null;
 const unpriced=costLines.filter(l=>!l.excluded&&l.cost===null);
 if(unpriced.length)check('PRICING_INCOMPLETE',unpriced.length+' material line(s) have no complete cost. No prices were assumed.');
 for(const f of fees)if(f.amount===null)check('FEE_MISSING',f.name+' amount is unknown.');

 const costs={
  visibility:'internal',
  materialLines:costLines,
  materialCost:{known:money(materialCost.known),total:materialCost.total===null?null:money(materialCost.total)},
  materialSell:{known:money(materialSell.known),total:materialSell.total===null?null:money(materialSell.total)},
  materialMarkupPercent:options.materialMarkup??null,
  referenceMarkup:{materialPercent:DATA.rates.referenceMaterialMarkup*100,highValuePercent:DATA.rates.referenceHighValueMarkup*100,
   highValueThreshold:DATA.rates.referenceHighValueThreshold,note:'Reference only. Kemar decides markup for each job.'},
  laborBilling:{known:money(lb.known),total:lb.total===null?null:money(lb.total),note:'Loaded billing rates; not actual labor cost.'},
  actualLaborCost:null,overhead:null,profit:null,travel:null,
  contingency:options.contingencyPercent!=null&&materialCost.total!==null&&lb.total!==null?
   {percent:options.contingencyPercent,amount:money((materialCost.total+lb.total)*options.contingencyPercent/100)}:
   {percent:options.contingencyPercent??null,amount:null},
  fees,
  mobilization:{
   rule:'Collect before purchasing materials or starting work. Must cover all parts plus some labor. Permit, fire watch and similar fees must be funded in advance or included.',
   materialCostBasis:materialCost.total===null?null:money(materialCost.total),
   initialLaborHours:initialHours,initialLaborAmount:initialLabor,
   advanceFees:feeSum.total===null?null:money(feeSum.total),
   knownMinimum:mobilizationKnown,total:mobilizationComplete?mobilizationKnown:null,complete:mobilizationComplete
  }
 };

 // Scope
 const scopeLines=[];
 const title=project.name||'Project name unknown';
 scopeLines.push('Project: '+title+(project.address?' — '+project.address:''));
 scopeLines.push('Division: '+(divisions.map(d=>d==='FA'?'FA Fire Alarm':'LV Low Voltage').join('; ')||'unknown'));
 if(floors.length)scopeLines.push('Floors: '+floors.join(', '));
 const actionText=s=>s==='existing'?'Retain existing':s==='remove'?'Remove':s==='relocate'?'Relocate':'Install';
 for(const [k,items] of group(equipment,e=>stable([actionText(e.status),e.type,e.manufacturer,e.model,e.furnishedBy]))){
  const e=items[0],n=round(items.reduce((s,x)=>s+x.quantity,0));
  scopeLines.push(actionText(e.status)+' '+n+' × '+label(e.type)+(e.model?' ('+[e.manufacturer,e.model].filter(Boolean).join(' ')+')':' (model unknown)')+(byOthers(e)?'; furnished by '+e.furnishedBy:''));
 }
 for(const c of cableTotals)scopeLines.push('Provide cable: '+(c.cableType||'type unknown')+' — '+(c.totalFt!==null?c.totalFt+' ft':c.knownFt+' ft known, plus '+c.missingCircuits+' circuit(s) with unknown length')+' across '+c.circuits.length+' circuit(s).');
 if(fa)scopeLines.push('GSIS pulls the permit. Program and pre-test the system, attend inspection, train the owner and provide closeout documents.');
 else scopeLines.push('Program and test the installed system, train the owner and provide closeout documents.');
 const clarifications=[
  '120V power to fire alarm panels and NAC power supplies by electrical contractor.',
  'Conduit only where shown or required.',
  'Monitoring service is a separate proposal.',
  'Elevator, sprinkler, HVAC and door hardware work beyond the system connections is by others.',
  'Changes required by the AHJ after plan approval are not included.',
  project.code?'Code basis: '+project.code+'.':'Code edition: confirm with AHJ.'
 ];

 const uniqueChecks=[...new Map(checks.map(c=>[stable(c),c])).values()];
 const result={
  schema:EXPORT_SCHEMA,visibility:'internal',printOnDrawingSheets:false,generatedBy:'deterministic rules; no AI',
  project,isTest:drawings.some(d=>d.isTest),divisions,
  drawings:drawings.map(d=>({drawingId:d.drawingId,source:d.source,revision:d.project.revision,fingerprint:fingerprint(d)})),
  dataSources:DATA.sources,
  takeoff:{
   equipment,
   counts:{
    records:devices.length,
    panels:count(devices.filter(d=>category(d.type)==='panel')),
    modules:count(devices.filter(d=>category(d.type)==='module')),
    impliedModules:count(monitored),
    otherDevices:count(devices.filter(d=>!['panel','module'].includes(category(d.type)))),
    existing:count(existing),remove:count(removals)
   },
   byFloor:floors.map(f=>({floor:f,quantity:count(devices.filter(d=>d.floor===f))})),
   cable,cableTotals,implied,
   devices:devices.map(d=>({id:d.id,drawingId:d.drawingId,type:d.type,label:d.label,model:d.model,floor:d.floor,room:d.room,circuit:d.circuit,address:d.address,status:d.status,quantity:d.quantity}))
  },
  engineering:{batteries,voltageDrops,slc},
  labor:{
   lines:laborLines,knownHours:laborSum.known,totalHours:laborSum.total,complete:laborSum.missing===0&&laborLines.every(l=>!l.incomplete),
   notice:'labor units are defaults, not yet confirmed by Kemar, except units tagged [KEMAR].',
   conflicts:laborConflicts,conditions:[...new Set(options.conditions||[])].sort(cmp)
  },
  costs,
  logistics:{
   floors,roomCount:drawings.reduce((s,d)=>s+d.rooms.length,0),
   powerRequiredAt:powerPanels.map(d=>({id:d.key,floor:d.floor,room:d.room})),
   elevatedRooms:high.map(r=>({id:r.id,name:r.name,floor:r.floor,ceilingFt:r.ceilingFt})),
   interfaces,jurisdiction:project.jurisdiction,
   materialLeadTimes:null,siteAccess:null
  },
  scope:{text:scopeLines.join('\n'),lines:scopeLines,clarifications},
  workflow:{
   milestones:milestones.map(m=>({...m,taskIds:tasks.filter(t=>t.milestone===m.id).map(t=>t.id)})),
   tasks,
   schedule:{crewSize:options.crewSize??null,hoursPerDay:options.hoursPerDay??null,startDate:options.startDate??null,
    note:options.crewSize&&options.hoursPerDay?'Suggested working days, Monday to Friday. Tasks without labor hours have unknown duration; later dates are therefore unknown.':'Durations are expressed as labor hours. Supply crew size and hours per day to calculate working days.'}
  },
  internalChecks:uniqueChecks
 };
 result.complete=uniqueChecks.length===0&&result.labor.complete;
 result.fingerprint=fingerprint(result);
 return result;
}

function schedule(tasks,o){
 const map=new Map(tasks.map(t=>[t.id,t]));
 if(map.size!==tasks.length)fail('Duplicate generated task id.');
 const done=new Set(),visiting=new Set(),order=[];
 function visit(t){
  if(done.has(t.id))return;
  if(visiting.has(t.id))fail('Workflow dependency cycle at '+t.id);
  visiting.add(t.id);
  for(const dep of t.dependsOn){if(!map.has(dep))fail('Missing dependency '+dep+' for '+t.id);visit(map.get(dep));}
  visiting.delete(t.id);done.add(t.id);order.push(t);
 }
 tasks.forEach(visit);
 if(!o.crewSize||!o.hoursPerDay)return;
 let crewFree=0;
 const field=new Set(['rough_in','trim','programming','pretest','inspection']);
 for(const t of order){
  if(t.laborHours!==null)t.durationDays=round(t.laborHours/(field.has(t.milestone)?o.crewSize:1)/o.hoursPerDay);
  const deps=t.dependsOn.map(d=>map.get(d).finishDay);
  if(t.spansProject)continue;
  if(deps.some(d=>d===null))continue;
  let start=Math.max(0,...deps);
  const usesCrew=field.has(t.milestone)&&t.durationDays!==null&&t.durationDays>0;
  if(usesCrew)start=Math.max(start,crewFree);
  t.startDay=round(start);
  if(t.durationDays!==null)t.finishDay=round(start+t.durationDays);
  else if(['contract','mobilization_payment','permit_funding'].includes(t.id)||t.durationBasis==='included in duct detector labor')t.finishDay=null;
  if(usesCrew&&t.finishDay!==null)crewFree=t.finishDay;
  if(o.startDate){
   t.startDate=workDate(o.startDate,Math.floor(t.startDay));
   if(t.finishDay!==null)t.finishDate=workDate(o.startDate,Math.max(Math.floor(t.startDay),Math.ceil(t.finishDay)-1));
  }
 }
}
function workDate(start,offset){
 const d=new Date(start+'T00:00:00Z');
 while(d.getUTCDay()===0||d.getUTCDay()===6)d.setUTCDate(d.getUTCDate()+1);
 let n=0;
 while(n<offset){d.setUTCDate(d.getUTCDate()+1);if(d.getUTCDay()!==0&&d.getUTCDay()!==6)n++;}
 return d.toISOString().slice(0,10);
}

return {EXPORT_SCHEMA,validateOptions,generate,generateDrawings};
},
"src/data.js":function(__require){
// Generated by build-data.mjs
const DATA = {
  "version": "1",
  "sources": [
    {
      "file": "05-Labor-Units.md",
      "sha256": "77b8e50efbff35e2aa9ca2ff64fa46409a8934012d1fd8a85d7569833dc5982a"
    },
    {
      "file": "01-Rate-Card.md",
      "sha256": "f08b84972deef92f804ce792a2e165e4da892b851f9c0f91693c996515948d03"
    },
    {
      "file": "gsd-0471/src/FireCode.Core/SystemCalcs.cs DeviceLibrary",
      "sha256": "efbccc52f74c034dcaa0c5355977cb8fdbe0d718131e694b94d2c1efab372f63"
    }
  ],
  "units": {
    "occupied": {
      "value": 1.15,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Occupied building / working around tenants"
    },
    "hard_ceilings": {
      "value": 1.35,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Hard ceilings, finished walls (fishing cable)"
    },
    "heights": {
      "value": 1.25,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Heights over the Rate Card maximum working height (add lift rental too)"
    },
    "after_hours": {
      "value": 1.1,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: After-hours work (also apply the Rate Card overtime rule)"
    },
    "detector": {
      "value": 0.75,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Smoke or heat detector (base + head, mount, terminate)"
    },
    "duct": {
      "value": 2.5,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Duct smoke detector with remote test station"
    },
    "pull": {
      "value": 0.75,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Manual pull station"
    },
    "notification": {
      "value": 0.75,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Horn/strobe, strobe, horn, speaker, speaker/strobe (wall or ceiling)"
    },
    "exterior_notification": {
      "value": 1.25,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Exterior notification appliance (weatherproof box)"
    },
    "module": {
      "value": 1,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Monitor module or control/relay module (incl. connection to the monitored/controlled device)"
    },
    "isolator": {
      "value": 0.5,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Isolator module"
    },
    "door_holder": {
      "value": 0.75,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Magnetic door holder (connection only; holder mounted by others unless noted)"
    },
    "beam": {
      "value": 4,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Beam detector (pair, aligned)"
    },
    "facp": {
      "value": 8,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: FACP install (mount, power connection, batteries; excludes programming)"
    },
    "booster": {
      "value": 4,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: NAC power extender / remote power supply"
    },
    "annunciator": {
      "value": 2,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Remote annunciator"
    },
    "communicator": {
      "value": 2,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Communicator / DACT install"
    },
    "amplifier": {
      "value": 8,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Voice evac amplifier cabinet"
    },
    "programming": {
      "value": 0.15,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Programming, per addressable point"
    },
    "pretest": {
      "value": 0.15,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Pre-test, per device"
    },
    "inspection": {
      "value": 4,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: AHJ final inspection attendance (per visit)"
    },
    "submittal": {
      "value": 8,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Submittal package (data sheets, battery and voltage-drop calcs)"
    },
    "asbuilt": {
      "value": 1,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: As-built drawings, per sheet"
    },
    "removal": {
      "value": 0.25,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Device removal (retrofit), per device"
    },
    "fa_wire_100": {
      "value": 1,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: FA wire, open-cable plenum, pull and support, per 100 ft"
    },
    "emt_100": {
      "value": 5,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: 3/4 in EMT conduit installed, per 100 ft"
    },
    "wire_allowance": {
      "value": 50,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Wire allowance per device when no scale is available"
    },
    "camera_dome": {
      "value": 1.5,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Indoor dome/turret, ceiling mount (mount, aim, terminate)"
    },
    "camera_wall": {
      "value": 2,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Wall-mount camera (indoor or exterior, with arm/box)"
    },
    "camera_pole": {
      "value": 3,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Pole or parapet mount camera"
    },
    "camera_ptz": {
      "value": 3,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: PTZ camera"
    },
    "nvr": {
      "value": 4,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: NVR / server setup"
    },
    "camera_config": {
      "value": 0.5,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: VMS configuration, per camera (add, aim review, recording rules)"
    },
    "controlled_door": {
      "value": 6,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Controlled door (reader, lock wiring and termination, DPS, REX)"
    },
    "door_controller": {
      "value": 4,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Door controller install"
    },
    "lock_power": {
      "value": 2,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Lock power supply install"
    },
    "door_programming": {
      "value": 0.5,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Programming, per door"
    },
    "door_testing": {
      "value": 0.5,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Testing, per door"
    },
    "data_drop": {
      "value": 1,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Copper drop: pull, support, terminate both ends (per cable, up to 150 ft)"
    },
    "data_test": {
      "value": 0.1,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Certification test and label, per cable"
    },
    "firestop": {
      "value": 0.5,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Firestop, per penetration"
    },
    "access_point": {
      "value": 1,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Access point install (mount, connect)"
    },
    "av_ceiling": {
      "value": 1,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Ceiling speaker or ceiling mic, each"
    },
    "project_management": {
      "value": 0.08,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Project management"
    },
    "mobilization": {
      "value": 4,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Mobilization / demobilization"
    },
    "closeout": {
      "value": 4,
      "tag": "[LABOR DEFAULT]",
      "source": "05-Labor-Units.md: Closeout package"
    }
  },
  "rateLabor": {
    "smoke": {
      "value": 1,
      "confirmed": true,
      "source": "01-Rate-Card.md: Smoke detector: 1.0 hr [KEMAR, 2026-10-14]. CONFIRMED. INTERNAL ONLY."
    },
    "heat": {
      "value": 1,
      "confirmed": false,
      "source": "01-Rate-Card.md: Heat detector: 1.0 hr (web range 0.74-1.5) [WEB nsca.org/spestimate.com 2026-10-14] PROPOSED, pending Kemar approval. INTERNAL ONLY."
    },
    "duct": {
      "value": 2,
      "confirmed": false,
      "source": "01-Rate-Card.md: Duct detector: 2.0 hr (web range 1.61-3.0) [WEB necanet MLU/nsca.org/spestimate.com 2026-10-14] PROPOSED, pending Kemar approval. INTERNAL ONLY."
    },
    "pull": {
      "value": 0.75,
      "confirmed": false,
      "source": "01-Rate-Card.md: Manual pull station: 0.75 hr (web range 0.50-1.66) [WEB necanet MLU/nsca.org/spestimate.com 2026-10-14] PROPOSED, pending Kemar approval. INTERNAL ONLY."
    },
    "notification": {
      "value": 1.2,
      "confirmed": false,
      "source": "01-Rate-Card.md: Horn/strobe or strobe: 1.2 hr (web range 0.75-1.82) [WEB nsca.org/necanet MLU/spestimate.com 2026-10-14] PROPOSED, pending Kemar approval. INTERNAL ONLY."
    },
    "speaker": {
      "value": 1,
      "confirmed": false,
      "source": "01-Rate-Card.md: Speaker or speaker/strobe: 1.0 hr (web range 0.75-1.5) [WEB necanet MLU 2026-10-14] PROPOSED, pending Kemar approval. INTERNAL ONLY."
    },
    "monitor": {
      "value": 0.75,
      "confirmed": false,
      "source": "01-Rate-Card.md: Monitor module: 0.75 hr (web range 0.60-0.94) [WEB necanet MLU/spestimate.com 2026-10-14] PROPOSED, pending Kemar approval. INTERNAL ONLY."
    },
    "control": {
      "value": 1,
      "confirmed": false,
      "source": "01-Rate-Card.md: Control/relay module: 1.0 hr (web range 0.75-1.25) [WEB necanet MLU 2026-10-14] PROPOSED, pending Kemar approval. INTERNAL ONLY."
    },
    "facp": {
      "value": 4,
      "confirmed": false,
      "source": "01-Rate-Card.md: FACP install: 4.0 hr (web range 4.0-6.0) [WEB necanet MLU/spestimate.com 2026-10-14]   Programming per point: 0.25 hr (web range 0.16-0.50) [WEB spestimate.com/nsca.org 2026-10-14]"
    },
    "programming": {
      "value": 0.25,
      "confirmed": false,
      "source": "01-Rate-Card.md: FACP install: 4.0 hr (web range 4.0-6.0) [WEB necanet MLU/spestimate.com 2026-10-14]   Programming per point: 0.25 hr (web range 0.16-0.50) [WEB spestimate.com/nsca.org 2026-10-14]"
    },
    "booster": {
      "value": 3,
      "confirmed": false,
      "source": "01-Rate-Card.md: NAC/power extender panel: 3.0 hr (web range 2.5-4.5) [WEB necanet MLU 2026-10-14] PROPOSED, pending Kemar approval. INTERNAL ONLY."
    }
  },
  "rates": {
    "loaded": {
      "FA": 250,
      "LV": 200
    },
    "baseHourlyCost": null,
    "overtimeRate": null,
    "travelRate": null,
    "overheadPercent": null,
    "referenceMaterialMarkup": 0.35,
    "referenceHighValueMarkup": 0.2,
    "referenceHighValueThreshold": 5000,
    "contingencyMin": 0.05,
    "contingencyMax": 0.1
  },
  "library": [
    {
      "type": "facp",
      "manufacturer": "Firelite",
      "model": "ES-50X",
      "description": "Addressable fire alarm control unit",
      "verify": true
    },
    {
      "type": "communicator",
      "manufacturer": "Firelite",
      "model": "SLE-LTEVI-CFB",
      "description": "Cellular communicator",
      "verify": true
    },
    {
      "type": "smoke_detector",
      "manufacturer": "Firelite",
      "model": "SD365",
      "description": "Addressable photoelectric smoke detector",
      "verify": true
    },
    {
      "type": "heat_detector",
      "manufacturer": "Firelite",
      "model": "H365",
      "description": "Addressable heat detector (fixed/ROR)",
      "verify": true
    },
    {
      "type": "pull_station",
      "manufacturer": "Firelite",
      "model": "BG-12LX",
      "description": "Addressable manual pull station, dual action",
      "verify": true
    },
    {
      "type": "monitor_module",
      "manufacturer": "Firelite",
      "model": "MMF-301",
      "description": "Addressable monitor module",
      "verify": true
    },
    {
      "type": "control_module",
      "manufacturer": "Firelite",
      "model": "CMF-300",
      "description": "Addressable control module",
      "verify": true
    },
    {
      "type": "horn_strobe",
      "manufacturer": "System Sensor",
      "model": "P2GRKLED",
      "description": "Horn/strobe, selectable candela",
      "verify": true
    },
    {
      "type": "strobe",
      "manufacturer": "System Sensor",
      "model": "SRKLED",
      "description": "Strobe, selectable candela",
      "verify": true
    },
    {
      "type": "speaker",
      "manufacturer": "System Sensor",
      "model": "SPSRKLED",
      "description": "Speaker, voice evac",
      "verify": true
    },
    {
      "type": "speaker_strobe",
      "manufacturer": "System Sensor",
      "model": "SPSRKLED",
      "description": "Speaker-strobe (voice evac), selectable candela",
      "verify": true
    }
  ]
};

return {DATA};
},
"src/state.js":function(__require){
const {normalize} = __require("src/adapters.js");
const {generateDrawings,validateOptions} = __require("src/generate.js");
const {fail,id,clone,stable,fingerprint,cmp,checkSafe,num} = __require("src/util.js");
const EVENT_SCHEMA='gsis.project-event.v1';
const GOLDEN_STATE_ORG='6adcb7e767af19a8b23d2e0f';
const STATUSES=new Set(['pending','in_progress','completed','blocked']);

function emptyProject(organizationId,projectId){
 return {organizationId:id(organizationId,'organization id'),projectId:id(projectId,'project id'),events:[]};
}
function clockOf(events){
 const c={};
 for(const e of events)c[e.replica]=Math.max(c[e.replica]||0,e.seq);
 return c;
}
const before=(a,b)=>(b.clock[a.replica]||0)>=a.seq;
function orderEvents(events){
 const remaining=[...events].sort((a,b)=>cmp(a.id,b.id));
 const out=[],seen=new Map();
 const lamport=e=>Object.values(e.clock).reduce((a,b)=>a+b,0);
 while(remaining.length){
  let best=-1;
  for(let i=0;i<remaining.length;i++){
   const e=remaining[i];
   let ready=true;
   for(const [r,n] of Object.entries(e.clock)){
    const required=r===e.replica?n-1:n;
    if(required>(seen.get(r)||0)){ready=false;break;}
   }
   if(e.seq>1&&(seen.get(e.replica)||0)<e.seq-1)ready=false;
   if(!ready)continue;
   if(best<0||lamport(e)<lamport(remaining[best])||(lamport(e)===lamport(remaining[best])&&cmp(e.id,remaining[best].id)<0))best=i;
  }
  if(best<0)fail('Sync data is missing earlier changes or contains an invalid history.',409,'incomplete_history');
  const [e]=remaining.splice(best,1);
  seen.set(e.replica,e.seq);out.push(e);
 }
 return out;
}

function resources(e){
 const p=e.payload;
 switch(e.type){
  case 'drawing':return ['drawing:'+p.drawing.drawingId,...(p.options!==undefined?['options']:[])];
  case 'removeDrawing':return ['drawing:'+p.drawingId];
  case 'options':return ['options'];
  case 'task':return ['task:'+p.taskId];
  case 'manualTask':return ['task:'+p.task.id];
  case 'link':return ['link'];
  case 'resolve':return [];
  default:fail('Unknown project event type.');
 }
}

function definition(t){
 return stable({name:t.name,role:t.role,dependsOn:t.dependsOn,laborHours:t.laborHours,knownLaborHours:t.knownLaborHours,quantity:t.quantity??null,milestone:t.milestone});
}
const initialProgress=()=>({status:'pending',progress:0,assignedTo:null,notes:'',overrides:{}});

function effectiveDependencies(tasks,t){
 const out=new Set(),seen=new Set();
 function walk(dep){
  if(seen.has(dep))return;seen.add(dep);
  const d=tasks.get(dep);
  if(!d)return;
  if(d.removedFromDrawing){for(const x of d.dependsOn)walk(x);}
  else out.add(dep);
 }
 for(const dep of t.dependsOn)walk(dep);
 return [...out];
}

function materialize(doc){
 const events=orderEvents(doc.events||[]);
 const drawings=new Map(),tasks=new Map();
 let options={},generated=null,link=null;
 const conflicts=[];
 const history=[];
 const byId=new Map(events.map(e=>[e.id,e]));

 function rebuild(){
  if(!drawings.size){
   generated=null;
   for(const t of tasks.values())if(!t.manual)t.removedFromDrawing=true;
   return;
  }
  const previous=generated;
  generated=generateDrawings([...drawings.values()],options);
  // Cable task identifiers gain or lose a drawing prefix when a project changes
  // between one drawing and several drawings. Carry their progress across.
  if(previous&&((previous.drawings.length>1)!==(generated.drawings.length>1))){
   const rename=new Map();
   for(const old of previous.takeoff.cable){
    const next=generated.takeoff.cable.find(c=>c.drawingId===old.drawingId&&c.circuitId===old.circuitId);
    if(!next)continue;
    const from='cable:'+encodeURIComponent(old.key),to='cable:'+encodeURIComponent(next.key);
    if(from!==to&&tasks.has(from)&&!tasks.has(to))rename.set(from,to);
   }
   for(const [from,to] of rename){
    const t=tasks.get(from);tasks.delete(from);tasks.set(to,{...t,id:to});
   }
   for(const t of tasks.values())t.dependsOn=t.dependsOn.map(d=>rename.get(d)||d);
  }
  const current=new Set();
  for(const g of generated.workflow.tasks){
   current.add(g.id);
   const old=tasks.get(g.id);
   if(!old){tasks.set(g.id,{...clone(g),...initialProgress(),manual:false,removedFromDrawing:false,reviewRequired:false});continue;}
   const changed=definition(old)!==definition(g)||old.removedFromDrawing;
   const touched=old.status!=='pending'||old.progress>0;
   tasks.set(g.id,{...clone(g),status:old.status,progress:old.progress,assignedTo:old.assignedTo,notes:old.notes,
    overrides:clone(old.overrides),manual:false,removedFromDrawing:false,reviewRequired:old.reviewRequired||(changed&&touched)});
  }
  for(const t of tasks.values())if(!t.manual&&!current.has(t.id)){
   t.removedFromDrawing=true;
   if(t.status!=='pending'||t.progress>0)t.reviewRequired=true;
  }
 }

 for(let i=0;i<events.length;i++){
  const e=events[i],p=e.payload;
  if(e.type==='drawing'){
   const d=normalize(p.drawing);
   if(d.isTest&&doc.organizationId===GOLDEN_STATE_ORG)fail('Test and sample drawings cannot be imported into the Golden State operating organization.',403,'test_data');
   drawings.set(d.drawingId,d);
   if(p.options!==undefined)options=clone(validateOptions(p.options));
   rebuild();
  }else if(e.type==='removeDrawing'){
   drawings.delete(p.drawingId);rebuild();
  }else if(e.type==='options'){
   options=clone(validateOptions(p.options));rebuild();
  }else if(e.type==='manualTask'){
   const m=p.task;
   if(tasks.has(m.id))fail('Task already exists: '+m.id,409,'duplicate_task');
   for(const dep of m.dependsOn)if(!tasks.has(dep))fail('Unknown dependency: '+dep);
   tasks.set(m.id,{id:m.id,milestone:m.milestone,name:m.name,role:m.role,division:m.division,dependsOn:[...m.dependsOn],
    labor:[],laborHours:m.laborHours,knownLaborHours:m.laborHours||0,durationBasis:'manual',durationDays:null,
    startDay:null,finishDay:null,startDate:null,finishDate:null,...initialProgress(),manual:true,removedFromDrawing:false,reviewRequired:false});
  }else if(e.type==='task'){
   const t=tasks.get(p.taskId);
   if(!t)fail('Unknown task: '+p.taskId,404,'not_found');
   const c=p.changes;
   if(c.status!==undefined){
    if(!STATUSES.has(c.status))fail('Invalid task status.');
    if(c.status==='in_progress'||c.status==='completed'){
     const blocked=effectiveDependencies(tasks,t).filter(dep=>tasks.get(dep).status!=='completed');
     if(blocked.length)fail('Task '+t.id+' is waiting for: '+blocked.join(', '),409,'dependency');
    }
    t.status=c.status;
    if(c.status==='completed')t.progress=100;
    else if(c.status==='pending'&&c.progress===undefined)t.progress=0;
   }
   if(c.progress!==undefined){
    const n=num(c.progress,'progress');
    if(n===null||n>100)fail('Progress must be between 0 and 100.');
    t.progress=n;
   }
   if(c.assignedTo!==undefined)t.assignedTo=c.assignedTo;
   if(c.notes!==undefined)t.notes=c.notes;
   if(c.overrides!==undefined)t.overrides={...t.overrides,...clone(c.overrides)};
   if(c.reviewRequired!==undefined)t.reviewRequired=c.reviewRequired;
  }else if(e.type==='link'){
   link=p.mygsisProjectId;
  }else if(e.type==='resolve'){
   const c=conflicts.find(x=>x.id===p.conflictId);
   if(c)c.resolved=true;
  }
  if(e.type!=='resolve'){
   const rs=resources(e);
   for(let j=0;j<i;j++){
    const prev=events[j];
    if(prev.type==='resolve'||before(prev,e)||before(e,prev))continue;
    const shared=resources(prev).filter(r=>rs.includes(r));
    if(shared.length)conflicts.push({id:fingerprint([prev.id,e.id]),resources:shared,earlierEvent:prev.id,laterEvent:e.id,resolved:false});
   }
  }
  history.push({id:e.id,type:e.type,replica:e.replica,seq:e.seq});
 }
 const list=[...tasks.values()].map(t=>({...t,displayName:t.overrides.name??t.name,displayRole:t.overrides.role??t.role,
  blockedBy:effectiveDependencies(tasks,t).filter(dep=>tasks.get(dep)?.status!=='completed')}));
 return {
  organizationId:doc.organizationId,projectId:doc.projectId,mygsisProjectId:link,
  visibility:'internal',printOnDrawingSheets:false,
  drawingIds:[...drawings.keys()].sort(cmp),options:clone(options),
  generated,tasks:list,conflicts,history
 };
}

function validateChange(c){
 if(!c||typeof c!=='object'||Array.isArray(c))fail('Task changes are required.');
 for(const k of Object.keys(c))if(!['status','progress','assignedTo','notes','overrides','reviewRequired'].includes(k))fail('Unknown task field: '+k);
 for(const k of ['assignedTo','notes'])if(c[k]!==undefined&&c[k]!==null&&typeof c[k]!=='string')fail(k+' must be text.');
 if(c.notes===null)fail('notes must be text.');
 if(c.reviewRequired!==undefined&&typeof c.reviewRequired!=='boolean')fail('reviewRequired must be boolean.');
 if(c.overrides!==undefined){
  if(!c.overrides||typeof c.overrides!=='object'||Array.isArray(c.overrides))fail('Invalid task overrides.');
  for(const [k,v] of Object.entries(c.overrides))if(!['name','role'].includes(k)||typeof v!=='string'||!v.trim())fail('Only task name and role can be overridden.');
 }
}

function validateEvent(e,org,projectId){
 checkSafe(e);
 if(!e||e.schema!==EVENT_SCHEMA)fail('Invalid project event.');
 if(e.organizationId!==org)fail('This data belongs to a different organization.',403,'organization');
 if(e.projectId!==projectId)fail('Event belongs to a different project.');
 id(e.id,'event id');id(e.replica,'replica id');
 if(!Number.isInteger(e.seq)||e.seq<1||!e.clock||typeof e.clock!=='object'||Array.isArray(e.clock))fail('Invalid event clock.');
 for(const [k,v] of Object.entries(e.clock)){id(k,'clock replica');if(!Number.isInteger(v)||v<1)fail('Invalid event clock.');}
 if(e.clock[e.replica]!==e.seq)fail('Invalid event sequence.');
 const {id:eventId,...content}=e;
 if(eventId!==fingerprint(content))fail('Event content does not match its identifier.');
 if(!e.payload||typeof e.payload!=='object')fail('Event payload is missing.');
 resources(e);
 if(e.type==='task')validateChange(e.payload.changes);
 return e;
}

function append(doc,type,payload,replica){
 id(replica,'replica id');
 const clock=clockOf(doc.events);
 clock[replica]=(clock[replica]||0)+1;
 const content={schema:EVENT_SCHEMA,organizationId:doc.organizationId,projectId:doc.projectId,replica,seq:clock[replica],clock,type,payload:clone(payload)};
 const event={id:fingerprint(content),...content};
 const next={...doc,events:[...doc.events,event]};
 return next;
}

function merge(doc,incoming){
 if(!incoming||incoming.organizationId!==doc.organizationId)fail('This data belongs to a different organization.',403,'organization');
 if(incoming.projectId!==doc.projectId)fail('Sync data belongs to a different project.');
 if(!Array.isArray(incoming.events))fail('Sync data has no events.');
 const map=new Map(doc.events.map(e=>[e.id,e]));
 const positions=new Map(doc.events.map(e=>[e.replica+'\u0000'+e.seq,e.id]));
 for(const e of incoming.events){
  validateEvent(e,doc.organizationId,doc.projectId);
  if(map.has(e.id)){
   if(stable(map.get(e.id))!==stable(e))fail('Conflicting event identifier.',409,'conflict');
   continue;
  }
  const pos=e.replica+'\u0000'+e.seq;
  if(positions.has(pos))fail('Two different changes came from the same replica sequence.',409,'replica_conflict');
  positions.set(pos,e.id);map.set(e.id,clone(e));
 }
 const events=orderEvents([...map.values()]);
 return {organizationId:doc.organizationId,projectId:doc.projectId,events};
}

// A concurrent remote change can make a previously valid local task update invalid on replay.
// Keep such updates out of neither side silently: report the error to the caller.
function applyCommand(doc,command,replica){
 checkSafe(command);
 const current=materialize(doc);
 let type,payload;
 switch(command.action){
  case 'submit':{
   const drawing=normalize(command.drawing,command.context||{});
   const previous=doc.events.length?drawingsOf(doc).get(drawing.drawingId):null;
   if(command.baseFingerprint!==undefined){
    const actual=previous?fingerprint(previous):null;
    if(command.baseFingerprint!==actual)fail('The drawing changed since it was last read. Reload before sending.',409,'stale_drawing');
   }
   const options=command.options!==undefined?validateOptions(command.options):undefined;
   if(previous&&stable(previous)===stable(drawing)&&(options===undefined||stable(options)===stable(current.options)))
    return {doc,changed:false,result:'unchanged'};
   type='drawing';payload={drawing,...(options!==undefined?{options}:{})};
   break;
  }
  case 'removeDrawing':{
   const drawingId=id(command.drawingId,'drawing id');
   if(!current.drawingIds.includes(drawingId))fail('Unknown drawing: '+drawingId,404,'not_found');
   type='removeDrawing';payload={drawingId};break;
  }
  case 'options':
   type='options';payload={options:validateOptions(command.options)};break;
  case 'task':
   validateChange(command.changes);
   type='task';payload={taskId:id(command.taskId,'task id'),changes:command.changes};break;
  case 'manualTask':{
   const m=command.task||{};
   const taskId=id(m.id,'manual task id');
   if(!taskId.startsWith('manual:'))fail('Manual task id must start with manual:.');
   if(!textValue(m.name)||!textValue(m.role))fail('Manual task needs a name and role.');
   const milestones=current.generated?.workflow.milestones.map(x=>x.id)||[];
   if(!milestones.includes(m.milestone))fail('Unknown milestone.');
   type='manualTask';payload={task:{id:taskId,name:m.name,role:m.role,milestone:m.milestone,division:m.division||'FA',
    dependsOn:Array.isArray(m.dependsOn)?m.dependsOn.map(x=>id(x,'dependency')):[],laborHours:num(m.laborHours,'manual task labor')}};
   break;
  }
  case 'link':
   type='link';payload={mygsisProjectId:command.mygsisProjectId===null?null:id(command.mygsisProjectId,'MYGSIS project id')};break;
  case 'resolve':{
   const c=current.conflicts.find(x=>x.id===command.conflictId);
   if(!c)fail('Unknown conflict.',404,'not_found');
   if(command.choose!==undefined&&command.choose!==c.earlierEvent&&command.choose!==c.laterEvent)fail('Choose one of the conflicting events.');
   let next=doc;
   if(command.choose!==undefined){
    const chosen=doc.events.find(e=>e.id===command.choose);
    next=append(next,chosen.type,chosen.payload,replica);
   }
   next=append(next,'resolve',{conflictId:c.id},replica);
   materialize(next);
   return {doc:next,changed:true,result:'resolved'};
  }
  default:fail('Unknown action.');
 }
 const next=append(doc,type,payload,replica);
 materialize(next);
 return {doc:next,changed:true,result:doc.events.length?'updated':'created'};
}
function textValue(v){return typeof v==='string'&&v.trim().length>0;}
function drawingsOf(doc){
 const m=new Map();
 for(const e of orderEvents(doc.events)){
  if(e.type==='drawing')m.set(e.payload.drawing.drawingId,normalize(e.payload.drawing));
  if(e.type==='removeDrawing')m.delete(e.payload.drawingId);
 }
 return m;
}

function drawingFingerprint(doc,drawingId){
 const d=drawingsOf(doc).get(drawingId);
 return d?fingerprint(d):null;
}

// Projection into existing MYGSIS entity shapes. The host decides whether and how to write these.
function toMygsis(view){
 const g=view.generated;
 if(!g)return {project:null,tasks:[],materials:[]};
 const projectId=view.mygsisProjectId;
 return {
  project:{
   organization_id:view.organizationId,name:g.project.name,client_name:g.project.owner,address:g.project.address,
   description:g.scope.text,labor_hours:g.labor.totalHours,
   gsd_project_id:view.projectId
  },
  tasks:view.tasks.map(t=>({
   organization_id:view.organizationId,project_id:projectId,external_id:t.id,name:t.displayName,
   description:[t.displayRole,t.laborHours!==null?t.laborHours+' labor hours':'labor hours unknown',t.notes].filter(Boolean).join('\n'),
   status:t.status,progress:t.progress,assigned_to:t.assignedTo,dependencies:t.dependsOn,
   start_date:t.startDate,due_date:t.finishDate,removed_from_drawing:t.removedFromDrawing
  })),
  materials:[
   ...g.takeoff.equipment.filter(e=>e.status!=='existing'&&e.status!=='remove').map(e=>({
    organization_id:view.organizationId,project_id:projectId,external_id:e.key,
    name:e.type.replaceAll('_',' ')+(e.model?' '+e.model:''),category:e.category,quantity:e.quantity,unit:e.unit})),
   ...g.takeoff.cableTotals.map(c=>({organization_id:view.organizationId,project_id:projectId,external_id:c.key,
    name:'Cable '+(c.cableType||'(type unknown)'),category:'cable',quantity:c.totalFt,unit:'FT'})),
   ...g.takeoff.implied.map(m=>({organization_id:view.organizationId,project_id:projectId,external_id:m.key,
    name:m.name,category:'implied',quantity:m.quantity,unit:m.unit,notes:m.basis}))
  ]
 };
 }

return {EVENT_SCHEMA,GOLDEN_STATE_ORG,emptyProject,orderEvents,materialize,validateEvent,append,merge,applyCommand,drawingFingerprint,toMygsis};
},
"src/service.js":function(__require){
const {emptyProject,merge,applyCommand,materialize,toMygsis,drawingFingerprint} = __require("src/state.js");
const {generate} = __require("src/generate.js");
const {fail,id,checkSafe,stable} = __require("src/util.js");
const ROLES=new Set(['owner','administrator','admin','project_manager']);

function authorize(principal){
 if(!principal)fail('Sign in to MYGSIS first.',401,'unauthorized');
 if(!principal.organizationId)fail('No organization is assigned to this account.',403,'organization');
 if(!ROLES.has(principal.role))fail('This internal project data is available only to owners, administrators and project managers.',403,'forbidden');
 return principal;
}

function createService(store){
 async function load(org,projectId){
  const row=await store.load(org,projectId);
  if(row?.doc&&(row.doc.organizationId!==org||row.doc.projectId!==projectId))fail('Stored project does not match the requested organization.',403,'organization');
  return row||{doc:emptyProject(org,projectId),version:null};
 }
 return async function handle(principal,body){
  authorize(principal);
  checkSafe(body);
  if(!body||typeof body!=='object')fail('Request body is required.');
  const org=principal.organizationId;
  for(const claimed of [body.organizationId,body.organization_id])
   if(claimed!==undefined&&claimed!==org)fail('This data belongs to a different organization.',403,'organization');

  if(body.action==='list'){
   const docs=await store.list(org);
   return {organizationId:org,projects:docs.map(doc=>{
    if(doc.organizationId!==org)fail('Stored project belongs to a different organization.',403,'organization');
    const v=materialize(doc);
    return {projectId:v.projectId,name:v.generated?.project.name??null,mygsisProjectId:v.mygsisProjectId,
     drawings:v.drawingIds,laborHours:v.generated?.labor.totalHours??null,
     tasks:v.tasks.filter(t=>!t.removedFromDrawing).length,
     completed:v.tasks.filter(t=>!t.removedFromDrawing&&t.status==='completed').length,
     conflicts:v.conflicts.filter(c=>!c.resolved).length};
   })};
  }
  if(body.action==='preview'){
   return {generated:generate(body.drawing,{...(body.context||{}),options:body.options||{}})};
  }
  if(body.action==='syncExport'){
   const docs=await store.list(org);
   for(const d of docs)if(d.organizationId!==org)fail('Stored project belongs to a different organization.',403,'organization');
   return {schema:'gsis.project-sync.v1',organizationId:org,projects:docs};
  }
  if(body.action==='syncImport'){
   const b=body.bundle;
   if(!b||b.schema!=='gsis.project-sync.v1'||!Array.isArray(b.projects))fail('Invalid sync bundle.');
   if(b.organizationId!==org)fail('This data belongs to a different organization.',403,'organization');
   const prepared=[],seen=new Set();
   for(const incoming of b.projects){
    const pid=id(incoming.projectId,'project id');
    if(seen.has(pid))fail('Duplicate project in sync bundle.');
    seen.add(pid);
    const row=await load(org,pid);
    const merged=merge(row.doc,incoming);
    const view=materialize(merged);
    if(view.mygsisProjectId&&store.verifyLink){
     try{await store.verifyLink(org,view.mygsisProjectId);}
     catch(e){
      // An existing project may arrive through the regular MYGSIS sync later.
      if(!store.native||e?.status!==404)throw e;
     }
    }
    prepared.push({pid,row,merged});
   }
   const results=[];
   for(const p of prepared){
    const added=p.merged.events.length-p.row.doc.events.length;
    if(added)await store.save(org,p.pid,p.merged,p.row.version);
    results.push({projectId:p.pid,added});
   }
   return {organizationId:org,results};
  }

  const projectId=id(body.projectId,'project id');
  const response=doc=>({project:materialize(doc),drawingFingerprints:Object.fromEntries([...new Set(materialize(doc).drawingIds)].map(d=>[d,drawingFingerprint(doc,d)]))});
  if(body.action==='get'||body.action==='mygsis'){
   const row=await load(org,projectId);
   if(!row.doc.events.length)fail('Project not found.',404,'not_found');
   return body.action==='get'?response(row.doc):toMygsis(materialize(row.doc));
  }
  if(principal.readOnly)fail('This account has read-only access.',403,'forbidden');
  const row=await load(org,projectId);
  if(body.action==='link'&&body.mygsisProjectId!==null){
   if(!store.verifyLink)fail('Linking to a MYGSIS project is not configured.',501,'not_configured');
   await store.verifyLink(org,id(body.mygsisProjectId,'MYGSIS project id'));
  }
  if(body.action!=='submit'&&!row.doc.events.length)fail('Project not found.',404,'not_found');
  const replica=store.replica||principal.replica||'server';
  const result=applyCommand(row.doc,body,replica);
  if(result.changed)await store.save(org,projectId,result.doc,row.version);
  return {result:result.result,changed:result.changed,...response(result.doc)};
 };
}

// Prefer the PC whenever it is reachable. Fall back online only when the PC cannot be reached.
async function chooseTarget({local,online,timeoutMs=1500,fetchImpl=globalThis.fetch}={}){
 if(local?.healthUrl){
  try{
   const controller=new AbortController();
   const timer=setTimeout(()=>controller.abort(),timeoutMs);
   let response;
   try{response=await fetchImpl(local.healthUrl,{method:'GET',signal:controller.signal,credentials:local.credentials||'same-origin'});}
   finally{clearTimeout(timer);}
   if(response.ok){
    const h=await response.json();
    if(h&&h.ok===true&&(!local.service||h.service===local.service))return {target:'local',...local};
   }
  }catch{}
 }
 if(online)return {target:'online',...online};
 fail('Neither the local nor the online MYGSIS app is available.',503,'unavailable');
}

async function syncTargets(localCall,onlineCall){
 const [a,b]=await Promise.all([localCall({action:'syncExport'}),onlineCall({action:'syncExport'})]);
 if(a.organizationId!==b.organizationId)fail('Local and online apps are signed in to different organizations.',403,'organization');
 const toOnline=await onlineCall({action:'syncImport',bundle:a});
 const latest=await onlineCall({action:'syncExport'});
 const toLocal=await localCall({action:'syncImport',bundle:latest});
 const [afterLocal,afterOnline]=await Promise.all([localCall({action:'syncExport'}),onlineCall({action:'syncExport'})]);
 const normalize=b=>[...b.projects].sort((x,y)=>x.projectId<y.projectId?-1:x.projectId>y.projectId?1:0)
  .map(p=>({projectId:p.projectId,events:p.events.map(e=>e.id).sort()}));
 return {toOnline:toOnline.results,toLocal:toLocal.results,inSync:stable(normalize(afterLocal))===stable(normalize(afterOnline))};
}

return {authorize,createService,chooseTarget,syncTargets};
},
"src/report.js":function(__require){
const val=v=>v===null||v===undefined||v===''?'Unknown':typeof v==='boolean'?(v?'Yes':'No'):typeof v==='object'?JSON.stringify(v):String(v);
const cell=v=>val(v).replaceAll('|','\\|').replace(/\r?\n/g,' ');
const esc=v=>val(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');

function reportSections(input){
 const view=input?.generated?input:null;
 const g=view?view.generated:input;
 if(!g)return [];
 const tasks=view?view.tasks:g.workflow.tasks;
 const sections=[];
 const add=(title,headers,rows)=>sections.push({title,headers,rows:rows.map(r=>r.map(val))});
 add('Equipment',['Category','Type','Manufacturer','Model','Status','Quantity','Unit'],
  g.takeoff.equipment.map(e=>[e.category,e.type,e.manufacturer,e.model??(e.suggestedModel?'Unknown (library suggestion: '+e.suggestedModel.model+')':null),e.status,e.quantity,e.unit]));
 add('Cable by circuit',['Circuit','Kind','Class','Cable','Devices','Length (ft)','Basis'],
  g.takeoff.cable.map(c=>[c.circuitId,c.kind,c.class,c.cableType,c.deviceCount,c.totalFt,c.lengthBasis]));
 add('Cable by type',['Cable','Known length (ft)','Total length (ft)','Circuits missing length'],
  g.takeoff.cableTotals.map(c=>[c.cableType,c.knownFt,c.totalFt,c.missingCircuits]));
 add('Implied materials',['Material','Quantity','Unit','Basis'],g.takeoff.implied.map(m=>[m.name,m.quantity,m.unit,m.basis]));
 add('Batteries',['Panel','Required Ah','Selected Ah','Standby mA','Alarm mA','Complete'],
  g.engineering.batteries.map(b=>[b.id,b.requiredAh,b.selectedAh,b.standbyMa,b.alarmMa,b.complete]));
 add('Voltage drop',['Circuit','Source V','End V','Minimum V','Load A','Passes','Verified'],
  g.engineering.voltageDrops.map(v=>[v.circuitId,v.sourceVolts,v.endVolts,v.minVolts,v.loadAmps,v.passes,v.verified]));
 const m=g.costs.mobilization;
 add('Labor and cost',['Item','Known subtotal','Total'],[
  ['Labor hours',g.labor.knownHours,g.labor.totalHours],
  ['Material cost ($)',g.costs.materialCost.known,g.costs.materialCost.total],
  ['Labor at billing rates ($)',g.costs.laborBilling.known,g.costs.laborBilling.total],
  ['Mobilization payment ($)',m.knownMinimum,m.total]
 ]);
 for(const milestone of g.workflow.milestones){
  const rows=tasks.filter(t=>t.milestone===milestone.id);
  if(!rows.length)continue;
  add('Milestone '+milestone.order+': '+milestone.name,
   ['Task ID','Task','Role','Labor hours','Working days','Depends on','Status'],
   rows.map(t=>[t.id,t.displayName??t.name,t.displayRole??t.role,
    t.includedIn?'Included in '+t.includedIn.join(', '):t.laborHours,t.durationDays,t.dependsOn.join(', ')||'—',
    (t.status??'pending')+(t.removedFromDrawing?' (removed from drawing)':'')+(t.reviewRequired?' (review required)':'')]));
 }
 add('Internal checks — do not print on drawing sheets',['Code','Message'],[
  ...g.internalChecks.map(c=>[c.code,c.message]),
  ...g.labor.conflicts.map(c=>['LABOR_CONFLICT',c.type+': using '+c.used+' hr; labor units '+c.laborUnits+' hr; rate card '+c.rateCard+' hr.']),
  ...(view?.conflicts||[]).filter(c=>!c.resolved).map(c=>['SYNC_CONFLICT',c.id+': '+c.resources.join(', ')])
 ]);
 return sections;
}

function toMarkdown(input){
 const g=input?.generated??input;
 const out=['# '+(g.project.name||'Project')+' — internal project export','',
  'Generated by deterministic rules without AI. Internal document; do not place on printed drawing sheets.','',
  '## Scope','',...g.scope.text.split('\n').map(l=>'- '+l),''];
 for(const s of reportSections(input)){
  out.push('## '+s.title,'','| '+s.headers.map(cell).join(' | ')+' |','| '+s.headers.map(()=>'---').join(' | ')+' |');
  for(const r of s.rows)out.push('| '+r.map(cell).join(' | ')+' |');
  out.push('');
 }
 return out.join('\n');
}

function toHtml(input){
 const g=input?.generated??input;
 const table=s=>'<section><h2>'+esc(s.title)+'</h2><div class="scroll"><table><thead><tr>'+
  s.headers.map(h=>'<th>'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+
  s.rows.map(r=>'<tr>'+r.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div></section>';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+
  esc(g.project.name||'Project')+' — internal project export</title><style>'+
  'body{font:14px system-ui,sans-serif;margin:24px auto;max-width:1200px;padding:0 16px;color:#172033;background:#fff}h1{font-size:26px}h2{font-size:18px;margin-top:28px}.scroll{overflow:auto}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d5dbe3;padding:6px 8px;text-align:left;vertical-align:top}th{background:#eef2f7}.notice{color:#555}</style></head><body><h1>'+
  esc(g.project.name||'Project')+'</h1><p class="notice">Internal project export. Generated by deterministic rules without AI. Do not place on printed drawing sheets.</p><h2>Scope</h2><ul>'+
  g.scope.text.split('\n').map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>'+reportSections(input).map(table).join('')+'</body></html>';
}

function tasksCsv(input){
 const tasks=input?.generated?input.tasks:input.workflow.tasks;
 const quote=v=>{let s=v===null||v===undefined?'':String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const rows=[['id','milestone','name','role','labor_hours','duration_days','depends_on','status','progress']];
 for(const t of tasks)rows.push([t.id,t.milestone,t.displayName??t.name,t.displayRole??t.role,t.laborHours,t.durationDays,t.dependsOn.join(';'),t.status??'pending',t.progress??0]);
 return rows.map(r=>r.map(quote).join(',')).join('\r\n')+'\r\n';
}

return {reportSections,toMarkdown,toHtml,tasksCsv};
},
"src/client.js":function(__require){
const {chooseTarget} = __require("src/service.js");
const {synchronizeAll} = __require("src/native-sync.js");
const {ExportError,fail} = __require("src/util.js");
function unwrap(response){
 let data=response;
 if(data&&typeof data==='object'&&!('ok' in data)&&'data' in data)data=data.data;
 if(!data||typeof data!=='object')fail('Unexpected MYGSIS response.',502,'response');
 if(data.ok===false)fail(data.error||'MYGSIS rejected the request.',data.status||400,data.code||'rejected');
 if(data.ok===true&&'data' in data)return data.data;
 fail(data.error||data.status||'MYGSIS project export is not configured.',data.status==='not_configured'?404:502,'response');
}

function httpEndpoint({url,token,headers={},credentials='same-origin',fetchImpl=globalThis.fetch,timeoutMs=30000}){
 return async body=>{
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeoutMs);
  let response;
  try{
   const auth=typeof token==='function'?await token():token;
   response=await fetchImpl(url,{method:'POST',credentials,signal:controller.signal,
    headers:{'Content-Type':'application/json',...headers,...(auth?{Authorization:'Bearer '+auth}:{})},
    body:JSON.stringify(body)});
  }catch(e){
   throw new ExportError('MYGSIS could not be reached: '+(e?.message||'network error'),503,'unreachable');
  }finally{clearTimeout(timer);}
  let data;
  try{data=await response.json();}catch{fail('MYGSIS returned an unreadable response ('+response.status+').',response.status||502,'response');}
  if(!response.ok&&data?.ok!==false)fail(data?.error||'MYGSIS request failed.',response.status,'http');
  return unwrap(data);
 };
}

function base44Endpoint(base44){
 return async body=>unwrap(await base44.functions.invoke('gsdProjectExport',body));
}

// Shared by the online and local apps. Local is always preferred when the PC responds.
function createClient({local,online,fetchImpl=globalThis.fetch,timeoutMs=1500,autoSync=true}={}){
 let chain=Promise.resolve();
 const serial=fn=>{const run=chain.then(fn,fn);chain=run.catch(()=>{});return run;};

 async function synchronize(){
  if(!local?.call||!online?.call)return {inSync:false,pending:true,reason:'Only one app is configured.'};
  try{
   const r=await synchronizeAll(local.call,online.call);
   return {...r,pending:!r.inSync};
  }catch(e){
   if(e?.code==='unreachable')return {inSync:false,pending:true,reason:e.message};
   throw e;
  }
 }

 async function call(body){
  return serial(async()=>{
   const selected=await chooseTarget({local,online,fetchImpl,timeoutMs});
   if(!selected.call)fail('The selected MYGSIS app has no connection.',503,'unavailable');
   let sync=null;
   const internal=body.action==='syncExport'||body.action==='syncImport'||body.action==='preview';
   if(autoSync&&selected.target==='local'&&online?.call&&!internal)sync=await synchronize();
   const data=await selected.call(body);
   const writes=!['list','get','preview','syncExport','syncImport','mygsis','nativeProjects','nativeGet','nativeSyncState'].includes(body.action);
   if(autoSync&&selected.target==='local'&&online?.call&&writes&&!(sync&&sync.pending&&sync.reason)){
    try{sync=await synchronize();}
    catch(e){sync={inSync:false,pending:true,reason:e.message,error:true};}
   }
   if(selected.target==='online')sync={inSync:false,pending:true,reason:'Saved or read online because the PC is unavailable. Synchronize when the PC is available.'};
   return {target:selected.target,data,sync};
  });
 }
 return {
  call,
  sync:()=>serial(async()=>{
   const selected=await chooseTarget({local,online:null,fetchImpl,timeoutMs}).catch(()=>null);
   if(!selected)return {inSync:false,pending:true,reason:'The PC is unavailable.'};
   return synchronize();
  }),
  // Host calls start() to retry synchronization periodically and when the browser reconnects.
  start({intervalMs=60000,onResult=()=>{}}={}){
   let stopped=false;
   const tick=async()=>{
    if(stopped)return;
    try{onResult(await this.sync());}catch(e){onResult({inSync:false,pending:true,error:true,reason:e.message});}
   };
   const timer=setInterval(tick,intervalMs);
   const win=typeof globalThis.addEventListener==='function'?globalThis:null;
   win?.addEventListener('online',tick);
   tick();
   return ()=>{stopped=true;clearInterval(timer);win?.removeEventListener('online',tick);};
  }
 };
}

return {unwrap,httpEndpoint,base44Endpoint,createClient};
},
"src/native-sync.js":function(__require){
const {syncTargets} = __require("src/service.js");
const {SYNC_FIELDS} = __require("src/native.js");
const {stable,fail} = __require("src/util.js");
const eq=(a,b)=>stable(a??null)===stable(b??null);
const empty=v=>v===undefined||v===null||v==='';
const parse=v=>{try{return typeof v==='string'?JSON.parse(v):(v||{});}catch{return {};}};

function initial(entity,field,data){
 const b=parse(data.gsd_baseline);
 if(Object.prototype.hasOwnProperty.call(b,field))return b[field]??null;
 if(entity==='Task'){
  if(field==='status')return 'pending';
  if(field==='progress')return 0;
  if(field==='priority')return 'medium';
 }
 return null;
}

async function synchronizeAll(localCall,onlineCall){
 const result=await syncTargets(localCall,onlineCall);
 const [l,o]=await Promise.all([localCall({action:'syncExport'}),onlineCall({action:'syncExport'})]);
 if(l.organizationId!==o.organizationId)fail('Local and online apps are signed in to different organizations.',403,'organization');
 if(!l.native||!o.native)return result;
 const saved=await localCall({action:'nativeSyncState'});
 const state=saved.state||{};
 const conflicts=[];
 let updated=0;

 for(const doc of l.projects){
  const pid=doc.projectId;
  const a=l.native.find(n=>n.projectId===pid),b=o.native.find(n=>n.projectId===pid);
  if(!a||!b){
   if(a||b)conflicts.push({projectId:pid,message:'The MYGSIS project is missing on one side.'});
   continue;
  }
  const toLocal=[],toOnline=[];
  const previous=state[pid]||{};
  const next={...previous};
  const bm=new Map(b.records.map(r=>[r.entity+'\0'+r.key,r]));
  const keys=new Set();
  for(const ar of a.records){
   const k=ar.entity+'\0'+ar.key;keys.add(k);
   const br=bm.get(k);
   if(!br){conflicts.push({projectId:pid,key:ar.key,message:'Record is missing online.'});continue;}
   if(ar.deleted||br.deleted){
    if(ar.deleted!==br.deleted)conflicts.push({projectId:pid,key:ar.key,message:'Record was deleted on one side; the remaining record was kept.'});
    continue;
   }
   const fields={...(previous[k]||{})};
   for(const field of SYNC_FIELDS[ar.entity]){
    let av=ar.data[field]??null,bv=br.data[field]??null;
    if(field==='dependencies'){
     if(Array.isArray(av))av=av.filter(d=>!String(d).startsWith('external:'));
     if(Array.isArray(bv))bv=bv.filter(d=>!String(d).startsWith('external:'));
    }
    if(eq(av,bv)){fields[field]=av;continue;}
    const has=Object.prototype.hasOwnProperty.call(fields,field);
    const ab=has?fields[field]:initial(ar.entity,field,ar.data);
    const bb=has?fields[field]:initial(ar.entity,field,br.data);
    let direction=null;
    const ac=!eq(av,ab),bc=!eq(bv,bb);
    if(ac&&!bc)direction='online';
    else if(!ac&&bc)direction='local';
    else if(!has&&field!=='gsd_baseline'){
     if(empty(av)&&!empty(bv))direction='local';
     else if(empty(bv)&&!empty(av))direction='online';
    }
    if(direction){
     const change={entity:ar.entity,key:ar.key,field};
     if(direction==='online')toOnline.push({...change,expected:br.data[field]??null,value:av});
     else toLocal.push({...change,expected:ar.data[field]??null,value:bv});
     fields[field]=direction==='online'?av:bv;
    }else{
     conflicts.push({projectId:pid,entity:ar.entity,key:ar.key,field,local:av,online:bv,
      message:'Both apps changed this value. Both values were kept.'});
    }
   }
   next[k]=fields;
  }
  for(const [k,br] of bm)if(!keys.has(k))conflicts.push({projectId:pid,key:br.key,message:'Record is missing locally.'});
  let failed=false;
  for(const [call,changes] of [[onlineCall,toOnline],[localCall,toLocal]]){
   if(!changes.length)continue;
   const r=await call({action:'nativeSyncApply',projectId:pid,changes});
   updated+=r.updated||0;
   if(r.conflicts?.length){failed=true;conflicts.push(...r.conflicts.map(c=>({projectId:pid,...c})));}
  }
  state[pid]=failed?previous:next;
 }
 await localCall({action:'nativeSyncState',save:state});
 return {...result,nativeUpdated:updated,nativeConflicts:conflicts,inSync:result.inSync&&conflicts.length===0};
}

return {synchronizeAll};
},
"src/native.js":function(__require){
const {fail,stable,fingerprint,clone} = __require("src/util.js");
const {GOLDEN_STATE_ORG} = __require("src/state.js");
const yes=v=>v===true||['1','true','yes'].includes(String(v??'').toLowerCase());
const AUTO_LINK=pid=>'gsd-auto:'+fingerprint(pid);

function excludedProject(org,p){
 if(!p)return 'missing';
 if(p.organization_id!==org)return 'other organization';
 if(p.deleted_at)return 'deleted';
 if(org===GOLDEN_STATE_ORG){
  if(p._rehome||p.review_status==='online_archive_review')return 'archived';
  if(p.source_organization_id&&p.source_organization_id!==org)return 'old organization';
  if(['is_sample','is_test','is_demo','is_fake'].some(k=>yes(p[k])))return 'test';
 }
 return '';
}

function parse(s,fallback){
 if(s===undefined||s===null||s==='')return fallback;
 if(typeof s==='object')return s;
 try{return JSON.parse(s);}catch{return fallback;}
}
const same=(a,b)=>stable(a??null)===stable(b??null);

async function resolveProject(native,org,view){
 const projects=await native.projects(org);
 const marked=projects.filter(p=>p.gsd_export_id===view.projectId);
 if(marked.length>1)fail('More than one MYGSIS project is linked to this drawing export.',409,'duplicate_link');
 if(marked.length){
  const why=excludedProject(org,marked[0]);
  if(why)fail('The linked MYGSIS project is unavailable: '+why+'.',403,'organization');
  return marked[0];
 }
 const link=view.mygsisProjectId;
 if(!link||link===AUTO_LINK(view.projectId))return null;
 let p=projects.find(x=>String(x.id)===String(link));
 if(!p&&native.alias){
  const alias=await native.alias(org,link);
  if(alias)p=projects.find(x=>String(x.id)===String(alias));
 }
 if(p){
  const why=excludedProject(org,p);
  if(why)fail('The linked MYGSIS project is unavailable: '+why+'.',403,'organization');
  if(p.gsd_export_id&&p.gsd_export_id!==view.projectId)
   fail('This MYGSIS project already receives another drawing export. Send this drawing to that same export.',409,'duplicate_link');
 }
 return p||null;
}

async function checkNativeLink(native,org,projectId,exportId){
 const p=(await native.projects(org)).find(x=>String(x.id)===String(projectId));
 if(!p)fail('MYGSIS project not found in this organization.',404,'not_found');
 const why=excludedProject(org,p);
 if(why)fail('This MYGSIS project cannot receive a drawing: '+why+'.',403,'organization');
 if(p.gsd_export_id&&p.gsd_export_id!==exportId)
  fail('This MYGSIS project already receives another drawing export. Use export '+p.gsd_export_id+'.',409,'duplicate_link');
 return p;
}

function phase(m){
 if(['preconstruction','funding','submittal','approval','procurement'].includes(m))return 'preconstruction';
 if(m==='closeout')return 'closeout';
 if(m==='trim')return 'finishing';
 return 'mechanical';
}

function nativeContent(view){
 const g=view.generated;
 const tasks=new Map();
 const materials=new Map();
 if(!g)return {tasks,materials};
 const milestones=new Map(g.workflow.milestones.map(m=>[m.id,m]));
 const byId=new Map(view.tasks.map(t=>[t.id,t]));
 for(const t of view.tasks){
  if(t.manual)continue;
  const m=milestones.get(t.milestone);
  const deps=t.dependsOn.map(d=>byId.get(d)?.displayName||d);
  const labor=t.includedIn?'Included in '+t.includedIn.map(d=>byId.get(d)?.displayName||d).join(', '):
   t.laborHours!==null&&t.laborHours!==undefined?t.laborHours+' labor hours':
   t.knownLaborHours?t.knownLaborHours+' known labor hours; total unknown':'Labor hours unknown';
  const lines=[
   'Milestone: '+(m?.name||t.milestone),
   'Responsible role: '+t.displayRole,
   labor+(t.durationDays!==null&&t.durationDays!==undefined?'; '+t.durationDays+' working day(s)':''),
   deps.length?'Depends on: '+deps.join('; '):'Depends on: none'
  ];
  if(t.notes)lines.push('Notes: '+t.notes);
  if(t.removedFromDrawing)lines.push('Removed from the latest drawing. Retained to preserve project history.');
  if(t.reviewRequired)lines.push('The drawing changed after work started. Review this task.');
  tasks.set('task:'+t.id,{
   name:(t.removedFromDrawing?'[Removed from drawing] ':'')+t.displayName,
   description:lines.join('\n'),
   start_date:t.startDate??null,due_date:t.finishDate??null,
   phase:phase(t.milestone),
   _deps:t.dependsOn.filter(d=>byId.has(d)&&!byId.get(d).removedFromDrawing),
   _status:t.status,_progress:t.progress,_assigned:t.assignedTo
  });
 }
 const costs=new Map((g.costs?.materialLines||[]).map(c=>[c.key,c]));
 function add(key,name,category,quantity,unit,notes,extra={}){
  const c=costs.get(key);
  const data={name,category,quantity:quantity??null,unit,phase_name:extra.phase||'',description:extra.description||'',notes:notes||''};
  if(quantity===null||quantity===undefined)data.notes=[data.notes,'Quantity unknown; confirm before ordering.'].filter(Boolean).join('\n');
  if(c&&c.unitCost!==null&&c.unitCost!==undefined)data.unit_cost=c.unitCost;
  materials.set('material:'+key,data);
 }
 for(const e of g.takeoff.equipment){
  if(e.status==='existing'||e.status==='remove')continue;
  add(e.key,e.type.replaceAll('_',' ')+(e.model?' '+e.model:''),e.category,e.quantity,e.unit,
   [e.model?'':'Model unknown.',e.suggestedModel?'Library suggestion only: '+e.suggestedModel.manufacturer+' '+e.suggestedModel.model+'.':'',
    e.furnishedBy?'Furnished by: '+e.furnishedBy:''].filter(Boolean).join('\n'),
   {phase:'Trim and device installation',description:[e.manufacturer,e.model].filter(Boolean).join(' ')});
 }
 for(const c of g.takeoff.cableTotals){
  add(c.key,'Cable '+(c.cableType||'(type unknown)'),'cable',c.totalFt,'FT',
   c.totalFt===null?'Known length: '+c.knownFt+' ft; '+c.missingCircuits+' circuit(s) have unknown length. Circuits: '+c.circuits.join(', '):
   'Circuits: '+c.circuits.join(', '),{phase:'Rough-in'});
 }
 for(const m of g.takeoff.implied)add(m.key,m.name,'implied',m.quantity,m.unit,m.basis,{phase:'Rough-in'});
 return {tasks,materials};
}

function cleanGenerated(d){
 const out={};
 for(const [k,v] of Object.entries(d))if(!k.startsWith('_'))out[k]=v;
 return out;
}

// Update only fields that still contain the previously generated value.
function reconcile(current,next,key){
 const base=parse(current.gsd_baseline,{});
 const patch={},conflicts=[];
 for(const [k,v] of Object.entries(next)){
  if(same(current[k],v))continue;
  if(Object.prototype.hasOwnProperty.call(base,k)&&same(current[k],base[k]))patch[k]=v;
  else if(!same(base[k],v))conflicts.push(key+': '+k+' was edited in MYGSIS and was kept.');
 }
 return {patch,conflicts};
}

async function publishNative(native,view,{create=false}={}){
 const org=view.organizationId;
 if(view.generated?.isTest&&org===GOLDEN_STATE_ORG)fail('Test and sample drawings cannot be imported into the Golden State operating organization.',403,'test_data');
 let project=await resolveProject(native,org,view);
 if(!project){
  const automatic=!view.mygsisProjectId||view.mygsisProjectId===AUTO_LINK(view.projectId);
  if(!automatic)return {published:false,pending:true,reason:'The linked MYGSIS project has not synchronized to this app yet.'};
  if(!create&&view.mygsisProjectId!==AUTO_LINK(view.projectId))return {published:false,pending:false,reason:'Not linked to a MYGSIS project.'};
  const g=view.generated;
  if(!g)return {published:false,pending:false,reason:'No drawing.'};
  const data={organization_id:org,name:g.project.name||'Project from drawing',client_name:g.project.owner||'Unknown',
   project_type:g.divisions.length===1&&g.divisions[0]==='LV'?'other':'fire_alarm_new_construction',
   status:'planning',description:g.scope.text,gsd_export_id:view.projectId,gsd_created:true,gsd_published:'[]'};
  if(g.project.address)data.address=g.project.address;
  if(g.labor.totalHours!==null)data.labor_hours=g.labor.totalHours;
  if(g.isTest)data.is_test=true;
  project=await native.createProject(org,data,view.projectId);
 }
 const pid=String(project.id);
 if(project.gsd_export_id!==view.projectId){
  await native.updateProject(org,project,{gsd_export_id:view.projectId});
  project={...project,gsd_export_id:view.projectId};
 }
 const content=nativeContent(view);
 const published=new Set(parse(project.gsd_published,[]));
 const result={published:true,mygsisProjectId:pid,tasks:{created:0,updated:0,unchanged:0,retained:0},
  materials:{created:0,updated:0,unchanged:0,retained:0},conflicts:[]};

 for(const [entity,desired,stats] of [['Task',content.tasks,result.tasks],['ProjectMaterial',content.materials,result.materials]]){
  const rows=await native.children(org,entity,pid);
  const existing=new Map();
  for(const r of rows){
   if(r.organization_id&&r.organization_id!==org)fail('MYGSIS record belongs to a different organization.',403,'organization');
   if(r.gsd_project_id!==view.projectId||!r.gsd_key)continue;
   if(existing.has(r.gsd_key)&&!r.deleted_at)fail('Duplicate generated MYGSIS record: '+r.gsd_key,409,'duplicate_record');
   if(!existing.has(r.gsd_key)||!r.deleted_at)existing.set(r.gsd_key,r);
  }
  const creates=[];
  for(const [key,d] of desired){
   const old=existing.get(key);
   if(old?.deleted_at||(!old&&published.has(key))){stats.retained++;continue;}
   if(old)continue;
   const data={organization_id:org,project_id:pid,...cleanGenerated(d),gsd_project_id:view.projectId,gsd_key:key};
   if(entity==='Task'){
    data.status=d._status||'pending';data.progress=d._progress||0;data.priority='medium';
    if(d._assigned)data.assigned_to=d._assigned;
    data.dependencies=[];
   }
   data.gsd_baseline=stable(cleanGenerated(d));
   creates.push(data);
  }
  if(creates.length){
   const made=await native.createMany(org,entity,creates);
   if(!Array.isArray(made)||made.length!==creates.length)fail('MYGSIS did not confirm all created records. Retry to complete the export.',502,'partial');
   for(let i=0;i<made.length;i++){
    const key=made[i].gsd_key||creates[i].gsd_key;
    existing.set(key,{...creates[i],...made[i]});
   }
   stats.created+=creates.length;
  }
  for(const [key,d] of desired){
   const old=existing.get(key);
   if(!old||old.deleted_at)continue;
   published.add(key);
   const next=cleanGenerated(d);
   if(entity==='Task')next.dependencies=d._deps.map(dep=>existing.get('task:'+dep)).filter(x=>x&&!x.deleted_at).map(x=>String(x.id));
   const isNew=creates.some(c=>c.gsd_key===key);
   let patch={},conflicts=[];
   if(isNew){
    if(entity==='Task'&&next.dependencies.length)patch.dependencies=next.dependencies;
   }else{
    const base=parse(old.gsd_baseline,{});
    if(entity==='Task'&&base.dependencies===undefined)base.dependencies=[];
    ({patch,conflicts}=reconcile({...old,gsd_baseline:base},next,key));
   }
   result.conflicts.push(...conflicts);
   const baseline=stable(next);
   if(old.gsd_baseline!==baseline)patch.gsd_baseline=baseline;
   if(Object.keys(patch).length){
    await native.update(org,entity,old,patch);
    if(!isNew)stats.updated++;
   }else if(!isNew)stats.unchanged++;
  }
  for(const [key,old] of existing){
   if(desired.has(key)||old.deleted_at)continue;
   stats.retained++;
   const marker='[Removed from drawing] ';
   if(!String(old.name||'').startsWith(marker)){
    const base=parse(old.gsd_baseline,{});
    const name=marker+old.name;
    await native.update(org,entity,old,{name,gsd_baseline:stable({...base,name})});
   }
  }
 }
 const saved=stable([...published].sort());
 if(project.gsd_published!==saved)await native.updateProject(org,project,{gsd_published:saved});
 return result;
}

// Native records are exchanged by stable generated keys. Dependencies use generated keys in transit.
async function exportNative(native,view){
 const project=await resolveProject(native,view.organizationId,view);
 if(!project)return null;
 const org=view.organizationId,pid=String(project.id);
 const projectData={};
 for(const k of ['name','client_name','project_type','status','description','address'])if(project[k]!==undefined)projectData[k]=project[k];
 const out={projectId:view.projectId,mygsisProjectId:pid,project:projectData,records:[]};
 const tasks=await native.children(org,'Task',pid);
 const ids=new Map(tasks.filter(t=>t.gsd_project_id===view.projectId).map(t=>[String(t.id),t.gsd_key]));
 for(const entity of ['Task','ProjectMaterial']){
  const rows=entity==='Task'?tasks:await native.children(org,entity,pid);
  for(const r of rows){
   if(r.gsd_project_id!==view.projectId||!r.gsd_key)continue;
   if(r.organization_id&&r.organization_id!==org)fail('MYGSIS record belongs to a different organization.',403,'organization');
   const data={};
   for(const k of SYNC_FIELDS[entity])if(r[k]!==undefined)data[k]=clone(r[k]);
   if(entity==='Task'&&Array.isArray(data.dependencies))data.dependencies=data.dependencies.map(d=>ids.get(String(d))||'external:'+d);
   if(entity==='Task'&&data.gsd_baseline){
    const b=parse(data.gsd_baseline,{});
    if(Array.isArray(b.dependencies))b.dependencies=b.dependencies.map(d=>ids.get(String(d))||d);
    data.gsd_baseline=stable(b);
   }
   out.records.push({entity,key:r.gsd_key,deleted:!!r.deleted_at,updated:r.updated_date||r.updated_at||'',data});
  }
 }
 return out;
}

const SYNC_FIELDS={
 Task:['name','description','status','priority','assigned_to','start_date','due_date','progress','dependencies','phase','gsd_baseline'],
 ProjectMaterial:['name','description','category','quantity','unit','unit_cost','supplier','notes','phase_name','gsd_baseline']
};

return {AUTO_LINK,excludedProject,resolveProject,checkNativeLink,nativeContent,publishNative,exportNative,SYNC_FIELDS};
},
"src/ui.js":function(__require){
const {reportSections,toHtml,tasksCsv} = __require("src/report.js");
// Mount the same internal project panel in local MYGSIS, online MYGSIS, or FireCode.
function mountProjectPanel(root,{client,organizationId,getDrawing=null}={}){
 const doc=root.ownerDocument;
 let current=null,busy=false,nativeData=null;
 const el=(tag,text,attrs={})=>{
  const n=doc.createElement(tag);
  if(text!==undefined&&text!==null)n.textContent=String(text);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  return n;
 };
 const status=el('p','',{role:'status'});
 const destination=el('select',null,{'aria-label':'MYGSIS project'});
 destination.append(el('option','Create a new MYGSIS project',{value:''}));
 const list=el('select',null,{'aria-label':'Project'});
 const content=el('div');
 const projectInput=el('input',null,{placeholder:'Project ID','aria-label':'Project ID'});
 const drawingInput=el('input',null,{placeholder:'Drawing ID','aria-label':'Drawing ID'});
 const file=el('input',null,{type:'file',accept:'.json,application/json','aria-label':'Drawing JSON'});
 const crew=el('input',null,{type:'number',min:'1',step:'1',placeholder:'Crew size','aria-label':'Crew size'});
 const hours=el('input',null,{type:'number',min:'0.5',max:'24',step:'0.5',placeholder:'Hours per day','aria-label':'Hours per day'});

 function run(fn){
  return async()=>{
   if(busy)return;
   busy=true;status.textContent='Working…';
   try{await fn();}catch(e){status.textContent=e.message||String(e);}
   finally{busy=false;}
  };
 }
 const button=(text,fn)=>{const b=el('button',text,{type:'button'});b.addEventListener('click',run(fn));return b;};
 async function call(body){
  const r=await client.call({organizationId,...body});
  status.textContent=(r.target==='local'?'Local PC':'Online')+(r.sync?.pending?' — synchronization pending'+(r.sync.reason?': '+r.sync.reason:''):r.sync?.inSync?' — synchronized':'');
  return r.data;
 }
 async function refreshList(){
  const data=await call({action:'list'});
  if(client.native){
   const available=await call({action:'nativeProjects'});
   const previous=destination.value;
   destination.replaceChildren(el('option','Create a new MYGSIS project',{value:''}));
   for(const p of available.projects){
    const o=el('option',p.name,{value:p.id});
    if(p.exportId)o.dataset.exportId=p.exportId;
    destination.append(o);
   }
   destination.value=previous;
  }
  list.replaceChildren(el('option','Select a project',{value:''}));
  for(const p of data.projects)list.append(el('option',(p.name||p.projectId)+' ('+p.completed+'/'+p.tasks+' tasks)',{value:p.projectId}));
  if(current)list.value=current.projectId;
 }
 async function open(projectId){
  current=(await call({action:'get',projectId})).project;
  await loadNative();
  render();
 }
 async function loadNative(){
  nativeData=null;
  if(current&&client.native)nativeData=await call({action:'nativeGet',projectId:current.projectId});
 }
 async function sendDrawing(){
  let projectId=projectInput.value.trim();
  let drawing,context={},sourceProject=null;
  if(getDrawing&&!file.files?.length){
   const d=await getDrawing();
   drawing=d.drawing??d;context=d.context??{};
  }else{
   if(!file.files?.length)throw new Error('Choose a drawing JSON file.');
   drawing=JSON.parse(await file.files[0].text());
   if(drawing?.action==='submit'&&drawing.drawing){context={...(drawing.context||{})};sourceProject=drawing.projectId;drawing=drawing.drawing;}
  }
  const selected=destination.selectedOptions?.[0];
  if(!projectId)projectId=selected?.dataset?.exportId||sourceProject||('drawing-'+crypto.randomUUID());
  if(drawingInput.value.trim())context={...context,drawingId:drawingInput.value.trim()};
  const body={action:'submit',projectId,drawing,context};
  if(destination.value)body.mygsisProjectId=destination.value;
  const sent=await call(body);
  current=sent.project;
  await loadNative();
  render();
  if(sent.published?.pending)throw new Error(sent.published.reason);
  const message=status.textContent;
  await refreshList();status.textContent=message;
 }
 function download(name,text,type){
  const url=URL.createObjectURL(new Blob([text],{type}));
  const a=el('a',null,{href:url,download:name});doc.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function render(){
  content.replaceChildren();
  if(!current)return;
  const p=current,g=p.generated;
  if(!g){content.append(el('p','This project has no drawings.'));return;}
  content.append(el('h2',g.project.name||p.projectId));
  const tools=el('div');
  tools.append(
   button('Download internal report',()=>download('project-export.html',toHtml(p),'text/html')),
   button('Download tasks CSV',()=>download('project-tasks.csv',tasksCsv(p),'text/csv')),
   button('Link to MYGSIS project',async()=>{
    const value=doc.defaultView.prompt('MYGSIS project ID',p.mygsisProjectId||'');
    if(value===null)return;
    current=(await call({action:'link',projectId:p.projectId,mygsisProjectId:value.trim()||null})).project;render();
   })
  );
  content.append(tools);
  const nativeId=p.nativeProjectId||nativeData?.mygsisProjectId;
  if(nativeId){
   const line=el('p','MYGSIS project: ');
   const href=client.projectUrl?client.projectUrl(nativeId):null;
   if(href)line.append(el('a','Open project tasks and materials',{href}));
   else line.append(doc.createTextNode(nativeId));
   content.append(line);
  }else if(p.mygsisProjectId)content.append(el('p','Linked MYGSIS project: '+p.mygsisProjectId));
  if(nativeData?.mygsisProjectId){
   const section=el('details',null,{open:''});section.append(el('summary','MYGSIS project tasks'));
   const table=el('table');table.style.cssText='border-collapse:collapse;width:100%';
   const hr=el('tr');for(const h of ['Task','Status','Progress','Assigned to',''])hr.append(el('th',h));table.append(hr);
   for(const t of nativeData.tasks){
    const tr=el('tr');
    const select=el('select',null,{'aria-label':'MYGSIS status of '+t.name});
    for(const v of ['pending','in_progress','completed','blocked'])select.append(el('option',v.replaceAll('_',' '),{value:v}));
    select.value=t.status||'pending';
    const assigned=el('input',null,{'aria-label':'Assigned to '+t.name});assigned.value=t.assigned_to||'';
    const cells=[el('td',t.name),el('td'),el('td',String(t.progress||0)+'%'),el('td'),el('td')];
    cells[1].append(select);cells[3].append(assigned);
    cells[4].append(button('Save',async()=>{
     const changes={assigned_to:assigned.value};
     if(select.value!==(t.status||'pending'))changes.status=select.value;
     await call({action:'nativeTask',projectId:p.projectId,taskId:t.id,changes});
     await open(p.projectId);
    }));
    for(const c of cells){c.style.cssText='padding:5px;border-bottom:1px solid #eee';tr.append(c);}table.append(tr);
   }
   section.append(table);content.append(section);
   const materials=el('details');materials.append(el('summary','MYGSIS project materials'));
   const mt=el('table');mt.style.cssText='border-collapse:collapse;width:100%';
   const mh=el('tr');for(const h of ['Material','Quantity','Unit','Notes'])mh.append(el('th',h));mt.append(mh);
   for(const m of nativeData.materials){
    const tr=el('tr');for(const v of [m.name,m.quantity??'Unknown',m.unit||'',m.notes||'']){const td=el('td',v);td.style.cssText='padding:5px;border-bottom:1px solid #eee';tr.append(td);}mt.append(tr);
   }
   materials.append(mt);content.append(materials);
  }
  for(const c of p.conflicts.filter(c=>!c.resolved)){
   const box=el('div',null,{role:'alert'});
   box.append(el('p','Concurrent changes to '+c.resources.join(', ')+'. Both versions are retained in the history.'));
   for(const [label,choice] of [['Use earlier change',c.earlierEvent],['Use later change',c.laterEvent]])
    box.append(button(label,async()=>{current=(await call({action:'resolve',projectId:p.projectId,conflictId:c.id,choose:choice})).project;render();}));
   content.append(box);
  }
  const scope=el('details',null,{open:''});scope.append(el('summary','Project scope'));
  const ul=el('ul');for(const line of g.scope.text.split('\n'))ul.append(el('li',line));scope.append(ul);content.append(scope);

  const schedule=el('div');
  crew.value=p.options.crewSize??'';hours.value=p.options.hoursPerDay??'';
  schedule.append(crew,hours,button('Calculate working days',async()=>{
   const options={...p.options,crewSize:crew.value?Number(crew.value):null,hoursPerDay:hours.value?Number(hours.value):null};
   current=(await call({action:'options',projectId:p.projectId,options})).project;render();
  }));
  content.append(schedule);

  for(const s of reportSections(p)){
   const details=el('details');details.append(el('summary',s.title));
   const wrap=el('div');wrap.style.overflow='auto';
   const table=el('table');table.style.cssText='border-collapse:collapse;width:100%';
   const head=el('tr');for(const h of s.headers){const th=el('th',h);th.style.cssText='text-align:left;padding:5px;border-bottom:1px solid #ccc';head.append(th);}
   table.append(head);
   const milestone=g.workflow.milestones.find(m=>'Milestone '+m.order+': '+m.name===s.title);
   if(milestone){const th=el('th','Update');head.append(th);}
   for(const row of s.rows){
    const tr=el('tr');
    for(const c of row){const td=el('td',c);td.style.cssText='padding:5px;border-bottom:1px solid #eee;vertical-align:top';tr.append(td);}
    if(milestone){
     const t=p.tasks.find(t=>t.id===row[0]),td=el('td');
     const select=el('select',null,{'aria-label':'Status of '+t.displayName});
     for(const v of ['pending','in_progress','completed','blocked'])select.append(el('option',v.replaceAll('_',' '),{value:v}));
     select.value=t.status;
     const notes=el('input',null,{placeholder:'Notes','aria-label':'Notes for '+t.displayName});notes.value=t.notes||'';
     td.append(select,notes,button('Save',async()=>{
      const changes={notes:notes.value};
      if(select.value!==t.status)changes.status=select.value;
      current=(await call({action:'task',projectId:p.projectId,taskId:t.id,changes})).project;await loadNative();render();
     }));
     if(t.reviewRequired)td.append(button('Mark reviewed',async()=>{
      current=(await call({action:'task',projectId:p.projectId,taskId:t.id,changes:{reviewRequired:false}})).project;render();
     }));
     tr.append(td);
    }
    table.append(tr);
   }
   wrap.append(table);details.append(wrap);content.append(details);
  }
 }
 list.addEventListener('change',()=>{if(list.value)run(()=>open(list.value))();});
 const form=el('div');
 if(client.native)form.append(destination);
 projectInput.placeholder=client.native?'Export ID (automatic if blank)':'Project ID';
 form.append(projectInput,drawingInput,file,button('Send drawing to MYGSIS',sendDrawing));
 const nav=el('div');nav.append(list,button('Refresh',async()=>{await refreshList();if(current)await open(current.projectId);}),
  button('Synchronize now',async()=>{
   const r=await client.sync();
   if(current)await open(current.projectId);
   await refreshList();
   status.textContent=r.inSync?'Synchronized':'Synchronization pending'+(r.reason?': '+r.reason:'');
  }));
 root.replaceChildren(el('h1','Drawing takeoff and project workflow'),el('p','Internal project information. Not printed on drawing sheets.'),form,nav,status,content);
 return {refresh:refreshList,open};
}

return {mountProjectPanel};
}};
const __cache={};
function __require(k){if(!__cache[k]){if(!__defs[k])throw new Error("Missing module "+k);__cache[k]=__defs[k](__require);}return __cache[k];}
const api={"util":__require("src/util.js"),"adapters":__require("src/adapters.js"),"generate":__require("src/generate.js"),"state":__require("src/state.js"),"service":__require("src/service.js"),"report":__require("src/report.js"),"client":__require("src/client.js"),"ui":__require("src/ui.js")};
if(typeof globalThis!=="undefined"&&globalThis.module&&globalThis.module.exports)globalThis.module.exports=api;else root.GSDProjectExport=api;
})(typeof globalThis!=="undefined"?globalThis:this);