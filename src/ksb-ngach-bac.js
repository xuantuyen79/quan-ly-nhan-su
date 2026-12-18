// KSB Phase 3: Salary Grade / Step / Coefficient & 36-month Step-Raise Tracking (zero D1 schema migrations).
export const NGACH_BAC_FIELDS = [
  'Hưởng lương hệ số',
  'Mã ngạch lương',
  'Bậc lương',
  'Hệ số lương',
  'Phần trăm vượt khung',
  'Ngày hưởng bậc',
  'Thời hạn giữ bậc (tháng)',
];

export const WORK_STAGE_FIELDS = [
  'Ngày bắt đầu thử việc',
  'Ngày kết thúc thử việc',
  'Ngày chính thức làm việc',
];

export const PARTY_DETAIL_FIELDS = [
  'Số thẻ Đảng',
  'Ngày vào Đảng (dự bị)',
  'Nơi cấp thẻ Đảng',
];

export const HAZARD_FIELD = 'Môi trường độc hại';

export const HAZARD_OPTIONS = [
  '',
  'Bình thường (BT)',
  'Mức I (M1)',
  'Mức II (M2)',
  'Mức III (M3)',
  'Mức IV (M4)',
];

export const STEP_CODES = ['BL01', 'BL02', 'BL03', 'BL04', 'BL05', 'BL06', 'BL07'];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

