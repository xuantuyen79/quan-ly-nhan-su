import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { Health, healthCan, healthUnitView, healthUnitGuard } from '../src/ksb-health.js';
import { personnelWorkbook } from '../src/ksb-hr-export.js';

const req = createRequire(import.meta.url);
const runtime = createRequire(req.resolve('wrangler/package.json', { paths: [process.env.KSB_TEST_RUNTIME || process.cwd()] }));
const { build } = runtime('esbuild');
const { Miniflare, convertV4MiniflareOptions } = runtime('miniflare');

const html = fs.readFileSync(new URL('../src/phan-mem.html', import.meta.url), 'utf8');
const cell = (s, row, key) => s.rows[row][s.cols.findIndex(c => c.t === key)];

function sampleUnits() {
  return [
    {
      id: 'KSB',
      name: 'Công ty Mẹ DEV',
      data: {
        PB: [
          { 'Mã phòng ban': 'PB1', 'Tên phòng ban': 'Khối Sản Xuất', 'Thuộc phòng ban': '' },
          { 'Mã phòng ban': 'PB2', 'Tên phòng ban': 'Tổ Cơ Khí', 'Thuộc phòng ban': 'PB1' },
          { 'Mã phòng ban': 'PB3', 'Tên phòng ban': 'Phòng HCNS', 'Thuộc phòng ban': '' }
        ],
        NV: [
          { 'Mã NV': 'KSB0001', 'Họ và tên': 'Nguyễn Văn An', 'Giới tính': 'Nam', 'Phòng ban': 'Khối Sản Xuất', 'Chức danh công việc': 'Quản đốc' },
          { 'Mã NV': 'KSB0002', 'Họ và tên': 'Trần Thị Bình', 'Giới tính': 'Nữ', 'Phòng ban': 'Tổ Cơ Khí', 'Chức danh công việc': 'Kỹ thuật viên' },
          { 'Mã NV': 'KSB0003', 'Họ và tên': 'Lê Văn Cường', 'Giới tính': '', 'Phòng ban': 'Phòng HCNS', 'Chức danh công việc': 'Chuyên viên' },
          { 'Mã NV': 'KSB0004', 'Họ và tên': 'Trần Thị Bình', 'Giới tính': 'Nữ', 'Phòng ban': 'Phòng HCNS', 'Chức danh công việc': 'Kế toán' }
        ],
        SK: [
          { 'Mã kết quả': 'KSB0001|2025-10-10', 'Mã NV': 'KSB0001', 'Loại sức khỏe': 'I', 'Ngày khám': '2025-10-10', 'Nơi khám': 'BV Đa khoa Tỉnh' },
          { 'Mã kết quả': 'KSB0001|2026-10-15', 'Mã NV': 'KSB0001', 'Loại sức khỏe': 'II', 'Ngày khám': '2026-10-15', 'Nơi khám': 'Bệnh viện Đa khoa Bình Dương' },
          { 'Mã kết quả': 'KSB0002|2025-09-01', 'Mã NV': 'KSB0002', 'Loại sức khỏe': 'III', 'Ngày khám': '2025-09-01', 'Nơi khám': 'BV Đa khoa Tỉnh' },
          { 'Mã kết quả': 'KSB0003|2026-06-20', 'Mã NV': 'KSB0003', 'Loại sức khỏe': 'V', 'Ngày khám': '2026-06-20', 'Nơi khám': 'BV Hoàn Mỹ' }
        ]
      }
    },
    {
      id: 'CON1',
      name: 'Công ty Con DEV',
      data: {
        PB: [{ 'Mã phòng ban': 'P1', 'Tên phòng ban': 'Phòng Kinh Doanh', 'Thuộc phòng ban': '' }],
        NV: [{ 'Mã NV': 'KSB0101', 'Họ và tên': 'Phạm Minh Đức', 'Giới tính': 'Nam', 'Phòng ban': 'Phòng Kinh Doanh', 'Chức danh công việc': 'Nhân viên' }],
        SK: [{ 'Mã kết quả': 'KSB0101|2026-08-05', 'Mã NV': 'KSB0101', 'Loại sức khỏe': 'IV', 'Ngày khám': '2026-08-05', 'Nơi khám': 'BV Columbia' }]
      }
    }
  ];
}

