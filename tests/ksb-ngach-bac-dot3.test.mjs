import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  NGACH_BAC_FIELDS, addMonthsIso, nbNextStep, nbEvaluate, nbCanRead, nbCanWrite
} from '../src/ksb-ngach-bac.js';
import { coreUnitView, coreUnitGuard } from '../src/ksb-core-v108.js';
import { personnelWorkbook } from '../src/ksb-hr-export.js';

test('nbEvaluate computes 36-month due, soon, ok, max step, and ignores unapproved history', () => {
  assert.equal(addMonthsIso('2023-02-28', 36), '2026-02-28');
  assert.equal(addMonthsIso('2024-02-29', 36), '2027-02-28');
  assert.equal(nbNextStep('BL01'), 'BL02');
  assert.equal(nbNextStep('BL06'), 'BL07');
  assert.equal(nbNextStep('BL07'), '');

  const catalog = { rows: [{ he: 'ThamChieuCu', ngach: 'II.4', bac: 'BL03', heSo: 1.62 }] };

  // Due / overdue
  const evDue = nbEvaluate({
    'Mã NV': 'KSB0010', 'Hưởng lương hệ số': true, 'Mã ngạch lương': 'II.4', 'Bậc lương': 'BL03',
    'Ngày hưởng bậc': '2023-01-01', 'Thời hạn giữ bậc (tháng)': 36
  }, '2026-12-13', catalog, []);
  assert.equal(evDue.code, 'due');
  assert.equal(evDue.heSo, 1.62);
  assert.equal(evDue.ngayDenHan, '2026-01-01');
  assert.equal(evDue.bacKeTiep, 'BL04');

  // Soon (<= 60 days)
  const evSoon = nbEvaluate({
    'Mã NV': 'KSB0011', 'Hưởng lương hệ số': true, 'Mã ngạch lương': 'II.4', 'Bậc lương': 'BL02',
    'Ngày hưởng bậc': '2024-01-20', 'Thời hạn giữ bậc (tháng)': 36
  }, '2026-12-13', catalog, []);
  assert.equal(evSoon.code, 'soon');
  assert.equal(evSoon.ngayDenHan, '2027-01-20');

  // Max step BL07
  const evMax = nbEvaluate({
    'Mã NV': 'KSB0012', 'Hưởng lương hệ số': true, 'Mã ngạch lương': 'II.4', 'Bậc lương': 'BL07',
    'Ngày hưởng bậc': '2020-01-01'
  }, '2026-12-13', catalog, []);
  assert.equal(evMax.code, 'max');
  assert.equal(evMax.ngayDenHan, '');

  // Fallback to official history only, ignoring duyet: false
  const evHist = nbEvaluate({
    'Mã NV': 'KSB0013', 'Hưởng lương hệ số': true, 'Mã ngạch lương': 'II.4', 'Bậc lương': 'BL03',
    'Ngày chính thức làm việc': '2018-01-01'
  }, '2026-12-13', catalog, [
    { nv: 'KSB0013', ngayHieuLuc: '2024-06-01', duyet: true },
    { nv: 'KSB0013', ngayHieuLuc: '2026-11-01', duyet: false },
  ]);
  assert.equal(evHist.ngayHuong, '2024-06-01');
  assert.equal(evHist.ngayDenHan, '2027-06-01');
  assert.equal(evHist.code, 'ok');

  // Dynamic max step per HienHanh catalog (2-step Group A, 4-step Group C, 7-step Group D)
  const cat2026 = {
    rows: [
      { he: 'HienHanh', ngach: 'A 05', bac: 'BL01', heSo: 6.30 },
      { he: 'HienHanh', ngach: 'A 05', bac: 'BL02', heSo: 6.74 },
      { he: 'HienHanh', ngach: 'C.02', bac: 'BL01', heSo: 1.07 },
      { he: 'HienHanh', ngach: 'C.02', bac: 'BL02', heSo: 1.14 },
      { he: 'HienHanh', ngach: 'C.02', bac: 'BL03', heSo: 1.22 },
      { he: 'HienHanh', ngach: 'C.02', bac: 'BL04', heSo: 1.31 },
      { he: 'HienHanh', ngach: 'D.03', bac: 'BL01', heSo: 1.14 },
      { he: 'HienHanh', ngach: 'D.03', bac: 'BL07', heSo: 1.72 },
    ]
  };
  const evA1 = nbEvaluate({ 'Mã NV': 'NV1', 'Hưởng lương hệ số': true, 'Mã ngạch lương': 'A 05', 'Bậc lương': 'BL01', 'Ngày hưởng bậc': '2026-04-24' }, '2026-12-18', cat2026, []);
  assert.equal(evA1.code, 'ok');
  assert.equal(evA1.bacKeTiep, 'BL02');
  const evA2 = nbEvaluate({ 'Mã NV': 'NV2', 'Hưởng lương hệ số': true, 'Mã ngạch lương': 'A 05', 'Bậc lương': 'BL02', 'Ngày hưởng bậc': '2020-01-01' }, '2026-12-18', cat2026, []);
  assert.equal(evA2.code, 'max');
  assert.equal(evA2.trangThai, 'Đã kịch bậc (BL02)');
  assert.equal(evA2.bacKeTiep, '');

  const evC4 = nbEvaluate({ 'Mã NV': 'NV3', 'Hưởng lương hệ số': true, 'Mã ngạch lương': 'C.02', 'Bậc lương': 'BL04', 'Ngày hưởng bậc': '2020-01-01' }, '2026-12-18', cat2026, []);
  assert.equal(evC4.code, 'max');
  assert.equal(evC4.trangThai, 'Đã kịch bậc (BL04)');

  const evD4 = nbEvaluate({ 'Mã NV': 'NV4', 'Hưởng lương hệ số': true, 'Mã ngạch lương': 'D.03', 'Bậc lương': 'BL04', 'Ngày hưởng bậc': '2026-04-24' }, '2026-12-18', cat2026, []);
  assert.equal(evD4.code, 'ok');
  assert.equal(evD4.bacKeTiep, 'BL05');
});

