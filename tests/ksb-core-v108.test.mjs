import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {coreDocumentAllowed,coreUnitView,coreUnitGuard} from '../src/ksb-core-v108.js';
import {branchMigrationPlan,applyBranchMigration} from '../tools/core-branch-migration.mjs';
const html=readFileSync(new URL('../src/phan-mem.html',import.meta.url),'utf8'),worker=readFileSync(new URL('../src/worker.js',import.meta.url),'utf8'),app=readFileSync(new URL('../src/app.html',import.meta.url),'utf8');
const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
function fn(name,source=html){const a=source.indexOf('function '+name+'(');assert.ok(a>=0,name);const lineEnd=source.indexOf('\n',a); if(/\}\s*(?:\/\/.*)?$/.test(source.slice(a,lineEnd)))return source.slice(a,lineEnd); const end=source.indexOf('\n  }',a);assert.ok(end>a,name);return source.slice(a,end+4);}
function ctx(extra={}) {const c=vm.createContext({console,Blob,Uint8Array,Uint16Array,Uint32Array,Int32Array,TextEncoder,TextDecoder,atob,btoa,...extra});vm.runInContext(scripts[0]+scripts[4]+scripts[5]+scripts[6],c);return c;}
const scope=(q={},pb=[])=>({sys:false,q,pb,dv:['A'],can:mods=>!pb.length&&mods.some(m=>q[m]==='s')});
test('new feature data: default deny, read/edit, department restriction and hidden-field preservation',()=>{
 const u={id:'A',data:{NV:[]},bn:{ds:[{id:'REPORT'}]},bh:{tg:{'2026-12':{rows:[]}},tk:[{id:'D02'}],cfg:{kk:'cong',legacy:'keep'}},ts:{ds:[]}};
 const hidden=coreUnitView(scope({nv:'s'}),structuredClone(u));assert.equal(hidden.bn,undefined);assert.equal(hidden.bh.tg,undefined);assert.equal(hidden.bh.cfg.kk,undefined);assert.equal(hidden.bh.cfg.legacy,'keep');
 coreUnitGuard(scope({nv:'s'}),hidden,u);assert.deepEqual(hidden,u);
 assert.throws(()=>coreUnitGuard(scope({nv:'s'}),{...u,bn:{ds:[]}},u),/bcnn/);
 assert.throws(()=>coreUnitGuard(scope({bcnn:'x'}),{...u,bn:{ds:[]}},u),/bcnn/);
 assert.doesNotThrow(()=>coreUnitGuard(scope({bcnn:'s'}),{...u,bn:{ds:[]}},u));
 const viewed=coreUnitView(scope({bcnn:'x',bhtg:'x'}),structuredClone(u));assert.deepEqual(viewed,u);
 assert.equal(coreUnitView(scope({bcnn:'s'},['Dept']),structuredClone(u)).bn,undefined);
});
test('report files obey feature rights independent of unrelated edit rights',()=>{
 for(const [k,mod]of [['bn','bcnn'],['bnmau','bcnn'],['bhtk','bhtg']]){assert.equal(coreDocumentAllowed(scope({nv:'s'}),{kho:k}),false);assert.equal(coreDocumentAllowed(scope({[mod]:'x'}),{kho:k}),true);assert.equal(coreDocumentAllowed(scope({[mod]:'x'}),{kho:k},true),false);assert.equal(coreDocumentAllowed(scope({[mod]:'s'}),{kho:k},true),true);assert.equal(coreDocumentAllowed(scope({[mod]:'s'},['P']),{kho:k}),false);}
});
test('upstream daily allowance modes do not silently satisfy KSB half-day meal rule or change existing defaults',()=>{
 const c=ctx({ccHours:()=>4});vm.runInContext(fn('lgDayQty'),c);
 const days={a:{type:'work',cong:1},b:{type:'work',cong:.5},c:{type:'leave',cong:1},d:{type:'holiday',cong:1},e:{type:'work',cong:1,src:'out'}};
 assert.equal(c.lgDayQty({days},{nd:'full'}).q,1);assert.equal(c.lgDayQty({days},{nd:'hours',minH:8}).noT,1);
 assert.ok(html.includes("it.nd === 'full' || it.nd === 'hours'"));assert.ok(!html.includes("price = 40000"));
 // Half-day -> full 40,000 meal is explicitly NOT enabled by an automatic data change.
 assert.ok(!worker.includes('UPDATE lgm'));
});
test('branch cleaner validates allowed branches and weekdays without changing attendance authorization',()=>{
 const c=vm.createContext({ISO_RE:/^\d{4}-\d{2}-\d{2}$/,MA_RE:/^[A-Z0-9]+$/});
 for(const name of ['lichClean','cnClean','caDowOk']){const a=worker.indexOf('function '+name+'('),b=worker.indexOf('\n}',a)+2;vm.runInContext(worker.slice(a,b),c);}
 const L=c.lichClean({ca:[{id:'S',cn:['A'],dow:[1],vao:'07:30',ra:'16:30'}],cn:[{id:'A',ten:'A'},{id:'B',ten:'B'}],mo:[],sx:['DEV1']});
 assert.equal(c.cnClean(L,'S',{S:['A','A','B','FORGED']},'2026-12-07',false),'{"S":["A"]}');assert.equal(c.cnClean(L,'S',{S:'B'},'',true),null);assert.equal(c.caDowOk(L,'S','2026-12-07'),'');assert.equal(c.caDowOk(L,'S','2026-12-08'),'S');
 const punch=worker.slice(worker.indexOf("if (r === 'cham'"),worker.indexOf("if (r === 'cham'" )+12000);assert.ok(!punch.includes('cnClean'));assert.ok(!punch.includes('dk_ca'));
});
test('appendix batch cannot bypass existing contract/structure edit rights',()=>{
 const before={data:{PL:[],LS:[]},lgcc:{'2026-12':{emp:{DEV1:{cb:100}}}}};
 for(const change of [{data:{PL:[{'Số phụ lục':'FORGED'}],LS:[]}}, {data:{PL:[],LS:[{'Mã NV':'DEV1'}]}}, {lgcc:{'2026-12':{emp:{DEV1:{cb:200}}}}}])assert.throws(()=>coreUnitGuard(scope({bhltt:'s'}),{...structuredClone(before),...change},before),/Không có quyền/);
 const allowed={data:{PL:[{'Số phụ lục':'DEV'}],LS:[]},lgcc:{'2026-12':{emp:{DEV1:{cb:200}}}}};assert.doesNotThrow(()=>coreUnitGuard(scope({bhltt:'s',hd:'s',cocau:'s'}),allowed,before));
});
test('upstream minimum wage proposals preserve effective-day snapshots, skip hourly/manual cases and round percentages',()=>{
 const c=ctx({dcVung:()=>0,dcLtAt:()=>({v:[5700000],h:[27400]}),dcPrevDay:()=> '2026-12-31',dcLd:e=>e['Loại lao động']||'',dcSal:(_u,id,at)=>({cb:id==='LOW'?5300000:at==='2026-12-31'?5300000:6000000,E:{}})});
 vm.runInContext(fn('dcRows')+fn('dcNew'),c);
 const u={data:{NV:['LOW','DONE'].map(id=>({'Mã NV':id,'Họ và tên':id,'Ngày vào làm':'2020-01-01'})),HD:[]}};
 const before=JSON.stringify(u),r=c.dcRows(u,'2027-01-01');assert.equal(r.rows.find(x=>x.id==='LOW').need,400000);assert.equal(r.rows.find(x=>x.id==='DONE').st,'done');assert.equal(JSON.stringify(u),before);
 const row=r.rows.find(x=>x.id==='LOW');assert.equal(c.dcNew({mode:'min'},row),5700000);assert.equal(c.dcNew({mode:'pct',pct:10,rd:100000},row),5900000);assert.equal(c.dcNew({mode:'min'},{...row,part:true}),0);
});
test('insurance suggestions identify increase/decrease/change and preserve source records',()=>{
 const c=ctx({dcLast:ym=>ym+'-30',dcAddM:()=> '2026-11',dcIn:(_u,id,day)=>id==='ADD'?day.startsWith('2026-12'):id==='REMOVE'?day.startsWith('2026-11'):true,dcPerson:(_u,id)=>({id,name:id,bhxh:''}),DC_EFY:{tang:{hf:{'Tăng người tham gia':['TM','TD']}},giam:{hf:{'Giảm người tham gia':['GH1']}}},lgIso:x=>x,dcVn:x=>x,dcSal:(_u,id,day)=>({base:id==='CHANGE'&&day.startsWith('2026-12')?6000000:5000000}),dcDocOf:()=>null,fmtInt:String});vm.runInContext(fn('dcSuggest'),c);
 const u={data:{NV:['ADD','REMOVE','CHANGE','SAME'].map(id=>({'Mã NV':id}))}},before=JSON.stringify(u),rows=c.dcSuggest(u,'2026-12');assert.deepEqual(Array.from(rows,r=>r.k),['tang','giam','dc']);assert.equal(rows.find(r=>r.id==='CHANGE').old,5000000);assert.equal(JSON.stringify(u),before);
});
test('government report deadline respects start date, leap year, submission state and reminders',()=>{
 const c=ctx({bnIso:(y,md)=>y+'-'+md,bnAdd:(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10),bnOf:u=>u.bn,bnNop:()=>null,bnDraft:()=>null,refDate:()=> '2026-12-04',bnDays:(a,b)=>(Date.parse(b)-Date.parse(a))/864e5,bnVn:x=>x});vm.runInContext(fn('bnKys')+fn('bnSkip')+fn('bnState'),c);
 const L={id:'pli',nhac:[15,3],ky:[{k:'N',t:'Năm',tu:'01-01',den:'11-30',han:'12-05',truoc:1}]},K=c.bnKys(L,2026)[0];assert.equal(K.last,'2026-12-04');assert.equal(c.bnState({bn:{tu:'2026-12-04'}},K).t,'Hạn cuối hôm nay');assert.equal(c.bnState({bn:{tu:'2026-12-05'}},K).skip,1);c.bnNop=()=>({nop:{ngay:'2026-12-04'}});assert.equal(c.bnState({bn:{}},K).done,1);
});

