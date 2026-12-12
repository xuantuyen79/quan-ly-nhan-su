import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { personnelWorkbook } from '../src/ksb-hr-export.js';

const req = createRequire(import.meta.url);
const runtime = createRequire(req.resolve('wrangler/package.json', { paths: [process.env.KSB_TEST_RUNTIME || process.cwd()] }));
const { build } = runtime('esbuild');
const { Miniflare, convertV4MiniflareOptions } = runtime('miniflare');

const adminHtml = fs.readFileSync(new URL('../src/phan-mem.html', import.meta.url), 'utf8');
const appHtml = fs.readFileSync(new URL('../src/app.html', import.meta.url), 'utf8');

test('v1.0.11 Item 3: contractsOf & HR export fall back to Ngày ký when Ngày hiệu lực is blank, and scan title detection works', () => {
  // 1. HR export currentContract fallback to Ngày ký
  const u = {
    id: 'KSB',
    name: 'Công ty KSB',
    data: {
      PB: [{ 'Mã phòng ban': 'PB1', 'Tên phòng ban': 'Kỹ thuật' }],
      NV: [{ 'Mã NV': 'KSB0001', 'Họ và tên': 'Nguyễn Văn A', 'Phòng ban': 'Kỹ thuật', 'Trạng thái': 'Đang làm việc' }],
      HD: [
        { 'Số hợp đồng': 'HD-TV', 'Mã NV': 'KSB0001', 'Loại hợp đồng': 'Hợp đồng thử việc', 'Ngày ký': '2025-01-01', 'Ngày hiệu lực': '2025-01-01', 'Ngày hết hạn': '2025-03-01', 'Tình trạng': 'Hết hạn' },
        { 'Số hợp đồng': 'HD-CT', 'Mã NV': 'KSB0001', 'Loại hợp đồng': 'HĐ không xác định thời hạn', 'Ngày ký': '2025-03-02', 'Ngày hiệu lực': '', 'Tình trạng': 'Đang hiệu lực' }
      ]
    }
  };
  const wb = personnelWorkbook([u], [{ unit: 'KSB', code: 'KSB0001' }], { asof: '2026-12-10', mask: false, scope: { sys: 1, pb: [], unitOk: () => true } });
  const cIdx = wb[0].cols.findIndex(c => c.t === 'Hợp đồng hiện tại · Số hợp đồng');
  const tIdx = wb[0].cols.findIndex(c => c.t === 'Hợp đồng hiện tại · Loại hợp đồng');
  assert.equal(wb[0].rows[0][cIdx], 'HD-CT');
  assert.equal(wb[0].rows[0][tIdx], 'HĐ không xác định thời hạn');

  // 2. phan-mem.html HRR.contractsOf fallback + scan title detection + future contract note
  assert.match(adminHtml, /var key = function \(h\) \{ var a = dnum\(h\['Ngày hiệu lực'\]\); if \(a === null\) a = dnum\(h\['Ngày ký'\]\); return a === null \? 0 : a; \};/);
  assert.match(adminHtml, /var ttl = ''; for \(var ti = 0; ti < Math\.min\(F\.length, 18\); ti\+\+\)/);
  assert.match(adminHtml, /nên đến ngày đó mới thành hợp đồng hiện tại/);
});