test('health normalization, multi-period history, backfilling older exams and clinical-data stripping', () => {
  for (const [input, expected] of [
    ['I', 'I'], ['ii', 'II'], ['III', 'III'], ['IV', 'IV'], ['V', 'V'],
    ['1', 'I'], ['2', 'II'], ['3', 'III'], ['4', 'IV'], ['5', 'V'],
    ['Loại I', 'I'], ['Loại II', 'II'], ['Loại 3', 'III'], ['loai 4', 'IV'], ['Loai: V.', 'V']
  ]) {
    assert.equal(Health.norm(input), expected, String(input));
  }
  for (const bad of ['VI', '6', '0', 'Tốt', 'A']) assert.equal(Health.norm(bad), null, bad);

  // Strip clinical details and normalize dd/mm/yyyy date
  const clean = Health.row({
    'Mã nhân viên': 'KSB0001',
    'Loại sức khỏe': 'Loại 2',
    'Ngày khám': '15/10/2026',
    'Nơi khám': 'Bệnh viện Đa khoa Bình Dương',
    'Huyết áp': '120/80',
    'Chẩn đoán': 'Không được lưu'
  });
  assert.deepEqual(Object.keys(clean).sort(), ['Loại sức khỏe', 'Mã NV', 'Mã kết quả', 'Ngày khám', 'Nơi khám']);
  assert.equal(clean['Loại sức khỏe'], 'II');
  assert.equal(clean['Ngày khám'], '2026-10-15');

  // Adding a newer year keeps older records; backfilling an older year does not override latest
  const history = [
    Health.row({ 'Mã NV': 'KSB0001', 'Loại sức khỏe': 'I', 'Ngày khám': '2025-10-10', 'Nơi khám': 'BV A' }),
    Health.row({ 'Mã NV': 'KSB0001', 'Loại sức khỏe': 'II', 'Ngày khám': '2026-10-15', 'Nơi khám': 'BV B' }),
    Health.row({ 'Mã NV': 'KSB0001', 'Loại sức khỏe': 'III', 'Ngày khám': '2024-05-01', 'Nơi khám': 'BV C' })
  ];
  assert.equal(history.length, 3);
  assert.equal(Health.latest(history, 'KSB0001')['Ngày khám'], '2026-10-15');
  assert.equal(Health.latest(history, 'KSB0001')['Loại sức khỏe'], 'II');
});

test('health Excel import: match by code or unique name, shared defaults, dedup, conflict detection and error reporting', () => {
  const [u] = sampleUnits();
  const beforeNv = JSON.stringify(u.data.NV);

  const prep = Health.prepare(u, [
    // 1. Exact duplicate of existing 2026-10-15 record -> deduplicated
    { 'Mã nhân viên': 'KSB0001', 'Họ và tên': 'Nguyễn Văn An', 'Loại sức khỏe': 'Loại 2', 'Ngày khám': '15/10/2026', 'Nơi khám': 'Bệnh viện Đa khoa Bình Dương' },
    // 2. Match by unique full name without code + shared date/place defaults + extra medical columns ignored
    { 'Họ và tên': 'Lê Văn Cường', 'Loại sức khỏe': 'loai 1', 'Đường huyết': '5.1' },
    // 3. Duplicate full name without code -> error (2 employees named Trần Thị Bình)
    { 'Họ và tên': 'Trần Thị Bình', 'Loại sức khỏe': 'II' },
    // 4. Unknown employee -> error
    { 'Họ và tên': 'Người Không Tồn Tại', 'Loại sức khỏe': 'I' },
    // 5. Code + name mismatch -> error
    { 'Mã NV': 'KSB0002', 'Họ và tên': 'Nguyễn Văn An', 'Loại sức khỏe': 'II' },
    // 6. Same employee + same date + different classification vs existing DB -> conflict
    { 'Mã NV': 'KSB0003', 'Họ và tên': 'Lê Văn Cường', 'Loại sức khỏe': 'Loại II', 'Ngày khám': '2026-06-20', 'Nơi khám': 'BV Hoàn Mỹ' },
    // 7. Invalid health grade -> error
    { 'Mã NV': 'KSB0004', 'Loại sức khỏe': 'Loại VI' }
  ], { day: '2026-11-01', place: 'BV Đa khoa Bình Dương' });

  assert.equal(JSON.stringify(u.data.NV), beforeNv, 'import must never create or modify employee records');
  assert.equal(prep.duplicates.length, 1);
  assert.equal(prep.conflicts.length, 1);
  assert.equal(prep.conflicts[0].before['Loại sức khỏe'], 'V');
  assert.equal(prep.conflicts[0].after['Loại sức khỏe'], 'II');
  assert.equal(prep.errors.length, 4);
  assert.equal(prep.rows.length, 2);
  const cuong = prep.rows.find(r => r['Mã NV'] === 'KSB0003' && r['Ngày khám'] === '2026-11-01');
  assert.equal(cuong['Loại sức khỏe'], 'I');
  assert.equal(cuong['Ngày khám'], '2026-11-01');
  assert.equal(cuong['Nơi khám'], 'BV Đa khoa Bình Dương');
  assert.equal(cuong['Đường huyết'], undefined);
});

