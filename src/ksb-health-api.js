import {Health,healthCan} from './ksb-health.js';
import {readReportValue} from './ksb-reports.js';
export async function healthReportAPI(db,scope,body){
 const fail=(m,s=403)=>{throw Object.assign(new Error(m),{status:s});};
 if(!healthCan(scope))fail('Chưa có quyền xem sức khỏe.');
 if(body.export&&!scope.sys&&!['x','s'].includes(scope.q?.xuat))fail('Chưa có quyền xuất Excel.');
 if(!Array.isArray(body.units)||body.units.length>200||!body.units.length)fail('Chọn pháp nhân để báo cáo.',400);
 const units=[];
 for(const id of new Set(body.units)){if(typeof id!=='string'||!scope.unitOk(id))fail('Pháp nhân ngoài phạm vi được cấp.');const key='unit:'+id,before=await db.prepare('SELECT ver FROM qt_kv WHERE k=?').bind(key).first(),unit=await readReportValue(db,key),after=await db.prepare('SELECT ver FROM qt_kv WHERE k=?').bind(key).first();if(!unit||!before||before.ver!==after?.ver)fail('Dữ liệu vừa thay đổi; tải lại báo cáo.',409);if(scope.pb?.length)unit.data.NV=(unit.data?.NV||[]).filter(e=>scope.pb.includes(e['Phòng ban']));units.push(unit);}
 const data=Health.report(units,{unit:body.unit,dept:body.dept,year:body.year,from:body.from,to:body.to,sex:body.sex,type:body.type,result:body.result});return body.export?{ok:true,sheets:Health.workbook(data)}:{ok:true,data};
}
export function healthHistoryEntry(e){if(e?.health||e?.items?.some(x=>x.type==='SK'))return true;const walk=o=>o&&typeof o==='object'&&(Object.hasOwn(o,'SK')||Object.values(o).some(walk));return !!walk(e?.diff);}
export function healthHistoryRead(scope,entries){return (entries||[]).filter(e=>!healthHistoryEntry(e)||healthCan(scope)&&scope.unitOk(e.uid));}
export function healthHistoryMerge(scope,next,previous){if(!Array.isArray(next))throw Object.assign(new Error('Lịch sử nhập không hợp lệ.'),{status:400});const protectedRows=(previous||[]).filter(e=>healthHistoryEntry(e)&&(!healthCan(scope,true)||!scope.unitOk(e.uid)));for(const e of next.filter(healthHistoryEntry)){if(healthCan(scope,true)&&scope.unitOk(e.uid))continue;const old=protectedRows.find(x=>x.id===e.id);if(!old||JSON.stringify(old)!==JSON.stringify(e))throw Object.assign(new Error('Không có quyền thay đổi lịch sử nhập sức khỏe.'),{status:403});}return next.filter(e=>!protectedRows.some(x=>x.id===e.id)).concat(protectedRows);}
