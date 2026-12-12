import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { kskExpandPb } from '../src/ksb-ksk.js';

const pmHtml = fs.readFileSync(new URL('../src/phan-mem.html', import.meta.url), 'utf8');
const appHtml = fs.readFileSync(new URL('../src/app.html', import.meta.url), 'utf8');
const workerJs = fs.readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');

function extractScript(html, needle) {
  for (const m of html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    if (m[1].includes(needle)) return m[1];
  }
  throw new Error('Script block not found for: ' + needle);
}

test('v1.0.12 version markers and strict exclusion compliance', () => {
  assert.match(workerJs, /const VER = '1\.0\.12';/);
  assert.match(pmHtml, /id="brSub">Quản trị tử tế · bản 1\.0\.12</);
  assert.match(pmHtml, /APP_VER="1\.0\.12-ksb\.dev"/);
  assert.match(pmHtml, /var meta = \{\}, mm = \/\^§\(\[\^§\]\*\)§\\s\?\/\.exec\(ln\);/);

  const forbidden = [
    'PAGES.tamung',
    'PAGES.kyluat',
    'PAGES.phucloi',
    'PAGES.hcp',
    'function bcHaiBuoi(',
    'function tlccHB(',
    'function tuOpen(',
    'function msOpen(',
    'function hcAlerts(',
    'function hcDkMirror(',
    'goc-qd-kl',
    'plTraLuong',
    'tuDue',
  ];
  for (const token of forbidden) {
    assert.equal(pmHtml.includes(token), false, `Excluded/deferred token leaked into phan-mem.html: ${token}`);
    assert.equal(appHtml.includes(token), false, `Excluded/deferred token leaked into app.html: ${token}`);
    assert.equal(workerJs.includes(token), false, `Excluded/deferred token leaked into worker.js: ${token}`);
  }
});

