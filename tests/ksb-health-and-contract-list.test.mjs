import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { kskCan, kskExpandPb, kskMigrateLegacySK, kskLatest, kskUnitView, kskUnitGuard } from '../src/ksb-ksk.js';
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
          { 'Mã NV': 'KSB0003', 'Họ và tên': 'Lê Văn Cường', 'Giới tính': '', 'Phòng ban': 'Phòng HCNS', 'Chức danh công việc': 'Chuyên viên' }
        ]
      },
      ksk: {
        v: 1,
        cfg: { ky: 12, nhac: 30, pb6: [], cd6: [], nv6: {} },
        dot: [
          { id: 'd1', ten: 'Khám sức khỏe 2026', ngay: '2026-10-15', gio: '07:30', noi: 'Bệnh viện Đa khoa Bình Dương', ghi: 'Nhịn ăn sáng', ds: ['KSB0001', 'KSB0002', 'KSB0003'], app: 1 }
        ],
        kq: {
          KSB0001: [
            { id: 'k1', ngay: '2025-10-10', dot: '', noi: 'BV Đa khoa Tỉnh', loai: 'I', du: 'du', td: 0, xl: '', ghi: '' },
            { id: 'k2', ngay: '2026-10-15', dot: 'd1', noi: 'Bệnh viện Đa khoa Bình Dương', loai: 'II', du: 'du', td: 0, xl: '', ghi: '' }
          ],
          KSB0002: [
            { id: 'k3', ngay: '2025-09-01', dot: '', noi: 'BV Đa khoa Tỉnh', loai: 'III', du: 'du', td: 0, xl: '', ghi: '' }
          ],
          KSB0003: [
            { id: 'k4', ngay: '2026-06-20', dot: '', noi: 'BV Hoàn Mỹ', loai: 'V', du: 'khong', td: 1, xl: '', ghi: '' }
          ]
        },
        log: []
      }
    },
    {
      id: 'CON1',
      name: 'Công ty Con DEV',
      data: {
        PB: [{ 'Mã phòng ban': 'P1', 'Tên phòng ban': 'Phòng Kinh Doanh', 'Thuộc phòng ban': '' }],
        NV: [{ 'Mã NV': 'KSB0101', 'Họ và tên': 'Phạm Minh Đức', 'Giới tính': 'Nam', 'Phòng ban': 'Phòng Kinh Doanh', 'Chức danh công việc': 'Nhân viên' }],
        // Legacy SK row to verify seamless migration into unified u.ksk
        SK: [{ 'Mã kết quả': 'KSB0101|2026-08-05', 'Mã NV': 'KSB0101', 'Loại sức khỏe': 'Loại 4', 'Ngày khám': '2026-08-05', 'Nơi khám': 'BV Columbia' }]
      }
    }
  ];
}

test('unified ksk helpers: legacy SK migration, latest lookup, descendant dept expansion and permission fallback', () => {
  const [u1, u2] = sampleUnits();
  // Latest from u.ksk.kq
  const latest1 = kskLatest(u1, 'KSB0001');
  assert.equal(latest1.ngay, '2026-10-15');
  assert.equal(latest1.loai, 'II');
  assert.equal(latest1.noi, 'Bệnh viện Đa khoa Bình Dương');

  // Legacy SK migration into u.ksk.kq (idempotent, no duplicates)
  kskMigrateLegacySK(u2);
  const migratedCount = (u2.ksk && u2.ksk.kq && u2.ksk.kq.KSB0101 || []).length;
  assert.equal(migratedCount, 1);
  kskMigrateLegacySK(u2);
  assert.equal(u2.ksk.kq.KSB0101.length, 1);
  const latest2 = kskLatest(u2, 'KSB0101');
  assert.equal(latest2.ngay, '2026-08-05');
  assert.equal(latest2.loai, 'IV');
  assert.equal(latest2.noi, 'BV Columbia');

  // Descendant department expansion
  const expanded = kskExpandPb(u1, ['Khối Sản Xuất']);
  assert.deepEqual(expanded.sort(), ['Khối Sản Xuất', 'Tổ Cơ Khí']);

  // Permission fallback: q.ksk primary, q.suckhoe fallback
  assert.equal(kskCan({ sys: 1 }, true), true);
  assert.equal(kskCan({ q: { ksk: 's' }, pb: [] }, true), true);
  assert.equal(kskCan({ q: { ksk: 'x' }, pb: [] }, false), true);
  assert.equal(kskCan({ q: { ksk: 'x' }, pb: [] }, true), false);
  assert.equal(kskCan({ q: { suckhoe: 's' }, pb: [] }, true), true);
  assert.equal(kskCan({ q: { ksk: '', suckhoe: 's' }, pb: [] }, false), false);
  assert.equal(kskCan({ q: { ksk: 's' }, pb: ['Khối Sản Xuất'] }, true), false);
});