test('Word packaging supports landscape reports, resets orientation, and preserves image payloads',async()=>{
 const c=ctx({DOCX_LAND:true,DOCX_MEDIA:[{id:'rIdImg1',f:'image1.png',bin:new Uint8Array([1,2,3])}],DOCX_HDR:''});vm.runInContext(fn('docxBlob'),c);
 const z=c.fflate.unzipSync(new Uint8Array(await c.docxBlob('<w:p/>').arrayBuffer()));const doc=new TextDecoder().decode(z['word/document.xml']);assert.ok(doc.includes('landscape'));assert.deepEqual(Array.from(z['word/media/image1.png']),[1,2,3]);assert.equal(c.DOCX_LAND,false);
 const z2=c.fflate.unzipSync(new Uint8Array(await c.docxBlob('<w:p/>').arrayBuffer()));assert.ok(!new TextDecoder().decode(z2['word/document.xml']).includes('landscape'));
});
test('appendix Word resolves the upstream per-document helper for both default and saved custom text',()=>{
 let saves=0;const c=ctx({nowVn:()=> '04/12/2026 09:10',saveUnits:()=>{saves++;},log:()=>{},tplDoc:()=> '<p>DEFAULT</p>'});for(const n of ['hdDocOf','hdDocSet','hdSrc','plSrc'])vm.runInContext(fn(n),c);
 const u={ver:1},x={'Số phụ lục':'DEV-PL'},h={'Số hợp đồng':'DEV-PL'};assert.equal(c.plSrc(u,x,{}),'<p>DEFAULT</p>');c.hdDocSet(u,'DEV-PL',{html:'<p>CUSTOM</p>',tp:'DEV'});assert.equal(c.plSrc(u,x,{}),'<p>CUSTOM</p>');assert.equal(c.hdSrc(u,h,{}),'<p>CUSTOM</p>');assert.equal(saves,1);assert.equal(u.ver,2);
});
test('batch Word ZIP runs upstream exporter and contains a valid DOCX without mutating source records',async()=>{
 let resolve,reject,blob;const complete=new Promise((a,b)=>{resolve=a;reject=b;}),x={'Mã NV':'DEV1','Họ và tên':'Synthetic','Số phụ lục':'DEV-PL'},u={name:'SYNTHETIC'},before=JSON.stringify([u,x]);
 const c=ctx({DOCX_LAND:false,DOCX_MEDIA:[],DOCX_HDR:'',busy:()=>({done(){}}),dcPlPick:()=>({x,h:{},tp:{}}),plXml:()=>'<w:p><w:r><w:t>Synthetic appendix</w:t></w:r></w:p>',shortUnit:s=>s,toast:()=>{},showErr:(_t,e)=>reject(e),setTimeout:()=>{},URL:{createObjectURL:b=>{blob=b;return 'blob:synthetic';},revokeObjectURL(){}},document:{createElement:()=>({click(){resolve();},remove(){}}),body:{appendChild(){}}}});
 for(const n of ['docxBlob','plDocName','dcPlZip'])vm.runInContext(fn(n),c);c.dcPlZip(u,['DEV-PL']);await complete;const bytes=new Uint8Array(await blob.arrayBuffer()),zip=c.fflate.unzipSync(bytes),names=Object.keys(zip);assert.equal(names.length,1);assert.ok(names[0].endsWith('.docx'));const doc=c.fflate.unzipSync(zip[names[0]]);assert.ok(new TextDecoder().decode(doc['word/document.xml']).includes('Synthetic appendix'));assert.equal(JSON.stringify([u,x]),before);if(process.env.KSB_REVIEW_OUTPUT)writeFileSync(process.env.KSB_REVIEW_OUTPUT+'/Phu_luc_batch_DEV.zip',bytes);
});
test('bank/cash payment source uses only locked amounts and leaves snapshot unchanged',()=>{
 const lock={rows:[{id:'DEV1',name:'DEV',pay:12345}]},u={lgm:{'2026-12':{lock}}},before=JSON.stringify(u);const c=ctx({clNv:()=>({DEV1:{'Số tài khoản':'001 234','Ngân hàng':'DEV BANK'}})});vm.runInContext(fn('clSrc'),c);const rows=c.clSrc(u,'2026-12');assert.equal(rows[0].amt,12345);assert.equal(rows[0].stk,'001234');assert.equal(c.clSrc(u,'2026-11').length,0);assert.equal(JSON.stringify(u),before);
});
test('01/PLI and D02-LT use real XLSX export, merged templates and synthetic row data',async()=>{
 let out;const c=ctx({bnLoai:()=>({ngan:'01/PLI'}),bnFile:()=> '01PLI_DEV.xlsx',dcMy:s=>s,dcTkName:()=> 'D02_DEV.xlsx',dcTkNgay:()=> 'ngày 04 tháng 12 năm 2026',shortUnit:s=>s,HR:{stripAcc:s=>s},log:()=>{},toast:()=>{},setTimeout:()=>{},URL:{createObjectURL:b=>{out=b;return 'blob:dev';},revokeObjectURL:()=>{}},document:{createElement:()=>({click(){},remove(){}}),body:{appendChild(){}}}});
 for(const name of ['bnPliXlsxStd','dcTkXlsx'])vm.runInContext(fn(name),c);
 vm.runInContext(html.match(/  var BN_PLI_W = .*;/)[0]+html.match(/  var DC_TK_N = .*;/)[0],c);
 const u={name:'Công ty giả lập'},p=Array.from({length:27},()=> '');p[0]=1;p[1]='NHÂN VIÊN DEV';
 c.bnPliXlsxStd(u,{loai:'pli',pli:{info:{ten:u.name},rows:[p]}});assert.ok(out instanceof Blob);let z=c.fflate.unzipSync(new Uint8Array(await out.arrayBuffer()));let text=new TextDecoder().decode(z['xl/worksheets/sheet1.xml']);assert.ok(text.includes('NHÂN VIÊN DEV'));assert.ok(text.includes('mergeCells'));if(process.env.KSB_REVIEW_OUTPUT)writeFileSync(process.env.KSB_REVIEW_OUTPUT+'/01PLI_DEV.xlsx',new Uint8Array(await out.arrayBuffer()));
 c.dcTkXlsx(u,{so:'DEV-D02',ngay:'2026-12-04',info:{ten:u.name},rows:[]});assert.ok(out instanceof Blob);z=c.fflate.unzipSync(new Uint8Array(await out.arrayBuffer()));assert.ok(z['xl/workbook.xml']);text=new TextDecoder().decode(z['xl/worksheets/sheet1.xml']);assert.ok(text.includes('DEV-D02'));assert.ok(text.includes('mergeCells'));if(process.env.KSB_REVIEW_OUTPUT)writeFileSync(process.env.KSB_REVIEW_OUTPUT+'/D02LT_DEV.xlsx',new Uint8Array(await out.arrayBuffer()));
});
test('batch appendices never update approved structures or locked payroll periods',()=>{const c=ctx();vm.runInContext(fn('dcStructureLocked'),c);for(const u of [{lgcc:{'2026-11':{duyet:1}}},{lgm:{'2026-11':{lock:{rows:[{pay:123}]}}}}]){const before=JSON.stringify(u);assert.equal(c.dcStructureLocked(u,'2026-11'),true);assert.equal(c.dcStructureLocked(u,'2026-12'),false);assert.equal(JSON.stringify(u),before);}assert.ok(html.includes('if (dcStructureLocked(u, k))'));});