test('Item 1: Diện BHXH (pension / BHXH allowance) helper and dcIn exclusion', () => {
  assert.match(pmHtml, /sel\('fHuu', 'Diện BHXH/);
  assert.match(pmHtml, /dbox\('fHuuTu', e\['Diện BHXH từ ngày'\], 'Diện BHXH từ ngày'\)/);
  assert.match(pmHtml, /'Diện BHXH': v\('fHuu'\), 'Diện BHXH từ ngày': v\('fHuu'\) \? huuTu \|\| '' : ''/);
  assert.match(pmHtml, /function dcIn\(u, id, iso\) \{\s*var e = dcEmp\(u, id\); if \(!e\['Mã NV'\] \|\| !HR\.isActive\(e, iso\)\) return null;\s*var hu = typeof lgHuu === 'function' \? lgHuu\(e, iso\) : ''; if \(hu === 'huu' \|\| hu === 'tc'\) return null;/);

  // Execute lgHuu directly in VM
  const m = pmHtml.match(/var LG_HUU = \{[\s\S]*?function lgHuu\(e, iso\) \{[^\n]+\}/);
  assert.ok(m, 'LG_HUU and lgHuu must exist');
  const ctx = {};
  vm.runInNewContext(m[0] + '; globalThis.lgHuu = lgHuu;', ctx);

  assert.equal(ctx.lgHuu({ 'Diện BHXH': 'Đang hưởng lương hưu' }, '2026-10-31'), 'huu');
  assert.equal(ctx.lgHuu({ 'Diện BHXH': 'Đang hưởng trợ cấp BHXH hằng tháng' }, '2026-10-31'), 'tc');
  assert.equal(ctx.lgHuu({ 'Diện BHXH': 'Đủ điều kiện hưởng lương hưu (chưa nhận)' }, '2026-10-31'), 'dk');
  assert.equal(ctx.lgHuu({ 'Diện BHXH': 'Đang hưởng lương hưu', 'Diện BHXH từ ngày': '2026-11-01' }, '2026-10-31'), '');
  assert.equal(ctx.lgHuu({ 'Diện BHXH': 'Đang hưởng lương hưu', 'Diện BHXH từ ngày': '2026-10-01' }, '2026-10-31'), 'huu');
  assert.equal(ctx.lgHuu({ 'Diện BHXH': '' }, '2026-10-31'), '');

  // Verify BHTN exemption for 'dk' and full exemption for 'huu' | 'tc'
  assert.match(pmHtml, /if \(bhOk && \(huu === 'huu' \|\| huu === 'tc'\)\)/);
  assert.match(pmHtml, /O\('bhtn', huu === 'dk' \? 0 : b2 \* T\.nlTn \/ 100\)/);
  assert.match(pmHtml, /O\('dnTn', huu === 'dk' \? 0 : b2 \* T\.dnTn \/ 100\)/);
});

test('Item 2: Báo cáo dự toán tài chính công đoàn mẫu B14-TLĐ (cddt)', () => {
  assert.match(pmHtml, /\{ id: 'cddt', ten: 'Báo cáo dự toán thu, chi tài chính công đoàn cơ sở'/);
  assert.match(pmHtml, /Mẫu: B14-TLĐ/);
  assert.match(pmHtml, /function bnCdData\(u, X\)/);
  assert.match(pmHtml, /function bnHtmlCd\(u, V, X\)/);
  assert.match(pmHtml, /if \(L\.mau === 'cddt'\) return bnHtmlCd\(u, V, X\);/);
  // Auto-enable checks both lgOf(u).emp and monthly u.lgcc[ym].emp
  assert.match(pmHtml, /var Lc = B\.loai\.filter\(function \(x\) \{ return x\.id === 'cddt'; \}\)\[0\];/);
  assert.match(pmHtml, /if \(!hasU && u\.lgcc\)/);
});

test('Item 3: BHXH leave badge on payroll/payslip & holiday inside BHXH leave', () => {
  assert.match(pmHtml, /if \(dn && c\.kind === 'hol' && !workDay\) \{ var dnD0 = bcCode\(s, dn\.code\); if \(dnD0 && dnD0\.type === 'bh'\) workDay = true; \}/);
  assert.match(pmHtml, /function blCdFill\(u, ym, L\)/);
  assert.match(pmHtml, /td \.bl-cd\{/);
  assert.match(pmHtml, /span class="bl-cd"/);
  assert.match(pmHtml, /if \(r && r\.cd == null && L && typeof blCdFill === 'function'\) blCdFill\(u, ym, L\);/);
  assert.match(pmHtml, /– BHXH chi trả<\/span>/);
});

test('Item 4: Quick employee search in contract/appendix/decision modals (excluding excluded modules)', () => {
  assert.match(pmHtml, /var SEL_FIND = \['hfP', 'hiP', 'plH', 'qdP'\];/);
  assert.match(pmHtml, /function selFindAll\(root\)/);
  assert.match(pmHtml, /function selFind\(sel\)/);
  assert.match(pmHtml, /try \{ selFindAll\(bg\); \} catch \(er\) \{ \}/);
});

test('Item 7: Production non-clocking employee with scheduled shift on holiday gets holiday OT', () => {
  assert.match(pmHtml, /var hs0 = p\.exc\.sch && lv && lv !== 'N' && LC_SP0\.indexOf\(lv\) < 0 \? shiftInfo\(dsh\) : null;/);
  assert.match(pmHtml, /c\.lehX = 1;/);
});

test('Items 8 & 9: Employee app hourly attendance display and post-sync punch indicator preserving GPS', () => {
  assert.match(pmHtml, /o\.theo_gio = 1; o\.gio = r2\(/);
  assert.match(workerJs, /theo_gio: d\.theo_gio \? 1 : 0, gio: d\.gio != null \? d\.gio : null, chot: r\.chot/);
  assert.match(appHtml, /need\.du_lieu\.theo_gio && need\.du_lieu\.gio != null \? num\(need\.du_lieu\.gio, 2\) \+ ' giờ làm'/);
  assert.match(appHtml, /d0\.theo_gio \? \(d0\.gio_chuan != null/);
  assert.match(appHtml, /r\.theo_gio && r\.gio != null \? num\(r\.gio, 2\) \+ ' giờ'/);
  assert.match(appHtml, /var choDb = !!\(c && dl\.tam && c\.chot && ps\.some/);
  assert.match(appHtml, /chưa tính công<\/span>/);
  // KSB GPS customization preserved
  assert.match(appHtml, /r\.gps_location_label \? ' · ' \+ esc\(r\.gps_location_label\) : ''/);
  assert.match(appHtml, /ra_sau: l === 'ra' \? nvPunchState\(st\)\.supplement \|\| undefined : undefined/);
});

test('Item 11: Quyết định nhân sự (HRR.lsOf salary merge, 6 types, permission gating, backend scoping)', () => {
  // Verify HR & HRR runtime: QD table and lsOf merge
  const hrScript = extractScript(pmHtml, 'var HR = (function ()');
  const hrrScript = extractScript(pmHtml, 'var HRR = (function (HR)');
  const ctx = {};
  vm.runInNewContext(hrScript + '\n' + hrrScript + '\nglobalThis.HR = HR; globalThis.HRR = HRR;', ctx);

  assert.ok(ctx.HR.TYPES.some(t => t.k === 'QD' && t.key === 'Số quyết định'), 'HR.TYPES must include QD');
  const lsBy = ctx.HRR.lsOf({
    HD: [{ 'Số hợp đồng': '01/2025/HĐLĐ', 'Mã NV': 'KSB0001', 'Loại hợp đồng': 'HĐLĐ không xác định thời hạn', 'Ngày ký': '2025-01-01', 'Ngày hiệu lực': '2025-01-01', 'Mức lương theo HĐ': 10000000 }],
    LS: [],
    PL: [],
    QD: [{
      'Số quyết định': '05/2026/QĐ',
      'Loại quyết định': 'Điều chỉnh lương',
      'Mã NV': 'KSB0001',
      'Họ và tên': 'Nguyễn Văn A',
      'Ngày ký': '2026-09-25',
      'Ngày hiệu lực': '2026-10-01',
      'Mức lương cũ': 10000000,
      'Mức lương mới': 12500000,
      'Phụ cấp chức vụ mới': 1500000,
      'Lý do': 'Đánh giá đạt',
    }],
  });
  assert.equal(lsBy.KSB0001.length, 1);
  assert.equal(lsBy.KSB0001[0]['Lương mới'], 12500000);
  assert.equal(lsBy.KSB0001[0]['Phụ cấp chức vụ'], 1500000);
  assert.equal(lsBy.KSB0001[0]['Số quyết định'], '05/2026/QĐ');
  assert.equal(lsBy.KSB0001[0]._qd, 1);

  // Verify 6 decision types (NO discipline type)
  assert.match(pmHtml, /\{ k: 'dc', t: 'Điều chuyển công tác'/);
  assert.match(pmHtml, /\{ k: 'bn', t: 'Bổ nhiệm'/);
  assert.match(pmHtml, /\{ k: 'mn', t: 'Miễn nhiệm'/);
  assert.match(pmHtml, /\{ k: 'tl', t: 'Điều chỉnh lương'/);
  assert.match(pmHtml, /\{ k: 'tb', t: 'Thông báo lương'/);
  assert.match(pmHtml, /\{ k: 'khac', t: 'Quyết định khác'/);
  assert.equal(pmHtml.includes("{ k: 'kl',"), false, 'Kỷ luật decision type must be excluded');

  // Verify authorization gating on frontend and backend
  assert.match(pmHtml, /function qdForm\(u0, x, pre\) \{\s*if \(!pqAct\('hd'\)\) return;/);
  assert.match(pmHtml, /#qdDel', m\)\.addEventListener\('click', function \(\) \{ if \(!pqAct\('hd'\)\) return;/);
  assert.match(pmHtml, /#qdEd', pm\)\.addEventListener\('click', function \(\) \{\s*if \(!pqAct\('hd'\)\) return;/);
  assert.match(workerJs, /QT_EKEY = \{[^}]*QD: 'Số quyết định'/);

  // Execute qtDeptClone from worker.js to verify QD & ovr.QD department scoping
  const cloneSrc = workerJs.slice(
    workerJs.indexOf('const QT_EKEY ='),
    workerJs.indexOf('// Session-based sync requires')
  );
  const wCtx = { structuredClone, kskExpandPb };
  vm.runInNewContext(cloneSrc + '\nglobalThis.qtDeptClone = qtDeptClone;', wCtx);
  const unit = {
    id: 'u1',
    data: {
      PB: [{ 'Mã phòng ban': 'KT', 'Tên phòng ban': 'Kế toán' }, { 'Mã phòng ban': 'NS', 'Tên phòng ban': 'Nhân sự' }],
      NV: [
        { 'Mã NV': 'KSB0001', 'Phòng ban': 'Kế toán' },
        { 'Mã NV': 'KSB0002', 'Phòng ban': 'Nhân sự' },
      ],
      QD: [
        { 'Số quyết định': '01/2026/QĐ', 'Mã NV': 'KSB0001', 'Loại quyết định': 'Bổ nhiệm' },
        { 'Số quyết định': '02/2026/QĐ', 'Mã NV': 'KSB0002', 'Loại quyết định': 'Bổ nhiệm' },
      ],
    },
    ovr: {
      QD: {
        '01/2026/QĐ': { row: { 'Số quyết định': '01/2026/QĐ', 'Mã NV': 'KSB0001' } },
        '02/2026/QĐ': { row: { 'Số quyết định': '02/2026/QĐ', 'Mã NV': 'KSB0002' } },
      },
    },
  };
  const scoped = wCtx.qtDeptClone(unit, ['Kế toán']);
  assert.deepEqual(scoped.data.QD.map(x => x['Số quyết định']), ['01/2026/QĐ']);
  assert.deepEqual(Object.keys(scoped.ovr.QD), ['01/2026/QĐ']);
});