test('HR Excel export reads the 3 health fields from unified u.ksk (with legacy SK fallback) and strips when unauthorized', () => {
  const [u1, u2] = sampleUnits();
  u1.data.NV[0]['Sức khỏe chi tiết'] = 'PRIVATE_CLINICAL_NOTE';
  const sel = [
    { unit: 'KSB', code: 'KSB0001' },
    { unit: 'KSB', code: 'KSB0002' },
    { unit: 'CON1', code: 'KSB0101' }
  ];

  const allowed = personnelWorkbook([u1, u2], sel, { asof: '2026-12-10', mask: false, scope: { sys: 1, pb: [], unitOk: () => true } });
  assert.equal(cell(allowed[0], 0, 'Loại sức khỏe'), 'Loại II');
  assert.equal(cell(allowed[0], 0, 'Ngày khám sức khỏe'), '15/10/2026');
  assert.equal(cell(allowed[0], 0, 'Bệnh viện/cơ sở khám sức khỏe'), 'Bệnh viện Đa khoa Bình Dương');
  assert.equal(cell(allowed[0], 1, 'Loại sức khỏe'), 'Loại III');
  assert.equal(cell(allowed[0], 1, 'Ngày khám sức khỏe'), '01/09/2025');
  assert.equal(cell(allowed[0], 2, 'Loại sức khỏe'), 'Loại IV');
  assert.equal(cell(allowed[0], 2, 'Ngày khám sức khỏe'), '05/08/2026');
  assert.equal(cell(allowed[0], 2, 'Bệnh viện/cơ sở khám sức khỏe'), 'BV Columbia');
  assert.doesNotMatch(JSON.stringify(allowed), /PRIVATE_CLINICAL_NOTE/);

  const denied = personnelWorkbook([u1, u2], sel, { asof: '2026-12-10', mask: false, scope: { q: { nv: 'x', xuat: 'x' }, pb: [], unitOk: () => true } });
  assert.ok(!denied[0].cols.some(c => /sức khỏe/i.test(c.t)));
  assert.doesNotMatch(JSON.stringify(denied), /Bệnh viện Đa khoa Bình Dương|PRIVATE_CLINICAL_NOTE/);
});

