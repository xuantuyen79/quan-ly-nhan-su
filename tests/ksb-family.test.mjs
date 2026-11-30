import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';
import * as F from '../src/ksb-family.js';
const child=(x={})=>({id:'c1',name:'Con DEV',birth:'2011-06-15',relation:'Con đẻ',identity:'0012345',address:'PRIVATE_ADDRESS',start:'2026-01-01',end:'',dependent:false,note:'',...x});
const employee=(people)=>({'Mã NV':'DEV1','Họ và tên':'Người DEV','Phòng ban':'P','Ngày vào làm':'2020-01-01','Số người phụ thuộc':3,'Số con từ 6 tuổi trở xuống':2,...(people?{[F.FAMILY_FIELD]:F.familyPack(people,'2026-11-30')}:{})});
test('exact age, leap dates, birthday boundaries and all six groups',()=>{
 assert.equal(F.familyAge('2011-06-15','2026-06-01'),14);assert.equal(F.familyAge('2011-06-15','2026-11-30'),15);
 for(const [years,group] of [[3,1],[6,2],[11,3],[16,4],[18,5]]){assert.equal(F.familyAgeGroup(F.familyAge((2026-years)+'-06-15','2026-06-14')),F.AGE_GROUPS[group-1]);assert.equal(F.familyAgeGroup(F.familyAge((2026-years)+'-06-15','2026-06-15')),F.AGE_GROUPS[group]);}
 assert.equal(F.familyAge('2024-02-29','2025-02-28'),0);assert.equal(F.familyAge('2024-02-29','2025-03-01'),1);assert.equal(F.familyAge('2025-02-29','2026-06-01'),null);assert.equal(F.familyAge('2027-01-01','2026-06-01'),null);
});
test('multiple relatives, edit/remove, IDs and leading-zero identity survive serialization; invalid input rejected',()=>{
 const a=child(),b=child({id:'mother',name:'Mẹ DEV',relation:'Mẹ',birth:'1960-01-01',dependent:true});
 let e=employee([a,b]);assert.equal(F.familyRead(e).people.length,2);assert.equal(F.familyRead(e).people[0].identity,'0012345');
 e[F.FAMILY_FIELD]=F.familyPack([{...a,name:'Tên đã sửa'},b],'2026-11-30');assert.equal(F.familyRead(e).people[0].name,'Tên đã sửa');e[F.FAMILY_FIELD]=F.familyPack([b],'2026-11-30');assert.equal(F.familyRead(e).people.length,1);
 for(const p of [child({name:''}),child({birth:'2026-02-30'}),child({dependent:true,start:''}),child({end:'2019-01-01'}),child({birth:'2027-01-01'}),child({relation:'Con gần giống'})])assert.throws(()=>F.familyPack([p],'2026-11-30'));
 assert.throws(()=>F.familyPack([a,a],'2026-11-30'));assert.equal(F.familyRead({[F.FAMILY_FIELD]:'BROKEN'}).error,true);
});
test('registration boundaries and checkbox are independent of children; old counts/closed payroll preserved',()=>{
 const e=employee([child({dependent:true,start:'2026-06-01',end:'2026-06-30'}),child({id:'c2',dependent:false,birth:'2020-06-01'})]);
 for(const [at,n] of [['2026-05-31',0],['2026-06-01',1],['2026-06-30',1],['2026-07-01',0]])assert.equal(F.familySummary(e,at).dependents,n);
 assert.equal(F.familySummary(e,'2026-06-01').children,2);assert.equal(F.familySummary(e,'2026-06-01').underSix,1);
 const u={data:{NV:[employee()]},lgm:{'2026-05':{chot:{at:1},ovr:{DEV1:{npt:5}}}},lgcc:{'2026-05':{emp:{DEV1:{npt:4}}}},lgset:{emp:{DEV1:{npt:3}}}},before=structuredClone(u);
 u.data.NV[0][F.FAMILY_FIELD]=F.familyPack([],'2026-11-30');assert.deepEqual(u.lgm,before.lgm);assert.deepEqual(u.lgcc,before.lgcc);assert.deepEqual(u.lgset,before.lgset);assert.equal(u.data.NV[0]['Số người phụ thuộc'],3);assert.equal(u.data.NV[0]['Số con từ 6 tuổi trở xuống'],2);
 assert.equal(F.familySummary(employee(),'2026-06-01').entered,false);assert.equal(F.familySummary(employee(),'2026-06-01').legacyDependents,3);
});
test('report includes all child relations regardless of checkbox; no identifiers/addresses; same child is only flagged',()=>{
 const rows=[child(),child({id:'c2',name:'Con nuôi DEV',relation:'Con nuôi',birth:'2020-06-02'}),child({id:'c3',name:'Con riêng DEV',relation:'Con riêng',birth:''}),child({id:'m',relation:'Mẹ'})];
 const a=employee(rows),b={...employee([child({name:'  CON DEV  '})]),'Mã NV':'DEV2'},c=employee();
 const d=F.familyChildrenRows([{id:'A',name:'A',data:{NV:[a,b,c]}}],{cutoff:'2026-06-01'});
 assert.equal(d.total,4);assert.equal(d.incomplete,1);assert.equal(d.rows.filter(r=>r.duplicate).length,2);assert.equal(d.rows.find(r=>r.relation==='Con riêng').age,null);
 assert.equal(d.summary.companies[0].count,4);assert.equal(d.summary.employees.length,2);assert.ok(!JSON.stringify(d).includes('PRIVATE_ADDRESS'));assert.ok(!JSON.stringify(d).includes('0012345'));
 const past=F.familyChildrenRows([{id:'A',name:'A',data:{NV:[employee([child()])]}}],{cutoff:'2025-06-01'});assert.equal(past.rows[0].age,13);
 assert.equal(F.familyChildrenRows([{id:'A',name:'A',data:{NV:[a]}}],{cutoff:'2026-06-01',ageGroup:'under16'}).total,2);
});
test('report handles scope inputs, employment status and not-yet-born children without mutating source',()=>{
 const units=[{id:'A',name:'A',data:{NV:[employee([child()]),{...employee([child()]),'Mã NV':'LEFT','Phòng ban':'Q','Ngày nghỉ việc':'2025-01-01'}]}}],before=JSON.stringify(units);
 assert.equal(F.familyChildrenRows(units,{cutoff:'2026-06-01',dept:'P',status:'active'}).total,1);assert.equal(F.familyChildrenRows(units,{cutoff:'2026-06-01',status:'left'}).total,1);assert.equal(JSON.stringify(units),before);
 assert.equal(F.familyChildrenRows([{id:'A',data:{NV:[employee([child({birth:'2025-01-01'})])]}}],{cutoff:'2024-12-31'}).total,0);
});
test('browser runtime is identical and HTML scripts parse; payroll calculation blocks are unchanged',()=>{
 const src=fs.readFileSync(new URL('../src/ksb-family.js',import.meta.url),'utf8'),txt=fs.readFileSync(new URL('../src/ksb-family-runtime.txt',import.meta.url),'utf8'),c={window:{}};vm.createContext(c);vm.runInContext(txt,c);assert.equal(c.window.KSBFamily.familyAge('2011-06-15','2026-06-01'),14);assert.ok(txt.startsWith(src.replace(/^export /gm,'')));
 const html=fs.readFileSync(new URL('../src/phan-mem.html',import.meta.url),'utf8');for(const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))new vm.Script(m[1]);assert.ok(html.includes('if(familyValue!==null)row[KSBFamily.FAMILY_FIELD]=familyValue'));assert.ok(!src.includes("employee['Số người phụ thuộc']="));
});
test('real XLSX writer exports all filtered children with exact cutoff ages and no private fields',()=>{
 const html=fs.readFileSync(new URL('../src/phan-mem.html',import.meta.url),'utf8'),scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]),c={vn:x=>x?x.split('-').reverse().join('/'):'',TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,Buffer};vm.createContext(c);
 vm.runInContext(scripts.find(s=>s.length<50000&&s.includes('!function(f)')&&s.includes('fflate')),c);vm.runInContext(scripts.find(s=>s.includes('var XW = (function')),c);vm.runInContext(html.slice(html.indexOf('  function ksbChildrenCols()'),html.indexOf('  function ksbChildrenReportState()')),c);
 const units=[{id:'A',name:'DEV export',data:{NV:Array.from({length:160},(_,i)=>({...employee([child({id:'c'+i})]),'Mã NV':'DEV'+String(i+1).padStart(4,'0')}))}}];
 for(const [cutoff,age] of [['2026-06-01',14],['2026-11-30',15],['2025-06-01',13]]){const d=F.familyChildrenRows(units,{cutoff}),sheets=c.ksbChildrenWorkbook(d);assert.equal(sheets[0].rows.length,160);assert.equal(sheets[0].rows[0][6],age);assert.equal(sheets[0].rows[0][5],'15/06/2011');assert.equal(sheets[0].cols.length,15);const bytes=c.XW.build(sheets),files=c.fflate.unzipSync(bytes),xml=c.fflate.strFromU8(files['xl/worksheets/sheet1.xml']);assert.ok(xml.includes(cutoff.split('-').reverse().join('/')));assert.ok(xml.includes('DEV0160'));assert.ok(xml.includes('<v>'+age+'</v>'));assert.ok(!xml.includes('PRIVATE_ADDRESS')&&!xml.includes('0012345'));if(cutoff==='2026-06-01'&&process.env.KSB_FAMILY_OUTPUT)fs.writeFileSync(process.env.KSB_FAMILY_OUTPUT,bytes);}
});

