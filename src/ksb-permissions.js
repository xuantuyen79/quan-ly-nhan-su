// Shared KSB multi-role permission resolver and module-scope isolation helpers.
export const SALARY_MODULES = ['bl', 'cocau', 'phieuluong', 'chiluong', 'congthuc'];

// Minimal operational employee fields needed by QLTS (allocations, handovers, evaluations, replacement plan).
export const ASSET_NV_ALLOWLIST = [
  'Mã NV',
  'Họ và tên',
  'Phòng ban',
  'Chức vụ',
  'Chức danh công việc',
  'Email công ty',
  'Nơi làm việc',
  'Trạng thái',
  'Ngày nghỉ việc',
];

const LEVEL_RANK = { '': 0, x: 1, s: 2 };

export function userRoleIds(entry, fallbackRoleId = '') {
  if (entry && Array.isArray(entry.roles) && entry.roles.length) {
    return [...new Set(entry.roles.map(x => String(x || '').trim()).filter(Boolean))];
  }
  const single = String((entry && entry.role) || fallbackRoleId || '').trim();
  return single ? [single] : [];
}

/**
 * Resolve one or more assigned roles + optional per-user overrides (qx/ax).
 * Backward-compatible with existing single `role` records.
 */
export function resolveEffectiveRoles(pq, entry, fallbackRoleId = '') {
  const allRoles = pq && Array.isArray(pq.roles) ? pq.roles : [];
  const ids = userRoleIds(entry, fallbackRoleId);
  if (!ids.length) return null;
  const matched = ids.map(id => allRoles.find(r => r && r.id === id)).filter(Boolean);
  if (!matched.length) return null;

  if (matched.some(r => r.sys)) {
    const sysRole = matched.find(r => r.sys);
    return {
      sys: 1,
      id: sysRole.id,
      ids,
      t: matched.map(r => r.t).filter(Boolean).join(' + ') || sysRole.t || 'Quản trị',
      pb: false,
      q: {},
      a: {},
      roles: matched,
    };
  }

  const q = {};
  const a = {};
  for (const r of matched) {
    if (r.q && typeof r.q === 'object') {
      for (const [k, v] of Object.entries(r.q)) {
        const cur = q[k] || '';
        const nxt = v === 's' || v === 'x' ? v : '';
        if ((LEVEL_RANK[nxt] || 0) > (LEVEL_RANK[cur] || 0)) q[k] = nxt;
      }
    }
    if (r.a && typeof r.a === 'object') {
      for (const [k, v] of Object.entries(r.a)) {
        if (v) a[k] = 1;
      }
    }
  }

  if (entry && entry.qx && typeof entry.qx === 'object') {
    for (const [k, v] of Object.entries(entry.qx)) q[k] = v;
  }
  if (entry && entry.ax && typeof entry.ax === 'object') {
    for (const [k, v] of Object.entries(entry.ax)) a[k] = v;
  }

  return {
    sys: 0,
    id: matched[0].id,
    ids,
    t: matched.map(r => r.t).filter(Boolean).join(' + '),
    pb: matched.every(r => !!r.pb),
    q,
    a,
    roles: matched,
  };
}

export function hasSalaryRead(scope) {
  if (!scope || scope.none) return false;
  if (scope.sys) return true;
  if (scope.pb && scope.pb.length) return false;
  return SALARY_MODULES.some(k => ['x', 's'].includes(scope.q?.[k]));
}

export function hasSalaryWrite(scope) {
  if (!scope || scope.none) return false;
  if (scope.sys) return true;
  if (scope.pb && scope.pb.length) return false;
  return SALARY_MODULES.some(k => scope.q?.[k] === 's');
}

export function isAssetOnlyScope(scope) {
  if (!scope || scope.none || scope.sys) return false;
  if (scope.pb && scope.pb.length) return false;
  if (!['x', 's'].includes(scope.q?.taisan)) return false;
  return !Object.entries(scope.q || {}).some(([k, v]) => k !== 'taisan' && ['x', 's'].includes(v));
}

function projectNvRow(row) {
  const out = {};
  for (const k of ASSET_NV_ALLOWLIST) {
    if (row && Object.prototype.hasOwnProperty.call(row, k) && row[k] !== undefined) out[k] = row[k];
  }
  return out;
}

/**
 * Strip all detailed HR, contract, payroll, BHXH, health, and attendance data
 * so an asset-only account receives strictly what QLTS operations require.
 */
export function projectAssetOnlyUnit(unit) {
  if (!unit || typeof unit !== 'object') return unit;
  const nv = Array.isArray(unit.data?.NV) ? unit.data.NV.map(projectNvRow) : [];
  const pb = Array.isArray(unit.data?.PB) ? unit.data.PB : [];
  return {
    id: unit.id,
    name: unit.name,
    ver: unit.ver,
    scannedAt: unit.scannedAt,
    brand: unit.brand,
    info: unit.info,
    ts: unit.ts,
    data: { NV: nv, PB: pb, HD: [], PL: [], LS: [], DON: [], QP: [], GT: [], QT: [], CV: [], CA: [], KH: [], CC: {}, BL: {} },
  };
}
