// Single source of truth for periodic health checkups (upstream u.ksk) with safe legacy SK migration and backend guards.
const TYPES = ['I', 'II', 'III', 'IV', 'V'];
const DU = new Set(['', 'du', 'khong']);
const KQ_KEYS = new Set(['id', 'ngay', 'dot', 'noi', 'loai', 'du', 'td', 'xl', 'ghi', 'by', 'at']);
const DOT_KEYS = new Set(['id', 'ten', 'ngay', 'gio', 'noi', 'ghi', 'cpDk', 'cpTt', 'ds', 'app']);

const isDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v + 'T00:00:00Z')) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;
const normLoai = v => {
  const s = String(v ?? '').normalize('NFC').trim().toUpperCase().replace(/^LO[ẠA]I\s*[:.\-]?\s*/, '').replace(/[.:\s]+$/, '');
  if (!s) return '';
  if (/^[1-5]$/.test(s)) return TYPES[+s - 1];
  return TYPES.includes(s) ? s : null;
};
const stable = v => {
  if (v === undefined) return '';
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + stable(v[k])).join(',') + '}';
};

export function kskCan(scope, write = false) {
  if (!scope || scope.none) return false;
  if (scope.sys) return true;
  const lvl = scope.q && scope.q.ksk !== undefined ? scope.q.ksk : (scope.q ? scope.q.suckhoe : '');
  return write ? !scope.pb?.length && lvl === 's' : ['x', 's'].includes(lvl);
}

export function kskExpandPb(unit, pbs) {
  if (!Array.isArray(pbs) || !pbs.length) return [];
  const PB = (unit && unit.data && unit.data.PB) || [];
  const byCode = {}, kids = {};
  for (const p of PB) {
    if (p && p['Mã phòng ban'] != null && p['Tên phòng ban']) byCode[String(p['Mã phòng ban']).trim().toUpperCase()] = p['Tên phòng ban'];
  }
  for (const p of PB) {
    const n = p && p['Tên phòng ban'];
    const c = String((p && p['Thuộc phòng ban']) == null ? '' : p['Thuộc phòng ban']).trim().toUpperCase();
    const pn = c ? byCode[c] : '';
    if (n && pn && pn !== n) (kids[pn] = kids[pn] || []).push(n);
  }
  const q = pbs.map(x => String(x).trim()), seen = new Set();
  for (let i = 0; i < q.length && i < 500; i++) {
    const n = q[i];
    if (!n || seen.has(n)) continue;
    seen.add(n);
    for (const child of kids[n] || []) q.push(child);
  }
  return [...seen];
}

// Idempotently migrate any legacy KSB data.SK / ovr.SK rows into upstream u.ksk.kq without overwriting newer ksk entries.
export function kskMigrateLegacySK(unit) {
  if (!unit || typeof unit !== 'object') return unit;
  const legacy = [];
  if (Array.isArray(unit.data?.SK)) legacy.push(...unit.data.SK);
  if (Array.isArray(unit.base?.SK)) legacy.push(...unit.base.SK);
  if (unit.ovr?.SK && typeof unit.ovr.SK === 'object') {
    for (const entry of Object.values(unit.ovr.SK)) {
      if (entry && !entry.del && entry.row) legacy.push(entry.row);
    }
  }
  if (!legacy.length) return unit;
  const K = unit.ksk && typeof unit.ksk === 'object' ? unit.ksk : (unit.ksk = { v: 1, cfg: { ky: 12, nhac: 30, pb6: [], cd6: [], nv6: {} }, dot: [], kq: {}, log: [] });
  if (!K.cfg || typeof K.cfg !== 'object') K.cfg = { ky: 12, nhac: 30, pb6: [], cd6: [], nv6: {} };
  if (!Array.isArray(K.dot)) K.dot = [];
  if (!K.kq || typeof K.kq !== 'object') K.kq = {};
  if (!Array.isArray(K.log)) K.log = [];
  let added = 0;
  for (const r of legacy) {
    if (!r || typeof r !== 'object') continue;
    const ma = String(r['Mã NV'] || '').trim();
    const ngay = String(r['Ngày khám'] || '').trim();
    const loai = normLoai(r['Loại sức khỏe']);
    if (!ma || !isDate(ngay) || loai === null) continue;
    const list = K.kq[ma] = Array.isArray(K.kq[ma]) ? K.kq[ma] : [];
    if (list.some(x => x && x.ngay === ngay)) continue;
    list.push({
      id: 'sk_' + ma + '_' + ngay,
      ngay,
      dot: '',
      noi: String(r['Nơi khám'] || '').trim().slice(0, 240),
      loai,
      du: '',
      td: 0,
      xl: '',
      ghi: '',
      by: String(r['Người cập nhật'] || 'Chuyển từ SK').slice(0, 80),
      at: String(r['Ngày cập nhật'] || '').slice(0, 32)
    });
    added++;
  }
  if (added) K.v = (+K.v || 0) + 1;
  for (const root of ['data', 'base', 'ovr']) {
    if (unit[root] && Object.hasOwn(unit[root], 'SK')) delete unit[root].SK;
  }
  return unit;
}

