import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
const html=fs.readFileSync(new URL('../src/phan-mem.html',import.meta.url),'utf8');
const cut=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const HR={stripAcc:s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D')};
function parser(){const c={HR,p2:x=>String(x).padStart(2,'0')};vm.createContext(c);vm.runInContext(cut("  var HD_SRC_KY =", "  ACTS['hd-ky-imp']"),c);return c;}
const text=`HỢP ĐỒNG LAO ĐỘNG KHÔNG XÁC ĐỊNH THỜI HẠN
Số: DEV-001/HĐLĐ
Hôm nay, ngày 29 tháng 11 năm 2026
Bên A: Công ty DEV A
Mã số thuế: 0000000001
Bên B: Người lao động
Họ và tên: Nguyễn Văn Thử
Ngày sinh: 01/02/1990
Số CCCD: 000000000123
Chức danh: Kỹ sư thử nghiệm
Phòng ban: Phòng DEV
Có hiệu lực từ ngày 01/12/2026
Mức lương cơ bản: 12.000.000 đồng
Hình thức trả lương: Chuyển khoản`;
test('upstream contract parser extracts synthetic fields before any save',()=>{const c=parser(),p=c.hdParse(text);assert.equal(p.ten,'Nguyễn Văn Thử');assert.equal(p.cccd,'000000000123');assert.equal(p.ngaySinh,'1990-02-01');assert.equal(p.ky,'2026-11-29');assert.equal(p.luong,12000000);assert.match(p.loai,/không xác định/);assert.ok(p.so.includes('DEV-001'));});
test('person matching keeps duplicate names as separate candidates; internal KSB codes unchanged',()=>{const c=parser(),units=['A','B'].map((id,i)=>({id,data:{NV:[{'Mã NV':'KSB'+String(i+1).padStart(4,'0'),'Họ và tên':'Nguyễn Văn Thử','Ngày sinh':'1990-02-01','Số CCCD/Mã số thuế':i?'000000000999':'000000000123'}]}})),before=JSON.stringify(units);const r=c.hdMatchPerson({ten:'Nguyễn Văn Thử'},units);assert.equal(r.length,2);const full=c.hdMatchPerson(c.hdParse(text),units);assert.equal(full[0].e['Mã NV'],'KSB0001');assert.equal(JSON.stringify(units),before);});
test('OCR paths reuse existing local PDF/text/scan engines without uploading document content',async()=>{const c=parser();c.tdOcr=async()=> 'synthetic image text';const image=await c.hdReadText({type:'image/png',name:'dev.png'},()=>{});assert.equal(image.text,'synthetic image text');assert.equal(image.scan,true);let rendered=0;c.tdPdfjs=async()=>({getDocument:()=>({promise:Promise.resolve({numPages:1,getPage:async()=>({getViewport:()=>({width:800}),getTextContent:async()=>({items:[]})})})})});c.tdPdfLines=()=>[{s:text.repeat(2)}];const out=await c.hdReadText({type:'application/pdf',name:'dev.pdf',arrayBuffer:async()=>new ArrayBuffer(0)},()=>{});assert.match(out.text,/HỢP ĐỒNG/);assert.equal(out.how,'lớp chữ PDF');});
test('template company scope preserves shared templates and never falls back to another company',()=>{const units=[{id:'A',data:{NV:[]}},{id:'B',data:{NV:[]}}],templates=[{id:'shared',ten:'Shared',loai:[]},{id:'a',ten:'A',cty:['A'],loai:[]},{id:'b',ten:'B',cty:['B'],loai:[]}];const c={tpls:()=>templates,tplFor:()=>[],nvIndex:()=>({}),isMulti:()=>false,HRR:{isProb:()=>false},unitById:id=>units.find(x=>x.id===id),shortUnit:x=>x};vm.createContext(c);vm.runInContext(cut('  function tplRank(','  function tplScopeTxt('),c);assert.deepEqual(Array.from(c.tplsFor(units[0]),x=>x.id),['shared','a']);assert.deepEqual(Array.from(c.tplsFor(units[1]),x=>x.id),['shared','b']);const ranks=c.tplRank(units[0],{'Mã NV':'KSB0001'});assert.ok(ranks.every(x=>x.tp.id!=='b'));templates.splice(0,templates.length,{id:'b',ten:'B',cty:['B']});assert.equal(c.tplRank(units[0],{'Mã NV':'KSB0001'}).length,0);});
