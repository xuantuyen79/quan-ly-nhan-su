import * as KSBFamily from '../src/ksb-family.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const html=await readFile(new URL('../src/phan-mem.html',import.meta.url),'utf8');
const code=html.slice(html.indexOf('  var KSB_LEVELS'),html.indexOf('  /* End KSB personnel profile. */'));
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function context(){const c=vm.createContext({KSBFamily,ACTS:{},esc,uLogoOf:u=>u.brand?.logo||'',cmp:(a,b)=>a>b?1:a<b?-1:0,HR:{isoToday:()=> '2026-11-19',dnum:x=>Date.parse(x+'T00:00:00Z')/86400000,staffState:()=> 'working',maternitySet:()=>new Set()},HRR:{contractState:()=> 'Đang hiệu lực'},ST_TXT:{working:'Đang đi làm'},vn:x=>x?x.split('-').reverse().join('/'):'',ymKey:x=>/^\d{2}\/\d{4}$/.test(x)?x.slice(3)+'-'+x.slice(0,2):x.slice(0,7),ymTxt:x=>x||'',dcList:()=>[],DT_ST:{dat:['Đạt'],chua:['Chưa học']},dtPersonRows:()=>[]});vm.runInContext(code,c);return c;}
const job=(f,t)=>({'Từ ngày':f,'Đến ngày':t});
test('experience unions overlapping, nested, adjacent and leap-day intervals',()=>{const c=context();assert.equal(c.ksbUnionDays([job('2020-01-01','2020-12-31'),job('2020-06-01','2021-01-31'),job('2020-07-01','2020-07-05')]),397);assert.equal(c.ksbUnionDays([job('2020-02-28','2020-02-29'),job('2020-03-01','2020-03-01')]),3);});
test('missing or invalid dates never fabricate experience',()=>{const c=context();assert.equal(c.ksbUnionDays([]),null);for(const r of [job('2020-02-30','2020-03-01'),job('2022-01-01','2020-01-01'),job('2020-01-01','')])assert.equal(c.ksbUnionDays([r]),null);assert.equal(c.ksbUnionDays([{'Từ tháng':'02/2020','Đến tháng':'02/2020'}]),29);});
test('KSB tenure stops at departure, and missing hire/leave is explicit',()=>{const c=context();assert.equal(c.ksbTenure({'Ngày vào làm':'2021-04-12'},'2026-11-19'),'5 năm 7 tháng');assert.equal(c.ksbTenure({'Ngày vào làm':'2021-04-12','Ngày nghỉ việc':'2023-04-11'},'2026-11-19'),'1 năm 11 tháng');assert.equal(c.ksbTenure({},'2026-11-19'),'Chưa đủ dữ liệu');assert.equal(c.ksbTenure({'Ngày vào làm':'2021-04-12','Trạng thái':'Đã nghỉ việc'},'2026-11-19'),'Chưa đủ dữ liệu');});
test('certificate threshold is exactly 30 days, with expired and undated states',()=>{const c=context();for(const [end,expected] of [['2026-12-20','Còn hạn'],['2026-12-19','Sắp hết hạn'],['2026-11-19','Sắp hết hạn'],['2026-11-18','Đã hết hạn'],['','Không ghi ngày hết hạn'],['2026-02-30','Chưa đủ dữ liệu']])assert.equal(c.ksbCertStatus({'Ngày hết hạn':end},'2026-11-19'),expected);});
test('catalog retains all nine exact initial levels, starts with no sample majors',()=>{const c=context(),catalog=c.ksbCatalog({});assert.equal(catalog.levels.length,9);assert.equal(catalog.majors.length,0);assert.ok(catalog.levels.includes('Thạc sĩ (ThS)'));assert.deepEqual(Array.from(c.ksbCatalog({profileCatalog:{levels:['Đại học','Sau tiến sĩ'],majors:['Tự nhập']}}).levels).slice(-1),['Sau tiến sĩ']);});
test('education catalog orders known levels high to low and preserves custom values',()=>{
 const c=context(),u={profileCatalog:{levels:['ThS','Sau tiến sĩ','ĐH'],majors:['Giữ nguyên']}},before=JSON.stringify(u),levels=Array.from(c.ksbCatalog(u).levels);
 assert.equal(levels[0],'Tiến sĩ');assert.ok(levels.indexOf('Thạc sĩ (ThS)')<levels.indexOf('Đại học'));assert.ok(levels.indexOf('ThS')<levels.indexOf('ĐH'));assert.equal(levels.at(-1),'Sau tiến sĩ');assert.equal(JSON.stringify(u),before);
 for(const value of ['ThS','THẠC SĨ (ThS)','  thạc   sỹ  ','Thạc sĩ'])assert.equal(c.ksbEducationRank(value),8,value);
 for(const value of ['ĐH','Đại học','Cử nhân','Kỹ sư'])assert.equal(c.ksbEducationRank(value),7,value);
 assert.equal(c.ksbEducationRank('Chuyên ngành chưa phân loại'),0);
});
test('education display ranks degrees before dates, keeps majors paired and never mutates stored rows',()=>{
 const c=context();vm.runInContext(html.slice(html.indexOf('  function ksbEducationPairs('),html.indexOf('  function kvRows(')),c);
 const e={'Mã NV':'LOCAL'},u={data:{QT:[
  {'Mã NV':'LOCAL','Loại quá trình':'Học vấn','Trình độ':'Đại học','Chuyên ngành đào tạo':'Ngành đại học','Năm tốt nghiệp':'2030'},
  {'Mã NV':'LOCAL','Loại quá trình':'Học vấn','Trình độ':'Thạc sĩ (ThS)','Chuyên ngành đào tạo':'Ngành thạc sĩ','Năm tốt nghiệp':'2018'},
  {'Mã NV':'OTHER','Loại quá trình':'Học vấn','Trình độ':'Tiến sĩ'},
  {'Mã NV':'LOCAL','Loại quá trình':'Chứng chỉ','Tên chứng chỉ':'Giữ nguyên'}]}};
 const before=JSON.stringify(u);u.data.QT.forEach(Object.freeze);Object.freeze(u.data.QT);
 assert.deepEqual(Array.from(c.ksbEducationPairs(u,e),p=>Array.from(p)),[['Thạc sĩ (ThS)','Ngành thạc sĩ'],['Đại học','Ngành đại học']]);
 assert.ok(c.ksbEducationInfo(u,e).indexOf('Ngành thạc sĩ')<c.ksbEducationInfo(u,e).indexOf('Ngành đại học'));
 assert.ok(c.ksbEducationText(u,e).startsWith('Thạc sĩ (ThS) – Ngành thạc sĩ'));
 const detail=c.ksbExperienceHtml(u,e);assert.ok(detail.indexOf('Ngành thạc sĩ')<detail.indexOf('Ngành đại học'));
 const print=c.ksbPrintHtml(u,e,'2026-12-08');assert.ok(print.indexOf('Ngành thạc sĩ')<print.indexOf('Ngành đại học'));assert.equal(JSON.stringify(u),before);
});
test('same-level degrees retain newest-first dates, stable ties, legacy labels and unknown records',()=>{
 const c=context(),rows=[
  {'Mã NV':'LOCAL','Loại quá trình':'Học vấn','Trình độ':'ĐH','Năm tốt nghiệp':'2011','Mã dòng':'old'},
  {'Mã NV':'LOCAL','Loại quá trình':'Học vấn','Trình độ':'Đại học','Năm tốt nghiệp':'2020','Mã dòng':'new'},
  {'Mã NV':'LOCAL','Loại quá trình':'Học vấn','Trình độ':'Đại học','Năm tốt nghiệp':'2020','Mã dòng':'tie'},
  {'Mã NV':'LOCAL','Loại quá trình':'Học vấn','Nội dung':'ThS','Mã dòng':'legacy'},
  {'Mã NV':'LOCAL','Loại quá trình':'Học vấn','Nội dung':'Văn bằng cũ chưa phân loại','Mã dòng':'unknown'}];
 assert.deepEqual(Array.from(c.ksbEducationRows({data:{QT:rows}},'LOCAL'),r=>r['Mã dòng']),['legacy','new','tie','old','unknown']);
});
test('legacy personnel remain printable, escape text, isolate employee relations',()=>{const c=context(),e={'Mã NV':'KSB1','Họ và tên':'<img src=x onerror=alert(1)>','Ngày vào làm':'2021-01-01'},u={name:'Đơn vị & một',data:{QT:[{'Mã NV':'KSB1','Loại quá trình':'Học vấn','Nội dung':'Bằng cũ','Nơi':'Trường cũ'},{'Mã NV':'OTHER','Loại quá trình':'Học vấn','Nội dung':'KHONG_DUOC_IN'}],HD:[]}};const before=JSON.stringify(u),doc=c.ksbPrintHtml(u,e,'2026-11-19');assert.match(doc,/Bằng cũ/);assert.match(doc,/Trường cũ/);assert.doesNotMatch(doc,/KHONG_DUOC_IN|<img|Demo|Dev|DỮ LIỆU MINH HỌA/);assert.match(doc,/&lt;img/);assert.equal(JSON.stringify(u),before);assert.match(doc,/@page\{size:A4/);assert.match(doc,/thead\{display:table-header-group/);assert.match(doc,/break-inside:avoid-page/);assert.equal((doc.match(/<h2>/g)||[]).length,6);});
test('print includes structured degrees, certificates, jobs, memberships and existing training',()=>{const c=context();c.dtPersonRows=()=>[{k:{ten:'Quản trị'},r:{bd:'2026-01-01',xong:'2026-02-01'},st:'dat'}];const e={'Mã NV':'KSB1','Họ và tên':'Nhân viên','Đảng viên':true,'Ngày vào Đảng chính thức':'2020-01-01'},u={name:'Công ty',data:{QT:[{'Mã NV':'KSB1','Loại quá trình':'Học vấn','Trình độ':'Kỹ sư','Chuyên ngành đào tạo':'Mỏ','Đơn vị đào tạo':'Trường A','Năm tốt nghiệp':'2010'},{'Mã NV':'KSB1','Loại quá trình':'Chứng chỉ','Tên chứng chỉ':'An toàn','Đơn vị đào tạo':'Viện B','Ngày cấp':'2025-01-01','Ngày hết hạn':'2026-12-01'},{'Mã NV':'KSB1','Loại quá trình':'Công tác trước',...job('2015-01-01','2016-01-01'),'Đơn vị công tác':'Công ty C','Vị trí việc làm':'Kỹ thuật viên'}],HD:[]}};const doc=c.ksbPrintHtml(u,e,'2026-11-19');for(const term of ['Kỹ sư','Mỏ','Trường A','2010','An toàn','Sắp hết hạn','Công ty C','Kỹ thuật viên','01/01/2020','Quản trị','Đạt'])assert.ok(doc.includes(term),term);});
