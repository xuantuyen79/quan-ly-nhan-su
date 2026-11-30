import test from 'node:test';import assert from 'node:assert/strict';import {runAssetAction as run,renderAssetDocument as doc,getAssetTemplates} from '../src/ksb-assets-engine.js';
const day='2026-11-27',logo='data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40"><text y="30">KSB</text></svg>').toString('base64');
function base(){return {id:'DEV-FORMAT',name:'KSB DEV',data:{NV:[{'Mã NV':'A','Họ và tên':'DEV A','Phòng ban':'P'},{'Mã NV':'B','Họ và tên':'DEV B','Phòng ban':'P'}],PB:[{'Tên phòng ban':'P'}],HD:[],CC:[],LG:[]},ts:{ds:[1,2,3,4].map(i=>({id:'d'+i,ma:'DEV-F'+i,ten:'DEV asset '+i,loai:'vl',tt:'Sử dụng tốt',gia:1000,khNam:2,ngay:'2025-01-01',giu:'',phongBan:'',ls:[]})),pg:[],ksb:{gd:[],bt:[],tl:[],kk:[],mt:[],nk:[]},ksbTemplates:{chung:{logo,quocHieu:true}}}};}
const step=(u,a,p)=>run(u,a,p,'DEV format operator','2026-11-27T08:00:00Z').unit;
test('all six number types continue legacy counters; issued numbers/HTML stay unchanged',()=>{
 let u=base();const old={};for(const [table,code,loai] of [['gd','BBBG','Cấp phát'],['gd','BBTH','Thu hồi'],['gd','BBLC','Luân chuyển'],['bt','BBBT','Bảo trì'],['tl','BBTL','Thanh lý'],['kk','BBKK','Kiểm kê']]){const key=code+'/2026/009',r={id:'OLD-'+code,ma:'ARCHIVE-ONLY',bienBan:key,loai,ngay:day,ngayKiem:day,dot:code==='BBKK'?'OLD-AUDIT':undefined};u.ts.ksb[table].push(r);old[table+'|'+(table==='kk'?r.dot:key)]={html:'<html>OLD '+key+' CỘNG HOÀ / Độc lập</html>'};}u.ts.ksbDocuments=structuredClone(old);const data=structuredClone(u.data);
 const move=(loai,nhan)=>({loai,ds:['DEV-F1'],ngay:day,nguoiNhan:nhan});u=step(u,'recordMove',move('Cấp phát','A'));assert.equal(u.ts.ksb.gd.at(-1).bienBan,'010/2026/BBBG');u=step(u,'recordMove',move('Luân chuyển','B'));assert.equal(u.ts.ksb.gd.at(-1).bienBan,'010/2026/BBLC');u=step(u,'recordMove',move('Thu hồi','A'));assert.equal(u.ts.ksb.gd.at(-1).bienBan,'010/2026/BBTH');u=step(u,'saveMaint',{ds:['DEV-F2'],ngay:day,ketQua:'Hoàn thành',chiPhi:0});assert.equal(u.ts.ksb.bt.at(-1).bienBan,'010/2026/BBBT');u=step(u,'dispose',{ds:['DEV-F3'],ngay:day,thuHoi:0});assert.equal(u.ts.ksb.tl.at(-1).bienBan,'010/2026/BBTL');u=step(u,'createAudit',{ngay:day,nguoiKiem:'A'});assert.equal(u.ts.ksb.kk.at(-1).bienBan,'010/2026/BBKK');
 for(const [key,value] of Object.entries(old)){assert.equal(u.ts.ksbDocuments[key].html,value.html);const i=key.indexOf('|');assert.equal(doc(u,key.slice(0,i),key.slice(i+1)),value.html);}assert.deepEqual(u.data,data);
 u=step(u,'recordMove',move('Cấp phát','A'));assert.equal(u.ts.ksb.gd.at(-1).bienBan,'011/2026/BBBG');assert.match(doc(u,'gd','011/2026/BBBG'),/011\/2026\/BBBG/);
});
test('mixed reversed, legacy alias, cancelled and four-digit counters are never recycled',()=>{let u=base();u.ts.ksb.voided=[{table:'gd',record:{bienBan:'BBCP-2026-030'}},{table:'gd',record:{bienBan:'025/2026/BBBG'}},{table:'gd',record:{bienBan:'BBBG/2025/999'}}];u=step(u,'recordMove',{loai:'Cấp phát',ds:['DEV-F1'],ngay:day,nguoiNhan:'A'});assert.equal(u.ts.ksb.gd.at(-1).bienBan,'031/2026/BBBG');u=step(u,'undoMove',{id:'031/2026/BBBG'});u=step(u,'recordMove',{loai:'Cấp phát',ds:['DEV-F1'],ngay:day,nguoiNhan:'B'});assert.equal(u.ts.ksb.gd.at(-1).bienBan,'032/2026/BBBG');u.ts.ksb.voided.push({table:'gd',record:{bienBan:'999/2026/BBBG'}});u=step(u,'recordMove',{loai:'Cấp phát',ds:['DEV-F2'],ngay:day,nguoiNhan:'A'});assert.equal(u.ts.ksb.gd.at(-1).bienBan,'1000/2026/BBBG');});
test('all seven current templates use configured left logo/company, no national heading; templates cannot alter issued HTML',()=>{let u=base();const types=['Cấp phát','Thu hồi','Luân chuyển','Bảo trì','Thanh lý','Kiểm kê','Nhân viên'];assert.equal(getAssetTemplates(u).chung.quocHieu,false);for(const type of types){const html=doc(u,'preview',type);assert.match(html,/class="dau-logo"/);assert(html.includes(logo));assert.match(html,/KSB DEV/);assert.doesNotMatch(html,/CỘNG HOÀ|Độc lập - Tự do - Hạnh phúc/);}u=step(u,'recordMove',{loai:'Cấp phát',ds:['DEV-F1'],ngay:day,nguoiNhan:'A'});const issued=doc(u,'gd','001/2026/BBBG'),templates=getAssetTemplates(u);templates['Cấp phát'].dieuKhoan='NEW CLAUSE';u=step(u,'saveTemplates',{templates});assert.equal(doc(u,'gd','001/2026/BBBG'),issued);});
test('configured QLNS logo overrides saved template logo only for new renderings',()=>{
 let u=base();const stale='data:image/png;base64,b2xk';u.ts.ksbTemplates.chung.logo=stale;u.brand={logo};
 const html=doc(u,'preview','Thu hồi');assert(html.includes(logo));assert(!html.includes(stale));assert.match(html,/<div class="dau-logo"><img[^>]+><\/div>/);
 u=step(u,'recordMove',{loai:'Cấp phát',ds:['DEV-F1'],ngay:day,nguoiNhan:'A'});const frozen=doc(u,'gd','001/2026/BBBG');
 u.brand.logo='data:image/png;base64,bmV3';assert.equal(doc(u,'gd','001/2026/BBBG'),frozen);
});
test('global settings logo reaches newly frozen document while prior archive stays exact',()=>{
 const u=base();delete u.brand;u.ts.ksbTemplates.chung.logo='data:image/png;base64,b2xk';u.ts.ksbDocuments={'gd|OLD':{html:'<p>Frozen original</p>'}};
 const next=run(u,'recordMove',{loai:'Cấp phát',ds:['DEV-F1'],ngay:day,nguoiNhan:'A'},'DEV',day+'T08:00:00Z',{logo}).unit;
 assert(doc(next,'gd','001/2026/BBBG').includes(logo));assert.deepEqual(next.ts.ksbDocuments['gd|OLD'],u.ts.ksbDocuments['gd|OLD']);assert.deepEqual(next.brand,u.brand);
});
test('all shared KSB headers include Thuận Giao on a single line without altering logo sizing',()=>{
 const u=base();u.ts.ksbTemplates.chung.noiLap='';
 for(const type of ['Cấp phát','Thu hồi','Luân chuyển','Bảo trì','Thanh lý','Kiểm kê','Nhân viên']){
  const html=doc(u,'preview',type);
  assert.match(html,/<td class="ngay-in">Thuận Giao, ngày \d{2} tháng \d{2} năm \d{4}<\/td>/);
  assert.match(html,/\.ngay-in\{[^}]*white-space:nowrap/);
  assert.match(html,/\.dau-logo img\{display:block;max-width:140px;max-height:72px;width:auto;height:auto\}/);
 }
});
