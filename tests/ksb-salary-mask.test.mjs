import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'src', 'phan-mem.html'), 'utf8');

function extractCoreHelpers() {
  const start = html.indexOf("  var S = { settings:");
  const end = html.indexOf("  document.addEventListener('click', function (ev) {\n    var b = ev.target && ev.target.closest ? ev.target.closest('[data-sal-toggle]')");
  assert.ok(start > 0 && end > start, 'salary masking helper block must exist in src/phan-mem.html');
  return html.slice(start, end);
}

function makeSandbox({ ctx, lvlMap = {}, units = [{ id: 'u1' }] } = {}) {
  const src = extractCoreHelpers();
  const fn = new Function(
    'DEF', 'HRR', 'pqCtx', 'pqLvl', 'lgMoney', 'fmtInt', 'bhM', 'fmtTr', 'ic', 'pqDenyPop', 'toast', '$', '$$', 'render', 'drawProfile',
    src + '\nreturn { S, SAL_MASK, pqCanSal, salShown, salVal, salMoney, salInt, salBh, salTr, salEyeBtn, toggleSal };'
  );
  const denied = [];
  let rendered = 0;
  const api = fn(
    {},
    { DEF: {} },
    () => ctx,
    (id) => lvlMap[id] || '',
    (v) => v == null || isNaN(v) ? '' : Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
    (v) => v == null || v === '' || isNaN(v) ? '' : Math.round(+v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
    (v) => v == null || v === '' || isNaN(v) ? '—' : Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.'),
    (v) => (v / 1e6).toFixed(1).replace('.', ','),
    (n) => `<svg data-ic="${n}"></svg>`,
    (_w, why) => denied.push(why),
    (msg) => denied.push(msg),
    () => null,
    () => [],
    () => { rendered++; },
    () => {}
  );
  api.S.units = units;
  return { api, denied, getRendered: () => rendered };
}

test('all script blocks in src/phan-mem.html parse cleanly', () => {
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length >= 5, 'expected inline scripts');
  scripts.forEach((m, i) => {
    assert.doesNotThrow(() => new Function(m[1]), `script #${i} should be valid JS`);
  });
});