test('health report: single count per employee, strict period rule, gender with unspecified, parent/child depts without double count, and 3-sheet Excel parity', () => {
  const units = sampleUnits();
  const rep = Health.report(units, { year: '2026' });

  // Total 5 employees across 2 companies; 3 have 2026 results (KSB0001, KSB0003, KSB0101).
  // KSB0002 only has 2025 result -> must NOT count as examined in 2026!
  assert.equal(rep.total, 5);
  assert.equal(rep.examined, 3);
  const binh = rep.rows.find(r => r.code === 'KSB0002');
  assert.equal(binh.type, '');
  assert.equal(binh.status, 'Chưa có kết quả trong kỳ');

  // Unspecified gender (KSB0003) is preserved in summary and total
  const typeV = rep.summary.find(s => s.type === 'V');
  assert.equal(typeV.count, 1);
  assert.equal(typeV.unknown, 1);
  assert.equal(rep.summary.reduce((s, r) => s + r.count, 0), rep.total);
  assert.equal(rep.depts.reduce((s, d) => s + d.total, 0), rep.total);

  // Parent department filter includes child department without double-counting
  const prod = Health.report(units, { unit: 'KSB', dept: 'Khối Sản Xuất', year: '2026' });
  assert.equal(prod.total, 2);
  assert.deepEqual(prod.rows.map(r => r.code).sort(), ['KSB0001', 'KSB0002']);
  assert.equal(prod.depts.reduce((s, d) => s + d.total, 0), 2);

  // 3-sheet workbook matches UI totals and builds valid XLSX via existing XW writer
  const sheets = Health.workbook(rep);
  assert.deepEqual(sheets.map(s => s.name), ['Tổng hợp theo giới tính', 'Tổng hợp theo phòng ban', 'Danh sách chi tiết']);
  assert.equal(sheets[0].rows.at(-1)[0], 'Tổng cộng');
  assert.equal(sheets[0].rows.at(-1)[4], 5);
  assert.equal(sheets[1].rows.at(-1)[0], 'Tổng cộng');
  assert.equal(sheets[1].rows.at(-1)[2], 5);
  assert.equal(sheets[2].rows.length, 5);

  const c = { TextEncoder, Uint8Array, Date, Math, console };
  vm.createContext(c);
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
  vm.runInContext(scripts.find(s => s.length < 50000 && s.includes('!function(f)') && s.includes('fflate')), c);
  const start = html.indexOf('var XW = ('), end = html.indexOf('</script>', start);
  vm.runInContext(html.slice(start, end), c);
  const zip = c.fflate.unzipSync(c.XW.build(sheets));
  assert.equal(Object.keys(zip).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).length, 3);
});

test('HR Excel export includes the 3 health fields when authorized and strips all health data when unauthorized', () => {
  const [u] = sampleUnits();
  // Inject a rogue raw clinical field onto NV[0] to confirm it is stripped even for authorized users
  u.data.NV[0]['Sức khỏe chi tiết'] = 'PRIVATE_CLINICAL_NOTE';
  const sel = [{ unit: 'KSB', code: 'KSB0001' }, { unit: 'KSB', code: 'KSB0002' }];

  const allowed = personnelWorkbook([u], sel, { asof: '2026-12-10', mask: false, scope: { sys: 1, pb: [], unitOk: () => true } });
  assert.equal(cell(allowed[0], 0, 'Loại sức khỏe'), 'Loại II');
  assert.equal(cell(allowed[0], 0, 'Ngày khám sức khỏe'), '15/10/2026');
  assert.equal(cell(allowed[0], 0, 'Bệnh viện/cơ sở khám sức khỏe'), 'Bệnh viện Đa khoa Bình Dương');
  assert.equal(cell(allowed[0], 1, 'Loại sức khỏe'), 'Loại III');
  assert.equal(cell(allowed[0], 1, 'Ngày khám sức khỏe'), '01/09/2025');
  assert.doesNotMatch(JSON.stringify(allowed), /PRIVATE_CLINICAL_NOTE/);

  const denied = personnelWorkbook([u], sel, { asof: '2026-12-10', mask: false, scope: { q: { nv: 'x', xuat: 'x' }, pb: [], unitOk: () => true } });
  assert.ok(!denied[0].cols.some(c => /sức khỏe/i.test(c.t)));
  assert.doesNotMatch(JSON.stringify(denied), /Bệnh viện Đa khoa Bình Dương|PRIVATE_CLINICAL_NOTE/);
});