test('coreUnitView and coreUnitGuard protect ngachBac, nbHist, and NV grade fields by permission', () => {
  const sampleUnit = () => ({
    id: 'u1', name: 'KSB',
    ngachBac: { rows: [{ he: 'HienHanh', ngach: 'A 01', bac: 'BL01', heSo: 2.5 }] },
    nbHist: [{ id: 'h1', nv: 'KSB0001', ngayHieuLuc: '2024-01-01', ngachMoi: 'A 01', bacMoi: 'BL01', duyet: true }],
    data: {
      NV: [{ 'Mã NV': 'KSB0001', 'Họ và tên': 'A', 'Số điện thoại': '0901', 'Hưởng lương hệ số': true, 'Mã ngạch lương': 'A 01', 'Bậc lương': 'BL01', 'Hệ số lương': 2.5, 'Ngày hưởng bậc': '2024-01-01', 'Thời hạn giữ bậc (tháng)': 36 }],
      PB: []
    },
    base: {
      NV: [{ 'Mã NV': 'KSB0001', 'Họ và tên': 'A', 'Số điện thoại': '0901', 'Hưởng lương hệ số': true, 'Mã ngạch lương': 'A 01', 'Bậc lương': 'BL01', 'Hệ số lương': 2.5, 'Ngày hưởng bậc': '2024-01-01', 'Thời hạn giữ bậc (tháng)': 36 }],
      PB: []
    },
    ovr: { NV: { KSB0001: { row: { 'Mã ngạch lương': 'A 01' } } } }
  });

  const nonSalScope = { sys: false, pb: [], q: { nv: 's', hoso: 's' }, can: m => m.includes('nv') };
  const salScope = { sys: false, pb: [], q: { nv: 's', bl: 's', cocau: 's' }, can: m => m.some(k => ['nv', 'bl', 'cocau'].includes(k)) };
  assert.equal(nbCanRead(nonSalScope), false);
  assert.equal(nbCanWrite(nonSalScope), false);
  assert.equal(nbCanRead(salScope), true);
  assert.equal(nbCanWrite(salScope), true);

  // View strips salary grade data for non-salary user
  const viewed = coreUnitView(nonSalScope, sampleUnit());
  assert.equal(viewed.ngachBac, undefined);
  assert.equal(viewed.nbHist, undefined);
  for (const f of NGACH_BAC_FIELDS) assert.equal(viewed.data.NV[0][f], undefined);

  // Guard preserves hidden grade data when non-salary user edits phone/hazard
  const current = sampleUnit();
  const proposed = coreUnitView(nonSalScope, sampleUnit());
  proposed.data.NV[0]['Số điện thoại'] = '0909';
  proposed.data.NV[0]['Môi trường độc hại'] = 'Mức I (M1)';
  const guarded = coreUnitGuard(nonSalScope, proposed, current);
  assert.equal(guarded.data.NV[0]['Số điện thoại'], '0909');
  assert.equal(guarded.data.NV[0]['Môi trường độc hại'], 'Mức I (M1)');
  assert.equal(guarded.data.NV[0]['Mã ngạch lương'], 'A 01');
  assert.equal(guarded.nbHist.length, 1);

  // Guard blocks non-salary user attempting to tamper with grade fields
  const tampered = sampleUnit();
  tampered.data.NV[0]['Bậc lương'] = 'BL07';
  assert.throws(() => coreUnitGuard(nonSalScope, tampered, current), /ngạch, bậc lương/i);
});