export function nbIso(v) {
  const s = String(v == null ? '' : v).trim().slice(0, 10);
  if (!ISO_RE.test(s)) return '';
  const t = Date.parse(s + 'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s ? s : '';
}

export function addMonthsIso(iso, months) {
  const base = nbIso(iso);
  const m = Number(months);
  if (!base || !Number.isFinite(m) || m <= 0) return '';
  const y0 = +base.slice(0, 4), mo0 = +base.slice(5, 7) - 1, d0 = +base.slice(8, 10);
  const totalMo = y0 * 12 + mo0 + Math.round(m);
  const y = Math.floor(totalMo / 12), mo = totalMo % 12;
  const maxDay = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const d = Math.min(d0, maxDay);
  return String(y).padStart(4, '0') + '-' + String(mo + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

export function daysBetweenIso(a, b) {
  const ia = nbIso(a), ib = nbIso(b);
  if (!ia || !ib) return null;
  return Math.round((Date.parse(ib + 'T00:00:00Z') - Date.parse(ia + 'T00:00:00Z')) / 86400000);
}

export function nbStepNum(bac) {
  const s = String(bac || '').trim().toUpperCase();
  const m = /^BL0?(\d+)$/.exec(s) || /^(\d+)$/.exec(s);
  return m ? +m[1] : 0;
}

export function nbMaxStepNum(catalog, ngach) {
  const n = String(ngach || '').trim().toUpperCase();
  if (!n || !catalog) return 7;
  const rows = Array.isArray(catalog) ? catalog : (Array.isArray(catalog.rows) ? catalog.rows : []);
  let maxN = 0, cnt = 0;
  for (const r of rows) {
    if ((r.he || 'HienHanh') !== 'HienHanh') continue;
    if (String(r.ngach || '').trim().toUpperCase() !== n) continue;
    const sn = nbStepNum(r.bac);
    if (sn > 0) { cnt++; if (sn > maxN) maxN = sn; }
  }
  return cnt >= 2 && maxN > 0 ? maxN : 7;
}

export function nbNextStep(bac, maxStep = 7) {
  const n = nbStepNum(bac);
  const lim = Number.isFinite(Number(maxStep)) && Number(maxStep) > 0 ? Math.round(Number(maxStep)) : 7;
  if (n >= 1 && n < lim) return 'BL' + String(n + 1).padStart(2, '0');
  return '';
}

export function nbIsMaxStep(bac, maxStep = 7) {
  const n = nbStepNum(bac);
  const lim = Number.isFinite(Number(maxStep)) && Number(maxStep) > 0 ? Math.round(Number(maxStep)) : 7;
  return n > 0 && n >= lim;
}

export function nbTruthy(v) {
  if (v === true || v === 1) return true;
  const s = String(v == null ? '' : v).trim().toLowerCase();
  return s === 'có' || s === 'co' || s === 'true' || s === '1';
}

export function nbLookupHeSo(catalog, ngach, bac) {
  const n = String(ngach || '').trim().toUpperCase();
  const b = String(bac || '').trim().toUpperCase();
  if (!n || !b || !catalog) return null;
  const rows = Array.isArray(catalog) ? catalog : (Array.isArray(catalog.rows) ? catalog.rows : []);
  for (const r of rows) {
    if (String(r.ngach || '').trim().toUpperCase() === n && String(r.bac || '').trim().toUpperCase() === b) {
      const hs = Number(r.heSo);
      if (Number.isFinite(hs) && hs > 0) return hs;
    }
  }
  return null;
}

export function nbEvaluate(employee, asof, catalog = null, histRows = []) {
  const e = employee || {};
  const today = nbIso(asof) || new Date().toISOString().slice(0, 10);
  const ngach = String(e['Mã ngạch lương'] || '').trim();
  const bac = String(e['Bậc lương'] || '').trim().toUpperCase();
  const rawApplies = e['Hưởng lương hệ số'];
  const applies = rawApplies === false || String(rawApplies).trim().toLowerCase() === 'không'
    ? false
    : (nbTruthy(rawApplies) || !!(ngach && bac));

  const rawHs = e['Hệ số lương'];
  const parsedHs = rawHs !== '' && rawHs != null && Number.isFinite(Number(rawHs)) && Number(rawHs) > 0
    ? Number(rawHs)
    : nbLookupHeSo(catalog, ngach, bac);

  const vuotKhung = Number.isFinite(Number(e['Phần trăm vượt khung'])) ? Number(e['Phần trăm vượt khung']) : 0;
  const rawMonths = Number(e['Thời hạn giữ bậc (tháng)']);
  const thoiHanThang = Number.isFinite(rawMonths) && rawMonths > 0 ? Math.round(rawMonths) : 36;

  // Determine effective date of current step (mốc tính nâng bậc)
  const directDate = nbIso(e['Ngày hưởng bậc']);
  const officialDates = (Array.isArray(histRows) ? histRows : [])
    .filter(r => r && r.duyet !== false && nbIso(r.ngayHieuLuc || r.ngay))
    .map(r => nbIso(r.ngayHieuLuc || r.ngay))
    .sort();
  const latestHistDate = officialDates.length ? officialDates[officialDates.length - 1] : '';
  const fallbackJoin = nbIso(e['Ngày chính thức làm việc']) || nbIso(e['Ngày vào làm']);

  let ngayHuong = '';
  let nguonMoc = '';
  if (directDate) { ngayHuong = directDate; nguonMoc = 'Hồ sơ nhân sự'; }
  else if (latestHistDate) { ngayHuong = latestHistDate; nguonMoc = 'QĐ nâng bậc gần nhất'; }
  else if (fallbackJoin) { ngayHuong = fallbackJoin; nguonMoc = 'Ngày chính thức / vào làm'; }

  if (!applies) {
    return {
      applies: false, ngach, bac, heSo: parsedHs, vuotKhung, ngayHuong, nguonMoc,
      thoiHanThang: 0, ngayDenHan: '', bacKeTiep: '', conNgay: null,
      code: 'na', trangThai: 'Không áp dụng lương hệ số', tagClass: 'tag-mute',
    };
  }
  if (!ngach || !bac) {
    return {
      applies: true, ngach, bac, heSo: parsedHs, vuotKhung, ngayHuong, nguonMoc,
      thoiHanThang, ngayDenHan: '', bacKeTiep: '', conNgay: null,
      code: 'missing', trangThai: 'Thiếu ngạch/bậc trên hồ sơ', tagClass: 'tag-warn',
    };
  }
  const maxStep = nbMaxStepNum(catalog, ngach);
  if (nbIsMaxStep(bac, maxStep)) {
    return {
      applies: true, ngach, bac, heSo: parsedHs, vuotKhung, ngayHuong, nguonMoc,
      thoiHanThang, ngayDenHan: '', bacKeTiep: '', conNgay: null,
      code: 'max', trangThai: 'Đã kịch bậc (' + bac + ')', tagClass: 'tag-info',
    };
  }
  const bacKeTiep = nbNextStep(bac, maxStep);
  if (!ngayHuong) {
    return {
      applies: true, ngach, bac, heSo: parsedHs, vuotKhung, ngayHuong: '', nguonMoc: '',
      thoiHanThang, ngayDenHan: '', bacKeTiep, conNgay: null,
      code: 'missing', trangThai: 'Chưa có ngày mốc hưởng bậc', tagClass: 'tag-warn',
    };
  }
  const ngayDenHan = addMonthsIso(ngayHuong, thoiHanThang);
  const conNgay = daysBetweenIso(today, ngayDenHan);
  let code = 'ok', trangThai = 'Chưa đến hạn', tagClass = 'tag-ok';
  if (conNgay !== null && conNgay <= 0) {
    code = 'due'; trangThai = 'Đã đến / quá hạn xét nâng bậc'; tagClass = 'tag-err';
  } else if (conNgay !== null && conNgay <= 60) {
    code = 'soon'; trangThai = 'Sắp đến hạn (≤ 60 ngày)'; tagClass = 'tag-warn';
  }
  return {
    applies: true, ngach, bac, heSo: parsedHs, vuotKhung, ngayHuong, nguonMoc,
    thoiHanThang, ngayDenHan, bacKeTiep, conNgay, code, trangThai, tagClass,
  };
}

export function nbCanRead(scope) {
  if (!scope || scope.none) return false;
  if (scope.sys) return true;
  if (scope.pb && scope.pb.length) return false;
  return ['ngachbac', 'bl', 'cocau'].some(k => ['x', 's'].includes(scope.q?.[k]));
}

export function nbCanWrite(scope) {
  if (!scope || scope.none) return false;
  if (scope.sys) return true;
  if (scope.pb && scope.pb.length) return false;
  return ['ngachbac', 'bl', 'cocau'].some(k => scope.q?.[k] === 's');
}