export function kskLatest(unit, code, from = '', to = '9999-12-31') {
  if (!unit || !code) return null;
  const rows = [];
  const kq = unit.ksk && unit.ksk.kq && Array.isArray(unit.ksk.kq[code]) ? unit.ksk.kq[code] : [];
  for (const r of kq) {
    if (!r || !isDate(r.ngay) || r.ngay < from || r.ngay > to) continue;
    const loai = normLoai(r.loai);
    rows.push({ ngay: r.ngay, loai: loai || '', noi: String(r.noi || '').trim(), du: r.du || '', td: r.td ? 1 : 0 });
  }
  if (!rows.length && Array.isArray(unit.data?.SK)) {
    for (const r of unit.data.SK) {
      if (!r || r['Mã NV'] !== code || !isDate(r['Ngày khám']) || r['Ngày khám'] < from || r['Ngày khám'] > to) continue;
      const loai = normLoai(r['Loại sức khỏe']);
      rows.push({ ngay: r['Ngày khám'], loai: loai || '', noi: String(r['Nơi khám'] || '').trim(), du: '', td: 0 });
    }
  }
  rows.sort((a, b) => b.ngay.localeCompare(a.ngay));
  return rows[0] || null;
}

export function kskUnitView(scope, unit) {
  if (!unit || typeof unit !== 'object') return unit;
  kskMigrateLegacySK(unit);
  if (!kskCan(scope, false)) {
    delete unit.ksk;
    for (const root of ['data', 'base', 'ovr']) {
      if (unit[root]) delete unit[root].SK;
    }
  }
  return unit;
}

