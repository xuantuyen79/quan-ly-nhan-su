/* Integration seams only. All screens, forms and actions above are the KSB GAS source. */
var PORT_ORIGIN=parent.location.origin;
var portWaiting={},portSequence=0;
function portAPI(fn,args){return new Promise(function(resolve,reject){var id=++portSequence;portWaiting[id]={resolve:resolve,reject:reject};parent.postMessage({type:'ksb-qlts-call',id:id,fn:fn,args:args},PORT_ORIGIN);});}
window.addEventListener('message',function(e){if(e.source!==parent||e.origin!==PORT_ORIGIN||e.data.type!=='ksb-qlts-result')return;var p=portWaiting[e.data.id];if(!p)return;delete portWaiting[e.data.id];if(e.data.error)p.reject(new Error(e.data.error));else p.resolve(e.data.data);});
// Shared QLNS users and permissions replace the standalone GAS identity UI.
NAV=NAV.filter(function(g){return g.n!=='Nhân sự';}).map(function(g){return {n:g.n,ds:g.ds.filter(function(x){return x[0]!=='phan-quyen';})};});
['themNV','suaNV','xoaNV','nhapNV'].forEach(function(k){QUYEN_ACT[k]='qlns.employee-editor';});
var sourceLaQT=laQT;laQT=function(){return false;};
// UI-only mapping from the enclosing QLNS theme; no settings, API or data are changed.
function portQlnsTheme(){
  var root=parent.document.documentElement,c=parent.getComputedStyle(root),body=document.body;
  var tokens={'--bg':'--paper','--card':'--surface','--text':'--ink','--ink':'--ink','--muted':'--muted','--faint':'--faint','--line':'--line','--line-soft':'--line','--line2':'--surface-2','--soft':'--pri-soft','--soft2':'--surface-2','--accent':'--pri','--accent-h':'--pri-2','--field':'--line-2','--field-h':'--pri','--row-h':'--surface-2','--g-accent':'--act-grad','--g-accent-h':'--pri-2','--red':'--danger','--red-bg':'--danger-soft','--green':'--pri','--green-bg':'--pri-soft','--yellow':'--warn','--yellow-bg':'--warn-soft','--blue':'--info','--blue-bg':'--info-soft','--qlns-popup-shadow':'--shadow-pop','--qlns-table-heading':'--pri-ink'};
  Object.keys(tokens).forEach(function(k){var v=c.getPropertyValue(tokens[k]).trim();if(v)body.style.setProperty(k,v);});
  body.style.fontFamily=parent.getComputedStyle(parent.document.body).fontFamily;
}
var portCatalogRender=render;
render=function(){document.body.classList.add('qlts-qlns-catalog');portQlnsTheme();return portCatalogRender.apply(this,arguments);};
document.body.classList.add('qlts-qlns-catalog');portQlnsTheme();
var portThemeObserver=new MutationObserver(portQlnsTheme);
portThemeObserver.observe(parent.document.documentElement,{attributes:true,attributeFilter:['data-theme','data-color','style']});
var portSystemTheme=parent.matchMedia('(prefers-color-scheme: dark)');
portSystemTheme.addEventListener('change',portQlnsTheme);
window.addEventListener('unload',function(){portThemeObserver.disconnect();portSystemTheme.removeEventListener('change',portQlnsTheme);});
function portStart(){veKhung();return api('bootstrap').then(function(d){setData(d);apQuyen();S.route=d.initialAsset?parseH('ts/'+encodeURIComponent(d.initialAsset)):parseH(d.initialRoute||location.hash||'tai-san');render();}).catch(function(e){$('#pg').textContent=e.message;});}
window.addEventListener('hashchange',function(){if(S.d)go(location.hash,true);});
// Approved integration: the original dashboard KPI and list share a screen.
var portListView=VIEW['tai-san'].ve;
VIEW['tai-san'].ve=function(arg){return portSourceOverview()+portListView.call(this,arg);};
NAV=NAV.filter(function(g){return g.n!=='Tổng quan';});
VIEW['tong-quan']=VIEW['tai-san'];
QUYEN_TRANG['nhat-ky']='baocao';['cdLuu','cdGuiThu'].forEach(function(k){QUYEN_ACT[k]='danhmuc';});QUYEN_TRANG['cai-dat']='danhmuc';
// Original GAS already owns the transaction forms. The shared QLNS store owns documents.
dsBanKy=function(v){try{return JSON.parse(v||'[]');}catch(e){return [];}};
var portFrameBB=veKhungBB;
function portPatchBBHtml(h){if(!h||h.indexOf('</head>')<0)return h;h=h.replace(/<th>\s*Số serial\s*<\/th>/g,'<th>Thông số kỹ thuật</th>');if(h.indexOf('.ts-kt')>=0)return h;var extra=h.indexOf('<th>Tên tài sản</th><th>Thông số kỹ thuật</th>')>=0?'table.ds th:nth-child(1){width:7%!important}table.ds th:nth-child(2){width:14%!important}table.ds th:nth-child(3){width:22%!important}table.ds th:nth-child(4){width:33%!important}':'table.ds th.hep{width:7%!important}';var css='<style>table.ds{width:100%!important;table-layout:fixed!important}table.ds th,table.ds td{overflow-wrap:break-word!important;word-wrap:break-word!important}table.ds td.nw{white-space:pre-wrap!important;overflow-wrap:break-word!important;word-break:break-word!important}table.ds td.ten-ts{width:auto!important;white-space:normal!important;overflow-wrap:break-word!important;word-break:break-word!important}'+extra+'</style>';return h.replace('</head>',css+'</head>');}
veKhungBB=function(frame,html){var bb=S.bbDang,kind=bb&&(bb.kieu==='Bảo trì'?'bt':bb.kieu==='Thanh lý'?'tl':bb.kieu==='Kiểm kê'?'kk':'gd'),saved=bb&&S.d.issuedDocuments&&S.d.issuedDocuments[kind+'|'+bb.key];return portFrameBB(frame,saved?.html?portPatchBBHtml(saved.html):html);};