test('dependent report includes every relationship and separates checkbox from effective registration',()=>{
 const people=F.RELATIONS.map((relation,i)=>child({id:'r'+i,name:'Người '+relation,relation,birth:relation.startsWith('Con')?'2011-06-15':'1960-01-01',dependent:i%2===0,start:'2026-01-01',end:''}));
 const units=[{id:'A',name:'A',data:{NV:[employee(people)]}}],opts={cutoff:'2026-06-01'};
 const all=F.familyReportRows(units,opts);assert.equal(all.total,11);assert.equal(all.summary.relations.length,11);assert.equal(all.marked,6);assert.equal(all.unmarked,5);
 for(const relation of F.RELATIONS)assert.equal(F.familyReportRows(units,{...opts,relation}).total,1);
 const children=F.familyReportRows(units,{...opts,relation:'Con'});assert.equal(children.total,3);assert.ok(children.rows.some(r=>!r.marked));assert.ok(children.rows.every(r=>r.age===14));
 assert.equal(F.familyReportRows(units,{...opts,registration:'marked'}).total,6);assert.equal(F.familyReportRows(units,{...opts,registration:'unmarked'}).total,5);assert.equal(F.familyReportRows(units,{...opts,registration:'effective'}).total,6);
 assert.equal(F.familyReportRows(units,{...opts,relation:'Cha',ageGroup:'under18'}).total,0);assert.equal(F.familyReportRows(units,{...opts,relation:'Con',ageGroup:'under16'}).total,3);
 const e=employee([child({dependent:true,start:'2026-06-02'}),child({id:'expired',relation:'Mẹ',birth:'1960-01-01',dependent:true,start:'2025-01-01',end:'2026-05-31'})]);
 const expired=F.familyReportRows([{id:'A',data:{NV:[e]}}],{...opts,registration:'ineffective'});assert.equal(expired.total,2);assert.equal(expired.marked,2);assert.equal(expired.effective,0);
});
test('renamed dependent XLSX includes adults, relationship totals and registration columns',()=>{
 const html=fs.readFileSync(new URL('../src/phan-mem.html',import.meta.url),'utf8'),scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]),c={vn:x=>x?x.split('-').reverse().join('/'):'',TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,Buffer};vm.createContext(c);
 vm.runInContext(scripts.find(s=>s.length<50000&&s.includes('!function(f)')&&s.includes('fflate')),c);vm.runInContext(scripts.find(s=>s.includes('var XW = (function')),c);vm.runInContext(html.slice(html.indexOf('  function ksbChildrenCols()'),html.indexOf('  function ksbChildrenReportState()')),c);
 const people=F.RELATIONS.map((relation,i)=>child({id:'r'+i,name:'Người thân DEV '+relation,relation,birth:'1960-01-01',dependent:i%2===0,start:'2026-01-01'})),d=F.familyReportRows([{id:'A',name:'DEV',data:{NV:[employee(people)]}}],{cutoff:'2026-11-30'}),sheets=c.ksbChildrenWorkbook(d),bytes=c.XW.build(sheets),xml=c.fflate.strFromU8(c.fflate.unzipSync(bytes)['xl/worksheets/sheet1.xml']);
 assert.equal(sheets[0].title,'Thống kê người phụ thuộc');assert.equal(sheets[0].rows.length,11);assert.equal(sheets[0].rows[0][11],'Có');assert.equal(sheets[0].rows[1][11],'Không');assert.equal(sheets[0].rows[0][12],'Còn hiệu lực');assert.equal(d.summary.relations.length,11);for(const relation of F.RELATIONS)assert.ok(xml.includes('Người thân DEV '+relation));assert.match(html,/KSB_Thong_ke_nguoi_phu_thuoc_/);if(process.env.KSB_DEPENDENTS_OUTPUT)fs.writeFileSync(process.env.KSB_DEPENDENTS_OUTPUT,bytes);
});
