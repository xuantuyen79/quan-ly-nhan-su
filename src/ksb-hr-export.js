import {kskLatest,kskCan,kskExpandPb} from './ksb-ksk.js';
import {readReportValue} from './ksb-reports.js';
import {familyRead,FAMILY_FIELD} from './ksb-family.js';
import {nbEvaluate} from './ksb-ngach-bac.js';
const list=v=>Array.isArray(v)?v:[];
const fold=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const allowed=(scope,key)=>scope.sys||['x','s'].includes(scope.q?.[key]);
const forbidden=key=>/^_|^mk(?:_|$)|^pin(?:_|$)|^(pin|mk|password|passwd|token|salt|secret|blob|base64|authorization|cookie|credential|session|hash|acc|avatar|anh|file|files|attachment|attachments|url)$/i.test(key)||/(password|passwd|token|secret|credential|mat khau|ma pin|ma xac thuc|xac thuc|noi dung tep|du lieu tep|tep dinh kem|anh dai dien)/.test(fold(key));
const nbKey=key=>/(ngach|bac luong|he so luong|vuot khung|nang bac|giu bac|ngay huong bac|huong luong he so)/.test(fold(key));
const money=key=>!nbKey(key)&&(/(luong|phu cap|thu nhap|tien thuong|muc thuong|don gia|tien cong|muc tang|ty le tang|thuc linh|thuc nhan|tam ung|khau tru|salary|payroll|wage|compensation|allowance|bonus)/.test(fold(key))||/(^|[^a-z])(lcb|pccv|pck|lhs)([^a-z]|$)/.test(fold(key)));
const contract=key=>/(hop dong|phu luc|contract|agreement)/.test(fold(key))||/(^|[^a-z])(hd|pl)([^a-z]|$)/.test(fold(key));
const attachmentKey=key=>/(file|attachment|base64|scan|href|url|filepath|driveid|folderid|documentid|storagekey|signed|duong dan|lien ket|link tai lieu|link ho so|tep dinh kem|ban ky|anh dai dien)/.test(fold(key));
const binaryRecord=v=>v&&typeof v==='object'&&(v.type==='Buffer'||/^(?:image\/|application\/(?:pdf|octet-stream))/.test(v.type||v.mime||v.mimeType||''));
// Strip file references even in free text. Keep ordinary profile text and email addresses.
function noFileReferences(v){
 if(typeof v!=='string')return v;
 if(/(?:[A-Za-z0-9+/]{128,}={0,2})/.test(v))return '';
 return v.replace(/(?:https?:\/\/|ftp:\/\/|www\.|(?:data|blob|file|javascript|kho):|#ksb-file=)[^\s<>"']+/gi,'').replace(/(?:[A-Za-z]:[\\/]|\\\\|\/(?:Users|Volumes|home|private|tmp)\/|(?:\.\.?\/|\/)?(?:uploads?|attachments?|documents?|files?|scans?)\/)[^\s<>"']+/gi,'').replace(/\/api\/[^\s<>"']+/gi,'').replace(/(?:[^\s<>"'\\/]+[\\/])+[^\s<>"'\\/]+\.(?:pdf|docx?|xlsx?|png|jpe?g|webp|gif|zip)(?:\?[^\s<>"']*)?/gi,'').replace(/(?:drive|docs)\.google\.com\/[^\s<>"']+/gi,'').trim();
}

const sensitive=key=>!/(ngay cap|noi cap|ngay het han)/.test(fold(key))&&(/(cccd|cmnd|can cuoc|ma so thue|so so bhxh|ma so bhxh|ma bhxh|so bhyt|ma bhyt|so tai khoan)/.test(fold(key))||key==='identity');
const textId=key=>/(ma nv|ma nhan vien|ma cham cong|ma so thue|so dien thoai|sdt|cccd|cmnd|so tai khoan|so so bhxh|so bhyt|so hop dong|so phu luc|so quyet dinh|serial)/.test(fold(key))||['identity','code','nv'].includes(key);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
function value(key,v,mask){
 if(v==null||v==='')return '';
 v=noFileReferences(v);if(v==='')return '';
 if(date(v))return v.slice(8,10)+'/'+v.slice(5,7)+'/'+v.slice(0,4);
 if(mask&&sensitive(key)){const s=String(v);return s.length<=3?s:'*'.repeat(s.length-3)+s.slice(-3);}
 if(typeof v==='boolean')return v?'Có':'Không';
 return textId(key)?String(v):v;
}
const HEALTH_COLS=new Set(['Loại sức khỏe','Ngày khám sức khỏe','Bệnh viện/cơ sở khám sức khỏe']);
function flat(record,prefix='',out={},allowHealth=false){
 if(binaryRecord(record))return out;
 for(const [key,v] of Object.entries(record||{})){
  if(forbidden(key)||attachmentKey(key)||key===FAMILY_FIELD||!(allowHealth&&HEALTH_COLS.has(key))&&/sức khỏe|suc khoe|health/i.test(key)||binaryRecord(v))continue;
  const name=prefix?prefix+' · '+key:key;
  if(typeof v==='string'&&/^[\[{]/.test(v.trim())){try{const o=JSON.parse(v);if(o&&typeof o==='object'){if(!Array.isArray(o))flat(o,name,out,allowHealth);continue;}}catch{}}
  if(v&&typeof v==='object'&&!Array.isArray(v))flat(v,name,out,allowHealth);
  else if(!Array.isArray(v)&&['string','number','boolean'].includes(typeof v)||v===null)out[name]=v;
 }
 return out;
}
// Preserve repeated fields inside stored records as detail rows, never as raw JSON blobs.
function collectDetails(record,prefix,identity,add){
 if(binaryRecord(record))return;
 for(const [key,raw]of Object.entries(record||{})){
  if(forbidden(key)||attachmentKey(key)||key===FAMILY_FIELD||/sức khỏe|suc khoe|health/i.test(key)||binaryRecord(raw))continue;
  let v=raw;if(typeof v==='string'&&/^[\[{]/.test(v.trim())){try{v=JSON.parse(v);}catch{}}
  const name=prefix?prefix+' · '+key:key;
  if(Array.isArray(v))for(const child of v){const detail=child&&typeof child==='object'?flat(child):{[key]:child};add(name,{...detail,...identity});if(child&&typeof child==='object')collectDetails(child,name,identity,add);}
  else if(v&&typeof v==='object')collectDetails(v,name,identity,add);
 }
}
function sheet(name,records,mask,canMoney,canHD,allowHealth=false,canNB=false){
 const rows=records.map(r=>Object.fromEntries(Object.entries(flat(r,'',{},allowHealth)).filter(([k])=>(canMoney||!money(k))&&(canNB||!nbKey(k))&&(canHD||!contract(k)))));
 const all=[...new Set(rows.flatMap(Object.keys))], identity=['Mã pháp nhân','Mã NV','Họ và tên','Công ty'];
 const keys=identity.filter(k=>all.includes(k)).concat(all.filter(k=>!identity.includes(k)));
 // A sheet exists only for a stored group, without fabricated default values.
 return {name,cols:keys.map(t=>({t,w:Math.min(48,Math.max(16,Math.min(32,t.length+2),...rows.slice(0,200).map(r=>String(value(t,r[t],mask)??'').length+2)))})),rows:rows.map(r=>keys.map(k=>value(k,r[k],mask)))};
}
// Same selection as HRR.currentContract: latest effective-date (fallback signed date) order, signed by reference day.
function currentContract(rows,asof){
 const d=s=>date(s)?Date.parse(s+'T00:00:00Z')/86400000:null,r=d(asof),k=h=>d(h['Ngày hiệu lực'])??d(h['Ngày ký'])??0;
 return [...rows].sort((a,b)=>k(a)-k(b)).filter(h=>{const signed=d(h['Ngày ký'])??d(h['Ngày hiệu lực']);return signed===null||signed<=r;}).at(-1);
}
const knNorm=v=>String(v||'').trim().replace(/\s+/g,' ');
const knTitle=r=>{const cv=knNorm(r?.cv),cd=knNorm(r?.cd);if(cv&&cd&&fold(cv)!==fold(cd))return cv+' – '+cd;return cv||cd||'';};
const knDeptName=(hu,pb)=>{if(knNorm(pb))return knNorm(pb);const names=list(hu?.data?.PB).map(p=>p['Tên phòng ban']);const exec=hu?.id==='umwlvah146e7w'?names.find(n=>/^ban\s+điều\s+hành$/i.test(String(n||'').trim())):'';return exec||'Ban Giám đốc';};
const knFormat=(hu,r,multi)=>{const t=knTitle(r),d=knDeptName(hu,r?.pb),loc=d+(multi&&hu?.name?' · '+hu.name:'');return t?t+' – '+loc:loc;};
export function personnelWorkbook(units,selections,{asof,mask=true,scope,allUnits}){
 const knUnits=Array.isArray(allUnits)&&allUnits.length?allUnits:units;
 const multiKn=knUnits.length>1;
 const canHD=allowed(scope,'hd'),canMoney=allowed(scope,'bl'),canNB=canMoney||allowed(scope,'ngachbac')||allowed(scope,'cocau'),summary=[],groups=new Map(),seen=new Set();
 const add=(name,row)=>{const kind=[name,row['Loại quá trình'],row['Loại quyết định'],row['Mục thay đổi'],row['Nhóm'],row['Loại']].filter(Boolean).join(' ');if(!canMoney&&money(kind)||!canHD&&contract(kind))return;if(!groups.has(name))groups.set(name,[]);groups.get(name).push(row);};
 for(const selected of selections){
  const u=units.find(u=>u.id===selected.unit);if(!u)fail('Công ty ngoài phạm vi được cấp.',403);
  const matches=list(u.data?.NV).filter(e=>String(e['Mã NV'])===selected.code);if(matches.length!==1)fail('Hồ sơ không còn duy nhất; tải lại danh sách trước khi xuất.',409);
  const e=matches[0];const allowedPbs=scope.pb.length?kskExpandPb(u,scope.pb):[];if(allowedPbs.length&&!allowedPbs.some(pb=>fold(pb).trim()===fold(e['Phòng ban']).trim()))fail('Nhân viên ngoài phạm vi phòng ban được cấp.',403);
  const composite=JSON.stringify([selected.unit,selected.code]);if(seen.has(composite))fail('Nhân viên bị chọn trùng trong cùng pháp nhân.',409);seen.add(composite);
  const identity={'Mã pháp nhân':u.id,'Mã NV':selected.code,'Họ và tên':e['Họ và tên']||'','Công ty':u.name||''};
  const row={...flat(e),...identity};delete row[FAMILY_FIELD];
  if(kskCan(scope)){const health=kskLatest(u,selected.code,'',asof);row['Loại sức khỏe']=health?.loai?'Loại '+health.loai:'';row['Ngày khám sức khỏe']=health?.ngay||'';row['Bệnh viện/cơ sở khám sức khỏe']=health?.noi||'';}
  const hd=list(u.data?.HD).filter(h=>h['Mã NV']===selected.code);
  if(canHD){const h=currentContract(hd,asof);if(h)for(const [k,v]of Object.entries(flat(h)))if(!['Mã NV','Họ và tên'].includes(k))row['Hợp đồng hiện tại · '+k]=v;}
  const joined=e['Ngày vào làm'],left=e['Ngày nghỉ việc'],end=date(left)&&left<asof?left:asof;
  if(date(joined)&&joined<=end){let months=(+end.slice(0,4)- +joined.slice(0,4))*12+ +end.slice(5,7)- +joined.slice(5,7);if(end.slice(8)<joined.slice(8))months--;row['Thâm niên đến ngày tham chiếu']=Math.floor(months/12)+' năm '+months%12+' tháng';}
  const degrees=list(u.data?.QT).filter(q=>q['Mã NV']===selected.code&&q['Loại quá trình']==='Học vấn');
  for(const key of ['Trình độ','Chuyên ngành đào tạo']){const vals=[...new Set(degrees.map(q=>q[key]).filter(Boolean))];if(vals.length)row['Văn bằng · '+key]=vals.join('; ');}
  if(canNB){
   const nbHistEmp=list(u.nbHist).filter(r=>r.nv===selected.code&&r.duyet!==false);
   const ev=nbEvaluate(e,asof,u.ngachBac,nbHistEmp);
   if(ev.applies){row['Ngày đến hạn nâng bậc']=ev.ngayDenHan||'';row['Trạng thái xét nâng bậc']=ev.trangThai||'';}
   for(const r of nbHistEmp)add('Lịch sử nâng bậc lương',{...identity,'Số quyết định':r.so||'','Ngày hiệu lực':r.ngayHieuLuc||r.ngay||'','Ngạch cũ':r.ngachCu||'','Bậc cũ':r.bacCu||'','Ngạch mới':r.ngachMoi||'','Bậc mới':r.bacMoi||'','Hệ số mới':r.heSoMoi??'','Lý do':r.lyDo||'','Ghi chú':r.ghi||''});
  }
  const knList=[];
  for(const hu of knUnits){
   for(const r of list(hu?.kn)){
    if(r&&r.u===u.id&&String(r.id)===selected.code)knList.push({hu,r});
   }
  }
  if(knList.length){
   row['Kiêm nhiệm']=knList.map(({hu,r})=>knFormat(hu,r,multiKn)).join('; ');
   for(const {hu,r} of knList){
    add('Kiêm nhiệm',{...identity,'Đơn vị kiêm nhiệm':hu.name||hu.id,'Phòng ban kiêm nhiệm':knDeptName(hu,r.pb),'Chức vụ kiêm nhiệm':knNorm(r.cv),'Chức danh kiêm nhiệm':knNorm(r.cd),'Ngày hiệu lực':r.tu||'','Số quyết định':knNorm(r.so),'Ghi chú':knNorm(r.ghi)});
   }
  }
  summary.push(row);
  collectDetails(e,'',identity,add);
  for(const [type,name]of [['QT','Quá trình hồ sơ'],['GT','Giấy tờ hồ sơ'],...(canHD?[['HD','Hợp đồng'],['PL','Phụ lục hợp đồng']]:[])]){
   for(const r of list(u.data?.[type]).filter(r=>r['Mã NV']===selected.code)){
    const qt=type==='QT'?({'Học vấn':'Văn bằng','Chứng chỉ':'Chứng chỉ','Công tác trước':'Kinh nghiệm'})[r['Loại quá trình']]||name:name;
    const detail={...flat(r),...identity};if(qt==='Chứng chỉ'){const expiry=r['Ngày hết hạn'],diff=(Date.parse(expiry)-Date.parse(asof))/86400000;detail['Tình trạng chứng chỉ']=!expiry?'Không ghi ngày hết hạn':!date(expiry)?'Chưa đủ dữ liệu':diff<0?'Đã hết hạn':diff<=30?'Sắp hết hạn':'Còn hạn';}add(qt,detail);collectDetails(r,qt,identity,add);
   }
  }
  const family=familyRead(e);if(family.error)fail('Có dữ liệu người thân chưa đọc được; kiểm tra hồ sơ trước khi xuất.',409);
  for(const p of family.people)add('Người thân và phụ thuộc',{...identity,'Họ tên người thân':p.name,'Ngày sinh':p.birth,'Mối quan hệ':p.relation,'CCCD người thân':p.identity,'Cư trú':p.address,'Ngày bắt đầu phụ thuộc':p.start,'Ngày kết thúc phụ thuộc':p.end,'Đối tượng phụ thuộc':p.dependent,'Ghi chú':p.note});
  const names={ngay:'Ngày hiệu lực',pbCu:'Phòng ban cũ',pbMoi:'Phòng ban mới',cdCu:'Chức danh cũ',cdMoi:'Chức danh mới',so:'Số quyết định',ghi:'Ghi chú',at:'Ngày cập nhật'};
  for(const d of list(u.dc).filter(d=>d.nv===selected.code)){const r={...identity};for(const[k,v]of Object.entries(d))if(!['nv','k'].includes(k))r[names[k]||k]=v;add('Điều chuyển bổ nhiệm',r);}
  // Additional stored personnel tables (exclude attendance/payroll/account/asset stores).
  for(const [type,name]of [['LS','Lịch sử lương'],['QD','Quyết định nhân sự']])if(type!=='LS'||allowed(scope,'bl'))for(const r of list(u.data?.[type]).filter(r=>r['Mã NV']===selected.code)){add(name,{...flat(r),...identity});collectDetails(r,name,identity,add);}
 }
 return [sheet('Danh sách nhân sự tổng hợp',summary,mask,canMoney,canHD,kskCan(scope),canNB),...[...groups].map(([name,rows])=>sheet(name,rows,mask,canMoney,canHD,false,canNB))];
}
export async function personnelExportAPI(db,scope,body,today){
 if(!scope||scope.none||!allowed(scope,'nv')||!allowed(scope,'xuat'))fail('Không có quyền xuất dữ liệu nhân sự.',403);
 const selections=body.employees;if(!Array.isArray(selections)||!selections.length||selections.length>100000||selections.some(r=>!r||typeof r.unit!=='string'||typeof r.code!=='string'||!r.code||r.code.length>100))fail('Danh sách xuất không hợp lệ.');
 const asof=body.asof||today;if(!date(asof))fail('Ngày tham chiếu không hợp lệ.');
 const units=[];
 for(const id of new Set(selections.map(r=>r.unit))){
  if(!scope.unitOk(id))fail('Công ty ngoài phạm vi được cấp.',403);
  const key='unit:'+id,meta=await db.prepare('SELECT ver FROM qt_kv WHERE k=?').bind(key).first();if(!meta)fail('Không còn dữ liệu công ty; tải lại danh sách.',409);
  if(body.versions?.[id]!=null&&parseInt(body.versions[id],10)!==meta.ver)fail('Dữ liệu vừa thay đổi; tải lại danh sách trước khi xuất.',409);
  const u=await readReportValue(db,key),after=await db.prepare('SELECT ver FROM qt_kv WHERE k=?').bind(key).first();if(after?.ver!==meta.ver)fail('Dữ liệu đang thay đổi; thử xuất lại.',409);if(!u||u.id!==id||!u.data)fail('Dữ liệu công ty chưa hợp lệ; tải lại trước khi xuất.',409);units.push(u);
 }
 const allUnits=[...units];
 try{
  const unitIdx=await readReportValue(db,'units');
  const seenU=new Set(units.map(u=>u.id));
  for(const meta of list(unitIdx)){
   const uid=meta?.id;
   if(!uid||seenU.has(uid)||!scope.unitOk(uid))continue;
   const extra=await readReportValue(db,'unit:'+uid);
   if(extra&&extra.id===uid){allUnits.push(extra);seenU.add(uid);}
  }
 }catch{}
 const settings=await readReportValue(db,'settings');
 return {ok:true,file:'KSB_Danh_sach_nhan_su_'+today+'.xlsx',sheets:personnelWorkbook(units,selections,{asof,mask:settings?.maskExport!==false,scope,allUnits})};
}
