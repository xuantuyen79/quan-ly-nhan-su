// Detailed family records share the employee's NV row and existing optimistic unit sync.
export const FAMILY_FIELD = 'Người thân & Người phụ thuộc';
export const RELATIONS = ['Cha','Mẹ','Vợ','Chồng','Con đẻ','Con nuôi','Con riêng','Anh','Chị','Em','Khác'];
export const AGE_GROUPS = ['Dưới 3 tuổi','Từ 3 đến dưới 6 tuổi','Từ 6 đến dưới 11 tuổi','Từ 11 đến dưới 16 tuổi','Từ 16 đến dưới 18 tuổi','Từ 18 tuổi trở lên'];
export function familyDate(value) {
 const s=String(value||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return '';
 const n=Date.parse(s+'T00:00:00Z');return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s?s:'';
}
export function familyRead(employee) {
 const value=employee?.[FAMILY_FIELD];if(value==null||value==='')return {entered:false,people:[],error:false};
 try {const o=typeof value==='string'?JSON.parse(value):value;if(o?.version!==1||!Array.isArray(o.people)||o.people.some(p=>!p||typeof p!=='object'||Array.isArray(p)||['id','name','birth','relation','identity','address','start','end','note'].some(k=>typeof p[k]!=='string')||typeof p.dependent!=='boolean'))throw Error();return {entered:true,people:o.people,error:false};}
 catch{return {entered:true,people:[],error:true};}
}
export function familyValidate(people,today) {
 if(!Array.isArray(people))throw Error('Danh sách người thân không hợp lệ.');const ids=new Set();
 return people.map((p,i)=>{
  const text=k=>String(p[k]??'').trim(),o={id:text('id'),name:text('name'),birth:text('birth'),relation:text('relation'),identity:text('identity'),address:text('address'),start:text('start'),end:text('end'),dependent:p.dependent===true,note:text('note')};
  const fail=t=>{throw Error('Người thân dòng '+(i+1)+': '+t);};
  if(!o.id||ids.has(o.id))fail('định danh bị thiếu hoặc trùng.');ids.add(o.id);
  if(!o.name)fail('chưa có họ và tên.');if(!RELATIONS.includes(o.relation))fail('chưa chọn mối quan hệ.');
  for(const k of ['birth','start','end'])if(o[k]&&!familyDate(o[k]))fail('ngày không hợp lệ.');
  if(o.birth&&o.birth>today)fail('ngày sinh sau hôm nay.');
  if(o.dependent&&!o.start)fail('cần ngày bắt đầu đăng ký người phụ thuộc.');
  if(o.end&&!o.start)fail('cần ngày bắt đầu trước khi ghi ngày kết thúc.');
  if(o.start&&o.end&&o.end<o.start)fail('ngày kết thúc trước ngày bắt đầu.');
  if(o.birth&&o.start&&o.start<o.birth)fail('ngày bắt đầu trước ngày sinh.');
  if(Object.values(o).some(x=>typeof x==='string'&&x.length>2000))fail('nội dung quá dài.');
  return o;
 });
}
export function familyPack(people,today){return JSON.stringify({version:1,people:familyValidate(people,today)});}
export function childRelation(value){return ['Con đẻ','Con nuôi','Con riêng'].includes(value);}
export function familyAge(birth,cutoff){
 if(!familyDate(birth)||!familyDate(cutoff)||birth>cutoff)return null;
 return +cutoff.slice(0,4)- +birth.slice(0,4)-(cutoff.slice(5)<birth.slice(5)?1:0);
}
export function familyAgeGroup(age){return age===null?'Chưa xác định':AGE_GROUPS[age<3?0:age<6?1:age<11?2:age<16?3:age<18?4:5];}
export function familySummary(employee,cutoff){
 const d=familyRead(employee),children=d.people.filter(p=>childRelation(p.relation)),ages=children.map(p=>familyAge(p.birth,cutoff));
 return {...d,dependents:d.people.filter(p=>p.dependent===true&&familyDate(p.start)&&p.start<=cutoff&&(!p.end||familyDate(p.end)&&p.end>=cutoff)).length,children:children.length,underSix:ages.filter(a=>a!==null&&a<=6).length,unknownBirth:ages.filter(a=>a===null).length,legacyDependents:employee?.['Số người phụ thuộc']??'',legacyUnderSix:employee?.['Số con từ 6 tuổi trở xuống']??''};
}
export function familyReportRows(units,{cutoff,dept='',status='all',ageGroup='all',relation='all',registration='all'}={}){
 if(!familyDate(cutoff))throw Error('Ngày chốt thống kê không hợp lệ.');
 const out=[];let incomplete=0,invalid=0;
 for(const u of units)for(const e of u.data?.NV||[]){
  if(dept&&e['Phòng ban']!==dept)continue;
  const hire=familyDate(e['Ngày vào làm']),leave=familyDate(e['Ngày nghỉ việc']);
  const st=hire&&hire>cutoff?'future':leave&&leave<cutoff||!leave&&e['Trạng thái']==='Đã nghỉ việc'?'left':'active';
  if(status!=='all'&&status!==st)continue;
  const d=familyRead(e);if(!d.entered)incomplete++;if(d.error){invalid++;continue;}
  for(const p of d.people){
   if(familyDate(p.birth)&&p.birth>cutoff)continue;
   const age=familyAge(p.birth,cutoff),group=familyAgeGroup(age);
   out.push({unit:u.id,company:u.name,dept:e['Phòng ban']||'',code:String(e['Mã NV']||''),name:e['Họ và tên']||'',child:p.name||'',relative:p.name||'',marked:p.dependent===true,effective:p.dependent===true&&!!familyDate(p.start)&&p.start<=cutoff&&(!p.end||!!familyDate(p.end)&&p.end>=cutoff),start:familyDate(p.start),end:familyDate(p.end),birth:familyDate(p.birth),age,group,relation:p.relation,note:p.note||'',duplicate:false,state:st});
  }
 }
 const key=r=>childRelation(r.relation)&&r.birth&&r.child?String(r.child).normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('vi-VN')+'|'+r.birth:'';
 const counts=new Map();for(const r of out){const k=key(r);if(k){const parents=counts.get(k)||new Set();parents.add(r.unit+'|'+r.code);counts.set(k,parents);}}
 for(const r of out)r.duplicate=!!key(r)&&counts.get(key(r)).size>1;
 const related=out.filter(r=>(relation==='all'||relation==='Con'&&childRelation(r.relation)||r.relation===relation)&&(registration==='all'||registration==='marked'&&r.marked||registration==='unmarked'&&!r.marked||registration==='effective'&&r.effective||registration==='ineffective'&&r.marked&&!r.effective));
 const rows=related.filter(r=>ageGroup==='all'||ageGroup==='under16'&&r.age!==null&&r.age<16||ageGroup==='under18'&&r.age!==null&&r.age<18||r.group===ageGroup);
 const group=(field,label)=>{const m=new Map();for(const r of rows){const k=field(r);if(!m.has(k))m.set(k,{name:label(r),count:0});m.get(k).count++;}return [...m.values()];};
 return {cutoff,rows,incomplete,invalid,total:rows.length,marked:rows.filter(r=>r.marked).length,effective:rows.filter(r=>r.effective).length,unmarked:rows.filter(r=>!r.marked).length,summary:{employees:group(r=>r.unit+'|'+r.code,r=>r.company+' · '+r.code+' · '+r.name),departments:group(r=>r.unit+'|'+r.dept,r=>r.company+' · '+(r.dept||'Chưa cập nhật')),companies:group(r=>r.unit,r=>r.company),ages:group(r=>r.group,r=>r.group),relations:group(r=>r.relation,r=>r.relation)}};
}

// Existing child-only callers retain the approved welfare report behavior.
export function familyChildrenRows(units,options={}){return familyReportRows(units,{...options,relation:'Con'});}