test('salary visibility defaults to hidden in memory and is not persisted in DEF settings', () => {
  const defLine = html.match(/var DEF = \{[^;]+\};/);
  assert.ok(defLine, 'DEF settings declaration must exist');
  assert.equal(defLine[0].includes('showSal'), false, 'showSal must NOT be persisted in DEF so reload resets to hidden');
  assert.match(html, /function pqScope\(\)\s*\{\s*S\.showSal = false;/, 'pqScope must reset S.showSal to false on user/role switch');

  const { api } = makeSandbox({ ctx: { role: { id: 'qt', sys: 1 } } });
  assert.equal(api.S.showSal, false);
  assert.equal(api.salShown(), false);
  assert.equal(api.salMoney(15000000), api.SAL_MASK);
  assert.equal(api.salInt(40000, ' đ'), api.SAL_MASK);
  assert.equal(api.salBh(8500000), api.SAL_MASK);
  assert.equal(api.salTr(125000000), api.SAL_MASK);
  assert.equal(api.salMoney(''), '');
  assert.equal(api.salBh(null), '—');
});

test('accounts with salary permission can toggle eye to reveal and hide again', () => {
  for (const [label, ctx, lvlMap] of [
    ['Quản trị', { role: { id: 'qt', sys: 1 } }, {}],
    ['Kế toán lương', { role: { id: 'kt' } }, { bl: 's', cocau: 's', phieuluong: 's', chiluong: 's' }],
    ['Giám đốc (chỉ xem)', { role: { id: 'gd' } }, { bl: 'x', cocau: 'x', phieuluong: 'x', chiluong: 'x' }],
    ['Nhân sự (có xem cơ cấu)', { role: { id: 'ns' } }, { cocau: 'x' }],
  ]) {
    const { api, denied } = makeSandbox({ ctx, lvlMap });
    assert.equal(api.pqCanSal(), true, `${label} should be allowed to view salary`);
    assert.equal(api.salShown(), false, `${label} starts hidden`);
    assert.match(api.salEyeBtn(), /data-ic="eye"/, `${label} shows open-eye icon when hidden`);
    assert.match(api.salEyeBtn(), /Hiện lương/);

    globalThis.window = { scrollY: 0, scrollTo: () => {} };
    globalThis.drawer = null;
    api.toggleSal();
    assert.equal(denied.length, 0);
    assert.equal(api.salShown(), true, `${label} reveals salary after click`);
    assert.equal(api.salMoney(15000000), '15.000.000');
    assert.equal(api.salInt(40000, ' đ'), '40.000 đ');
    assert.equal(api.salBh(8500000), '8.500.000');
    assert.match(api.salEyeBtn(), /data-ic="eyeOff"/, `${label} shows eyeOff icon when visible`);
    assert.match(api.salEyeBtn(), /Ẩn lương/);

    api.toggleSal();
    assert.equal(api.salShown(), false, `${label} hides salary on second click`);
    assert.equal(api.salMoney(15000000), api.SAL_MASK);
  }
});

test('accounts without salary permission (e.g. Trưởng bộ phận) can never reveal salary', () => {
  for (const [label, ctx, lvlMap] of [
    ['Trưởng bộ phận', { role: { id: 'tbp', pb: 1 } }, { dash: 'x', nv: 'x', cc: 'x', np: 'x' }],
    ['Vai trò chỉ xem hồ sơ/HĐ không có lương', { role: { id: 'custom' } }, { nv: 'x', hoso: 'x', hd: 'x' }],
    ['Chưa đăng nhập', { role: { id: '_' }, none: true }, {}],
  ]) {
    const { api, denied } = makeSandbox({ ctx, lvlMap });
    assert.equal(api.pqCanSal(), false, `${label} must NOT have salary view permission`);
    assert.equal(api.salEyeBtn(), '', `${label} does not get active eye toggle button`);
    assert.match(api.salEyeBtn({ locked: 1 }), /Chưa có quyền xem lương/);

    api.toggleSal();
    assert.equal(api.S.showSal, false);
    assert.equal(api.salShown(), false);
    assert.equal(denied.length, 1, `${label} gets denied on toggleSal`);

    // Even if S.showSal is forcibly mutated, salShown() still blocks
    api.S.showSal = true;
    assert.equal(api.salShown(), false);
    assert.equal(api.salMoney(15000000), api.SAL_MASK);
  }
});

test('admin screens mask salary UI safely while preserving Excel exports and print outputs', () => {
  // Topbar eye button exists
  assert.match(html, /id="salVisBtn"[^>]*data-sal-toggle/);
  // table() cellText masks c.sal while exportValue keeps raw values
  assert.match(html, /function cellText\(c, r\) \{[^}]*if \(c\.sal && !salShown\(\)\)/);
  assert.equal(/function exportValue\(c, r\) \{[^}]*c\.sal/.test(html), false, 'exportValue must keep salary unmasked in Excel');
  // Editable grids guard against overwriting with mask
  assert.match(html, /if \(isMoney && !showS\)/, 'Cơ cấu nhân sự renders read-only mask instead of input when hidden');
  assert.match(html, /if \(!n2 && !salShown\(\)\) \{ toast\(/, 'blEdit blocks inline editing of masked money cells');
  assert.match(html, /salLock = \(j === 14 \|\| j === 15\) && !salShown\(\)/, 'Sổ QLLĐ disables contenteditable on masked salary cols');
  // Print and Excel export paths remain unmasked
  assert.match(html, /plPrint\(plHtml\(d, false\)/, 'Payslip print passes hideSal=false');
  assert.match(html, /ACTS\['ccu-xls'\] = function \(\) \{[\s\S]*?return r\.cb;[\s\S]*?saveXlsx/, 'Cơ cấu Excel export uses raw values');
  assert.match(html, /ACTS\['bl-xls'\] = function \(\) \{[\s\S]*?cl\.v|ACTS\['bl-xls'\] = function \(\) \{[\s\S]*?c\.v\(r\)[\s\S]*?saveXlsx/, 'Bảng lương Excel export uses raw values');
});
