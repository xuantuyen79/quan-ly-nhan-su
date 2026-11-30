import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import fs from 'node:fs';
const root=resolve(import.meta.dirname,'..'),req=createRequire(import.meta.url),runtime=createRequire(req.resolve('wrangler/package.json',{paths:[process.env.KSB_TEST_RUNTIME||process.cwd()]}));
const {Miniflare,convertV4MiniflareOptions}=runtime('miniflare'),{build}=runtime('esbuild');
const source=fs.readFileSync(process.env.KSB_CORE_BENCH_SOURCE||resolve(root,'src/worker.js'),'utf8');
// DEV-only instrumentation: count real D1 statements, reported rows read, and response bytes.
const instrumented=source.replace('export default {','const BENCH_WORKER = {')+`
export default { async fetch(req,env,ctx) {
 const m={queries:0,rows:0,bytes:0};
 const wrap=s=>new Proxy(s,{get(t,p){if(p==='bind')return(...a)=>wrap(t.bind(...a));if(['first','all','run','raw'].includes(p))return async(...a)=>{m.queries++;if(p==='first'){const r=await t.all();m.rows+=r.meta?.rows_read||0;m.bytes+=JSON.stringify(r.results).length;const x=r.results[0]||null;return a.length&&x?x[a[0]]:x;}const r=await t[p](...a);m.rows+=r.meta?.rows_read||0;m.bytes+=JSON.stringify(r.results||r).length;return r;};const v=t[p];return typeof v==='function'?v.bind(t):v;}});
 const db=new Proxy(env.DB,{get(t,p){if(p==='prepare')return q=>wrap(t.prepare(q));const v=t[p];return typeof v==='function'?v.bind(t):v;}});
 const r=await BENCH_WORKER.fetch(req,{...env,DB:db},ctx);const h=new Headers(r.headers);h.set('x-dev-metrics',JSON.stringify(m));return new Response(r.body,{status:r.status,headers:h});
}};`;
const bundle=await build({stdin:{contents:instrumented,resolveDir:resolve(root,'src'),sourcefile:'worker-bench.js'},bundle:true,write:false,format:'esm',platform:'browser',loader:{'.html':'text','.txt':'text'}});
test('DEV du-lieu performance and scope with 50/200/500 synthetic 64 KiB documents',async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2025-09-01',d1Databases:{DB:'core-list-performance-only'}}));t.after(()=>mf.dispose());await mf.dispatchFetch('https://dev.test/api/qt/toi');const db=await mf.getD1Database('DB'),now=Date.now();
 const store=async(k,value,z=0)=>{const v=z?gzipSync(JSON.stringify(value)).toString('base64'):JSON.stringify(value);await db.batch([db.prepare("INSERT OR REPLACE INTO qt_kv(k,ver,at,nguoi,n,z,size) VALUES (?,1,?,'DEV',1,?,?)").bind(k,now,z,v.length),db.prepare('INSERT OR REPLACE INTO qt_part(k,i,v) VALUES (?,0,?)').bind(k,v)]);};
 await store('settings',{pq:{roles:[{id:'reader',q:{nv:'x'}}],users:[{nv:'DEVREADER',role:'reader',dv:['A'],pb:['P']}]}});for(const id of ['A','B'])await store('unit:'+id,{data:{NV:[{'Mã NV':'P1','Phòng ban':'P'},{'Mã NV':'Q1','Phòng ban':'Q'}]}});
 await db.prepare('INSERT INTO nv(ma,ten,active,created,qt,mk) VALUES (?,?,1,?,?,?)').bind('DEVREADER','Synthetic',now,JSON.stringify({r:'reader'}),'unused-dev-hash').run();await db.prepare("INSERT INTO phien(tok,vai,ma,created,last) VALUES (?,'qt','DEVREADER',?,?)").bind(createHash('sha256').update('dev-reader').digest('hex'),now,now).run();
 let seeded=0;const report=[];
 for(const count of [50,200,500]){
  for(let i=seeded;i<count;i++)await store('kho:DEV'+i,{r:{id:'DEV'+i,u:i%2?'B':'A',nv:i%4===0?'P1':'Q1',name:'DEV synthetic'},b:'Y'.repeat(65536)},i%10===0?1:0);seeded=count;
  const runs=[];for(let n=0;n<3;n++){const start=performance.now();const r=await mf.dispatchFetch('https://dev.test/api/qt/du-lieu',{headers:{cookie:'qtt_qt=dev-reader'}});const j=await r.json();assert.equal(r.status,200);assert.equal(j.ok,true);assert.equal(j.list.filter(x=>x.k.startsWith('kho:')).length,Math.ceil(count/4));assert.ok(!j.list.some(x=>x.k==='unit:B'));assert.deepEqual(j.list.filter(x=>x.k.startsWith('kho:')).map(x=>x.k).sort(),Array.from({length:Math.ceil(count/4)},(_,i)=>'kho:DEV'+(i*4)).sort());const metrics=JSON.parse(r.headers.get('x-dev-metrics'));if(!process.env.KSB_CORE_BENCH_SOURCE){assert.ok(metrics.queries<count,'avoid per-file query pattern for normal documents');assert.ok(metrics.rows<count*4.5+11,'D1 reads stay below the measured original path');assert.ok(metrics.bytes<count*1024,'do not return document bodies to Worker for normal list authorization');}runs.push({ms:Math.round(performance.now()-start),...metrics});}
  report.push({documents:count,uncompressedKiB:count*64,runs});
 }
 console.log('DEV_LIST_BENCH '+JSON.stringify(report));
 if(process.env.KSB_CORE_BENCH_REPORT)fs.writeFileSync(process.env.KSB_CORE_BENCH_REPORT,JSON.stringify(report,null,2));
});
