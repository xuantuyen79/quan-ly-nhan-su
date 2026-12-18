// Selective v1.0.10 additions: no schema creation and no implicit grants.
import {readReportValue} from './ksb-reports.js';
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
export function imageBytes(data,declared='image/jpeg'){
 const m=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]*={0,2})$/.exec(String(data||''));
 if(!m||m[1]!==declared||m[2].length>160000||m[2].length%4)fail('Ảnh không hợp lệ hoặc quá lớn.');
 let raw;try{raw=atob(m[2]);if(btoa(raw)!==m[2])fail('Base64 không hợp lệ.');}catch{fail('Base64 không hợp lệ.');}
 const b=Uint8Array.from(raw,c=>c.charCodeAt(0)),h=(i,x)=>x.every((n,j)=>b[i+j]===n);
 const type=h(0,[255,216,255])?'image/jpeg':h(0,[137,80,78,71,13,10,26,10])?'image/png':h(0,[82,73,70,70])&&h(8,[87,69,66,80])?'image/webp':'';
 if(type!==declared)fail('Chữ ký ảnh không khớp MIME.');return {bytes:b,base64:m[2]};
}
function bytesToB64(bytes){
 let s='';for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
 return btoa(s);
}
export async function avatarAPI(db,scope,params,body,method,now,r2=null){
 const id=String(body.unit||params.get('unit')||''),requested=String(body.ma||params.get('ma')||''),u=await readReportValue(db,'unit:'+id);
 if(!u||!scope.unitOk(id)||scope.pb.length||!scope.sys&&!['nv','hoso'].some(k=>['x','s'].includes(scope.q[k])))fail('Không được truy cập ảnh ngoài phạm vi hồ sơ.',403);
 const rows=u.data?.NV||[],matches=rows.filter(e=>String(e['Mã NV']).trim().toUpperCase()===requested.trim().toUpperCase());
 if(method==='POST'&&!scope.sys&&!scope.can(['nv','hoso']))fail('Không có quyền sửa ảnh hồ sơ.',403);
 if(params.get('list')==='1'&&method==='GET'){
  const counts=new Map();for(const e of rows){const k=String(e['Mã NV']).trim().toUpperCase();counts.set(k,(counts.get(k)||0)+1);}
  return {ok:true,list:(await db.prepare("SELECT ma,at,length(coalesce(data,''))>0 AS has FROM anh").all()).results.filter(x=>counts.get(String(x.ma).trim().toUpperCase())===1).map(x=>({ma:x.ma,at:x.at,has:x.has?1:0,url:x.has?'/api/anh?ma='+encodeURIComponent(x.ma)+'&t='+x.at:''}))};
 }
 if(matches.length!==1)fail('Mã nhân viên không tồn tại hoặc mơ hồ.',409);
 const otherUnits=(await db.prepare("SELECT k FROM qt_kv WHERE k LIKE 'unit:%'").all()).results;for(const row of otherUnits){if(row.k==='unit:'+id)continue;const other=await readReportValue(db,row.k);if((other?.data?.NV||[]).some(e=>String(e['Mã NV']).trim().toUpperCase()===requested.trim().toUpperCase()))fail('Mã legacy trùng giữa các pháp nhân; chưa thể gán ảnh duy nhất.',409);}
 // Existing accounts are global, so never silently bind two legacy spellings.
 const accounts=(await db.prepare('SELECT ma FROM nv WHERE upper(trim(ma))=?').bind(requested.trim().toUpperCase()).all()).results;
 if(accounts.length!==1)fail('Tài khoản nhân viên thiếu hoặc mơ hồ.',409);
 const ma=accounts[0].ma,old=await db.prepare('SELECT data,at FROM anh WHERE ma=?').bind(ma).first();
 if(method==='GET'){
  const has=!!(old&&old.data),url=has?'/api/anh?ma='+encodeURIComponent(ma)+'&t='+old.at:'';
  if(params.get('meta')==='1')return {ok:true,ma,at:old?.at||0,has:has?1:0,url};
  if(!has)return {ok:true,ma,at:old?.at||0,url:'',data:''};
  if(old.data==='r2'){
   if(!r2)return {ok:true,ma,at:old.at,url:'',data:''};
   const obj=await r2.get('avatar/'+ma);
   if(!obj)return {ok:true,ma,at:old.at,url:'',data:''};
   return {ok:true,ma,at:old.at,url,data:'data:image/jpeg;base64,'+bytesToB64(new Uint8Array(await obj.arrayBuffer()))};
  }
  return {ok:true,ma,at:old.at,url,data:'data:image/jpeg;base64,'+old.data};
 }
 if(!Number.isSafeInteger(body.base)||body.base!==(old?.at||0))fail('Ảnh vừa thay đổi. Mở lại để xem ảnh mới, không ghi đè.',409);
 const parsed=body.xoa?null:imageBytes(body.data),stored=parsed?(r2?'r2':parsed.base64):'',at=Math.max(now,(old?.at||0)+1);
 // Keep an empty tombstone: deletion cannot let an obsolete version overwrite a newer image.
 const r=old?await db.prepare('UPDATE anh SET data=?,at=? WHERE ma=? AND at=?').bind(stored,at,ma,body.base).run():await db.prepare('INSERT INTO anh(ma,data,at)VALUES(?,?,?) ON CONFLICT(ma) DO NOTHING').bind(ma,stored,at).run();
 if(!r.meta.changes)fail('Ảnh vừa thay đổi. Không ghi đè.',409);
 if(r2){if(parsed)await r2.put('avatar/'+ma,parsed.bytes,{httpMetadata:{contentType:'image/jpeg'},customMetadata:{ma,at:String(at)}});else await r2.delete('avatar/'+ma);}
 const url=parsed?'/api/anh?ma='+encodeURIComponent(ma)+'&t='+at:'';
 return {ok:true,at,url,data:parsed?'data:image/jpeg;base64,'+parsed.base64:''};
}
export async function probationRecipients(db,scope,p){
 if(!p||!scope.unitOk(p.unit)||scope.pb.length||!scope.sys&&!scope.can(['dgtv']))fail('Không có quyền gửi phiếu thử việc.',403);
 const u=await readReportValue(db,'unit:'+p.unit),e=u?.data?.NV?.find(x=>x['Mã NV']===p.ma),contracts=(u?.data?.HD||[]).filter(h=>h['Mã NV']===p.ma&&h['Số hợp đồng']===p.contract&&/thử việc/i.test(h['Loại hợp đồng']||''));
 if(!e||contracts.length!==1)fail('Hợp đồng thử việc không xác định duy nhất.',409);
 const pb=(u.data.PB||[]).find(x=>x['Tên phòng ban']===e['Phòng ban']),head=(u.data.NV||[]).find(x=>x['Mã NV']===pb?.['Mã NV trưởng bộ phận']);
 const target=p.recipient==='nv'?e:p.recipient==='tbp'&&head?.['Mã NV']!==e['Mã NV']?head:null;
 if(!target?.['Email công ty'])fail('Chưa xác định được email người nhận trong hồ sơ.');return target['Email công ty'].trim().toLowerCase();
}