test('Worker/D1 enforces ksk unit view/guard, sub-department scope, ksk file permissions and HR Excel export', async t => {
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
    d1Databases: { DB: 'ksb-ksk-dev-test' }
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
        { id: 'ksk_read', q: { nv: 'x', ksk: 'x', xuat: 'x' } },
        { id: 'ksk_edit', q: { nv: 's', ksk: 's', xuat: 'x' } },
        { id: 'no_ksk', q: { nv: 's', xuat: 'x', taisan: 's' } }
      ],
      users: [
        { nv: 'KSKREAD', role: 'ksk_read', dv: ['KSB'], pb: [] },
        { nv: 'KSKDEPT', role: 'ksk_read', dv: ['KSB'], pb: ['Khối Sản Xuất'] },
        { nv: 'KSKEDIT', role: 'ksk_edit', dv: ['KSB'], pb: [] },
        { nv: 'NOKSK', role: 'no_ksk', dv: ['KSB'], pb: [] }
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
  await put('kho:f_ksk1', { r: { id: 'f_ksk1', u: 'KSB', nv: 'KSB0001', kho: 'ksk', ref: 'k2', name: 'giay-kham.pdf', size: 100 }, b: 'JVBERi0xLjQK' });
  for (const ma of ['KSKREAD', 'KSKDEPT', 'KSKEDIT', 'NOKSK']) {
    await db.prepare('INSERT INTO nv(ma,ten,active,created,qt,mk)VALUES(?,?,1,?,?,?)').bind(ma, 'Test ' + ma, now, JSON.stringify({ r: 'test' }), 'x').run();
    await db.prepare("INSERT INTO phien(tok,vai,ma,created,last)VALUES(?,'qt',?,?,?)").bind(createHash('sha256').update('tok-' + ma).digest('hex'), ma, now, now).run();
  }

  const reqApi = (ma, path, method = 'POST', body = null) => mf.dispatchFetch('http://local.test/api/qt/' + path, {
    method,
    headers: { cookie: 'qtt_qt=tok-' + ma, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  // 1. HR Excel export API returns 3 health fields only for authorized users
  const hrAllowed = await (await reqApi('KSKREAD', 'nhan-su-excel', 'POST', { employees: [{ unit: 'KSB', code: 'KSB0001' }], versions: { KSB: 1 }, asof: '2026-12-10' })).json();
  assert.equal(cell(hrAllowed.sheets[0], 0, 'Loại sức khỏe'), 'Loại II');
  assert.equal(cell(hrAllowed.sheets[0], 0, 'Ngày khám sức khỏe'), '15/10/2026');
  assert.equal(cell(hrAllowed.sheets[0], 0, 'Bệnh viện/cơ sở khám sức khỏe'), 'Bệnh viện Đa khoa Bình Dương');

  const hrDenied = await (await reqApi('NOKSK', 'nhan-su-excel', 'POST', { employees: [{ unit: 'KSB', code: 'KSB0001' }], versions: { KSB: 1 }, asof: '2026-12-10' })).json();
  assert.ok(!hrDenied.sheets[0].cols.some(c => /sức khỏe/i.test(c.t)));

  // 2. Unit KV read strips ksk for NOKSK and scopes ksk.kq + ksk.dot[].ds to parent+child depts for KSKDEPT
  const noskUnit = JSON.parse((await (await reqApi('NOKSK', 'kv?k=unit:KSB', 'GET')).json()).v);
  assert.equal(noskUnit.ksk, undefined);

  const deptUnit = JSON.parse((await (await reqApi('KSKDEPT', 'kv?k=unit:KSB', 'GET')).json()).v);
  assert.deepEqual(Object.keys(deptUnit.ksk.kq).sort(), ['KSB0001', 'KSB0002']);
  assert.deepEqual(deptUnit.ksk.dot[0].ds.sort(), ['KSB0001', 'KSB0002']);

  // 3. Unit KV write rejects unauthorized ksk mutation, accepts authorized ksk write
  const badMut = structuredClone(unitA);
  badMut.ksk.kq.KSB0003[0].loai = 'I';
  assert.equal((await reqApi('NOKSK', 'kv', 'POST', { k: 'unit:KSB', base: 1, v: JSON.stringify(badMut), z: 0 })).status, 403);

  const goodMut = structuredClone(unitA);
  goodMut.ksk.kq.KSB0003[0].loai = 'IV';
  assert.equal((await reqApi('KSKEDIT', 'kv', 'POST', { k: 'unit:KSB', base: 1, v: JSON.stringify(goodMut), z: 0 })).status, 200);

  // 4. kho:'ksk' files are readable/writable ONLY by ksk-permitted users (even if user has taisan:'s')
  assert.equal((await reqApi('NOKSK', 'kv?k=kho:f_ksk1', 'GET')).status, 403);
  assert.equal((await reqApi('KSKREAD', 'kv?k=kho:f_ksk1', 'GET')).status, 200);
  assert.equal((await reqApi('NOKSK', 'kv', 'POST', { k: 'kho:f_ksk1', base: 1, v: JSON.stringify({ r: { id: 'f_ksk1', u: 'KSB', nv: 'KSB0001', kho: 'taisan', name: 'overwrite.pdf' }, b: 'AA==' }), z: 0 })).status, 403);
  assert.equal((await reqApi('KSKREAD', 'kv-xoa', 'POST', { k: 'kho:f_ksk1' })).status, 403);
  assert.equal((await reqApi('KSKEDIT', 'kv-xoa', 'POST', { k: 'kho:f_ksk1' })).status, 200);
});

test('UI verification: unified ksk module, profile basic info format, default roles and Contract Repository List View', () => {
  // 1. Default roles do not auto-grant ksk, old suckhoe page/menu is removed, and ksk icon is defined
  assert.match(html, /m\.id === 'ksk' \? '' : rule\(m\)/);
  assert.match(html, /IC\.ksk = '<path /);
  assert.doesNotMatch(html, /PAGES\.suckhoe/);
  assert.doesNotMatch(html, /KSBHealth/);

  // 2. Profile renders Tình trạng sức khỏe inside Thông tin cơ bản <dl class="kv2"> from unified u.ksk + upstream kskCard
  assert.match(html, /ksbEducationInfo\(u, e\) \+ khProfile\(u, e\) \+ '<\/dl>/);
  assert.match(html, /kskCard\(u, id\)/);
  const kskStart = html.indexOf('  var KSK_LOAI = ');
  const kskEnd = html.indexOf('  function kskNextDot(', kskStart);
  const ctx = {
    pqLvl: () => 's',
    refDate: () => '2026-12-11',
    nowVn: () => '2026-12-11 09:00',
    cmp: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
    p2: n => String(n).padStart(2, '0'),
    vn: s => s,
    esc: s => String(s ?? ''),
    kskDuTxt: k => (k && k.du === 'du' ? 'Đủ sức khỏe làm việc' : '')
  };
  vm.createContext(ctx);
  vm.runInContext(html.slice(kskStart, kskEnd), ctx);
  const [u1, u2] = sampleUnits();
  const rendered = ctx.khProfile(u1, u1.data.NV[0]);
  assert.match(rendered, /<dt>Tình trạng sức khỏe<\/dt>/);
  assert.match(rendered, /Loại II/);
  assert.match(rendered, /Theo đợt khám sức khỏe tổng quát ngày 15 tháng 10 năm 2026 tại Bệnh viện Đa khoa Bình Dương\./);
  assert.match(rendered, /data-act="ksk-ls"/);
  assert.match(rendered, /data-act="ksk-kq"/);

  // Legacy SK row on u2 is auto-migrated and rendered by khProfile
  const renderedLegacy = ctx.khProfile(u2, u2.data.NV[0]);
  assert.match(renderedLegacy, /Loại IV/);
  assert.match(renderedLegacy, /ngày 5 tháng 8 năm 2026 tại BV Columbia\./);

  // 3. Contract repository List View CSS & untouched storage/action hooks
  assert.match(html, /kho-grid'\+\(kho==='hd'\?' kho-contract-list':''\)/);
  assert.match(html, /\.kho-contract-list \.kf\{[^}]*flex-direction:row/);
  assert.match(html, /\.kho-contract-list \.kf-th img\{display:none\}/);
  assert.match(html, /\.kho-contract-list \.kf-n\{[^}]*white-space:normal;overflow:visible;text-overflow:clip;overflow-wrap:anywhere/);
  assert.match(html, /@media\(max-width:680px\)\{\.kho-contract-list \.kf/);
  assert.match(html, /data-kv="/);
  assert.match(html, /data-kd="/);
  assert.match(html, /data-kx="/);
  assert.match(html, /data-kr="/);
  assert.match(html, /function khoPut\(/);
  assert.match(html, /function khoView\(/);
});
