import { kskCan } from './ksb-ksk.js';
import { NGACH_BAC_FIELDS, nbCanRead, nbCanWrite } from './ksb-ngach-bac.js';
import { hasSalaryRead, isAssetOnlyScope, projectAssetOnlyUnit } from './ksb-permissions.js';
const SALARY_TOP_PATHS = [['lgcc'], ['lgm'], ['chiL']];
const SALARY_DATA_TABLES = ['BL', 'LS'];
const isEmptySalTable = (t, v) => v === undefined || (t === 'BL' && v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 0) || (t === 'LS' && Array.isArray(v) && v.length === 0);
// Authorization mapping for upstream CORE additions. Existing roles and accounts are never modified.
const fields = [
  [['bn'], ['bcnn']],
  [['sq'], ['soqlld']],
  [['dgtv'], ['dgtv']],
  [['bhld'], ['bhld', 'nv']],
  [['bh','tg'], ['bhtg']],
  [['bh','tk'], ['bhtg']],
  [['bh','cfg','kk'], ['bhtg']]
];
const writeFields = fields.concat([
  [['data','QT'],['nv','hoso','dtlop']], [['base','QT'],['nv','hoso','dtlop']], [['ovr','QT'],['nv','hoso','dtlop']], [['profileCatalog'],['nv','hoso','dtlop']],
  [['kn'], ['nv', 'hoso', 'tochuc']],
  [['data','PL'], ['hd']], [['base','PL'], ['hd']], [['ovr','PL'], ['hd']],
  [['data','LS'], ['hd','cocau']], [['base','LS'], ['hd','cocau']], [['ovr','LS'], ['hd','cocau']],
  [['lgcc'], ['cocau']], [['hdDoc'], ['hd']]
]);
const read = (scope, mods) => !!scope && (scope.sys || !scope.pb.length && mods.some(m => ['x','s'].includes(scope.q[m])));
const write = (scope, mods) => !!scope && (scope.sys || scope.can(mods));
const get = (obj, path) => path.reduce((v,k) => v && typeof v === 'object' ? v[k] : undefined, obj);
function set(obj,path,value) {
  let o=obj;
  for(const k of path.slice(0,-1)) { if(!o[k] || typeof o[k]!=='object' || Array.isArray(o[k])) { if(value===undefined)return; o[k]={}; } o=o[k]; }
  if(value===undefined)delete o[path.at(-1)];else o[path.at(-1)]=structuredClone(value);
}
function stable(v) {
  if(v===undefined)return '';
  if(v===null||typeof v!=='object')return JSON.stringify(v);
  if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
  return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
}
export function coreDocumentAllowed(scope,rec,editing=false) {
  if (rec && rec.kho === 'ksk') return kskCan(scope, editing);
  if (rec && rec.kho === 'cc') return editing ? write(scope,['nv','hoso','dtlop']) : read(scope,['nv','hoso','dtlop','dtbaocao']);
  if (rec && rec.kho === 'dt') return editing ? write(scope,['dtlop','dtkhoa','dtketqua']) : read(scope,['dtlop','dtkhoa','dtketqua','dtbaocao']);
  const mod=rec && ({bn:'bcnn',bnmau:'bcnn',bhtk:'bhtg'})[rec.kho];
  return !mod || (editing ? write(scope,[mod]) : read(scope,[mod]));
}
export function coreUnitAllReadable(scope) {
  if (!scope || scope.none) return false;
  if (scope.sys) return true;
  if (scope.pb && scope.pb.length) return false;
  if (isAssetOnlyScope(scope) || !hasSalaryRead(scope)) return false;
  return fields.every(([, mods]) => read(scope, mods)) && nbCanRead(scope);
}
export function coreUnitView(scope,unit) {
  if(scope.sys)return unit;
  if(isAssetOnlyScope(scope))return projectAssetOnlyUnit(unit);
  for(const [path,mods] of fields)if(!read(scope,mods))set(unit,path,undefined);
  if(!hasSalaryRead(scope)){
    for(const path of SALARY_TOP_PATHS)set(unit,path,undefined);
    for(const root of ['data','base']){
      if(unit?.[root] && Object.hasOwn(unit[root],'BL'))unit[root].BL={};
      if(unit?.[root] && Object.hasOwn(unit[root],'LS'))unit[root].LS=[];
    }
    if(unit?.ovr){delete unit.ovr.BL;delete unit.ovr.LS;}
  }
  if(!nbCanRead(scope)){
    set(unit,['ngachBac'],undefined);
    set(unit,['nbHist'],undefined);
    for(const root of ['data','base']){
      for(const e of (unit?.[root]?.NV||[]))for(const f of NGACH_BAC_FIELDS)delete e[f];
    }
    if(unit?.ovr?.NV)for(const v of Object.values(unit.ovr.NV))if(v?.row)for(const f of NGACH_BAC_FIELDS)delete v.row[f];
  }
  return unit;
}
export function coreUnitGuard(scope,proposed,current) {
  if(scope.sys)return proposed;
  if(isAssetOnlyScope(scope)){
    const allowedTop=new Set(['id','name','ver','scannedAt','brand','info','ts','data']);
    for(const k of Object.keys(proposed||{})){
      if(!allowedTop.has(k) && stable(proposed[k])!==stable(current?.[k])){ const error=new Error('Tài khoản QLTS không được sửa dữ liệu nhân sự hoặc tiền lương.'); error.status=403; throw error; }
    }
    if(proposed?.data){
      const curProj=projectAssetOnlyUnit(current);
      for(const t of Object.keys(proposed.data)){
        if(t==='NV'||t==='PB')continue;
        const val=proposed.data[t];
        const emptyVal=val===undefined||(Array.isArray(val)&&val.length===0)||(val&&typeof val==='object'&&!Array.isArray(val)&&Object.keys(val).length===0);
        if(!emptyVal && stable(val)!==stable(current?.data?.[t])){ const error=new Error('Tài khoản QLTS không được sửa bảng dữ liệu '+t+'.'); error.status=403; throw error; }
      }
      if(proposed.data.NV && stable(proposed.data.NV)!==stable(curProj?.data?.NV)){ const error=new Error('Tài khoản QLTS không được sửa danh sách nhân viên.'); error.status=403; throw error; }
      if(proposed.data.PB && stable(proposed.data.PB)!==stable(curProj?.data?.PB)){ const error=new Error('Tài khoản QLTS không được sửa phòng ban.'); error.status=403; throw error; }
    }
    // Restore all non-asset properties from current so asset-only sync never wipes HR/salary data.
    for(const k of Object.keys(current||{}))if(k!=='ts'&&k!=='ver')proposed[k]=structuredClone(current[k]);
    return proposed;
  }
  if(!hasSalaryRead(scope)){
    for(const path of SALARY_TOP_PATHS){
      const before=get(current,path),after=get(proposed,path);
      if(after!==undefined && stable(before)!==stable(after)){ const error=new Error('Không có quyền sửa dữ liệu tiền lương.'); error.status=403; throw error; }
      set(proposed,path,before);
    }
    for(const root of ['data','base','ovr'])for(const t of SALARY_DATA_TABLES){
      const before=get(current,[root,t]),after=get(proposed,[root,t]);
      if(!isEmptySalTable(t,after) && stable(before)!==stable(after)){ const error=new Error('Không có quyền sửa dữ liệu bảng lương / lịch sử lương.'); error.status=403; throw error; }
      set(proposed,[root,t],before);
    }
  }
  const chots = u => Object.fromEntries(Object.entries(u?.dgtv?.ds||{}).filter(([,v])=>v?.chot).map(([k,v])=>[k,v.chot]));
  if (Object.hasOwn(proposed,'dgtv') && stable(chots(proposed)) !== stable(chots(current))) { const error=new Error('Chưa được cấp thẩm quyền chốt/mở chốt thử việc.'); error.status=403; throw error; }
  if (!write(scope,['nv','hoso'])) { for(const table of ['data','base','ovr']) for(const key of ['Chỗ ở hiện tại','Ảnh đại diện']) { const vals=u=>(table==='ovr'?Object.entries(u?.ovr?.NV||{}).map(([id,v])=>({...v?.row,'Mã NV':id})):(u?.[table]?.NV||[])).map(e=>[e['Mã NV'],e[key]||'']); if(stable(vals(proposed))!==stable(vals(current))){ const error=new Error('Không có quyền sửa hồ sơ nhân sự.');error.status=403;throw error; } } }
  if(scope.q?.dgtv==='s'){
    const tableMods={NV:['nv','hoso'],PB:['nv','tochuc'],CV:['nv','tochuc'],HD:['hd'],CC:['cc'],BL:['bl'],DON:['np'],QP:['np'],GT:['nv','hoso']};
    for(const root of ['data','base','ovr'])for(const [table,mods]of Object.entries(tableMods)){if(write(scope,mods))continue;const before=get(current,[root,table]),after=get(proposed,[root,table]);if(after!==undefined&&stable(before)!==stable(after)){const error=new Error('Quyền thử việc không cho sửa dữ liệu '+table+'.');error.status=403;throw error;}set(proposed,[root,table],before);}
  }
  const parents = u => JSON.stringify(((u && u.data && u.data.PB) || []).map(r => [r['Mã phòng ban'], r['Thuộc phòng ban'] || '']).sort((a,b)=>String(a[0]).localeCompare(String(b[0]))));
  if(parents(proposed)!==parents(current) && !write(scope,['tochuc','nv'])) {
    const error=new Error('Không có quyền sửa cơ cấu phòng ban.');error.status=403;throw error;
  }
  for(const [path,mods] of writeFields) {
    if(write(scope,mods))continue;
    const before=get(current,path),after=get(proposed,path);
    if(after!==undefined && stable(before)!==stable(after)){ const error=new Error('Không có quyền sửa dữ liệu '+mods[0]+'.'); error.status=403; throw error; }
    // Hidden fields omitted by a legitimate sync must survive intact.
    set(proposed,path,before);
  }
  if(!nbCanWrite(scope)){
    for(const path of [['ngachBac'],['nbHist']]){
      const before=get(current,path),after=get(proposed,path);
      if(after!==undefined && stable(before)!==stable(after)){ const error=new Error('Không có quyền sửa dữ liệu ngạch, bậc lương.'); error.status=403; throw error; }
      set(proposed,path,before);
    }
    const nvFieldMap=u=>Object.fromEntries((u?.data?.NV||[]).map(e=>[String(e['Mã NV']||''),Object.fromEntries(NGACH_BAC_FIELDS.map(f=>[f,e[f]]))]));
    const curMap=nvFieldMap(current);
    const restoreRow=(row,id)=>{const cur=curMap[String(id||'')];if(!cur||!row)return;for(const f of NGACH_BAC_FIELDS){if(cur[f]===undefined)delete row[f];else row[f]=structuredClone(cur[f]);}};
    for(const root of ['data','base']){
      for(const e of (proposed?.[root]?.NV||[])){
        const cur=curMap[String(e['Mã NV']||'')];
        if(!cur)continue;
        for(const f of NGACH_BAC_FIELDS){
          if(Object.hasOwn(e,f) && stable(e[f])!==stable(cur[f])){ const error=new Error('Không có quyền sửa thông tin ngạch, bậc lương.'); error.status=403; throw error; }
        }
        restoreRow(e,e['Mã NV']);
      }
    }
    if(proposed?.ovr?.NV){
      for(const [id,entry] of Object.entries(proposed.ovr.NV)){
        if(!entry?.row)continue;
        const cur=curMap[String(id)];
        if(!cur)continue;
        for(const f of NGACH_BAC_FIELDS){
          if(Object.hasOwn(entry.row,f) && stable(entry.row[f])!==stable(cur[f])){ const error=new Error('Không có quyền sửa thông tin ngạch, bậc lương.'); error.status=403; throw error; }
        }
        const curOvr=current?.ovr?.NV?.[id]?.row;
        if(curOvr)for(const f of NGACH_BAC_FIELDS)if(Object.hasOwn(curOvr,f))entry.row[f]=structuredClone(curOvr[f]);
      }
    }
  }
  return proposed;
}