test('Worker/D1 enforces health report, export, unit view/guard, department scope and import history isolation', async t => {
  const bundle = await build({
    entryPoints: [new URL('../src/worker.js', import.meta.url).pathname],
    bundle: true,
    write: false,
    keepNames: true,
    format: 'esm',
    platform: 'browser',
    loader: { '.html': 'text', '.txt': 'text' }
  });
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: '2025-09-01',
    d1Databases: { DB: 'ksb-health-dev-test' }
  }));
  t.after(() => mf.dispose());

  await mf.dispatchFetch('http://local.test/api/qt/toi');
  const db = await mf.getD1Database('DB');
  const now = Date.now();
  const [unitA, unitB] = sampleUnits();
  const settings = {
    maskExport: false,
    pq: {
      on: true,
      roles: [
        { id: 'sk_read', q: { nv: 'x', suckhoe: 'x', xuat: 'x' } },
        { id: 'sk_noexp', q: { nv: 'x', suckhoe: 'x' } },
        { id: 'sk_edit', q: { nv: 's', suckhoe: 's', xuat: 'x' } },
        { id: 'no_sk', q: { nv: 's', xuat: 'x' } }
      ],
      users: [
        { nv: 'SKREAD', role: 'sk_read', dv: ['KSB'], pb: [] },
        { nv: 'SKDEPT', role: 'sk_read', dv: ['KSB'], pb: ['Khối Sản Xuất'] },
        { nv: 'SKNOEXP', role: 'sk_noexp', dv: ['KSB'], pb: [] },
        { nv: 'SKEDIT', role: 'sk_edit', dv: ['KSB'], pb: [] },
        { nv: 'NOSK', role: 'no_sk', dv: ['KSB'], pb: [] },
        { nv: 'NOSKALL', role: 'no_sk', dv: 'all', pb: [] }
      ]
    }
  };
  const put = async (k, v) => {
    const text = JSON.stringify(v);
    await db.batch([
      db.prepare('INSERT OR REPLACE INTO qt_kv(k,ver,at,n,z,size)VALUES(?,1,?,1,0,?)').bind(k, now, text.length),
      db.prepare('INSERT OR REPLACE INTO qt_part(k,i,v)VALUES(?,0,?)').bind(k, text)
    ]);
  };
  await put('settings', settings);
  await put('unit:KSB', unitA);
  await put('unit:CON1', unitB);
  await put('ndhist', [
    { id: 'h1', health: true, uid: 'KSB', title: 'Nhập sức khỏe', items: [{ type: 'SK', file: 'sk.xlsx' }], diff: { o: { data: { o: { SK: { ar: {} } } } } } },
    { id: 'h2', health: false, uid: 'KSB', title: 'Nhập NV', items: [{ type: 'NV', file: 'nv.xlsx' }], diff: {} }
  ]);
  for (const ma of ['SKREAD', 'SKDEPT', 'SKNOEXP', 'SKEDIT', 'NOSK', 'NOSKALL']) {
    await db.prepare('INSERT INTO nv(ma,ten,active,created,qt,mk)VALUES(?,?,1,?,?,?)').bind(ma, 'Test ' + ma, now, JSON.stringify({ r: 'test' }), 'x').run();
    await db.prepare("INSERT INTO phien(tok,vai,ma,created,last)VALUES(?,'qt',?,?,?)").bind(createHash('sha256').update('tok-' + ma).digest('hex'), ma, now, now).run();
  }

  const reqApi = (ma, path, method = 'POST', body = null) => mf.dispatchFetch('http://local.test/api/qt/' + path, {
    method,
    headers: { cookie: 'qtt_qt=tok-' + ma, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  // 1. Health report API auth & scope
  assert.equal((await reqApi('NOSK', 'suc-khoe', 'POST', { units: ['KSB'], year: '2026' })).status, 403);
  assert.equal((await reqApi('SKREAD', 'suc-khoe', 'POST', { units: ['CON1'], year: '2026' })).status, 403);
  assert.equal((await reqApi('SKNOEXP', 'suc-khoe', 'POST', { units: ['KSB'], year: '2026', export: true })).status, 403);

  const okRep = await (await reqApi('SKREAD', 'suc-khoe', 'POST', { units: ['KSB'], year: '2026' })).json();
  assert.equal(okRep.ok, true);
  assert.equal(okRep.data.total, 4);
  assert.equal(okRep.data.examined, 2);

  const deptRep = await (await reqApi('SKDEPT', 'suc-khoe', 'POST', { units: ['KSB'], year: '2026' })).json();
  assert.equal(deptRep.data.total, 1);
  assert.equal(deptRep.data.rows[0].code, 'KSB0001');

  const expRep = await (await reqApi('SKREAD', 'suc-khoe', 'POST', { units: ['KSB'], year: '2026', export: true })).json();
  assert.equal(expRep.sheets.length, 3);

  // 2. HR Excel export API returns 3 health fields only for authorized users
  const hrAllowed = await (await reqApi('SKREAD', 'nhan-su-excel', 'POST', { employees: [{ unit: 'KSB', code: 'KSB0001' }], versions: { KSB: 1 }, asof: '2026-12-10' })).json();
  assert.equal(cell(hrAllowed.sheets[0], 0, 'Loại sức khỏe'), 'Loại II');
  assert.equal(cell(hrAllowed.sheets[0], 0, 'Ngày khám sức khỏe'), '15/10/2026');
  assert.equal(cell(hrAllowed.sheets[0], 0, 'Bệnh viện/cơ sở khám sức khỏe'), 'Bệnh viện Đa khoa Bình Dương');

  const hrDenied = await (await reqApi('NOSK', 'nhan-su-excel', 'POST', { employees: [{ unit: 'KSB', code: 'KSB0001' }], versions: { KSB: 1 }, asof: '2026-12-10' })).json();
  assert.ok(!hrDenied.sheets[0].cols.some(c => /sức khỏe/i.test(c.t)));

  // 3. Unit KV read strips SK for NOSK and scopes SK by department for SKDEPT
  const noskUnit = JSON.parse((await (await reqApi('NOSK', 'kv?k=unit:KSB', 'GET')).json()).v);
  assert.equal(noskUnit.data.SK, undefined);

  const deptUnit = JSON.parse((await (await reqApi('SKDEPT', 'kv?k=unit:KSB', 'GET')).json()).v);
  assert.ok(deptUnit.data.SK.every(r => r['Mã NV'] === 'KSB0001'));

  // 4. Unit KV write rejects unauthorized SK mutation, accepts authorized SK write and strips clinical keys
  const badMut = structuredClone(unitA);
  badMut.data.SK.push({ 'Mã kết quả': 'KSB0004|2026-11-11', 'Mã NV': 'KSB0004', 'Loại sức khỏe': 'I', 'Ngày khám': '2026-11-11', 'Nơi khám': 'BV Test' });
  assert.equal((await reqApi('NOSK', 'kv', 'POST', { k: 'unit:KSB', base: 1, v: JSON.stringify(badMut), z: 0 })).status, 403);

  const goodMut = structuredClone(unitA);
  goodMut.data.SK.push({ 'Mã kết quả': 'KSB0004|2026-11-11', 'Mã NV': 'KSB0004', 'Loại sức khỏe': '1', 'Ngày khám': '2026-11-11', 'Nơi khám': 'BV Bình Dương', 'Bệnh án': 'STRIP_ME' });
  const saveRes = await reqApi('SKEDIT', 'kv', 'POST', { k: 'unit:KSB', base: 1, v: JSON.stringify(goodMut), z: 0 });
  assert.equal(saveRes.status, 200);
  const savedUnit = JSON.parse((await (await reqApi('SKEDIT', 'kv?k=unit:KSB', 'GET')).json()).v);
  const added = savedUnit.data.SK.find(r => r['Mã kết quả'] === 'KSB0004|2026-11-11');
  assert.equal(added['Loại sức khỏe'], 'I');
  assert.equal(added['Bệnh án'], undefined);
  assert.equal(added['Người cập nhật'], 'Test SKEDIT');
  assert.ok(added['Ngày cập nhật']);

  // 5. Import history isolation (ndhist)
  const noskHist = JSON.parse((await (await reqApi('NOSKALL', 'kv?k=ndhist', 'GET')).json()).v);
  assert.equal(noskHist.length, 1);
  assert.equal(noskHist[0].id, 'h2');

  // 6. Health engine injected into /quan-tri HTML runs cleanly even under Wrangler keepNames:true (no __name ReferenceError)
  const pageRes = await mf.dispatchFetch('http://local.test/quan-tri');
  const pageHtml = await pageRes.text();
  const healthScript = [...pageHtml.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).find(s => s.includes('window.KSBHealth'));
  assert.ok(healthScript, 'KSBHealth runtime script missing');
  assert.doesNotMatch(healthScript, /\b__name\(/, 'esbuild __name helper must never leak into browser script');
  const browserWin = { window: null, document: { addEventListener() {}, createElement() { return {}; } }, location: { hash: '' }, console };
  browserWin.window = browserWin;
  vm.createContext(browserWin);
  vm.runInContext(healthScript, browserWin);
  assert.equal(browserWin.KSBHealth.norm('Loại 2'), 'II');
});

test('UI verification: profile basic info format, import synonyms/undo/conflict keep, default roles and Contract Repository List View', () => {
  // 1. Default roles do not auto-grant suckhoe & sidebar icon is defined
  assert.match(html, /m\.id==='suckhoe'\?'':rule\(m\)/);
  assert.match(html, /IC\.suckhoe\s*=\s*'<path /);

  // 2. Profile renders Tình trạng sức khỏe inside Thông tin cơ bản <dl class="kv2"> with long Vietnamese date format
  assert.match(html, /ksbEducationInfo\(u, e\) \+ khProfile\(u, e\) \+ '<\/dl>/);
  const khStart = html.indexOf('  function khLongDate(');
  const khEnd = html.indexOf('  ACTS[\'health-history\']', khStart);
  const ctx = {
    KSBHealth: Health,
    khAllowed: () => true,
    vn: s => s,
    esc: s => String(s ?? '')
  };
  vm.createContext(ctx);
  vm.runInContext(html.slice(khStart, khEnd), ctx);
  const [u] = sampleUnits();
  const rendered = ctx.khProfile(u, u.data.NV[0]);
  assert.match(rendered, /<dt>Tình trạng sức khỏe<\/dt>/);
  assert.match(rendered, /Loại II/);
  assert.match(rendered, /Theo đợt khám sức khỏe tổng quát ngày 15 tháng 10 năm 2026 tại Bệnh viện Đa khoa Bình Dương\./);

  // 3. Import template, synonyms, auto-detection, undo key and conflict keep-existing handler
  assert.match(html, /'Loại sức khỏe': \['loai suc khoe'/);
  assert.match(html, /'Ngày khám': \['ngay kham'/);
  assert.match(html, /'Nơi khám': \['noi kham'/);
  assert.match(html, /if \(el\['Mã kết quả'\] != null\) return 'sk:' \+ el\['Mã kết quả'\];/);
  assert.match(html, /if \(st\.type === 'SK'\) \{[\s\S]*?!KSBHealth\.equal\(old, r\)/);
  assert.match(html, /\{t:'Mã nhân viên',w:18\},\{t:'Họ và tên',w:28\},\{t:'Loại sức khỏe',w:18\},\{t:'Ngày khám',w:16\},\{t:'Nơi khám',w:34\}/);

  // 4. Contract repository List View CSS & untouched storage/action hooks
  assert.match(html, /kho-grid'\+\(kho==='hd'\?' kho-contract-list':''\)/);
  assert.match(html, /\.kho-contract-list \.kf\{[^}]*flex-direction:row/);
  assert.match(html, /\.kho-contract-list \.kf-th img\{display:none\}/);
  assert.match(html, /\.kho-contract-list \.kf-n\{[^}]*white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere/);
  assert.match(html, /@media\(max-width:680px\)\{\.kho-contract-list \.kf/);
  // Existing storage/actions untouched
  assert.match(html, /data-kv="/);
  assert.match(html, /data-kd="/);
  assert.match(html, /data-kx="/);
  assert.match(html, /data-kr="/);
  assert.match(html, /function khoPut\(/);
  assert.match(html, /function khoView\(/);
});