test('all inline scripts parse; new modules are in existing permission editor and no QLTS source changes',()=>{for(const s of scripts)new vm.Script(s);new vm.Script([...app.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)][0][1]);for(const m of ['bcnn','bhltt','bhtg'])assert.ok(html.includes("id: '"+m+"'"));assert.ok(html.includes("!m.assetRoute"));assert.ok(!worker.includes('MIGRATE_V10'));});

test('isolated Worker/D1: migration, branch registration, module APIs and cross-company deny',async t=>{
 const req=createRequire(import.meta.url),runtime=createRequire(req.resolve('wrangler/package.json',{paths:[process.env.KSB_TEST_RUNTIME||process.cwd()]})),{build}=runtime('esbuild'),{Miniflare,convertV4MiniflareOptions}=runtime('miniflare');
 const bundle=await build({entryPoints:[new URL('../src/worker.js',import.meta.url).pathname],bundle:true,write:false,format:'esm',platform:'browser',loader:{'.html':'text','.txt':'text'}}),mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2025-09-01',d1Databases:{DB:'v108-synthetic-only'}}));t.after(()=>mf.dispose());await mf.dispatchFetch('https://dev.test/api/qt/toi');const db=await mf.getD1Database('DB'),now=Date.now();
 const call=(ma,path,body)=>mf.dispatchFetch('https://dev.test/api/qt/'+path,{method:body?'POST':'GET',headers:{cookie:'qtt_qt=dev-'+ma,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const store=async(k,v)=>{const s=JSON.stringify(v);await db.prepare("INSERT OR REPLACE INTO qt_kv(k,ver,at,nguoi,n,z,size)VALUES(?,1,?,'DEV',1,0,?)").bind(k,now,s.length).run();await db.prepare('INSERT OR REPLACE INTO qt_part(k,i,v)VALUES(?,0,?)').bind(k,s).run();};
 await db.prepare("INSERT INTO cfg(k,v)VALUES('ql_pin','DEV-config')").run();
 const settings={pq:{on:true,roles:[{id:'none',q:{nv:'s'}},{id:'view',q:{nv:'x',bcnn:'x',bhtg:'x'}},{id:'edit',q:{nv:'s',bcnn:'s',bhtg:'s',bhltt:'s'}}],users:['NONE','VIEW','EDIT'].map((nv,i)=>({nv,role:['none','view','edit'][i],dv:['A'],pb:[]}))}};
 await store('settings',settings);await store('units',['A','B']);const unit={id:'A',name:'Synthetic A',data:{NV:[],HD:[],PL:[]},bn:{ds:[{id:'REPORT'}]},bh:{tg:{},tk:[],cfg:{kk:'cong'}}};await store('unit:A',unit);await store('unit:B',{...unit,id:'B'});
 for(const ma of ['NONE','VIEW','EDIT']){await db.prepare('INSERT INTO nv(ma,ten,active,created,qt,mk)VALUES(?,?,1,?,?,?)').bind(ma,'Synthetic',now,JSON.stringify({r:'edit'}),'DEV-not-used').run();await db.prepare("INSERT INTO phien(tok,vai,ma,created,last)VALUES(?,'qt',?,?,?)").bind(createHash('sha256').update('dev-'+ma).digest('hex'),ma,now,now).run();}
 await db.prepare("INSERT INTO phien(tok,vai,created,last)VALUES(?,'qt',?,?)").bind(createHash('sha256').update('dev-SYS').digest('hex'),now,now).run();
 const sync=(ma,path,body)=>mf.dispatchFetch('https://dev.test/api/sync/'+path,{method:body?'POST':'GET',headers:{cookie:'qtt_qt=dev-'+ma,authorization:'Bearer phien','content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 await t.test('legacy schedule works before optional migration',async()=>{assert.equal((await sync('SYS','lich',{cfg:{ca:[{id:'S',ten:'DEV',vao:'07:30',ra:'16:30'}],kh:[],mo:[],sx:['DEV1']},ky:[{a:'2026-12-01',b:'2026-12-01',key:'OLD'}],list:[{ma:'DEV1',d:{'2026-12-01':'S'}}]})).status,200);});
 await t.test('explicit migration is idempotent, retains old rows and does not auto-run at startup',async()=>{await db.prepare("INSERT OR IGNORE INTO lich(ma,ngay,ca,ky)VALUES('DEV1','2026-12-01','S','OLD')").run();assert.equal((await branchMigrationPlan(db)).length,2);await applyBranchMigration(db);assert.equal((await branchMigrationPlan(db)).length,0);assert.equal((await applyBranchMigration(db)).length,0);const r=await db.prepare("SELECT * FROM lich WHERE ma='DEV1'").first();assert.equal(r.ca,'S');assert.equal(r.cn,null);});
 await t.test('multi-branch employee registration and shared schedule persist after reload without branch punch restrictions',async()=>{
  const day=new Date(now+7*3600000).toISOString().slice(0,10),cfg={ca:[{id:'S',ten:'DEV shift',vao:'07:30',ra:'16:30',cn:['A','B']}],cn:[{id:'A',ten:'Branch A'},{id:'B',ten:'Branch B'}],kh:[],mo:[{key:'DEV',a:day,b:day,han:day}],sx:['DEV1'],mode:'nv'};
  assert.equal((await sync('SYS','lich',{cfg,ky:[],list:[]})).status,200);
  await db.prepare("INSERT INTO nv(ma,ten,active,created)VALUES('DEV1','Synthetic employee',1,?)").bind(now).run();await db.prepare("INSERT INTO phien(tok,vai,ma,created,last)VALUES(?,'nv','DEV1',?,?)").bind(createHash('sha256').update('dev-EMP').digest('hex'),now,now).run();
  const emp=(path,body)=>mf.dispatchFetch('https://dev.test/api/'+path,{method:body?'POST':'GET',headers:{cookie:'qtt_nv=dev-EMP','content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  const response=await emp('dang-ky-ca',{d:{[day]:'S'},c:{[day]:{S:['A','B']}}});assert.equal(response.status,200,await response.clone().text());const saved=await db.prepare("SELECT cn FROM dk_ca WHERE ma='DEV1' AND ngay=?").bind(day).first();assert.deepEqual(JSON.parse(saved.cn),{S:['A','B']});
  const state=await(await emp('trang-thai')).json();assert.equal(state.lich.cn.length,2);assert.deepEqual(state.lich.dk[0].cn,{S:['A','B']});
 });
 await t.test('new report payload is hidden without rights; view allowed; company B remains denied',async()=>{let j=await(await call('NONE','kv?k=unit:A')).json();assert.equal(JSON.parse(j.v).bn,undefined);j=await(await call('VIEW','kv?k=unit:A')).json();assert.equal(JSON.parse(j.v).bn.ds[0].id,'REPORT');assert.equal((await call('EDIT','kv?k=unit:B')).status,403);});
 await t.test('forged new-feature edits rejected; unrelated employee sync preserves hidden data',async()=>{assert.equal((await call('NONE','kv',{k:'unit:A',v:JSON.stringify({...unit,bn:{ds:[]}}),base:1})).status,403);const proposed=structuredClone(unit);delete proposed.bn;delete proposed.bh.tg;delete proposed.bh.tk;delete proposed.bh.cfg.kk;assert.equal((await call('NONE','kv',{k:'unit:A',v:JSON.stringify(proposed),base:1})).status,200);const j=await(await call('EDIT','kv?k=unit:A')).json();assert.equal(JSON.parse(j.v).bn.ds[0].id,'REPORT');});
 await t.test('report-file list/read/write enforce module, company and existing ownership',async()=>{await store('kho:dev-report',{r:{id:'dev-report',u:'A',kho:'bn'},b:'REVW'});assert.equal((await call('NONE','kv?k=kho:dev-report')).status,403);assert.equal((await call('VIEW','kv?k=kho:dev-report')).status,200);assert.equal((await call('NONE','kv',{k:'kho:forged',v:JSON.stringify({r:{u:'A',kho:'bn'},b:'REVW'}),force:1})).status,403);assert.equal((await call('EDIT','kv',{k:'kho:new',v:JSON.stringify({r:{u:'A',kho:'bn'},b:'REVW'}),force:1})).status,200);});
 await t.test('no implicit employee-menu configuration or office IP rights from new module',async()=>{assert.equal((await call('EDIT','kv',{k:'settings',v:JSON.stringify({...settings,appHide:{hoc:1}}),base:1})).status,403);assert.equal((await mf.dispatchFetch('https://dev.test/api/sync/ip-dd',{method:'POST',headers:{cookie:'qtt_qt=dev-EDIT',authorization:'Bearer phien','content-type':'application/json'},body:JSON.stringify({dd:'FORGED',ips:['127.0.0.1']})})).status,403);assert.equal((await db.prepare('SELECT COUNT(*) n FROM ip_vp').first()).n,0);});
});
