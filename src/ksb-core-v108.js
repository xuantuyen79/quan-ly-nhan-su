// Authorization mapping for upstream CORE additions. Existing roles and accounts are never modified.
const fields = [
  [['bn'], ['bcnn']],
  [['sq'], ['soqlld']],
  [['bh','tg'], ['bhtg']],
  [['bh','tk'], ['bhtg']],
  [['bh','cfg','kk'], ['bhtg']]
];
const writeFields = fields.concat([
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
  const mod=rec && ({bn:'bcnn',bnmau:'bcnn',bhtk:'bhtg'})[rec.kho];
  return !mod || (editing ? write(scope,[mod]) : read(scope,[mod]));
}
export function coreUnitView(scope,unit) {
  if(scope.sys)return unit;
  for(const [path,mods] of fields)if(!read(scope,mods))set(unit,path,undefined);
  return unit;
}
export function coreUnitGuard(scope,proposed,current) {
  if(scope.sys)return proposed;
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
  return proposed;
}