test('v1.0.11 Item 1 & 4 & 5: BN_MAU ksk fields, leave history UI, and PN without approved leave helpers', () => {
  // 1. Version label 1.0.11+ & BN_MAU placeholders
  assert.match(adminHtml, /bản 1\.0\.(1[1-9]|[2-9]\d)/);
  assert.match(adminHtml, /\{\{ksk_l1\| \}\}/);
  assert.match(adminHtml, /\{\{ksk_nam_t\| \}\}/);
  assert.match(adminHtml, /\{\{ksk_cp\| \}\}/);
  assert.match(adminHtml, /window\.kskStats = function/);

  // 2. Mobile app.html preserves KSB branding & includes ksk schedule, dqp leave balance & Xếp ca tab
  assert.match(appHtml, /KSB|ksb/i);
  assert.match(appHtml, /HS\.ksk/);
  assert.match(appHtml, /function dqpHtml\(/);
  assert.match(appHtml, /function xcDraw\(/);
  assert.match(appHtml, /#d-qp|id="d-qp"/);

  // 3. Attendance PN without approved leave warning
  assert.match(adminHtml, /function bcPnNoDon\(/);
  assert.match(adminHtml, /function bcPnBar\(/);
  assert.match(adminHtml, /function bcPnMake\(/);
  assert.match(adminHtml, /ACTS\['bc-pnlist'\]/);
  assert.match(adminHtml, /id="ePW"/);

  // 4. Leave history in approval modal
  assert.match(adminHtml, /class="nph"/);

  // 5. svMg merges lich.log without conflict prompt
  assert.match(adminHtml, /path\[0\] === 'lich' && path\[1\] === 'log'/);

  // 6. KSK report includes gender breakdown table (ksk-bc-gt) + Nam/Nữ columns in department report (ksk-bc) & employee list (ksk-ds)
  assert.match(adminHtml, /function kskSexOf\(/);
  assert.match(adminHtml, /table\('ksk-bc-gt', sexCols, sexRows/);
  assert.match(adminHtml, /\{ t: 'Nam đã khám'/);
  assert.match(adminHtml, /\{ t: 'Nữ đã khám'/);
  assert.match(adminHtml, /\{ t: 'Giới tính', f: function \(r\) \{ return r\.e\['Giới tính'\] \|\| ''; \}/);
});

test('v1.0.11 Worker/D1: Item 2 dept clone (sub-depts + | keys), Item 4 donThem leave balance, Item 6 web+mobile shift scheduling', async t => {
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
    d1Databases: { DB: 'ksb-v111-test' }
  }));
  t.after(() => mf.dispose());

  await mf.dispatchFetch('http://local.test/api/qt/toi');
  const db = await mf.getD1Database('DB');
  const now = Date.now();

  const unitA = {
    id: 'KSB',
    name: 'Công ty KSB',
    data: {
      PB: [
        { 'Mã phòng ban': 'PB1', 'Tên phòng ban': 'Khối Sản Xuất', 'Thuộc phòng ban': '', 'Mã NV trưởng bộ phận': 'TBP1' },
        { 'Mã phòng ban': 'PB2', 'Tên phòng ban': 'Tổ Vận Hành', 'Thuộc phòng ban': 'PB1' },
        { 'Mã phòng ban': 'PB3', 'Tên phòng ban': 'Phòng Kế Toán', 'Thuộc phòng ban': '' }
      ],
      NV: [
        { 'Mã NV': 'TBP1', 'Họ và tên': 'Trưởng Bộ Phận', 'Phòng ban': 'Khối Sản Xuất', 'Chức vụ': 'Trưởng bộ phận', 'Trạng thái': 'Đang làm việc' },
        { 'Mã NV': 'NV01', 'Họ và tên': 'Công Nhân A', 'Phòng ban': 'Tổ Vận Hành', 'Trạng thái': 'Đang làm việc' },
        { 'Mã NV': 'KT01', 'Họ và tên': 'Kế Toán B', 'Phòng ban': 'Phòng Kế Toán', 'Trạng thái': 'Đang làm việc' }
      ],
      CA: [
        { 'Mã ca': 'C1', 'Tên ca': 'Ca sáng', 'Giờ vào': '06:00', 'Giờ ra': '14:00' },
        { 'Mã ca': 'C2', 'Tên ca': 'Ca chiều', 'Giờ vào': '14:00', 'Giờ ra': '22:00' }
      ]
    },
    ccx: {
      edit: {
        'NV01|2026-12-01': { kh: 'X' },
        'KT01|2026-12-01': { kh: 'X' }
      }
    },
    lich: {
      v: 1,
      cfg: { on: 1, ky: 'w', tbpApp: 1 },
      ca: [
        { id: 'C1', ten: 'Ca sáng', vao: '06:00', ra: '14:00', mau: '#1D4ED8' },
        { id: 'C2', ten: 'Ca chiều', vao: '14:00', ra: '22:00', mau: '#B45309' }
      ],
      o: {},
      d: {},
      pub: { '2026-11-30': { ky: 'tuan', at: '2026-11-28', by: 'Admin' } },
      log: []
    },
    ksk: {
      v: 1,
      cfg: { ky: 12, nhac: 30, pb6: [], cd6: [], nv6: {} },
      dot: [{ id: 'd1', ten: 'Đợt 1', ngay: '2026-12-20', ds: ['TBP1', 'NV01', 'KT01'], app: 1 }],
      kq: { NV01: [{ id: 'k1', ngay: '2026-10-01', loai: 'I' }], KT01: [{ id: 'k2', ngay: '2026-10-01', loai: 'II' }] },
      log: []
    }
  };
  const settings = {
    pq: {
      on: true,
      roles: [
        { id: 'tbp', pb: 1, q: { dash: 'x', nv: 'x', cc: 'x', np: 'x' }, a: { xc: 1 } },
        { id: 'tbp_noxc', pb: 1, q: { dash: 'x', nv: 'x' }, a: { xc: 0 } }
      ],
      users: [
        { nv: 'TBP1', role: 'tbp', dv: ['KSB'], pb: ['Khối Sản Xuất'] },
        { nv: 'TBP2', role: 'tbp_noxc', dv: ['KSB'], pb: ['Khối Sản Xuất'] }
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
  await db.prepare('INSERT OR REPLACE INTO cfg(k,v)VALUES(?,?)').bind('lich_cfg', JSON.stringify({
    ca: [
      { id: 'C1', ten: 'Ca sáng', vao: '06:00', ra: '14:00', mau: '#1D4ED8' },
      { id: 'C2', ten: 'Ca chiều', vao: '14:00', ra: '22:00', mau: '#B45309' }
    ],
    kh: [{ k: 'OFF', ten: 'Nghỉ tuần' }],
    sx: ['NV01', 'KT01']
  })).run();

  const hsTbp = { ma: 'TBP1', ten: 'Trưởng Bộ Phận', pb: 'Khối Sản Xuất', ql: 'GD01', truong: 1, uid: 'KSB', qd: 1, qp: { tong: 12, dung: 2, con: 10 }, tv: [{ ma: 'NV01', ten: 'Công Nhân A', pb: 'Tổ Vận Hành', ca: 'C1' }] };
  const hsNv1 = { ma: 'NV01', ten: 'Công Nhân A', pb: 'Tổ Vận Hành', uid: 'KSB', qp: { tong: 12, dung: 3, con: 9 }, duyet: ['TBP1'] };
  const hsKt1 = { ma: 'KT01', ten: 'Kế Toán B', pb: 'Phòng Kế Toán', ql: 'GD01', uid: 'KSB', qp: { tong: 12, dung: 1, con: 11 }, duyet: ['GD01'] };

  for (const [ma, ten, pb, hs, qt] of [
    ['TBP1', 'Trưởng Bộ Phận', 'Khối Sản Xuất', hsTbp, { r: 'tbp' }],
    ['TBP2', 'TBP NoXC', 'Khối Sản Xuất', { ma: 'TBP2', ten: 'TBP NoXC', pb: 'Khối Sản Xuất', uid: 'KSB' }, { r: 'tbp_noxc' }],
    ['NV01', 'Công Nhân A', 'Tổ Vận Hành', hsNv1, null],
    ['KT01', 'Kế Toán B', 'Phòng Kế Toán', hsKt1, null]
  ]) {
    await db.prepare('INSERT INTO nv(ma,ten,pb,active,created,qt,mk)VALUES(?,?,?,1,?,?,?)').bind(ma, ten, pb, now, qt ? JSON.stringify(qt) : null, 'x').run();
    await db.prepare('INSERT INTO ho_so(ma,du_lieu,at)VALUES(?,?,?)').bind(ma, JSON.stringify(hs), now).run();
    await db.prepare("INSERT INTO phien(tok,vai,ma,created,last)VALUES(?,'qt',?,?,?)").bind(createHash('sha256').update('qt-' + ma).digest('hex'), ma, now, now).run();
    await db.prepare("INSERT INTO phien(tok,vai,ma,created,last)VALUES(?,'nv',?,?,?)").bind(createHash('sha256').update('nv-' + ma).digest('hex'), ma, now, now).run();
  }

  // Insert one approved leave & one pending leave for NV01 to test donThem
  await db.prepare("INSERT INTO don(so,ma,loai,tu,den,so_ngay,ly_do,tao,trang_thai,nguoi_duyet)VALUES(?,?,?,?,?,?,?,?,?,?)")
    .bind('d_ok', 'NV01', 'Nghỉ phép năm', '2026-10-05', '2026-10-06', 2, 'Việc riêng', now - 864e5, 'Đã duyệt', 'TBP1').run();
  await db.prepare("INSERT INTO don(so,ma,loai,tu,den,so_ngay,ly_do,tao,trang_thai,nguoi_duyet)VALUES(?,?,?,?,?,?,?,?,?,?)")
    .bind('d_cho', 'NV01', 'Nghỉ phép năm', '2026-12-15', '2026-12-16', 2, 'Nghỉ phép', now, 'Chờ duyệt', null).run();

  const qtApi = (ma, path, method = 'GET', body = null) => mf.dispatchFetch('http://local.test/api/qt/' + path, {
    method,
    headers: { cookie: 'qtt_qt=qt-' + ma, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const nvApi = (ma, path, method = 'GET', body = null) => mf.dispatchFetch('http://local.test/api/' + path, {
    method,
    headers: { cookie: 'qtt_nv=nv-' + ma, ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  // 1. Item 2: qtDeptClone expands sub-departments and prunes 'Mã NV|ngày' keys in ccx.edit
  const deptView = JSON.parse((await (await qtApi('TBP1', 'kv?k=unit:KSB')).json()).v);
  assert.deepEqual(deptView.data.NV.map(e => e['Mã NV']).sort(), ['NV01', 'TBP1']);
  assert.ok(deptView.ccx.edit['NV01|2026-12-01']);
  assert.equal(deptView.ccx.edit['KT01|2026-12-01'], undefined, 'out-of-dept composite key must be pruned');

  // 2. Item 4: /api/trang-thai and /api/bo-phan enrich pending leaves with qp (leave balance), ls (year totals) & gan (recent history)
  const stRes = await (await nvApi('TBP1', 'trang-thai')).json();
  assert.equal(stRes.duyet.length, 1);
  assert.equal(stRes.duyet[0].so, 'd_cho');
  assert.equal(stRes.duyet[0].qp.con, 9);
  assert.equal(stRes.duyet[0].ls['Nghỉ phép năm'], 2);
  assert.equal(stRes.duyet[0].gan.length, 1);
  assert.equal(stRes.duyet[0].gan[0].tu, '2026-10-05');

  const bpRes = await (await nvApi('TBP1', 'bo-phan')).json();
  assert.equal(bpRes.xc, 1);
  assert.equal(bpRes.don_cho[0].qp.con, 9);
  assert.equal(bpRes.don_cho[0].ls['Nghỉ phép năm'], 2);
  assert.equal(bpRes.don_cho[0].gan.length, 1);

  // 3. Item 6 (Web): /api/qt/xep-ca allows TBP1 on sub-dept NV01, skips out-of-dept KT01 & locked period, blocks TBP2 without xc
  assert.equal((await qtApi('TBP2', 'xep-ca', 'POST', { k: 'unit:KSB', items: [{ id: 'NV01', iso: '2026-12-08', nw: 'C1' }] })).status, 403);
  const outDeptWeb = await (await qtApi('TBP1', 'xep-ca', 'POST', { k: 'unit:KSB', items: [{ id: 'KT01', iso: '2026-12-08', nw: 'C1' }] })).json();
  assert.equal(outDeptWeb.n, 0);
  assert.equal(outDeptWeb.bo, 1);
  const lockedWeb = await (await qtApi('TBP1', 'xep-ca', 'POST', { k: 'unit:KSB', items: [{ id: 'NV01', iso: '2026-12-01', nw: 'C1' }] })).json();
  assert.equal(lockedWeb.n, 0);
  assert.equal(lockedWeb.bo, 1);
  assert.match(lockedWeb.ly, /khóa/);

  const okWebXc = await (await qtApi('TBP1', 'xep-ca', 'POST', { k: 'unit:KSB', items: [{ id: 'NV01', iso: '2026-12-08', nw: 'C1' }] })).json();
  assert.equal(okWebXc.ok, true);
  assert.equal(okWebXc.n, 1);

  // 4. Item 6 (Mobile App): GET/POST /api/xep-ca works for TBP1 on NV01, skips KT01 & locked week, denies NV01
  const mobGet = await (await nvApi('TBP1', 'xep-ca?tu=2026-12-07')).json();
  assert.equal(mobGet.ok, true);
  assert.equal(mobGet.xc, 1);
  assert.equal(mobGet.d.NV01['2026-12-08'], 'C1');
  assert.ok(mobGet.ds.some(x => x.ma === 'NV01'));
  assert.ok(!mobGet.ds.some(x => x.ma === 'KT01'));
  assert.ok(mobGet.khoa.includes('2026-12-01'));

  const mobPost = await (await nvApi('TBP1', 'xep-ca', 'POST', { items: [{ id: 'NV01', iso: '2026-12-09', nw: 'C2' }] })).json();
  assert.equal(mobPost.ok, true);
  assert.equal(mobPost.n, 1);

  const mobOut = await (await nvApi('TBP1', 'xep-ca', 'POST', { items: [{ id: 'KT01', iso: '2026-12-09', nw: 'C2' }] })).json();
  assert.equal(mobOut.n, 0);
  assert.equal(mobOut.bo, 1);
  const mobLock = await (await nvApi('TBP1', 'xep-ca', 'POST', { items: [{ id: 'NV01', iso: '2026-12-01', nw: 'C2' }] })).json();
  assert.equal(mobLock.n, 0);
  assert.equal(mobLock.bo, 1);

  // Non-manager NV01 cannot schedule shifts on mobile app
  const nonMgr = await (await nvApi('NV01', 'xep-ca?tu=2026-12-07')).json();
  assert.equal(nonMgr.xc, 0);
});
