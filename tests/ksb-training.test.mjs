import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';

const root = resolve(import.meta.dirname, '..');
const html = fs.readFileSync(resolve(root, 'src/phan-mem.html'), 'utf8');

test('phan-mem.html inline scripts parse cleanly after KSB Training expansion', () => {
  let count = 0;
  for (const x of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
    if (!x[1].trim()) continue;
    new vm.Script(x[1]);
    count++;
  }
  assert.ok(count > 0);
});

test('Menu renames Đào tạo nội bộ -> Đào tạo with 4 sub-items and preserves E-learning', () => {
  assert.match(html, /\{\s*id:\s*'dt',\s*t:\s*'Đào tạo'/);
  assert.match(html, /\{\s*id:\s*'daotao',\s*g:\s*null,\s*t:\s*'Đào tạo'/);
  assert.match(html, /\{\s*id:\s*'dtlop',\s*g:\s*'dt',\s*t:\s*'Kế hoạch & Lớp đào tạo'/);
  assert.match(html, /\{\s*id:\s*'dtkhoa',\s*g:\s*'dt',\s*t:\s*'Kho khóa học \(E-learning\)'/);
  assert.match(html, /\{\s*id:\s*'dtketqua',\s*g:\s*'dt',\s*t:\s*'Theo dõi học tập'/);
  assert.match(html, /\{\s*id:\s*'dtbaocao',\s*g:\s*'dt',\s*t:\s*'Báo cáo đào tạo'/);
  assert.match(html, /IC\.dtlop\s*=/);
  assert.match(html, /IC\.dtbaocao\s*=/);
  // Existing E-learning pages & app sync preserved
  assert.match(html, /PAGES\.dtkhoa\s*=/);
  assert.match(html, /PAGES\.dtketqua\s*=/);
  assert.match(html, /function dtAppSync\(/);
});

test('Backend coreDocumentAllowed & QT write scope authorize training docs (dt) and external cert scans (cc)', async () => {
  const { coreDocumentAllowed, coreUnitGuard } = await import('../src/ksb-core-v108.js');
  const mkScope = (q, pb = []) => ({ sys: 0, pb, q, can: mods => !pb.length && mods.some(m => q[m] === 's') });

  // HR (dtlop edit) can read & write both cc and dt
  const hrScope = mkScope({ nv: 's', hoso: 's', dtlop: 's', dtbaocao: 's' });
  assert.equal(coreDocumentAllowed(hrScope, { kho: 'cc' }, true), true);
  assert.equal(coreDocumentAllowed(hrScope, { kho: 'dt' }, true), true);
  assert.equal(coreDocumentAllowed(hrScope, { kho: 'cc' }, false), true);
  assert.equal(coreDocumentAllowed(hrScope, { kho: 'dt' }, false), true);

  // Director (read-only dtlop/dtbaocao) can read, cannot write
  const roScope = mkScope({ dtlop: 'x', dtbaocao: 'x' });
  assert.equal(coreDocumentAllowed(roScope, { kho: 'cc' }, false), true);
  assert.equal(coreDocumentAllowed(roScope, { kho: 'dt' }, false), true);
  assert.equal(coreDocumentAllowed(roScope, { kho: 'cc' }, true), false);
  assert.equal(coreDocumentAllowed(roScope, { kho: 'dt' }, true), false);

  // Asset-only (qlts) and Payroll-only (kt) cannot access cc or dt
  const qltsScope = mkScope({ taisan: 's' });
  assert.equal(coreDocumentAllowed(qltsScope, { kho: 'cc' }, false), false);
  assert.equal(coreDocumentAllowed(qltsScope, { kho: 'dt' }, false), false);
  const ktScope = mkScope({ bl: 's', cocau: 's' });
  assert.equal(coreDocumentAllowed(ktScope, { kho: 'cc' }, true), false);
  assert.equal(coreDocumentAllowed(ktScope, { kho: 'dt' }, false), false);

  // QT writes allowed when scope has dtlop='s' (e.g. recording external certificates from class)
  const dtlopOnly = mkScope({ dtlop: 's' });
  const cur = { id: 'u1', data: { NV: [], PB: [], QT: [] }, ovr: {} };
  const prop = { id: 'u1', data: { NV: [], PB: [], QT: [{ 'Mã dòng': 'QT1', 'Mã NV': 'KSB0001', 'Loại quá trình': 'Chứng chỉ', 'Tên chứng chỉ': 'ATVSLĐ', 'Số chứng chỉ': 'AT-01' }] }, ovr: {} };
  const guarded = coreUnitGuard(dtlopOnly, prop, cur);
  assert.equal(guarded.data.QT.length, 1);
  assert.equal(guarded.data.QT[0]['Số chứng chỉ'], 'AT-01');
});

test('External certificates link to QT (single source of truth), support Số chứng chỉ + scan, and do not issue/print certificates', () => {
  // QT certificate number & scan support
  assert.match(html, /field\('kCertNo',\s*'Số chứng chỉ'/);
  assert.match(html, /function ksbCertFiles\(u,\s*nv,\s*qtKey\)/);
  assert.match(html, /String\(f\.ref \|\| ''\) === String\(qtKey\)/);
  // Import template accepts optional Số chứng chỉ
  assert.match(html, /'Số chứng chỉ':\s*\[/);
  // Unified profile, print profile, and Sổ quản lý lao động hooks
  assert.match(html, /function dtClassPersonRows\(/);
  assert.match(html, /function dtAllPersonItems\(/);
  assert.match(html, /dtClassPersonRows\(u,\s*e\)/);
  // Pages & report export
  assert.match(html, /PAGES\.dtlop\s*=/);
  assert.match(html, /PAGES\.dtbaocao\s*=/);
  assert.match(html, /ACTS\['dtbc-xl'\]\s*=/);
  assert.match(html, /ACTS\['dtl-bulk-cert'\]\s*=/);
  assert.match(html, /ACTS\['dtl-pick-cert'\]\s*=/);
  assert.match(html, /ACTS\['dtl-cat'\]\s*=/);
  // Role migration for existing tenants
  assert.match(html, /function pqMigrateTrainingRoles\(/);
  // No certificate printing / issuing functionality built
  assert.doesNotMatch(html, /In chứng chỉ|Cấp chứng chỉ nội bộ/);
});

test('KSB HR export automatically includes Số chứng chỉ and Tên lớp đào tạo from QT records', async () => {
  const { personnelWorkbook } = await import('../src/ksb-hr-export.js');
  const unit = {
    id: 'u1',
    name: 'KSB Test',
    data: {
      NV: [{ 'Mã NV': 'KSB0001', 'Họ và tên': 'Nguyễn Văn A', 'Phòng ban': 'Kỹ thuật', 'Chức danh công việc': 'Kỹ sư', 'Trạng thái': 'Đang làm việc' }],
      QT: [{
        'Mã dòng': 'QT1',
        'Mã NV': 'KSB0001',
        'Họ và tên': 'Nguyễn Văn A',
        'Loại quá trình': 'Chứng chỉ',
        'Tên chứng chỉ': 'Thẻ An toàn lao động Nhóm 3',
        'Số chứng chỉ': 'AT-2026-01',
        'Đơn vị đào tạo': 'Trung tâm ATVSLĐ Bình Dương',
        'Ngày cấp': '2026-03-25',
        'Ngày hết hạn': '2028-03-25',
        'Tên lớp đào tạo': 'Huấn luyện ATVSLĐ Nhóm 3'
      }]
    }
  };
  const wb = personnelWorkbook([unit], [{ unit: 'u1', code: 'KSB0001' }], {
    asof: '2026-12-15',
    mask: false,
    scope: { sys: 1, pb: [], q: {} }
  });
  const sheets = wb.sheets || wb;
  const ccSheet = sheets.find(s => /Chứng chỉ|Chung_chi/i.test(s.name) || /CHỨNG CHỈ/i.test(s.title));
  assert.ok(ccSheet, 'Certificates sheet should exist in HR export');
  const flatText = JSON.stringify(ccSheet);
  assert.match(flatText, /AT-2026-01/);
  assert.match(flatText, /Huấn luyện ATVSLĐ Nhóm 3/);
});
