import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';

const req = createRequire(import.meta.url);
const runtime = createRequire(req.resolve('wrangler/package.json', { paths: [process.env.KSB_TEST_RUNTIME || process.cwd()] }));
const { Miniflare, convertV4MiniflareOptions } = runtime('miniflare');
const { build } = runtime('esbuild');

const root = resolve(import.meta.dirname, '..');
const html = fs.readFileSync(resolve(root, 'src/phan-mem.html'), 'utf8');
const bundle = await build({
  entryPoints: [resolve(root, 'src/worker.js')],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'browser',
  loader: { '.html': 'text', '.txt': 'text' },
});
const hash = s => createHash('sha256').update(s).digest('hex');

test('Frontend menu structure places BHXH & Ngạch bậc under Nhân sự and splits independent roles', () => {
  for (const x of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
    new vm.Script(x[1]);
  }
  // Ngạch, bậc & Nâng bậc is in group 'ns'
  assert.match(html, /\{\s*id:\s*'ngachbac',\s*g:\s*'ns'/);
  // BHXH parent and all sub-items are in group 'ns'
  for (const id of ['bhxh', 'bhds', 'bhc12', 'bhtl', 'bhltt', 'bhtg']) {
    assert.match(html, new RegExp(`id:\\s*'${id}'[^\\n]*g:\\s*'ns'`), `${id} must belong to group ns`);
  }
  // Payroll modules remain in group 'lg'
  for (const id of ['cocau', 'bl', 'phieuluong', 'chiluong', 'congthuc']) {
    assert.match(html, new RegExp(`id:\\s*'${id}',\\s*g:\\s*'lg'`), `${id} must belong to group lg`);
  }
  // Multi-role helpers and independent qlts role exist
  assert.match(html, /id:\s*'qlts',\s*t:\s*'Quản lý tài sản'/);
  assert.match(html, /function pqUserRoleIds\(/);
  assert.match(html, /function pqMergeRoles\(/);
  assert.match(html, /function pqMigrateRoles\(/);
  assert.match(html, /function bxCan\(/);
});

test('Unit tests for multi-role resolution and asset-only projection', async () => {
  const { resolveEffectiveRoles, hasSalaryRead, isAssetOnlyScope, projectAssetOnlyUnit, ASSET_NV_ALLOWLIST } = await import('../src/ksb-permissions.js');
  const pq = {
    roles: [
      { id: 'qt', t: 'Quản trị', sys: 1 },
      { id: 'ns', t: 'Nhân sự', q: { nv: 's', hoso: 's', hd: 's', ngachbac: 's', bhds: 's', cc: 's', xuat: 's' }, a: { cc: 1 } },
      { id: 'kt', t: 'Tiền lương', q: { bl: 's', cocau: 's', phieuluong: 's', ngachbac: 'x', nv: 'x' }, a: { bl: 1 } },
      { id: 'qlts', t: 'Quản lý tài sản', q: { taisan: 's' }, a: {} },
    ],
  };

  const qltsEff = resolveEffectiveRoles(pq, { role: 'qlts' });
  assert.equal(isAssetOnlyScope({ sys: 0, pb: [], q: qltsEff.q }), true);
  assert.equal(hasSalaryRead({ sys: 0, pb: [], q: qltsEff.q }), false);

  const nsEff = resolveEffectiveRoles(pq, { role: 'ns' });
  assert.equal(isAssetOnlyScope({ sys: 0, pb: [], q: nsEff.q }), false);
  assert.equal(hasSalaryRead({ sys: 0, pb: [], q: nsEff.q }), false);
  assert.equal(nsEff.q.ngachbac, 's');
  assert.equal(nsEff.q.taisan, undefined);

  const ktEff = resolveEffectiveRoles(pq, { role: 'kt' });
  assert.equal(hasSalaryRead({ sys: 0, pb: [], q: ktEff.q }), true);
  assert.equal(ktEff.q.taisan, undefined);

  const multiEff = resolveEffectiveRoles(pq, { role: 'ns', roles: ['ns', 'qlts'] });
  assert.deepEqual(multiEff.ids, ['ns', 'qlts']);
  assert.equal(multiEff.t, 'Nhân sự + Quản lý tài sản');
  assert.equal(multiEff.q.nv, 's');
  assert.equal(multiEff.q.taisan, 's');
  assert.equal(isAssetOnlyScope({ sys: 0, pb: [], q: multiEff.q }), false);
  assert.equal(hasSalaryRead({ sys: 0, pb: [], q: multiEff.q }), false);

  const rawUnit = {
    id: 'U1',
    name: 'KSB Test',
    ver: 2,
    ts: { ds: [{ id: 't1', ma: 'TS001', ten: 'Laptop' }] },
    lgcc: { '2026-11': { emp: { KSB0001: { cb: 20000000 } } } },
    lgm: { '2026-11': { lock: { rows: [{ id: 'KSB0001', pay: 18000000 }] } } },
    ksk: { dot: [{ id: 'k1' }] },
    ngachBac: { rows: [{ ngach: 'A1', bac: 1, heSo: 3.0 }] },
    data: {
      NV: [{
        'Mã NV': 'KSB0001',
        'Họ và tên': 'Nguyễn Văn A',
        'Phòng ban': 'Phòng CNTT',
        'Chức vụ': 'Trưởng phòng',
        'Chức danh công việc': 'Trưởng phòng CNTT',
        'Email công ty': 'a@ksb.vn',
        'Trạng thái': 'Đang làm việc',
        'Số CCCD/Mã số thuế': '074090001234',
        'Số điện thoại': '0909123456',
        'Số tài khoản': '1234567890',
        'Mã ngạch lương': 'A1',
      }],
      PB: [{ 'Mã phòng ban': 'CNTT', 'Tên phòng ban': 'Phòng CNTT' }],
      HD: [{ 'Mã NV': 'KSB0001', 'Số hợp đồng': '01/2026', 'Mức lương theo HĐ': 20000000 }],
      BL: { '2026-11': [{ 'Mã NV': 'KSB0001', 'Thực lĩnh': 18000000 }] },
      LS: [{ 'Mã NV': 'KSB0001', 'Lương mới': 20000000 }],
    },
  };
  const proj = projectAssetOnlyUnit(rawUnit);
  assert.deepEqual(proj.ts, rawUnit.ts);
  assert.equal(proj.lgcc, undefined);
  assert.equal(proj.lgm, undefined);
  assert.equal(proj.ksk, undefined);
  assert.equal(proj.ngachBac, undefined);
  assert.deepEqual(proj.data.HD, []);
  assert.deepEqual(proj.data.BL, {});
  assert.deepEqual(proj.data.LS, []);
  assert.equal(proj.data.NV.length, 1);
  for (const k of Object.keys(proj.data.NV[0])) {
    assert.ok(ASSET_NV_ALLOWLIST.includes(k), `Unexpected NV key leaked to QLTS: ${k}`);
  }
  assert.equal(proj.data.NV[0]['Số CCCD/Mã số thuế'], undefined);
  assert.equal(proj.data.NV[0]['Số điện thoại'], undefined);
  assert.equal(proj.data.NV[0]['Số tài khoản'], undefined);
});

test('Full Worker + D1 isolation across QLTS-only, HR-only, Payroll-only, and Multi-role accounts', async t => {
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: '2025-09-01',
    d1Databases: { DB: 'ksb-menu-roles-isolation' },
  }));
  t.after(() => mf.dispose());
  await mf.dispatchFetch('https://local.test/api/qt/toi');
  const db = await mf.getD1Database('DB');
  const now = Date.now();

  const unitA = {
    id: 'A',
    name: 'Công ty KSB Test',
    ver: 1,
    ts: { ds: [{ id: 'ts1', ma: 'KSB-TS-01', ten: 'Máy tính Dell', nhom: 'Máy tính', tt: 'Sử dụng tốt', giu: 'KSB0001', loai: 'vl' }], pg: [] },
    lgcc: { '2026-11': { emp: { KSB0001: { cb: 25000000, bhBase: 15000000 } } } },
    lgm: { '2026-11': { lock: { rows: [{ id: 'KSB0001', gross: 28000000, pay: 24000000 }] } } },
    chiL: { '2026-11': { ok: 1 } },
    lgset: { vung: 1, tnld: 0.5, items: [] },
    bh: { cfg: { maDv: 'BH01' }, tg: [], tk: [] },
    ngachBac: { rows: [{ he: 'HienHanh', ngach: 'A1', tenNgach: 'Chuyên viên', bac: 1, heSo: 3.0, thoiHan: 36 }] },
    nbHist: [{ nv: 'KSB0001', hoTen: 'Nguyễn Văn A', ngayHieuLuc: '2026-01-01', ngachMoi: 'A1', bacMoi: 1, heSoMoi: 3.0, duyet: true }],
    ksk: { dot: [{ id: 'k1', nam: 2026, ngay: '2026-10-15', noi: 'BV BD', kq: { KSB0001: { loai: 'II' } } }] },
    data: {
      NV: [{
        'Mã NV': 'KSB0001',
        'Họ và tên': 'Nguyễn Văn A',
        'Giới tính': 'Nam',
        'Ngày sinh': '1990-01-15',
        'Phòng ban': 'Phòng CNTT',
        'Chức vụ': 'Chuyên viên',
        'Chức danh công việc': 'Kỹ sư CNTT',
        'Email công ty': 'a@ksb.vn',
        'Trạng thái': 'Đang làm việc',
        'Ngày vào làm': '2020-01-01',
        'Số CCCD/Mã số thuế': '074090001234',
        'Số điện thoại': '0909123456',
        'Số tài khoản': '1234567890',
        'Mã ngạch lương': 'A1',
        'Bậc lương': '1',
        'Hệ số lương': 3.0,
      }],
      PB: [{ 'Mã phòng ban': 'CNTT', 'Tên phòng ban': 'Phòng CNTT' }],
      HD: [{ 'Mã NV': 'KSB0001', 'Họ và tên': 'Nguyễn Văn A', 'Số hợp đồng': '01/2020/HDLD', 'Loại hợp đồng': 'HĐLĐ không xác định thời hạn', 'Ngày ký': '2020-01-01', 'Ngày hiệu lực': '2020-01-01', 'Mức lương theo HĐ': 25000000 }],
      PL: [],
      LS: [{ 'Mã NV': 'KSB0001', 'Ngày hiệu lực': '2026-01-01', 'Lương cũ': 22000000, 'Lương mới': 25000000 }],
      BL: { '2026-11': [{ 'Mã NV': 'KSB0001', 'Họ và tên': 'Nguyễn Văn A', 'Phòng ban': 'Phòng CNTT', 'Tổng thu nhập': 28000000, 'Thực lĩnh': 24000000 }] },
      CC: {},
      DON: [],
      QP: [],
      GT: [],
      QT: [],
    },
  };

  const settings = {
    pq: {
      on: true,
      ksbRoleSplitV1: 1,
      roles: [
        { id: 'qt', t: 'Quản trị', sys: 1 },
        { id: 'ns', t: 'Nhân sự', q: { dash: 's', nv: 's', hoso: 's', hd: 's', ngachbac: 's', bhds: 's', bhc12: 's', bhltt: 's', bhtg: 's', bhtl: 's', cc: 's', np: 's', xuat: 's' }, a: { cc: 1 } },
        { id: 'kt', t: 'Tiền lương', q: { dash: 'x', nv: 'x', bl: 's', cocau: 's', phieuluong: 's', chiluong: 's', congthuc: 's', ngachbac: 'x', bhds: 'x', xuat: 's' }, a: { bl: 1 } },
        { id: 'qlts', t: 'Quản lý tài sản', q: { taisan: 's' }, a: {} },
      ],
      users: [
        { nv: 'U_QLTS', name: 'NV Tài sản', role: 'qlts', roles: ['qlts'], dv: 'all', pb: [] },
        { nv: 'U_HR', name: 'NV Nhân sự', role: 'ns', roles: ['ns'], dv: 'all', pb: [] },
        { nv: 'U_PAY', name: 'NV Tiền lương', role: 'kt', roles: ['kt'], dv: 'all', pb: [] },
        { nv: 'U_MULTI', name: 'NV HR+QLTS', role: 'ns', roles: ['ns', 'qlts'], dv: 'all', pb: [] },
      ],
    },
  };

  const store = async (k, v) => {
    const text = JSON.stringify(v);
    await db.prepare("INSERT OR REPLACE INTO qt_kv(k,ver,at,nguoi,n,z,size) VALUES (?,1,?,'DEV',1,0,?)").bind(k, now, text.length).run();
    await db.prepare('INSERT OR REPLACE INTO qt_part(k,i,v) VALUES (?,0,?)').bind(k, text).run();
  };
  await store('settings', settings);
  await store('units', ['A']);
  await store('unit:A', unitA);
  await store('kho:doc_ts', { r: { id: 'doc_ts', u: 'A', kho: 'ts', name: 'BBBG.pdf' }, b: 'REVW' });
  await store('kho:doc_hd', { r: { id: 'doc_hd', u: 'A', kho: 'hd', nv: 'KSB0001', name: 'HDLD.pdf' }, b: 'REVW' });

  for (const u of settings.pq.users) {
    await db.prepare('INSERT INTO nv(ma,ten,active,created,qt,mk) VALUES (?,?,1,?,?,?)').bind(u.nv, u.name, now, JSON.stringify({ r: u.role, t: u.name }), 'hash').run();
    await db.prepare("INSERT INTO phien(tok,vai,ma,created,last) VALUES (?,'qt',?,?,?)").bind(hash('tok-' + u.nv), u.nv, now, now).run();
  }
  await db.prepare("INSERT INTO phien(tok,vai,created,last) VALUES (?,'qt',?,?)").bind(hash('tok-SYS'), now, now).run();

  const call = (ma, path, body) => mf.dispatchFetch('https://local.test/api/qt/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { cookie: 'qtt_qt=tok-' + ma, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  await t.test('QLTS-only sees strictly asset & operational NV/PB fields; cannot read HR/salary/contracts or mutate HR', async () => {
    const r = await call('U_QLTS', 'kv?k=unit:A');
    assert.equal(r.status, 200);
    const v = JSON.parse((await r.json()).v);
    assert.equal(v.ts.ds.length, 1);
    assert.equal(v.data.PB.length, 1);
    assert.equal(v.data.NV.length, 1);
    assert.equal(v.data.NV[0]['Mã NV'], 'KSB0001');
    assert.equal(v.data.NV[0]['Họ và tên'], 'Nguyễn Văn A');
    assert.equal(v.data.NV[0]['Số CCCD/Mã số thuế'], undefined);
    assert.equal(v.data.NV[0]['Số điện thoại'], undefined);
    assert.equal(v.data.NV[0]['Số tài khoản'], undefined);
    assert.equal(v.lgcc, undefined);
    assert.equal(v.lgm, undefined);
    assert.equal(v.ngachBac, undefined);
    assert.equal(v.ksk, undefined);
    assert.deepEqual(v.data.HD, []);
    assert.deepEqual(v.data.BL, {});
    assert.deepEqual(v.data.LS, []);

    // Asset docs allowed, contract docs denied
    assert.equal((await call('U_QLTS', 'kv?k=kho:doc_ts')).status, 200);
    assert.equal((await call('U_QLTS', 'kv?k=kho:doc_hd')).status, 403);
    const dl = await (await call('U_QLTS', 'du-lieu')).json();
    assert.ok(dl.list.some(x => x.k === 'kho:doc_ts'));
    assert.ok(!dl.list.some(x => x.k === 'kho:doc_hd'));

    // HR export & K03/F38 reports denied
    assert.equal((await call('U_QLTS', 'bao-cao?id=K03')).status, 403);
    assert.equal((await call('U_QLTS', 'bao-cao?id=F38')).status, 403);
    assert.equal((await call('U_QLTS', 'nhan-su-excel', { employees: [{ unit: 'A', code: 'KSB0001' }], versions: { A: 1 }, asof: '2026-11-30' })).status, 403);

    // Asset business API allowed
    const preBizVer = (await db.prepare("SELECT ver FROM qt_kv WHERE k='unit:A'").first()).ver;
    const biz = await call('U_QLTS', 'tai-san-nghiep-vu', {
      unit: 'A',
      version: preBizVer,
      requestId: 'qlts-eval-test-1',
      action: 'saveCatalogs',
      payload: { catalogs: { loai: ['Máy tính'], viTri: ['VP'], nhaCungCap: [], hinhThucTL: [], loaiBT: [], ketQuaBT: [] } },
    });
    assert.equal(biz.status, 200);

    // Attempting to mutate NV or HD via KV is rejected 403
    const badNv = structuredClone(v);
    badNv.data.NV[0]['Họ và tên'] = 'Hacked';
    const curVer = (await db.prepare("SELECT ver FROM qt_kv WHERE k='unit:A'").first()).ver;
    assert.equal((await call('U_QLTS', 'kv', { k: 'unit:A', v: JSON.stringify(badNv), z: 0, base: curVer })).status, 403);
    const badHd = structuredClone(v);
    badHd.data.HD = [{ 'Số hợp đồng': 'FAKE' }];
    assert.equal((await call('U_QLTS', 'kv', { k: 'unit:A', v: JSON.stringify(badHd), z: 0, base: curVer })).status, 403);
  });

  await t.test('HR-only sees HR, BHXH, Ngạch bậc; salary & assets stripped and denied on API & Excel', async () => {
    const r = await call('U_HR', 'kv?k=unit:A');
    assert.equal(r.status, 200);
    const v = JSON.parse((await r.json()).v);
    assert.equal(v.data.NV[0]['Số CCCD/Mã số thuế'], '074090001234');
    assert.equal(v.ngachBac.rows.length, 1);
    assert.equal(v.nbHist.length, 1);
    assert.equal(v.bh.cfg.maDv, 'BH01');
    // Salary & assets stripped
    assert.equal(v.lgcc, undefined);
    assert.equal(v.lgm, undefined);
    assert.equal(v.chiL, undefined);
    assert.deepEqual(v.data.BL, {});
    assert.deepEqual(v.data.LS, []);
    assert.equal(v.ts, undefined);

    // K03 allowed, F38 & F37 denied
    assert.equal((await call('U_HR', 'bao-cao?id=K03')).status, 200);
    assert.equal((await call('U_HR', 'bao-cao?id=F38')).status, 403);
    assert.equal((await call('U_HR', 'bao-cao?id=F37')).status, 403);

    // Asset business API denied
    const biz = await call('U_HR', 'tai-san-nghiep-vu', {
      unit: 'A',
      requestId: 'hr-denied-asset-1',
      action: 'saveCatalogs',
      payload: { catalogs: { loai: ['X'], viTri: [], nhaCungCap: [], hinhThucTL: [], loaiBT: [], ketQuaBT: [] } },
    });
    assert.equal(biz.status, 403);

    // HR Excel export succeeds with Ngạch/Bậc columns but NO VND salary/allowance/payroll columns
    const curVer = (await db.prepare("SELECT ver FROM qt_kv WHERE k='unit:A'").first()).ver;
    const xlRes = await call('U_HR', 'nhan-su-excel', { employees: [{ unit: 'A', code: 'KSB0001' }], versions: { A: curVer }, asof: '2026-11-30' });
    assert.equal(xlRes.status, 200);
    const xl = await xlRes.json();
    assert.equal(xl.ok, true);
    const mainCols = xl.sheets[0].cols.map(c => c.t);
    assert.ok(mainCols.includes('Mã ngạch lương'), 'HR Excel should include Mã ngạch lương');
    assert.ok(!mainCols.some(t => /Lương cơ bản|Lương đóng BHXH|Tổng thu nhập|Thực lĩnh|Mức lương theo HĐ/i.test(t)), `HR Excel leaked salary column: ${mainCols.join(', ')}`);

    // HR can legitimately save an HR edit without losing hidden salary or asset data
    const hrEdit = structuredClone(v);
    hrEdit.data.NV[0]['Chỗ ở hiện tại'] = 'Bình Dương';
    const saveRes = await call('U_HR', 'kv', { k: 'unit:A', v: JSON.stringify(hrEdit), z: 0, base: curVer });
    assert.equal(saveRes.status, 200);
    const metaAfter = await db.prepare("SELECT z FROM qt_kv WHERE k='unit:A'").first();
    const partsAfter = (await db.prepare("SELECT v FROM qt_part WHERE k='unit:A' ORDER BY i").all()).results.map(x => x.v).join('');
    const dbAfter = JSON.parse(metaAfter.z ? zlib.gunzipSync(Buffer.from(partsAfter, 'base64')).toString('utf8') : partsAfter);
    assert.equal(dbAfter.data.NV[0]['Chỗ ở hiện tại'], 'Bình Dương');
    assert.equal(dbAfter.lgcc['2026-11'].emp.KSB0001.cb, 25000000);
    assert.equal(dbAfter.data.BL['2026-11'][0]['Thực lĩnh'], 24000000);
    assert.equal(dbAfter.ts.ds[0].ma, 'KSB-TS-01');
  });

  await t.test('Payroll-only sees payroll & F38; cannot access or mutate assets', async () => {
    const r = await call('U_PAY', 'kv?k=unit:A');
    assert.equal(r.status, 200);
    const v = JSON.parse((await r.json()).v);
    assert.equal(v.lgcc['2026-11'].emp.KSB0001.cb, 25000000);
    assert.equal(v.data.BL['2026-11'][0]['Thực lĩnh'], 24000000);
    assert.equal(v.ts, undefined);
    assert.equal((await call('U_PAY', 'bao-cao?id=F38')).status, 200);
    const biz = await call('U_PAY', 'tai-san-nghiep-vu', {
      unit: 'A',
      requestId: 'pay-denied-asset-1',
      action: 'saveCatalogs',
      payload: { catalogs: { loai: ['X'], viTri: [], nhaCungCap: [], hinhThucTL: [], loaiBT: [], ketQuaBT: [] } },
    });
    assert.equal(biz.status, 403);
  });

  await t.test('Multi-role account (HR + QLTS) combines HR and QLTS while still isolating payroll', async () => {
    const r = await call('U_MULTI', 'kv?k=unit:A');
    assert.equal(r.status, 200);
    const v = JSON.parse((await r.json()).v);
    // Has BOTH HR and QLTS
    assert.equal(v.data.NV[0]['Số CCCD/Mã số thuế'], '074090001234');
    assert.equal(v.ngachBac.rows.length, 1);
    assert.equal(v.ts.ds[0].ma, 'KSB-TS-01');
    // Still isolated from payroll
    assert.equal(v.lgcc, undefined);
    assert.equal(v.lgm, undefined);
    assert.deepEqual(v.data.BL, {});
    assert.deepEqual(v.data.LS, []);
    assert.equal((await call('U_MULTI', 'bao-cao?id=K03')).status, 200);
    assert.equal((await call('U_MULTI', 'bao-cao?id=F38')).status, 403);
    // Can write assets via business API
    const multiVer = (await db.prepare("SELECT ver FROM qt_kv WHERE k='unit:A'").first()).ver;
    const biz = await call('U_MULTI', 'tai-san-nghiep-vu', {
      unit: 'A',
      version: multiVer,
      requestId: 'multi-allow-asset-1',
      action: 'saveCatalogs',
      payload: { catalogs: { loai: ['Máy tính', 'Màn hình'], viTri: ['VP'], nhaCungCap: [], hinhThucTL: [], loaiBT: [], ketQuaBT: [] } },
    });
    assert.equal(biz.status, 200);
  });
});