function sanitizeKsk(ksk) {
  const err = (m, status = 400) => { throw Object.assign(new Error(m), { status }); };
  if (ksk == null) return ksk;
  if (typeof ksk !== 'object' || Array.isArray(ksk)) err('Dữ liệu khám sức khỏe không hợp lệ.');
  const cfg = ksk.cfg && typeof ksk.cfg === 'object' ? ksk.cfg : {};
  const clean = {
    v: +ksk.v || 0,
    cfg: {
      ky: Math.min(24, Math.max(1, +cfg.ky || 12)),
      nhac: Math.min(120, Math.max(1, +cfg.nhac || 30)),
      pb6: Array.isArray(cfg.pb6) ? cfg.pb6.map(x => String(x || '').slice(0, 120)).filter(Boolean) : [],
      cd6: Array.isArray(cfg.cd6) ? cfg.cd6.map(x => String(x || '').slice(0, 120)).filter(Boolean) : [],
      nv6: cfg.nv6 && typeof cfg.nv6 === 'object' && !Array.isArray(cfg.nv6) ? Object.fromEntries(Object.entries(cfg.nv6).filter(([, v]) => v).map(([k]) => [String(k).slice(0, 40), 1])) : {}
    },
    dot: [],
    kq: {},
    log: Array.isArray(ksk.log) ? ksk.log.slice(-500).map(x => ({ at: String(x?.at || '').slice(0, 32), by: String(x?.by || '').slice(0, 80), t: String(x?.t || '').slice(0, 240) })) : []
  };
  if (ksk.seed) clean.seed = 1;
  if (Array.isArray(ksk.dot)) {
    for (const d of ksk.dot) {
      if (!d || typeof d !== 'object') continue;
      if (d.ngay && !isDate(d.ngay)) err('Ngày đợt khám không hợp lệ.');
      const item = {};
      for (const k of Object.keys(d)) if (DOT_KEYS.has(k)) item[k] = d[k];
      item.id = String(item.id || '').slice(0, 40);
      item.ten = String(item.ten || '').slice(0, 160);
      item.noi = String(item.noi || '').slice(0, 240);
      item.gio = String(item.gio || '').slice(0, 60);
      item.ghi = String(item.ghi || '').slice(0, 240);
      item.ds = Array.isArray(item.ds) ? [...new Set(item.ds.map(x => String(x || '').trim()).filter(Boolean))] : [];
      item.app = item.app === 0 ? 0 : 1;
      clean.dot.push(item);
    }
  }
  if (ksk.kq && typeof ksk.kq === 'object' && !Array.isArray(ksk.kq)) {
    for (const [ma, arr] of Object.entries(ksk.kq)) {
      if (!Array.isArray(arr)) err('Danh sách kết quả khám sức khỏe không hợp lệ.');
      const out = [];
      for (const r of arr) {
        if (!r || typeof r !== 'object') continue;
        if (!isDate(r.ngay)) err('Ngày khám sức khỏe không hợp lệ.');
        const loai = normLoai(r.loai);
        if (loai === null) err('Phân loại sức khỏe phải là Loại I đến Loại V.');
        const du = String(r.du || '');
        if (!DU.has(du)) err('Kết luận sức khỏe không hợp lệ.');
        const rec = {};
        for (const k of Object.keys(r)) if (KQ_KEYS.has(k)) rec[k] = r[k];
        rec.id = String(rec.id || '').slice(0, 48);
        rec.ngay = r.ngay;
        rec.dot = String(rec.dot || '').slice(0, 48);
        rec.noi = String(rec.noi || '').trim().slice(0, 240);
        rec.loai = loai;
        rec.du = du;
        rec.td = rec.td ? 1 : 0;
        rec.xl = String(rec.xl || '').slice(0, 240);
        rec.ghi = String(rec.ghi || '').slice(0, 240);
        rec.by = String(rec.by || '').slice(0, 80);
        rec.at = String(rec.at || '').slice(0, 32);
        out.push(rec);
      }
      if (out.length) clean.kq[String(ma).slice(0, 40)] = out;
    }
  }
  return clean;
}

function isEmptyKskShell(k) {
  if (!k || typeof k !== 'object' || Array.isArray(k)) return true;
  if (+k.v) return false;
  if (Array.isArray(k.dot) && k.dot.length) return false;
  if (k.kq && typeof k.kq === 'object' && Object.keys(k.kq).length) return false;
  if (Array.isArray(k.log) && k.log.length) return false;
  if (k.cfg && typeof k.cfg === 'object') {
    if ((k.cfg.ky != null && +k.cfg.ky !== 12) || (k.cfg.nhac != null && +k.cfg.nhac !== 30)) return false;
    if ((Array.isArray(k.cfg.pb6) && k.cfg.pb6.length) || (Array.isArray(k.cfg.cd6) && k.cfg.cd6.length)) return false;
    if (k.cfg.nv6 && typeof k.cfg.nv6 === 'object' && Object.keys(k.cfg.nv6).length) return false;
  }
  return true;
}

export function kskUnitGuard(scope, proposed, current) {
  if (!proposed || typeof proposed !== 'object') return proposed;
  const curCopy = current && typeof current === 'object' ? kskMigrateLegacySK(structuredClone(current)) : {};
  kskMigrateLegacySK(proposed);
  if (!kskCan(scope, true)) {
    if (Object.hasOwn(proposed, 'ksk') && !isEmptyKskShell(proposed.ksk) && stable(proposed.ksk) !== stable(curCopy.ksk)) {
      throw Object.assign(new Error('Không có quyền sửa dữ liệu khám sức khỏe định kỳ.'), { status: 403 });
    }
    if (Object.hasOwn(curCopy, 'ksk')) proposed.ksk = structuredClone(curCopy.ksk);
    else delete proposed.ksk;
    return proposed;
  }
  if (Object.hasOwn(proposed, 'ksk') && proposed.ksk !== undefined) {
    proposed.ksk = sanitizeKsk(proposed.ksk);
  } else if (Object.hasOwn(curCopy, 'ksk')) {
    proposed.ksk = structuredClone(curCopy.ksk);
  }
  return proposed;
}
