import {test} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../src/phan-mem.html',import.meta.url),'utf8');
function cut(a,b){const i=html.indexOf(a),j=html.indexOf(b,i);assert.ok(i>=0&&j>i);return html.slice(i,j);}
function setup(){
 const store=new Map(),c=vm.createContext({ACTS:{},KHO:{ready:true,meta:[]},SV:{me:{id:'DEV'}},Promise,Date,Error,cmp:(a,b)=>String(a).localeCompare(String(b)),HR:{parseVn:()=>null,stripAcc:v=>String(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"")},pqRoNow:()=>false,svState(){},toast(){},logErr(_m,e){throw e;},FileReader:class{readAsDataURL(){this.result='data:application/pdf;base64,JVBERg==';this.onload();}}});
 c.khoTx=async(_mode,fn)=>{const out=fn({put:r=>store.set(r.id,structuredClone(r)),delete:id=>store.delete(id),getAll:()=>({result:[...store.values()].map(x=>structuredClone(x))})});return out?.result??out;};
 c.svApi=async()=>({ok:true,ver:2});
 vm.runInContext(cut('  var DOC_DEF =',"  ACTS['gt-types']")+cut('  function metaOf(', '  function khoLoad(')+cut('  function khoPut(', '  function khoClear(')+cut('  function svKhoPull(', '  function svKhoGet('),c);
 const u={id:'DEV',docTypes:['Sơ yếu lý lịch'],data:{GT:[]}},e={'Mã NV':'DEV1'};
 const file={id:'f1',u:'DEV',nv:'DEV1',kho:'hoso',ref:'Sơ yếu lý lịch',size:123,at:'2026-11-30T01:00:00Z',blob:{synthetic:true}};
 return {c,store,u,e,file,status:()=>c.docsOf(u,e)[0].st};
}
test('confirmed file changes missing to submitted without modifying GT/catalog',async()=>{const {c,u,file,status}=setup(),before=JSON.stringify(u);assert.equal(status(),'miss');await c.khoPut(file);assert.equal(status(),'ok');assert.equal(JSON.stringify(u),before);assert.equal(c.KHO.meta.length,1);assert.equal(c.KHO.meta[0]._pending,undefined);});
test('manual submitted without file and not-applicable remain unchanged',()=>{const {u,status}=setup();u.data.GT=[{'Mã NV':'DEV1','Sơ yếu lý lịch':'Đã nộp'}];assert.equal(status(),'ok');u.data.GT[0]['Sơ yếu lý lịch']='Không áp dụng';assert.equal(status(),'na');});
test('wrong company, employee, type, empty or pending file never satisfies submission',()=>{for(const patch of [{u:'OTHER'},{nv:'OTHER'},{ref:'OTHER'},{kho:'hd'},{size:0},{_pending:true},{_sv:0}]){const {c,file,status}=setup();c.KHO.meta=[{...file,_sv:1,...patch}];assert.equal(status(),'miss',JSON.stringify(patch));}});
test('rejected upload retains local file but cannot claim server submission',async()=>{const {c,store,file,status}=setup();c.svApi=async()=>({ok:false,loi:'DEV denied'});await assert.rejects(c.khoPut(file),/DEV denied/);assert.equal(status(),'miss');assert.ok(store.get(file.id).blob);assert.equal(store.get(file.id)._pending,true);});
test('repeated save replaces same file id rather than duplicating',async()=>{const {c,store,file,status}=setup();await c.khoPut(file);await c.khoPut({...file,name:'replacement.pdf'});assert.equal(store.size,1);assert.equal(c.KHO.meta.length,1);assert.equal(status(),'ok');});
test('delete last file becomes missing; old manual submitted mark survives deletion',async()=>{for(const manual of [false,true]){const {c,u,file,status}=setup();if(manual)u.data.GT=[{'Mã NV':'DEV1','Sơ yếu lý lịch':'Đã nộp'}];await c.khoPut(file);await c.khoDel(file.id);assert.equal(status(),manual?'ok':'miss');}});
test('rejected delete preserves acknowledged document and submitted status',async()=>{const {c,store,file,status}=setup();await c.khoPut(file);c.svApi=async()=>({ok:false,loi:'DEV delete denied'});await assert.rejects(c.khoDel(file.id),/DEV delete denied/);assert.equal(status(),'ok');assert.ok(store.has(file.id));});
test('file type reassignment updates exact document association',async()=>{const {c,u,file,status}=setup();u.docTypes.push('CCCD');await c.khoPut(file);await c.khoPut({...file,ref:'CCCD'});assert.equal(status(),'miss');assert.equal(c.docsOf(u,{'Mã NV':'DEV1'})[1].st,'ok');});
test('new session and reload rebuild metadata even if local version already matches',async()=>{const {c,file,status}=setup();await c.khoPut(file);const meta={...c.KHO.meta[0]};c.KHO.meta=[];c.KHO.ready=false;await c.svKhoPull({'kho:f1':{ver:2,meta}});assert.equal(status(),'ok');c.KHO.meta=[];await c.svKhoPull({'kho:f1':{ver:2,meta}});assert.equal(status(),'ok');assert.equal(c.KHO.meta.length,1);});
test('server authoritative metadata restores association after rejected reassignment',async()=>{const {c,file,status}=setup();await c.khoPut(file);const meta={...c.KHO.meta[0]};c.svApi=async()=>({ok:false,loi:'DEV denied'});await assert.rejects(c.khoPut({...file,ref:'CCCD'}));assert.equal(status(),'miss');await c.svKhoPull({'kho:f1':{ver:2,meta}});assert.equal(status(),'ok');});
test('no authenticated session or readonly permission cannot save document successfully',async()=>{for(const mode of ['auth','readonly']){const {c,file,status}=setup();if(mode==='auth')c.SV.me=null;else c.pqRoNow=()=>true;await assert.rejects(c.khoPut(file));assert.equal(status(),'miss');}});
