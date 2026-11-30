import {test} from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {resolve} from 'node:path';import {createHash} from 'node:crypto';
import {FAMILY_FIELD,familyPack} from '../src/ksb-family.js';
const req=createRequire(import.meta.url),runtime=createRequire(req.resolve('wrangler/package.json',{paths:[process.env.KSB_TEST_RUNTIME||process.cwd()]})),{Miniflare,convertV4MiniflareOptions}=runtime('miniflare'),{build}=runtime('esbuild');
const bundle=await build({entryPoints:[resolve(import.meta.dirname,'../src/worker.js')],bundle:true,write:false,format:'esm',platform:'browser',loader:{'.html':'text','.txt':'text'}});
const makeFamily=(name='Con DEV',birth='2011-06-15')=>familyPack([{id:'child1',name,birth,relation:'Con đẻ',identity:'PRIVATE_CCCD',address:'PRIVATE_ADDRESS',dependent:false,start:'',end:'',note:'Dữ liệu thử'}],'2026-11-30');
test('family register persists through actual KV with payroll snapshots intact; children report is scoped and sanitized',async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2025-09-01',d1Databases:{DB:'family-dev-only'}}));t.after(()=>mf.dispose());await mf.dispatchFetch('https://local.test/api/qt/toi');const db=await mf.getD1Database('DB'),now=Date.now();
 const person=(code,pb)=>({'Mã NV':code,'Họ và tên':code,'Phòng ban':pb,'Ngày vào làm':'2020-01-01','Số người phụ thuộc':3,'Số con từ 6 tuổi trở xuống':2});
 const A={id:'A',name:'Company A',data:{NV:[person('A1','P'),{...person('A2','Q'),[FAMILY_FIELD]:makeFamily('HIDDEN_CHILD')}],PB:[],HD:[],CC:{}},lgm:{'2026-05':{chot:{at:'2026-06-01'},ovr:{A1:{npt:5}}}},lgcc:{'2026-05':{emp:{A1:{npt:4}}}},lgset:{emp:{A1:{npt:3}}},ts:{ds:[{ma:'UNCHANGED_ASSET'}]}};
 const settings={pq:{on:true,roles:[{id:'hr',q:{nv:'s'},a:{}}],users:[{nv:'EDITOR',role:'hr',dv:['A'],pb:[]},{nv:'DEPT',role:'hr',dv:['A'],pb:['P']},{nv:'DENY',role:'hr',dv:['A'],qx:{nv:''}}]}};
 const store=async(k,v)=>{const text=JSON.stringify(v);await db.prepare("INSERT INTO qt_kv(k,ver,at,nguoi,n,z,size)VALUES(?,1,?,'DEV',1,0,?)").bind(k,now,text.length).run();await db.prepare('INSERT INTO qt_part(k,i,v)VALUES(?,0,?)').bind(k,text).run();};
 await store('settings',settings);await store('units',['A','B']);await store('unit:A',A);await store('unit:B',{id:'B',name:'HIDDEN_COMPANY',data:{NV:[{...person('B1','P'),[FAMILY_FIELD]:makeFamily('HIDDEN_COMPANY_CHILD')}]}});
 for(const ma of ['EDITOR','DEPT','DENY']){await db.prepare('INSERT INTO nv(ma,ten,active,created,qt,mk)VALUES(?,?,1,?,?,?)').bind(ma,ma,now,JSON.stringify({r:'hr'}),'synthetic-hash').run();await db.prepare("INSERT INTO phien(tok,vai,ma,created,last)VALUES(?,'qt',?,?,?)").bind(createHash('sha256').update('dev-'+ma).digest('hex'),ma,now,now).run();}
 const call=(who,path,body)=>mf.dispatchFetch('https://local.test/api/qt/'+path,{method:body?'POST':'GET',headers:{cookie:'qtt_qt=dev-'+who,...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const before=JSON.stringify(A);A.data.NV[0][FAMILY_FIELD]=makeFamily();var register=JSON.parse(A.data.NV[0][FAMILY_FIELD]);register.people.push({...register.people[0],id:'mother',name:'Mẹ DEV',relation:'Mẹ',birth:'1960-01-01',dependent:true,start:'2026-01-01'});A.data.NV[0][FAMILY_FIELD]=JSON.stringify(register);
 const put=await call('EDITOR','kv',{k:'unit:A',base:1,z:0,v:JSON.stringify(A)});assert.equal(put.status,200,await put.clone().text());
 const saved=JSON.parse((await db.prepare("SELECT v FROM qt_part WHERE k='unit:A' AND i=0").first()).v),old=JSON.parse(before);
 assert.equal(saved.data.NV[0]['Số người phụ thuộc'],3);assert.equal(saved.data.NV[0][FAMILY_FIELD],A.data.NV[0][FAMILY_FIELD]);for(const k of ['lgm','lgcc','lgset','ts'])assert.deepEqual(saved[k],old[k]);
 assert.equal((await call('EDITOR','kv',{k:'unit:A',base:1,z:0,v:JSON.stringify(A)})).status,409);
 const response=await call('DEPT','bao-cao?id=KSB_CHILDREN&date=2026-06-01&units=A'),raw=await response.text();assert.equal(response.status,200,raw);for(const secret of ['HIDDEN_CHILD','HIDDEN_COMPANY','PRIVATE_CCCD','PRIVATE_ADDRESS'])assert.ok(!raw.includes(secret),secret);const j=JSON.parse(raw);assert.equal(j.data.total,2);assert.equal(j.data.rows[0].age,14);assert.equal(j.data.rows[0].code,'A1');
 for(const [filter,n] of [['relation=Con',1],['relation=M%E1%BA%B9',1],['registration=unmarked',1],['registration=effective',1]]){const filtered=await(await call('DEPT','bao-cao?id=KSB_CHILDREN&date=2026-06-01&'+filter)).json();assert.equal(filtered.data.total,n);}
 assert.equal((await call('DEPT','bao-cao?id=KSB_CHILDREN&relation=INVALID')).status,400);
 const nov=await(await call('DEPT','bao-cao?id=KSB_CHILDREN&date=2026-11-30')).json();assert.equal(nov.data.rows[0].age,15);
 for(const query of ['id=KSB_CHILDREN&units=B','id=KSB_CHILDREN&dept=Q'])assert.equal((await call('DEPT','bao-cao?'+query)).status,403);
 assert.equal((await call('DENY','bao-cao?id=KSB_CHILDREN')).status,403);
 assert.equal((await call('NONE','bao-cao?id=KSB_CHILDREN')).status,401);
 assert.equal((await call('DEPT','bao-cao?id=KSB_CHILDREN&date=2026-02-30')).status,400);
 // Refresh reads the same NV value; the report never mutates payroll or source data.
 const reload=await(await call('EDITOR','kv?k=unit:A')).json();assert.ok(reload.ok);assert.equal((await db.prepare("SELECT v FROM qt_part WHERE k='unit:A' AND i=0").first()).v,JSON.stringify(saved));
});
