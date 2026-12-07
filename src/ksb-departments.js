// Selective v1.0.9 department tree: upstream traversal, isolated by KSB unit.
// Factory is embedded verbatim in phan-mem.html by tools/build-core-v109.mjs.
export function departmentTools() {
  // Approved KSB managing unit; same ID already used by ksbOrgDepartments. Never infer this from company names.
  const KSB_PARENT_UNIT_ID = 'umwlvah146e7w';
  const code = v => String(v == null ? '' : v).trim().toUpperCase();
  function tree(u) {
    const rows = (u && u.data && u.data.PB) || [], byCode = new Map(), byName = new Map(), parent = new Map(), kids = new Map(), errors = [];
    for (const r of rows) {
      const id = code(r['Mã phòng ban']), name = String(r['Tên phòng ban'] || '');
      if (!id || !name) continue;
      if (byCode.has(id) || byName.has(name)) { errors.push('Mã hoặc tên phòng ban bị trùng trong đơn vị.'); continue; }
      byCode.set(id,r); byName.set(name,id);
    }
    for (const [id,r] of byCode) {
      const p = code(r['Thuộc phòng ban']); if (!p) continue;
      if (p === id || !byCode.has(p)) { errors.push('Phòng cấp trên không hợp lệ trong cùng pháp nhân.'); continue; }
      parent.set(id,p);
    }
    for (const id of parent.keys()) {
      const seen = new Set(); let p = id;
      while (parent.has(p)) { if (seen.has(p)) { errors.push('Quan hệ phòng ban tạo vòng lặp.'); break; } seen.add(p); p = parent.get(p); }
    }
    // Do not traverse invalid input; validation rejects new invalid relationships before storage.
    if (errors.length) parent.clear();
    for (const [id,p] of parent) { if (!kids.has(p)) kids.set(p,[]); kids.get(p).push(id); }
    return {byCode,byName,parent,kids,errors};
  }
  function ancestors(u,name) { const t=tree(u), out=[]; let p=t.parent.get(t.byName.get(name)); while(p) { out.push(t.byCode.get(p)['Tên phòng ban']);p=t.parent.get(p); }return out; }
  function descendants(u,name) { const t=tree(u),out=[name],ids=[t.byName.get(name)];for(let i=0;i<ids.length;i++)for(const k of t.kids.get(ids[i])||[]) {ids.push(k);out.push(t.byCode.get(k)['Tên phòng ban']);}return out; }
  function matches(u,dept,want) { return !want || dept===want || ancestors(u,dept).includes(want); }
  function ordered(u,list) {
    const out=[],set=new Set(list),t=tree(u); for(const n of list)for(const a of ancestors(u,n))set.add(a);
    function walk(n) {if(out.includes(n))return;out.push(n);for(const id of t.kids.get(t.byName.get(n))||[]){const name=t.byCode.get(id)['Tên phòng ban'];if(set.has(name))walk(name);}}
    for(const n of set)if(!ancestors(u,n).some(a=>set.has(a)))walk(n);for(const n of set)walk(n);return out;
  }
  function validate(proposed,current) {
    const signature=u=>JSON.stringify(((u&&u.data&&u.data.PB)||[]).map(r=>[code(r['Mã phòng ban']),r['Tên phòng ban'],code(r['Thuộc phòng ban'])]));
    if(signature(proposed)===signature(current))return; // do not reject unrelated legacy saves
    const t=tree(proposed), errors=t.errors;
    if (proposed.id === KSB_PARENT_UNIT_ID) {
      const before=tree(current), name=r=>String(r['Tên phòng ban']||'').trim().replace(/\s+/g,' ');
      const find=(tr,re)=>Array.from(tr.byCode.entries()).find(([,r])=>re.test(name(r)));
      const boardRe=/^(hđqt|hội đồng quản trị)(?:\s*\(hđqt\))?$/i, executiveRe=/^ban (?:điều hành|giám đốc)$/i;
      // Keep existing department identity authoritative even if its label is edited.
      const oldBoard=find(before,boardRe), oldExecutive=find(before,executiveRe);
      const board=oldBoard ? (t.byCode.has(oldBoard[0]) ? [oldBoard[0],t.byCode.get(oldBoard[0])] : null) : find(t,boardRe);
      const executive=oldExecutive ? (t.byCode.has(oldExecutive[0]) ? [oldExecutive[0],t.byCode.get(oldExecutive[0])] : null) : find(t,executiveRe);
      if(oldBoard && (!board || !boardRe.test(name(board[1]))))errors.push('Không được bỏ định danh HĐQT đang bảo vệ.');
      if(oldExecutive && (!executive || !executiveRe.test(name(executive[1]))))errors.push('Không được bỏ định danh Ban điều hành đang bảo vệ.');
      if(board && t.parent.has(board[0]))errors.push('HĐQT phải giữ cấp quản trị cao nhất.');
      if(board && executive && t.parent.has(executive[0]) && t.parent.get(executive[0])!==board[0])errors.push('Ban điều hành phải thuộc HĐQT.');
    }
    if(errors.length)throw new Error(errors[0]);
  }
  return {tree,ancestors,descendants,matches,ordered,validate};
}
