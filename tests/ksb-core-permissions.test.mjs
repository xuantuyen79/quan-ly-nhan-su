import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';
import {gzipSync} from 'node:zlib';
const req=createRequire(import.meta.url),runtime=createRequire(req.resolve('wrangler/package.json',{paths:[process.env.KSB_TEST_RUNTIME||process.cwd()]}));
const {Miniflare,convertV4MiniflareOptions}=runtime('miniflare'),{build}=runtime('esbuild');
const root=resolve(import.meta.dirname,'..'),source=fs.readFileSync(resolve(root,'src/worker.js'),'utf8'),html=fs.readFileSync(resolve(root,'src/phan-mem.html'),'utf8');
const bundle=await build({entryPoints:[resolve(root,'src/worker.js')],bundle:true,write:false,format:'esm',platform:'browser',loader:{'.html':'text','.txt':'text'}});
const hash=s=>createHash('sha256').update(s).digest('hex');
test('CORE permission matrix on isolated Worker and D1; no real accounts',async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2025-09-01',d1Databases:{DB:'core-permission-only'}}));t.after(()=>mf.dispose());await mf.dispatchFetch('https://local.test/api/qt/toi');const db=await mf.getD1Database('DB'),now=Date.now();
 const unit=id=>({id,name:id,ver:1,data:{NV:[{'Mã NV':'P1','Họ và tên':'Synthetic P','Phòng ban':'P'},{'Mã NV':'Q1','Họ và tên':'Synthetic Q','Phòng ban':'Q'}],PB:[{'Tên phòng ban':'P'},{'Tên phòng ban':'Q'}],HD:[{'Mã NV':'P1','Số hợp đồng':'HP'},{'Mã NV':'Q1','Số hợp đồng':'HQ'}]},wf:{punches:{'2026-11':[{ma:'P1'},{ma:'Q1'}]}},acc:{P1:{st:'on'},Q1:{st:'on'}}});
 const A=unit('A'),B=unit('B'),settings={pq:{on:true,roles:[{id:'edit',q:{nv:'s',hd:'s',taisan:'x'},a:{cc:1}},{id:'view',q:{nv:'x'},a:{}},{id:'wifi',q:{ccwifi:'s'},a:{}}],users:[{nv:'EDITOR',role:'edit',dv:[{id:'A'}],pb:[]},{nv:'VIEWER',role:'view',dv:['A'],pb:[]},{nv:'DEPT',role:'edit',dv:[{id:'A'}],pb:['P']},{nv:'CUSTOM',role:'edit',dv:[{id:'A'}],pb:[],qx:{nv:'',taisan:'s'},ax:{cc:0}},{nv:'WIFI',role:'wifi',dv:['A'],pb:[]},{nv:'NOROLE',role:'missing',dv:'all',pb:[]}]}};
 const store=async(k,v,z=0)=>{const text=z?gzipSync(JSON.stringify(v)).toString('base64'):JSON.stringify(v);await db.prepare("INSERT OR REPLACE INTO qt_kv(k,ver,at,nguoi,n,z,size) VALUES (?,1,?,'DEV',1,?,?)").bind(k,now,z,text.length).run();await db.prepare('INSERT OR REPLACE INTO qt_part(k,i,v) VALUES (?,0,?)').bind(k,text).run();};
 await store('settings',settings);await store('units',['A','B']);await store('unit:A',A);await store('unit:B',B);
 for(const ma of ['EDITOR','VIEWER','DEPT','CUSTOM','NOROLE','WIFI']){await db.prepare('INSERT INTO nv(ma,ten,active,created,qt,mk) VALUES (?,?,1,?,?,?)').bind(ma,'Synthetic',now,JSON.stringify({r:ma==='VIEWER'?'view':'edit',t:'DEV'}),'dev-hash-not-used-for-login').run();await db.prepare("INSERT INTO phien(tok,vai,ma,created,last) VALUES (?,'qt',?,?,?)").bind(hash('token-'+ma),ma,now,now).run();}
 await db.prepare("INSERT INTO phien(tok,vai,created,last) VALUES (?,'qt',?,?)").bind(hash('token-SYS'),now,now).run();
 const call=(ma,path,body)=>mf.dispatchFetch('https://local.test/api/qt/'+path,{method:body?'POST':'GET',headers:{cookie:'qtt_qt=token-'+ma,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const put=(ma,k,v,base=1)=>call(ma,'kv',{k,v:JSON.stringify(v),z:0,base});
 await t.test('anonymous denied; system administrator retains all company access',async()=>{assert.equal((await call('NONE','kv?k=unit:A')).status,401);assert.equal((await call('SYS','kv?k=unit:B')).status,200);});
 await t.test('company scope and metadata list; legacy string and object company IDs',async()=>{for(const ma of ['EDITOR','VIEWER']){assert.equal((await call(ma,'kv?k=unit:A')).status,200);assert.equal((await call(ma,'kv?k=unit:B')).status,403);const j=await(await call(ma,'du-lieu')).json();assert.ok(j.list.some(x=>x.k==='unit:A'));assert.ok(!j.list.some(x=>x.k==='unit:B'));}});
 await t.test('role and scope work with both plain and gzip settings',async()=>{
  for(const z of [0,1]) { await store('settings',settings,z);assert.equal((await call('EDITOR','kv?k=unit:A')).status,200);assert.equal((await call('EDITOR','kv?k=unit:B')).status,403);assert.equal((await call('NOROLE','kv?k=unit:A')).status,403); }
  await store('settings',settings);
 });
 await t.test('file reads and listing enforce authoritative company and department ownership, including compressed files',async()=>{
  for(const [id,u,nv,z] of [['a','A','P1',0],['b','B','P1',0],['q','A','Q1',1],['legacy',null,null,0]])await store('kho:'+id,{r:{id,u,nv,name:'DEV file'},b:'REVW'},z);
  await db.prepare("UPDATE qt_kv SET meta=? WHERE k='kho:b'").bind(JSON.stringify({u:'A',name:'forged metadata'})).run();
  await store('unknown-secret',{private:'DEV'});await store('ndhist',[{uid:'B',diff:{private:'DEV'}}]);await store('done',{'B|private':{note:'DEV'}});
  for(const ma of ['EDITOR','VIEWER','WIFI']){assert.equal((await call(ma,'kv?k=kho:a')).status,200);for(const k of ['kho:b','kho:legacy','unknown-secret','ndhist','done'])assert.equal((await call(ma,'kv?k='+k)).status,403,k);const j=await(await call(ma,'du-lieu')).json();assert.ok(j.list.some(x=>x.k==='kho:a'));assert.ok(!j.list.some(x=>['kho:b','kho:legacy','unknown-secret','ndhist','done'].includes(x.k)));assert.equal((await call(ma,'kv?k=settings')).status,200);assert.equal((await call(ma,'kv?k=units')).status,200);}
  assert.equal((await call('DEPT','kv?k=kho:a')).status,200);assert.equal((await call('DEPT','kv?k=kho:q')).status,403);assert.equal((await call('EDITOR','kv?k=kho:q')).status,200);assert.equal((await call('SYS','kv?k=kho:legacy')).status,200);
  const j=await(await call('DEPT','du-lieu')).json();assert.ok(!j.list.some(x=>x.k==='kho:q'));
 });
 await t.test('ownership projection matches payload verification: multipart, duplicate keys, malformed and oversized records',async()=>{
  const rawStore=async(k,text,split=0)=>{
   await db.prepare("INSERT OR REPLACE INTO qt_kv(k,ver,at,nguoi,n,z,size) VALUES (?,1,?,'DEV',?,0,?)").bind(k,now,split?2:1,text.length).run();
   if(split)await db.batch([db.prepare('INSERT INTO qt_part(k,i,v) VALUES (?,1,?)').bind(k,text.slice(split)),db.prepare('INSERT INTO qt_part(k,i,v) VALUES (?,0,?)').bind(k,text.slice(0,split))]);
   else await db.prepare('INSERT INTO qt_part(k,i,v) VALUES (?,0,?)').bind(k,text).run();
  };
  const cases=[
   ['multi',JSON.stringify({b:'DEV',r:{u:'A',nv:'P1'}}),7,true],
   ['lastA','{"r":{"u":"B"},"b":"DEV","r":{"u":"A","nv":"P1"}}',0,true],
   ['lastB','{"r":{"u":"A","nv":"P1"},"b":"DEV","r":{"u":"B"}}',0,false],
   ['notObject',JSON.stringify({r:JSON.stringify({u:'A',nv:'P1'})}),0,false],
   ['lastNull','{"r":{"u":"A","nv":"P1"},"r":null}',0,false],
   ['broken','{"r":{"u":"A","nv":"P1"},"b":',0,false],
   ['large',JSON.stringify({r:{u:'A',nv:'P1'},b:'Y'.repeat(1000001)}),400000,true]
  ];
  for(const [id,text,split] of cases)await rawStore('kho:'+id,text,split);
  const j=await(await call('DEPT','du-lieu')).json();assert.equal(j.ok,true);
  for(const [id,,,allowed] of cases){assert.equal((await call('DEPT','kv?k=kho:'+id)).status,allowed?200:403,id);assert.equal(j.list.some(x=>x.k==='kho:'+id),allowed,id);}
  const changed=structuredClone(A);changed.data.NV[0]['Phòng ban']='Q';await store('unit:A',changed,1);
  const after=await(await call('DEPT','du-lieu')).json();assert.ok(!after.list.some(x=>x.k==='kho:a'));await store('unit:A',A);
 });
 await t.test('Wi-Fi edit cannot write employee identity, credentials, profiles, files, payroll, leave or schedules',async()=>{
  const send=(ma,path,body)=>mf.dispatchFetch('https://local.test/api/sync/'+path,{method:'POST',headers:{cookie:'qtt_qt=token-'+ma,authorization:'Bearer phien','content-type':'application/json'},body:JSON.stringify(body)});
  for(const path of ['nhan-vien','pin','doi-ma','mo-khoa','ho-so','kho-file','kho-xoa','phieu','phieu-tra-loi','don-cap-nhat','lich','hn-xong','dt-kq','unknown'])assert.equal((await send('WIFI',path,{list:[]})).status,403,path);
  assert.equal((await send('WIFI','cong',{list:[],ym:'2026-11'})).status,200);
  assert.equal((await send('WIFI','xm-cap-nhat',{list:[]})).status,200);
  assert.equal((await call('WIFI','kv?k=unit:A')).status,200);
 });
 await t.test('viewer cannot write; editor cannot write another company',async()=>{assert.equal((await put('VIEWER','unit:A',A)).status,403);assert.equal((await put('EDITOR','unit:B',B)).status,403);});
 await t.test('department response contains only permitted employee, contracts, app records; source untouched',async()=>{const j=await(await call('DEPT','kv?k=unit:A')).json(),v=JSON.parse(j.v);assert.deepEqual(v.data.NV.map(x=>x['Mã NV']),['P1']);assert.deepEqual(v.data.HD.map(x=>x['Số hợp đồng']),['HP']);assert.deepEqual(v.wf.punches['2026-11'].map(x=>x.ma),['P1']);assert.equal(v.acc.Q1,undefined);assert.match(String(j.ver),/~P/);assert.equal((await put('DEPT','unit:A',A)).status,403);assert.deepEqual(JSON.parse((await db.prepare("SELECT v FROM qt_part WHERE k='unit:A'").first()).v),A);});
 await t.test('only system administrator may remove a company',async()=>{assert.equal((await call('EDITOR','kv-xoa',{k:'unit:A'})).status,403);assert.equal((await put('EDITOR','units',['B'])).status,403);});
 await t.test('saving an allowed company does not drop out-of-scope company IDs',async()=>{assert.equal((await put('EDITOR','units',['A'])).status,200);assert.deepEqual(JSON.parse((await db.prepare("SELECT v FROM qt_part WHERE k='units'").first()).v),['A','B']);});
 await t.test('non-admin cannot change per-user overrides in settings',async()=>{const forged=structuredClone(settings);forged.pq.users[0].qx={nv:'s',phanquyen:'s'};assert.equal((await put('EDITOR','settings',forged)).status,403);});
 await t.test('unassigned role is denied',async()=>assert.equal((await call('NOROLE','kv?k=unit:A')).status,403));
 await t.test('sync operations respect feature write permission and department read-only restriction',async()=>{const send=ma=>mf.dispatchFetch('https://local.test/api/sync/ho-so',{method:'POST',headers:{cookie:'qtt_qt=token-'+ma,authorization:'Bearer phien','content-type':'application/json'},body:JSON.stringify({list:[]})});assert.equal((await send('EDITOR')).status,200);assert.equal((await send('VIEWER')).status,403);assert.equal((await send('DEPT')).status,403);assert.equal((await send('CUSTOM')).status,200);});
 await t.test('qx is optional; QLTS authorization applies explicit allow/deny without changing role (including server mode where pq.on is false)',async()=>{const {authorizeAssetWriter}=await import('../src/ksb-assets-api.js');await assert.rejects(authorizeAssetWriter(db,{ma:'EDITOR'},'A'),/Không có quyền/);await authorizeAssetWriter(db,{ma:'CUSTOM'},'A');await assert.rejects(authorizeAssetWriter(db,{ma:'CUSTOM'},'B'),/Không có quyền/);const prev=JSON.parse((await db.prepare("SELECT v FROM qt_part WHERE k='settings'").first()).v);const srvMode=structuredClone(prev);srvMode.pq.on=false;await db.prepare("UPDATE qt_part SET v=? WHERE k='settings'").bind(JSON.stringify(srvMode)).run();try{await authorizeAssetWriter(db,{ma:'CUSTOM'},'A');await assert.rejects(authorizeAssetWriter(db,{ma:'EDITOR'},'A'),/Không có quyền/);}finally{await db.prepare("UPDATE qt_part SET v=? WHERE k='settings'").bind(JSON.stringify(prev)).run();}});

 await t.test('QLTS read/write scope, shared KV protection and asset documents use existing taisan right',async()=>{
  const original={...structuredClone(A),ts:{ds:[{id:'asset-A',ma:'DEV-ASSET',ten:'Synthetic',giu:'P1'}],pg:[]}};
  await store('unit:A',original);
  await store('kho:assetdoc',{r:{id:'assetdoc',u:'A',kho:'ts',name:'DEV document'},b:'REVW'});
  for(const ma of ['VIEWER','WIFI','DEPT']){
   const j=await(await call(ma,'kv?k=unit:A')).json();assert.equal(j.ok,true);assert.equal(JSON.parse(j.v).ts,undefined,ma);
   assert.equal((await call(ma,'kv?k=kho:assetdoc')).status,403,ma);
   const list=await(await call(ma,'du-lieu')).json();assert.ok(!list.list.some(x=>x.k==='kho:assetdoc'));
  }
  for(const ma of ['EDITOR','CUSTOM','SYS']){const j=await(await call(ma,'kv?k=unit:A')).json();assert.deepEqual(JSON.parse(j.v).ts,original.ts);assert.equal((await call(ma,'kv?k=kho:assetdoc')).status,200);}
  const edit=structuredClone(original);edit.ts.ds[0].ten='forged';assert.equal((await put('EDITOR','unit:A',edit)).status,403);
  const hr=structuredClone(original);delete hr.ts;hr.info={note:'allowed HR save'};assert.equal((await put('EDITOR','unit:A',hr)).status,200);
  const saved=JSON.parse((await db.prepare("SELECT v FROM qt_part WHERE k='unit:A'").first()).v);assert.deepEqual(saved.ts,original.ts);assert.deepEqual(saved.info,hr.info);
  assert.equal((await put('CUSTOM','unit:A',edit,2)).status,200);
  for(const ma of ['EDITOR','WIFI']){
   assert.equal((await put(ma,'kho:newasset',{r:{u:'A',kho:'ts'},b:'REVW'},0)).status,403);
   assert.equal((await call(ma,'kv-xoa',{k:'kho:assetdoc'})).status,403);
   assert.equal((await put(ma,'kho:assetdoc',{r:{u:'A',kho:'hoso'},b:'replacement'})).status,403);
   const r=await call(ma,'tai-san-nghiep-vu',{unit:'A',requestId:'unauthorized-test',action:'catalogDelete',payload:{ma:'DEV-ASSET'}});assert.equal(r.status,403);
  }
  assert.equal((await call('CUSTOM','tai-san-nghiep-vu',{unit:'B',requestId:'wrong-company-test',action:'catalogDelete',payload:{ma:'DEV-ASSET'}})).status,403);
  // Explicit account denial overrides an editor role; gzip settings remain supported.
  const deny=structuredClone(settings);deny.pq.users.find(x=>x.nv==='CUSTOM').qx.taisan='';await store('settings',deny,1);
  assert.equal(JSON.parse((await(await call('CUSTOM','kv?k=unit:A')).json()).v).ts,undefined);
  await store('settings',settings);await store('unit:A',A);
 });
 assert.deepEqual(JSON.parse((await db.prepare("SELECT v FROM qt_part WHERE k='settings'").first()).v),settings);
 assert.equal((await db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='table' AND name='qt_log'").first()).n,0);
});
test('upstream qx/ax effective role preserves defaults and never mutates base role',()=>{const s=html.slice(html.indexOf('  function pqEff('),html.indexOf('  function pqRaw(')),c={};vm.createContext(c);vm.runInContext(s,c);const role={id:'edit',q:{nv:'s',hd:'x'},a:{cc:1}},before=JSON.stringify(role);assert.equal(c.pqEff(role,{}),role);const e=c.pqEff(role,{qx:{nv:''},ax:{cc:0}});assert.equal(e.q.nv,'');assert.equal(e.q.hd,'x');assert.equal(e.a.cc,0);assert.equal(JSON.stringify(role),before);const sys={sys:1};assert.equal(c.pqEff(sys,{qx:{nv:''}}),sys);});
test('all embedded scripts parse; IndexedDB promise registry remains outside company data',()=>{for(const x of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g))new vm.Script(x[1]);assert.match(html,/WF_PENDING = new WeakMap/);assert.doesNotMatch(html,/u\._wfP/);assert.doesNotMatch(source,/CREATE TABLE IF NOT EXISTS qt_log|MIGRATE_V8/);});
test('upstream sync removes a revoked company from local cache without rewriting permitted unit data',async()=>{
 const A={id:'A',data:{NV:[]},ts:{ds:[{ma:'DEV-ASSET',giu:'KSB0001'}]}},B={id:'B',data:{NV:[]}},store={settings:{pq:{}},units:[A,B],done:{},ndhist:[]};
 const c={SV:{kv:{settings:1,units:1,'unit:A':1,'unit:B':1},base:{'unit:B':'old'},hash:{'unit:B':'old'}},PQ_UI:[],SV_KEYS:['settings','units','done','ndhist'],svKvLoad:()=>{},svApi:async()=>({ok:true,list:['settings','units','unit:A'].map(k=>({k,ver:1}))}),dbGet:async k=>store[k],svRaw:async(k,v)=>{store[k]=v;},svClean:(k,v)=>v,svHash:x=>x,svKvSave:()=>{},svKhoPull:async()=>{}};
 vm.createContext(c);vm.runInContext(html.slice(html.indexOf('  function svPull()'),html.indexOf('  function svKhoPull(')),c);await c.svPull();assert.deepEqual(Array.from(store.units,x=>x.id),['A']);assert.deepEqual(store.units[0],A);assert.equal(c.SV.kv['unit:B'],undefined);assert.equal(c.SV.base['unit:B'],undefined);
});

test('Wi-Fi-only background synchronization still pulls attendance without sending HR, files or schedules',async()=>{
 const calls=[],u={id:'A',wf:{key:'phien',noPin:['P1']},data:{DON:[]}},X={lock:{},v:0};
 const c={HR:{isoToday:()=> '2026-11-29'},p2:n=>String(n).padStart(2,'0'),pqLvl:m=>m==='ccwifi'?'s':'',wfCall:async(u,p,b)=>{calls.push({p,b});return {list:p.startsWith('cham?')?[{ma:'P1',t:0}]:[],ok:true};},wfPeople:()=>{throw Error('must not send HR');},wfMineIdx:()=>({P1:1}),wfIso:()=> '2026-11-29',ccAdd:x=>x,nvIndex:()=>({P1:{}}),ACACHE:{},bcX:()=>X,wfSendCong:async()=>1,wfBsSet:()=>0,xmPull:async()=>0,lcAppSync:()=>{throw Error('must not send schedule');},hsAppSync:()=>{throw Error('must not send files');},wfLog:()=>{},saveUnits:()=>{},nowVn:()=> '2026-11-29',u};
 vm.createContext(c);const a=html.indexOf('  function wfSync0(u) {'),b=html.indexOf('  /* -----',a);vm.runInContext(html.slice(a,b),c);const r=await c.wfSync0(u);
 assert.equal(r.res.cong,1);assert.equal(u.wf.punches['2026-11'][0].ma,'P1');assert.ok(calls.some(x=>x.p.startsWith('cham?')));assert.ok(calls.every(x=>!x.b));assert.deepEqual(u.wf.noPin,['P1']);
});

test('QLTS menu aliases use existing permission matrix and deny iframe reads without rights',()=>{
 const code=html.slice(html.indexOf('  function pqLvl('),html.indexOf('  function pqFirst('));let ctx={role:{q:{taisan:''}},pb:[]};
 const c={pqCtx:()=>ctx,modOf:id=>id==='ts-move'?{assetRoute:'cap-phat',perm:'taisan'}:{id}};vm.createContext(c);vm.runInContext(code,c);
 for(const [right,want] of [['',''],['x','x'],['s','s']]){ctx.role.q.taisan=right;assert.equal(c.pqLvl('taisan'),want);assert.equal(c.pqLvl('ts-move'),want);}
 ctx.pb=['P'];assert.equal(c.pqLvl('ts-move'),'');ctx={role:{sys:1},pb:[]};assert.equal(c.pqLvl('ts-move'),'s');
 assert.match(html,/if\(!pqLvl\('taisan'\)\)throw new Error\('Không có quyền xem tài sản'\)/);
 assert.match(html,/Quản lý tài sản \(toàn bộ chức năng\)/);
});

test('shared HR synchronization omits asset changes for accounts without asset edit permission',()=>{
 const code=html.slice(html.indexOf('  function svClean('),html.indexOf('  function svLabel('));const c={PQ_UI:[],pqLvl:()=> 'x'};vm.createContext(c);vm.runInContext(code,c);const u={id:'A',data:{NV:[]},ts:{ds:[{ma:'DEV'}]}};assert.equal(c.svClean('unit:A',u).ts,undefined);assert.equal(u.ts.ds.length,1);c.pqLvl=()=> 's';assert.deepEqual(c.svClean('unit:A',u).ts,u.ts);
});