test('personnelWorkbook exports new Phase 3 fields and enforces salary permission on grade/step data', () => {
  const unit = {
    id: 'u1', name: 'KSB',
    ngachBac: { rows: [{ he: 'ThamChieuCu', ngach: 'II.4', bac: 'BL03', heSo: 1.62 }] },
    nbHist: [{ id: 'h1', nv: 'KSB0001', so: '10/2023/QD', ngayHieuLuc: '2023-01-01', ngachCu: 'II.4', bacCu: 'BL02', ngachMoi: 'II.4', bacMoi: 'BL03', heSoMoi: 1.62, lyDo: 'Định kỳ', duyet: true }],
    data: {
      NV: [{
        'Mã NV': 'KSB0001', 'Họ và tên': 'Nguyễn Văn A', 'Phòng ban': 'P.HCNS',
        'Ngày vào làm': '2020-01-01', 'Ngày bắt đầu thử việc': '2019-11-01', 'Ngày kết thúc thử việc': '2019-12-31',
        'Ngày chính thức làm việc': '2020-01-01', 'Môi trường độc hại': 'Mức I (M1)',
        'Đảng viên': true, 'Ngày vào Đảng chính thức': '2015-05-19', 'Ngày vào Đảng (dự bị)': '2014-05-19', 'Số thẻ Đảng': '123456',
        'Hưởng lương hệ số': true, 'Mã ngạch lương': 'II.4', 'Bậc lương': 'BL03', 'Hệ số lương': 1.62, 'Ngày hưởng bậc': '2023-01-01', 'Thời hạn giữ bậc (tháng)': 36
      }],
      HD: [], PL: [], QT: [], GT: [], LS: [], QD: [], PB: []
    },
    dc: []
  };

  // Non-salary export: includes probation/official/party/hazard, excludes grade/step/history
  const wbNoSal = personnelWorkbook([unit], [{ unit: 'u1', code: 'KSB0001' }], {
    asof: '2026-12-13', mask: true,
    scope: { sys: false, pb: [], q: { nv: 'x', xuat: 'x' }, unitOk: () => true }
  });
  const colsNoSal = wbNoSal[0].cols.map(c => c.t);
  assert.ok(colsNoSal.includes('Ngày bắt đầu thử việc'));
  assert.ok(colsNoSal.includes('Ngày chính thức làm việc'));
  assert.ok(colsNoSal.includes('Số thẻ Đảng'));
  assert.ok(colsNoSal.includes('Môi trường độc hại'));
  assert.ok(!colsNoSal.includes('Mã ngạch lương'));
  assert.ok(!colsNoSal.includes('Hệ số lương'));
  assert.ok(!wbNoSal.some(s => s.name === 'Lịch sử nâng bậc lương'));

  // Salary export: includes grade/step/due date AND Lịch sử nâng bậc lương sheet
  const wbSal = personnelWorkbook([unit], [{ unit: 'u1', code: 'KSB0001' }], {
    asof: '2026-12-13', mask: true,
    scope: { sys: true, pb: [], q: { nv: 's', xuat: 's', bl: 's', hd: 's' }, unitOk: () => true }
  });
  const colsSal = wbSal[0].cols.map(c => c.t);
  assert.ok(colsSal.includes('Mã ngạch lương'));
  assert.ok(colsSal.includes('Ngày đến hạn nâng bậc'));
  assert.ok(colsSal.includes('Trạng thái xét nâng bậc'));
  assert.ok(wbSal.some(s => s.name === 'Lịch sử nâng bậc lương'));
});

test('src/phan-mem.html includes ngachbac icon, menu, salary mask hooks, and valid JS syntax', () => {
  const html = fs.readFileSync(new URL('../src/phan-mem.html', import.meta.url), 'utf8');
  assert.match(html, /ngachbac:\s*'<path/);
  assert.match(html, /\{\s*id:\s*'ngachbac',\s*g:\s*'ns'/);
  assert.match(html, /PAGES\.ngachbac\s*=\s*function/);
  assert.match(html, /BINDS\.ngachbac\s*=\s*function/);
  assert.match(html, /ksbNbProfileHtml/);
  assert.match(html, /fTvBd/);
  assert.match(html, /fCtLam/);
  assert.match(html, /fDocHai/);
  assert.match(html, /fDangThe/);
  // Verify every inline <script> parses cleanly
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length > 0);
  for (const [, code] of scripts) {
    if (!code.trim()) continue;
    assert.doesNotThrow(() => new Function(code), 'Inline script syntax must be valid');
  }
});
