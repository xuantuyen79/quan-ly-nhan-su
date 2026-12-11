// Technical projection for the unmodified KSB GAS views; this is not another store.
export function qltsSourceData(unit,engine,{date,canWrite=false,user='',origin='',files=[],logo='',staffState,allUnits}={}){
 const T=unit.ts||{},L=T.ksb||{};
 date||=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const addMo=(iso,m)=>{if(!iso||!/^\d{4}-\d{2}-\d{2}$/.test(String(iso)))return '';const p=String(iso).split('-').map(Number),d=new Date(Date.UTC(p[0],p[1]-1+Math.round(m),1)),cuoi=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(p[2],cuoi));return d.toISOString().slice(0,10);};
 const days=s=>s&&/^\d{4}-\d{2}-\d{2}$/.test(String(s))?Math.round((Date.parse(s)-Date.parse(date))/864e5):null;
 const lcCalc=(x,cfg)=>{
  if(engine?.lifecycle)return engine.lifecycle(x,cfg,date);
  if(typeof assetLifecycleInfo==='function')return assetLifecycleInfo(x,cfg,date);
  const gName=x.nhom||x.loai||'',gRaw=(cfg?.tuoiThoNhom||{})[gName],tNhom=gRaw!==undefined&&gRaw!==''&&gRaw!==null&&Number.isFinite(+gRaw)&&+gRaw>0?+gRaw:null;
  const oRaw=x.tuoiThoNam,tRieng=oRaw!==undefined&&oRaw!==''&&oRaw!==null&&Number.isFinite(+oRaw)&&+oRaw>0?+oRaw:null;
  const tEff=tRieng!=null?tRieng:tNhom,bRaw=x.baoHanhThang,bhThang=bRaw!==undefined&&bRaw!==''&&bRaw!==null&&Number.isFinite(+bRaw)&&+bRaw>=0?Math.round(+bRaw):null;
  const ngaySD=String(x.ngaySuDung||'').slice(0,10),hanBH=String(x.baoHanh||x.hanBH||'').slice(0,10),ngayTTR=String(x.ngayThayThe||'').slice(0,10);
  const ngayTTDK=ngayTTR||(ngaySD&&tEff?addMo(ngaySD,tEff*12):'');
  const cRaw=x.chiPhiThayThe,cpTT=cRaw!==undefined&&cRaw!==''&&cRaw!==null&&Number.isFinite(+cRaw)&&+cRaw>=0?Math.round(+cRaw):null;
  const dgCuoi=String(x.danhGiaCuoi||'').slice(0,10),kqDG=String(x.ketQuaDanhGia||''),dgTiep=String(x.danhGiaTiep||'').slice(0,10);
  const st=x.ksbStatus||x.tt||'',active=x.loai!=='dt'&&!['Đã thanh lý','Thanh lý','Đã hủy','Thất lạc','Mất'].includes(st),nBH=Number(cfg?.baoTruocBH??30);
  const conBH=days(hanBH),conSD=days(ngayTTDK),conDG=days(dgTiep);
  return {ngaySuDung:ngaySD,baoHanhThang:bhThang,hanBH,tuoiThoNam:tRieng,tuoiThoNhom:tNhom,tuoiThoHieuLuc:tEff,tuoiThoTheoNhom:tRieng==null&&tNhom!=null,ngayThayThe:ngayTTR,ngayThayTheDuKien:ngayTTDK,chiPhiThayThe:cpTT,ngayDanhGiaCuoi:dgCuoi,ketQuaDanhGia:kqDG,ngayDanhGiaTiep:dgTiep,conBH,conSD,conDG,sapHetBH:active&&!!hanBH&&conBH!==null&&conBH>=0&&conBH<=nBH,hetBHCanDanhGia:active&&!!hanBH&&conBH!==null&&conBH<0&&(!dgCuoi||dgCuoi<hanBH)&&kqDG!=='Đề xuất thay thế'&&kqDG!=='Đề xuất thanh lý',denHanDanhGia:active&&!!dgTiep&&dgTiep<=date&&(!dgCuoi||dgCuoi<dgTiep)&&kqDG!=='Đề xuất thanh lý',denHanSuDung:active&&!!ngayTTDK&&ngayTTDK<=date&&kqDG!=='Đề xuất thanh lý',deXuatThayThe:active&&kqDG==='Đề xuất thay thế'};
 };
 const nv=(unit.data?.NV||[]).map(x=>({ma:x['Mã NV'],hoTen:x['Họ và tên'],phongBan:x['Phòng ban']||'',chucVu:x['Chức danh công việc']||x['Chức vụ']||'',email:x['Email công ty']||x['Email']||'',viTriLamViec:x['Nơi làm việc']||'',trangThai:typeof staffState==='function'?(staffState(x)==='left'?'Đã nghỉ':staffState(x)==='future'?'Chưa vào làm':'Đang làm'):'Chưa xác minh',quanLyKho:false}));
 const months=(a,b)=>{if(!a||!b)return 0;const x=a.split('-').map(Number),y=b.split('-').map(Number);return Math.max(0,(y[0]-x[0])*12+y[1]-x[1]-(y[2]<x[2]?1:0));};
 const ts=(T.ds||[]).filter(x=>x.loai!=='dt').map(x=>{const disposal=(L.tl||[]).filter(r=>r.ma===x.ma).sort((a,b)=>a.ngay.localeCompare(b.ngay))[0],den=disposal&&disposal.ngay<date?disposal.ngay:date,term=(Number(x.khNam)||0)*12,used=Math.min(term,months(x.ngay,den)),price=Number(x.gia)||0,kh=term?price/term*used:0,lc=lcCalc(x,T.ksbConfig||{});return {allocation:engine.eligibility?engine.eligibility(unit,x,'recordMove','Cấp phát'):{allowed:false},nguonQLTS:x.qltsImport?.status||'',ma:x.ma,ten:x.ten,loai:x.nhom||'',thuongHieu:x.thuongHieu||'',model:x.model||'',serial:x.serial||'',ngayMua:x.ngay||'',ngaySuDung:lc.ngaySuDung,nhaCungCap:x.ncc||'',nguyenGia:x.gia,thoiGianKH:x.khNam,baoHanhThang:lc.baoHanhThang,hanBH:lc.hanBH,tuoiThoNam:lc.tuoiThoNam,tuoiThoNhom:lc.tuoiThoNhom,tuoiThoHieuLuc:lc.tuoiThoHieuLuc,tuoiThoTheoNhom:lc.tuoiThoTheoNhom,ngayThayThe:lc.ngayThayThe,ngayThayTheDuKien:lc.ngayThayTheDuKien,chiPhiThayThe:lc.chiPhiThayThe,ngayDanhGiaCuoi:lc.ngayDanhGiaCuoi,ketQuaDanhGia:lc.ketQuaDanhGia,ngayDanhGiaTiep:lc.ngayDanhGiaTiep,ngayBTTiep:x.baoTri||'',anh:x.anhNguon||'',ghiChu:x.ghi||'',nguoiSD:x.giu||'',phongBan:x.phongBan||'',viTri:x.viTri||'',phapNhan:unit.name,unitId:unit.id,tinhTrang:x.ksbStatus||(x.tt==='Chờ đối chiếu'?'Chưa ghi nhận người sử dụng':x.giu||x.phongBan?'Đang sử dụng':({'Sử dụng tốt':'Trong kho','Thanh lý':'Đã thanh lý','Hỏng cần sửa':'Hỏng','Mất':'Thất lạc'})[x.tt]||x.tt),taoLuc:x.qlnsCreatedAt||x.taoNguon||'',khNam:term?price/(term/12):0,khLuyKe:kh,gtcl:Math.max(0,price-kh),thangKH:used,tongThangKH:term,hetKH:!!term&&used>=term,conBH:lc.conBH,conBT:days(x.baoTri),conSD:lc.conSD,conDG:lc.conDG,sapHetBH:lc.sapHetBH,hetBHCanDanhGia:lc.hetBHCanDanhGia,denHanDanhGia:lc.denHanDanhGia,denHanSuDung:lc.denHanSuDung,deXuatThayThe:lc.deXuatThayThe,ngayTL:disposal?.ngay||''};});
 const dm=engine.catalogs(unit);dm.phongBan=[...new Set((unit.data?.PB||[]).map(p=>p['Tên phòng ban']).concat(nv.map(n=>n.phongBan)).filter(Boolean))];
 const perms=canWrite?['ts.sua','ts.xoa','giaonhan','muontra','baotri','thanhly','kk.ghi','kk.quanly','baocao','danhmuc']:['baocao'];
 const unitsList=Array.isArray(allUnits)&&allUnits.length?allUnits:[unit];
 const tsThayTheAll=[];
 for(const u2 of unitsList){
  const T2=u2.ts||{},L2=T2.ksb||{},nvMap=Object.fromEntries((u2.data?.NV||[]).map(n=>[n['Mã NV'],n['Họ và tên']||'']));
  for(const x of (T2.ds||[]).filter(a=>a.loai!=='dt')){
   const lc=lcCalc(x,T2.ksbConfig||{});if(!lc.deXuatThayThe)continue;
   const lastDg=(L2.dg||[]).filter(r=>r.ma===x.ma).sort((a,b)=>a.ngay<b.ngay?-1:a.ngay>b.ngay?1:String(a.id).localeCompare(String(b.id))).at(-1);
   const namTT=(lc.ngayThayTheDuKien||lc.ngayDanhGiaCuoi||date).slice(0,4);
   tsThayTheAll.push({unitId:u2.id,phapNhan:u2.name,ma:x.ma,ten:x.ten,loai:x.nhom||'',phongBan:x.phongBan||'',nguoiSD:x.giu||'',nguoiSDTen:x.giu?(nvMap[x.giu]||x.giu):'',viTri:x.viTri||'',ngayMua:x.ngay||'',ngaySuDung:lc.ngaySuDung,hanBH:lc.hanBH,tuoiThoHieuLuc:lc.tuoiThoHieuLuc,ngayThayTheDuKien:lc.ngayThayTheDuKien,namDuKien:namTT,chiPhiThayThe:lc.chiPhiThayThe,nguyenGia:Number(x.gia)||0,ngayDanhGiaCuoi:lc.ngayDanhGiaCuoi,ketQuaDanhGia:lc.ketQuaDanhGia,ngayDanhGiaTiep:lc.ngayDanhGiaTiep,nguoiDanhGia:lastDg?.nguoiDanhGia||'',ghiChuDanhGia:lastDg?.ghiChu||'',ghiChu:x.ghi||'',cungDonVi:u2.id===unit.id});
  }
 }
 const result={app:{ten:'Quản lý tài sản',thuongHieu:'KSB',phienBan:'1.5.1'},homNay:date,caiDat:{tenCongTy:unit.name,diaChi:unit.info?.diaChi||'',qr:origin+'/asset-qr.svg?unit='+encodeURIComponent(unit.id)+'&ma=',baoTruocBH:30,baoTruocBT:7,nhacBanKy:true,tuLuuPdf:false,tuoiThoNhom:structuredClone(T.ksbConfig?.tuoiThoNhom||{}),mauBB:JSON.stringify((()=>{const m=engine.templates(unit);m.chung.logo=logo||unit.brand?.logo||m.chung.logo;return m;})()),...(T.ksbConfig||{}),...(T.ksbMail||{})},dm,ttList:['Đang sử dụng','Trong kho','Đang cho mượn','Đang sửa chữa','Hỏng','Thất lạc','Chờ thanh lý','Đã thanh lý'],kkKq:['Có mặt','Thiếu','Hỏng','Sai vị trí'],dgKq:['Hoạt động tốt — Tiếp tục sử dụng','Cần bảo trì, sửa chữa','Xuống cấp — Cần theo dõi','Đề xuất thay thế','Đề xuất thanh lý'],ts,nv,dg:structuredClone(L.dg||[]),dsPhapNhan:unitsList.map(u2=>({id:u2.id,ten:u2.name})),tsThayTheAll,unitId:unit.id,url:origin+'/quan-tri?unit='+encodeURIComponent(unit.id)+'#taisan',ssUrl:'',cheDo:'chinh-thuc',laChu:false,me:{uid:user,name:user,perms}};
 result.issuedDocuments=structuredClone(T.ksbDocuments||{});
 for(const k of ['gd','bt','mt','tl','kk'])result[k]=structuredClone(L[k]||[]).map(r=>{const signed=(r.documents||[]).filter(d=>!d.removedAt&&d.field==='banKy');r.banKy=signed.length?JSON.stringify(signed.map(d=>{const meta=files.find(f=>f.id===d.file)||{};return {id:d.file,ten:meta.name||'Bản ký',url:'#ksb-file='+d.file,pdf:meta.type==='application/pdf'};})):'';if(r.fileBB)r.fileBB='#ksb-file='+r.fileBB;return r;});return result;
}
export function qltsSourceCommand(unit,fn,args=[]){
 const ids=['undoMove','deleteMaint','deleteLoan','undoDisposal','deleteAudit','deleteEvaluation'];
 if(ids.includes(fn))return {action:fn,payload:{id:args[0]}};
 if(['recordMove','loanOut','saveMaint','dispose','createAudit','saveEvaluation'].includes(fn))return {action:fn,payload:args[0]};
 if(fn==='saveGroupLifespan')return {action:'saveGroupLifespan',payload:{tuoiThoNhom:args[0]}};
 if(['updateMove','updateLoan','updateMaint','updateDisposal','loanReturn'].includes(fn))return {action:fn,payload:{...args[1],id:args[0]}};
 if(fn==='setStatus')return {action:fn,payload:{ma:args[0],tt:args[1],ghiChu:args[2]}};
 if(fn==='setAuditResults'||fn==='applyAudit')return {action:fn,payload:args[0]};
 if(fn==='deleteAsset')return {action:'catalogDelete',payload:{ma:args[0]}};
 if(fn==='saveLists'){const catalogs={...args[0]};delete catalogs.phongBan;return {action:'saveCatalogs',payload:{catalogs}};}
 if(fn==='renameListItem'){if(args[0]==='phongBan')throw new Error('Phòng ban dùng chung QLNS; chỉnh tại danh mục QLNS');return {action:'renameCatalog',payload:{kind:args[0],old:args[1],name:args[2]}};}
 if(fn==='uploadPhoto'||fn==='deletePhoto'){const x=unit.ts?.ds?.find(x=>x.ma===args[0]);if(!x)throw new Error('Không có tài sản');return {action:'catalogSave',payload:{rows:[{...x,create:false,anhNguon:fn==='uploadPhoto'?args[1]:''}]}};}
 if(fn==='batNhacHan')return {action:'saveMailConfig',payload:{config:{...(unit.ts?.ksbMail||{}),nhacHan:!!args[0],gioGui:+args[1]}}};
 if(fn==='guiThuNhacHan')return {action:'queueTestMail',payload:{email:(unit.ts?.ksbMail?.emailNhan||'').split(/[,;\s]+/).filter(Boolean)[0]||''}};
 if(fn==='saveSettings'&&!args[0]?.mauBB)return {action:'saveSourceSettings',payload:args[0]};
 if(fn==='saveSettings'&&args[0]?.mauBB)return {action:'saveTemplates',payload:{templates:JSON.parse(args[0].mauBB)}};
 if(fn==='importAssets')return {action:'sourceImportAssets',payload:{rows:args[0],opt:args[1]||{}}};
 if(fn==='saveAsset'&&args[0]?.loTaiSan)return {action:'sourceImportAssets',payload:{rows:args[0].loTaiSan,opt:{chiThemMoi:true,anhLo:args[0].anhLo}}};
 if(fn==='saveAsset'||fn==='importAssets'){
  const p=args[0],list=fn==='importAssets'?p.filter(a=>args[1]?.trung==='cap-nhat'||!(unit.ts?.ds||[]).some(x=>x.ma===a.ma)):p.loTaiSan||[p],create=fn==='importAssets'?true:!!args[1];return {action:list.length?'catalogSave':null,skipped:fn==='importAssets'?p.length-list.length:0,payload:{rows:list.map(a=>{const x=(unit.ts?.ds||[]).find(x=>x.ma===a.ma)||{};return {id:x.id,create:fn==='importAssets'?!x.id:create,loai:'vl',ma:a.ma,ten:a.ten,nhom:a.loai,thuongHieu:a.thuongHieu,model:a.model,serial:a.serial,ngay:a.ngayMua,ngaySuDung:a.ngaySuDung,ncc:a.nhaCungCap,gia:a.nguyenGia,khNam:a.thoiGianKH,baoHanhThang:a.baoHanhThang,baoHanh:a.hanBH,tuoiThoNam:a.tuoiThoNam,ngayThayThe:a.ngayThayThe,chiPhiThayThe:a.chiPhiThayThe,danhGiaTiep:a.ngayDanhGiaTiep,baoTri:a.ngayBTTiep,anhNguon:p.anhLo||a.anh,ghi:a.ghiChu,viTri:a.viTri};})}};
 }
 throw new Error('Kết nối QLNS cho thao tác '+fn+' chưa hoàn tất');
}