qrLink=function(ma){return S.d.url.replace(/#.*$/,'')+'&asset='+encodeURIComponent(ma)+'#taisan';};
qrAnh=function(link){var u=new URL(link),ma=u.searchParams.get('asset');return PORT_ORIGIN+'/asset-qr.svg?unit='+u.searchParams.get('unit')+'&ma='+encodeURIComponent(ma||'');};
document.addEventListener('click',function(e){var a=e.target.closest('a[href^="#ksb-file="]');if(!a)return;e.preventDefault();var bb=S.bbDang;if(!bb)return;api('docBanKy',bb.kieu,bb.key,a.getAttribute('href').split('=')[1]).then(function(file){var bytes=Uint8Array.from(atob(file.data),function(c){return c.charCodeAt(0);}),frame=$('#bbx .bb-khung');frame.removeAttribute('srcdoc');frame.src=URL.createObjectURL(new Blob([bytes],{type:file.mime}));}).catch(function(er){bao(er.message,true);});},true);
var portSettingsAfter=VIEW['cai-dat'].sau;
VIEW['cai-dat'].sau=function(){if(portSettingsAfter)portSettingsAfter();['tenCongTy','diaChi','qr'].forEach(function(k){var e=$('#cdf [name="'+k+'"]');if(e){e.readOnly=true;e.title='Dùng thông tin công ty QLNS';}});var pdf=$('#cdf [name=tuLuuPdf]');if(pdf&&!S.d.pdfReady){pdf.disabled=true;pdf.title='Chưa cấu hình Browser Run';}};
QUYEN_ACT.cdThuMuc='danhmuc';
ACT.cdThuMuc=function(){api('getDriveFolder').catch(function(e){bao(e.message,true);});};
ACT.cdGuiThu=function(el){var done=dangXuLy(el,'Đang xử lý');api('guiThuNhacHan').then(function(r){bao('Đã xếp hàng '+(r.queuedEmail||0)+' email thử theo cấu hình QLNS');}).catch(function(e){bao(e.message,true);}).then(done);};
// Departments remain a shared QLNS master, including on the original catalog screen.
var portCatalogAfter=VIEW['danh-muc'].sau;
VIEW['danh-muc'].sau=function(){if(portCatalogAfter)portCatalogAfter();$$('[data-k="phongBan"],input[data-dm="phongBan"]').forEach(function(e){e.disabled=true;e.title='Dùng danh mục Phòng ban QLNS';});};
// Reuse the backend eligibility projection and the existing confirmation dialog.
DUOC['Cấp phát']=function(a){return !!a.allocation?.allowed;};
var portAPIBase=portAPI;
portAPI=function(fn,args){
 if(fn==='recordMove'&&args[0]?.loai==='Cấp phát'){
  var p=args[0],confirm=(p.ds||[]).filter(function(ma){return S.ix.ts[ma]?.allocation?.requiresReconciliation;});
  if(confirm.length)return hoi('Xác nhận bàn giao ban đầu','Nguồn QLTS ghi Đang sử dụng: '+confirm.map(esc).join(', ')+'. Xác nhận đã kiểm tra hiện trạng và ghi nhận bàn giao mới cho người nhận trong QLNS; không coi tài sản đang nằm trong kho.','Xác nhận bàn giao',false).then(function(ok){if(!ok)throw new Error('Đã hủy bàn giao, dữ liệu chưa thay đổi');return portAPIBase(fn,[Object.assign({},p,{reconcileCodes:confirm})]);});
 }
 return portAPIBase(fn,args);
};
var portSaveDocument=ACT.luuBBDrive;
ACT.luuBBDrive=function(el){if(S.d.pdfReady)return portSaveDocument(el);var bb=S.bbDang;if(!bb)return;chay(el,'luuPdfBienBan',[bb.kieu,bb.key,'',tenTepBB(bb)],'Đã lưu chứng từ vào kho QLNS. Dùng In / Lưu PDF để xuất tệp PDF trên máy.',function(d){nhoFile(bb,d.fileBB);moBB._dang=bb.key;moBB(moBB._kieu,moBB._ds);});};
portStart();
