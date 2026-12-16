import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';

const root = resolve(import.meta.dirname, '..');
const html = fs.readFileSync(resolve(root, 'src/phan-mem.html'), 'utf8');

test('phan-mem.html inline scripts parse cleanly after kiêm nhiệm upgrade', () => {
  let count = 0;
  for (const x of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
    if (!x[1].trim()) continue;
    new vm.Script(x[1]);
    count++;
  }
  assert.ok(count > 0);
});

test('Kiêm nhiệm UI supports independent unit/dept/title selection, multiple roles, edit/delete, profile/org/print display, and RBAC', () => {
  // Independent position catalog & presets including Chánh Văn phòng HĐQT
  assert.match(html, /Chánh Văn phòng HĐQT/);
  assert.match(html, /function knRolesCatalog\(/);
  assert.match(html, /function knDeptChoices\(/);
  assert.match(html, /function knOpenModal\(/);
  assert.match(html, /function knUpdate\(/);
  assert.match(html, /ACTS\['kn-edit'\]\s*=/);
  // knCanEdit enforces RBAC instead of hardcoded true
  assert.match(html, /function knCanEdit\(\)\s*\{\s*return !pqRoNow\(\)/);
  // Display on Hồ sơ (drawer, Từng người, Sửa thông tin, In hồ sơ), Danh sách nhân sự, Sơ đồ tổ chức & Bảng phòng ban
  assert.match(html, /id="fKnBox"/);
  assert.match(html, /<h3>Chức vụ kiêm nhiệm<\/h3>/);
  assert.match(html, /id:\s*'kn',\s*grp:\s*'work',\s*t:\s*'Kiêm nhiệm'/);
  assert.match(html, /t:\s*'Kiêm nhiệm',\s*wrap:\s*1/);
  // Org chart headcount uses primary x.members.length and displays (+N kiêm) separately (no double count)
  assert.match(html, /\(\+' \+ x\.kn\.length \+ ' kiêm\)/);
  // Always allows adding concurrent roles on org chart when knCanEdit()
  assert.match(html, /if \(knCanEdit\(\)\) h \+= '<div class="od-more">/);
  // Concurrent department head (e.g., Chánh VP HĐQT) is ranked & promoted to .od-lead (x.head) with head highlight and no false headOut
  assert.match(html, /function knTitleRank\(title,\s*u\)/);
  assert.match(html, /chánh\\s\*\(văn\\s\*phòng\|vp\)\|cvp/i);
  assert.match(html, /var hKn = hid \? x\.kn\.filter/);
  assert.match(html, /x\.headOut = !!\(h && !hMem && !hKn && !hLead\)/);
  assert.match(html, /\(x\.kn \|\| \[\]\)\.filter\(function \(p\) \{ return p !== x\.head; \}\)/);

  // Extract and execute knTitleRank to verify hierarchy ordering
  const m = html.match(/function knTitleRank\(title,\s*u\)\s*\{[\s\S]*?\n  \}/);
  assert.ok(m, 'knTitleRank function must exist');
  const ctx = {};
  vm.runInNewContext(m[0], ctx);
  assert.equal(ctx.knTitleRank('Chánh VP HĐQT'), 3);
  assert.equal(ctx.knTitleRank('Chánh Văn phòng HĐQT'), 3);
  assert.equal(ctx.knTitleRank('CVP HĐQT'), 3);
  assert.equal(ctx.knTitleRank('Trưởng phòng HCNS'), 3);
  assert.equal(ctx.knTitleRank('Phó Chánh VP HĐQT'), 4);
  assert.equal(ctx.knTitleRank('Chuyên viên'), 9);
  assert.ok(ctx.knTitleRank('Chánh VP HĐQT') < ctx.knTitleRank('Phó Chánh VP HĐQT'));
  assert.ok(ctx.knTitleRank('Phó Chánh VP HĐQT') < ctx.knTitleRank('Chuyên viên'));
});

test('HR Excel export includes multiple concurrent roles (same-unit and cross-unit) with 1 summary row per employee (no double count)', async () => {
  const { personnelWorkbook } = await import('../src/ksb-hr-export.js');
  const u1 = {
    id: 'u1',
    name: 'CTCP KSB',
    data: {
      PB: [
        { 'Mã phòng ban': 'PB01', 'Tên phòng ban': 'HĐQT' },
        { 'Mã phòng ban': 'PB03', 'Tên phòng ban': 'P.HCNS' },
        { 'Mã phòng ban': 'PB13', 'Tên phòng ban': 'VP HĐQT' }
      ],
      NV: [
        { 'Mã NV': 'KSB0010', 'Họ và tên': 'Nguyễn Văn Đông', 'Phòng ban': 'P.HCNS', 'Chức vụ': 'Trưởng phòng', 'Chức danh công việc': 'Trưởng phòng HCNS', 'Trạng thái': 'Đang làm việc' },
        { 'Mã NV': 'KSB0011', 'Họ và tên': 'Lê Thị Mai', 'Phòng ban': 'P.HCNS', 'Chức vụ': 'Nhân viên', 'Chức danh công việc': 'Chuyên viên HCNS', 'Trạng thái': 'Đang làm việc' }
      ]
    },
    kn: [
      { knId: 'KN1', u: 'u1', id: 'KSB0010', pb: 'VP HĐQT', cv: 'Chánh Văn phòng HĐQT', cd: '', tu: '2026-01-15', so: '05/QĐ-HĐQT', ghi: 'Kiêm nhiệm' },
      { knId: 'KN2', u: 'u1', id: 'KSB0010', pb: 'HĐQT', cv: 'Thư ký HĐQT', cd: '', tu: '2026-02-01', so: '09/QĐ-HĐQT', ghi: '' }
    ]
  };
  const u2 = {
    id: 'u2',
    name: 'Công ty con KSB',
    data: { PB: [{ 'Mã phòng ban': 'PB99', 'Tên phòng ban': 'Ban Kiểm soát' }], NV: [] },
    kn: [
      { knId: 'KN3', u: 'u1', id: 'KSB0010', pb: 'Ban Kiểm soát', cv: 'Thành viên BKS', cd: '', tu: '2026-03-01', so: '15/QĐ', ghi: 'Chéo đơn vị' }
    ]
  };

  const sheets = personnelWorkbook(
    [u1],
    [{ unit: 'u1', code: 'KSB0010' }, { unit: 'u1', code: 'KSB0011' }],
    { asof: '2026-12-16', mask: false, scope: { sys: 1, pb: [], q: {} }, allUnits: [u1, u2] }
  );

  // 1. Summary sheet has EXACTLY 2 rows (no double count for employee with 3 concurrent roles)
  const summary = sheets.find(s => s.name === 'Danh sách nhân sự tổng hợp');
  assert.ok(summary);
  assert.equal(summary.rows.length, 2);
  const knColIdx = summary.cols.findIndex(c => c.t === 'Kiêm nhiệm');
  assert.ok(knColIdx >= 0, 'Summary sheet should include Kiêm nhiệm column');
  assert.match(summary.rows[0][knColIdx], /Chánh Văn phòng HĐQT/);
  assert.match(summary.rows[0][knColIdx], /Thư ký HĐQT/);
  assert.match(summary.rows[0][knColIdx], /Thành viên BKS/);
  assert.equal(summary.rows[1][knColIdx], '');

  // 2. Detail sheet 'Kiêm nhiệm' has all 3 concurrent roles for KSB0010
  const knSheet = sheets.find(s => s.name === 'Kiêm nhiệm');
  assert.ok(knSheet, 'Detail sheet Kiêm nhiệm should exist');
  assert.equal(knSheet.rows.length, 3);
  const txt = JSON.stringify(knSheet);
  assert.match(txt, /Chánh Văn phòng HĐQT/);
  assert.match(txt, /VP HĐQT/);
  assert.match(txt, /Thư ký HĐQT/);
  assert.match(txt, /Công ty con KSB/);
  assert.match(txt, /15\/01\/2026/);
});

test('Backend RBAC enforces edit rights on u.kn and never expands access scope based on concurrent roles', async () => {
  const { coreUnitGuard } = await import('../src/ksb-core-v108.js');
  const { resolveEffectiveRoles } = await import('../src/ksb-permissions.js');

  const cur = { id: 'u1', data: { NV: [], PB: [] }, kn: [] };
  const prop = { id: 'u1', data: { NV: [], PB: [] }, kn: [{ knId: 'KN1', u: 'u1', id: 'KSB0010', pb: 'VP HĐQT', cv: 'Chánh Văn phòng HĐQT' }] };

  // Read-only / payroll-only / asset-only cannot mutate u.kn
  const mkScope = (q, pb = []) => ({ sys: 0, pb, q, can: mods => !pb.length && mods.some(m => q[m] === 's') });
  assert.throws(() => coreUnitGuard(mkScope({ nv: 'x', tochuc: 'x' }), structuredClone(prop), cur), /Không có quyền sửa/);
  assert.throws(() => coreUnitGuard(mkScope({ bl: 's' }), structuredClone(prop), cur), /Không có quyền sửa/);
  assert.throws(() => coreUnitGuard(mkScope({ taisan: 's' }), structuredClone(prop), cur), /Tài khoản QLTS/);

  // HR with nv='s' or tochuc='s' CAN update u.kn
  const ok = coreUnitGuard(mkScope({ nv: 's' }), structuredClone(prop), cur);
  assert.equal(ok.kn.length, 1);
  assert.equal(ok.kn[0].cv, 'Chánh Văn phòng HĐQT');

  // Role resolution depends strictly on assigned role, never reads u.kn
  const pq = { roles: [{ id: 'tbp', t: 'Trưởng bộ phận', q: { nv: 'x', tochuc: 'x' } }] };
  const eff = resolveEffectiveRoles(pq, { role: 'tbp', pb: ['P.HCNS'] });
  assert.equal(eff.q.nv, 'x');
  assert.equal(eff.q.bl, undefined);
});
