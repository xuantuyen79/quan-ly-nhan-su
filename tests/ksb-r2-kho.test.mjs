import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const req = createRequire(import.meta.url);
const runtime = createRequire(req.resolve('wrangler/package.json', { paths: [process.env.KSB_TEST_RUNTIME || process.cwd()] }));
const { Miniflare, convertV4MiniflareOptions } = runtime('miniflare');
const { build } = runtime('esbuild');

const bundle = await build({
  entryPoints: [resolve(root, 'src/worker.js')],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'browser',
  loader: { '.html': 'text', '.txt': 'text' },
});

test('R2 kho storage: direct write/read/RBAC/delete + employee kho-file + verified D1->R2 migration', async (t) => {
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: '2025-09-01',
    d1Databases: { DB: 'r2-kho-test-db' },
    r2Buckets: { KHO_R2: 'r2-kho-test-bucket' },
  }));
  t.after(() => mf.dispose());

  // Bootstrap schema
  await mf.dispatchFetch('https://dev.test/api/qt/toi');
  const db = await mf.getD1Database('DB');
  const r2 = await mf.getR2Bucket('KHO_R2');
  const now = Date.now();

  // Seed admin (sys) + scoped HR reader + employee session
  const tokSys = 'tok-sys-r2';
  const tokHr = 'tok-hr-r2';
  const tokNv = 'tok-nv-r2';
  const sha = (s) => createHash('sha256').update(s).digest('hex');

  await db.batch([
    db.prepare('INSERT INTO nv(ma,ten,active,created,qt,mk) VALUES (?,?,1,?,?,?)').bind('SYS01', 'Admin', now, JSON.stringify({ sys: 1 }), 'unused'),
    db.prepare('INSERT INTO nv(ma,ten,active,created,qt,mk) VALUES (?,?,1,?,?,?)').bind('HR01', 'HR Scope', now, JSON.stringify({ r: 'hr_r' }), 'unused'),
    db.prepare('INSERT INTO nv(ma,ten,active,created,qt,mk) VALUES (?,?,1,?,?,?)').bind('NV01', 'Emp One', now, null, 'unused'),
    db.prepare("INSERT INTO phien(tok,vai,ma,created,last) VALUES (?,'qt','SYS01',?,?)").bind(sha(tokSys), now, now),
    db.prepare("INSERT INTO phien(tok,vai,ma,created,last) VALUES (?,'qt','HR01',?,?)").bind(sha(tokHr), now, now),
    db.prepare("INSERT INTO phien(tok,vai,ma,created,last) VALUES (?,'nv','NV01',?,?)").bind(sha(tokNv), now, now),
  ]);

  // Seed settings & 2 units (U1 allowed for HR01, U2 forbidden)
  const putKv = async (k, val, meta = null) => {
    const res = await mf.dispatchFetch('https://dev.test/api/qt/kv', {
      method: 'POST',
      headers: { cookie: `qtt_qt=${tokSys}`, 'content-type': 'application/json' },
      body: JSON.stringify({ k, v: JSON.stringify(val), z: 0, meta, force: 1 }),
    });
    assert.equal(res.status, 200);
    return await res.json();
  };

  await putKv('settings', { pq: { roles: [{ id: 'hr_r', q: { nv: 'x', hd: 'x', hoso: 'x' } }], users: [{ nv: 'HR01', role: 'hr_r', dv: ['U1'], pb: [] }] } });
  await putKv('unit:U1', { id: 'U1', data: { NV: [{ 'Mã NV': 'NV01', 'Phòng ban': 'P1' }] } });
  await putKv('unit:U2', { id: 'U2', data: { NV: [{ 'Mã NV': 'NV02', 'Phòng ban': 'P2' }] } });

  // 1. Direct POST /api/qt/kv for kho:* writes to R2 (0 rows in qt_part, n=0, owner_r populated!)
  const pdfB64 = Buffer.from('%PDF-1.4\nhello-r2-contract\n%%EOF').toString('base64');
  const kho1 = { r: { id: 'f1', u: 'U1', nv: 'NV01', kho: 'hd', ref: '01/HD', name: 'NV01_HD.pdf' }, b: pdfB64 };
  const kho2 = { r: { id: 'f2', u: 'U2', nv: 'NV02', kho: 'hd', ref: '02/HD', name: 'NV02_HD.pdf' }, b: pdfB64 };
  await putKv('kho:f1', kho1, kho1.r);
  await putKv('kho:f2', kho2, kho2.r);

  const partCount = (await db.prepare("SELECT COUNT(*) AS n FROM qt_part WHERE k IN ('kho:f1','kho:f2')").first()).n;
  assert.equal(partCount, 0, 'New kho:* must store 0 chunks in D1 qt_part when R2 is enabled');
  const kvRow1 = await db.prepare("SELECT n, owner_r FROM qt_kv WHERE k = 'kho:f1'").first();
  assert.equal(kvRow1.n, 0);
  assert.ok(kvRow1.owner_r && JSON.parse(kvRow1.owner_r).u === 'U1');
  assert.ok(await r2.get('kv/kho:f1'), 'R2 object kv/kho:f1 must exist');

  // 2. GET /api/qt/kv reads back intact from R2; RBAC enforces U1 allowed & U2 denied for HR01!
  const dlHr = await (await mf.dispatchFetch('https://dev.test/api/qt/du-lieu', { headers: { cookie: `qtt_qt=${tokHr}` } })).json();
  const hrKhoKeys = dlHr.list.filter(x => x.k.startsWith('kho:')).map(x => x.k);
  assert.deepEqual(hrKhoKeys, ['kho:f1'], 'HR01 must see U1 kho:f1 and NOT U2 kho:f2');

  const getOk = await mf.dispatchFetch('https://dev.test/api/qt/kv?k=kho:f1', { headers: { cookie: `qtt_qt=${tokHr}` } });
  assert.equal(getOk.status, 200);
  assert.equal(JSON.parse((await getOk.json()).v).b, pdfB64);

  const getDeny = await mf.dispatchFetch('https://dev.test/api/qt/kv?k=kho:f2', { headers: { cookie: `qtt_qt=${tokHr}` } });
  assert.equal(getDeny.status, 403);

  // 3. Employee App kho-file: write -> R2 (empty data in D1) -> download via /api/kho-file works!
  const kfPut = await mf.dispatchFetch('https://dev.test/api/sync/kho-file', {
    method: 'POST',
    headers: { cookie: `qtt_qt=${tokSys}`, authorization: 'Bearer phien', 'content-type': 'application/json' },
    body: JSON.stringify({ id: 'empf1', ma: 'NV01', kho: 'hd', ref: '01/HD', ten: 'HD_NV01.pdf', loai: 'application/pdf', data: pdfB64 }),
  });
  assert.equal(kfPut.status, 200);
  const kfDb = await db.prepare("SELECT data FROM kho_file WHERE id = 'empf1'").first();
  assert.equal(kfDb.data, '', 'New kho_file must store empty data in D1 when R2 is enabled');

  const dlEmp = await mf.dispatchFetch('https://dev.test/api/kho-file?id=empf1', { headers: { cookie: `qtt_nv=${tokNv}` } });
  assert.equal(dlEmp.status, 200);
  assert.equal(Buffer.from(await dlEmp.arrayBuffer()).toString('base64'), pdfB64);

  // 4. Legacy D1 rows -> migrate via POST /api/qt/r2-migrate -> verified SHA-256 -> D1 freed -> reads still work!
  const legPayload = JSON.stringify({ r: { id: 'leg1', u: 'U1', nv: 'NV01', kho: 'hd', name: 'Legacy.pdf' }, b: pdfB64 });
  await db.batch([
    db.prepare("INSERT INTO qt_kv(k,ver,at,nguoi,n,z,meta,size) VALUES ('kho:leg1',1,?,'Admin',1,0,?,?)").bind(now, JSON.stringify({ id: 'leg1', u: 'U1' }), legPayload.length),
    db.prepare("INSERT INTO qt_part(k,i,v) VALUES ('kho:leg1',0,?)").bind(legPayload),
    db.prepare("INSERT INTO kho_file(id,ma,kho,ref,ten,loai,size,at,data) VALUES ('legkf1','NV01','hd','01','Leg.pdf','application/pdf',30,?,?)").bind(now, pdfB64),
  ]);

  const migStatus1 = await (await mf.dispatchFetch('https://dev.test/api/qt/r2-migrate', {
    method: 'POST', headers: { cookie: `qtt_qt=${tokSys}`, 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'status' }),
  })).json();
  assert.equal(migStatus1.kv_in_d1, 1);
  assert.equal(migStatus1.kho_file_in_d1, 1);

  const migKv = await (await mf.dispatchFetch('https://dev.test/api/qt/r2-migrate', {
    method: 'POST', headers: { cookie: `qtt_qt=${tokSys}`, 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'kv', limit: 10 }),
  })).json();
  assert.equal(migKv.ok, true);
  assert.equal(migKv.migrated, 1);
  assert.equal(migKv.remaining, 0);

  const migKf = await (await mf.dispatchFetch('https://dev.test/api/qt/r2-migrate', {
    method: 'POST', headers: { cookie: `qtt_qt=${tokSys}`, 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'kho_file', limit: 10 }),
  })).json();
  assert.equal(migKf.ok, true);
  assert.equal(migKf.migrated, 1);
  assert.equal(migKf.remaining, 0);

  // Verify legacy D1 bytes freed AND both migrated files still download cleanly!
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM qt_part WHERE k = 'kho:leg1'").first()).n, 0);
  assert.equal((await db.prepare("SELECT data FROM kho_file WHERE id = 'legkf1'").first()).data, '');
  const legRead = await (await mf.dispatchFetch('https://dev.test/api/qt/kv?k=kho:leg1', { headers: { cookie: `qtt_qt=${tokHr}` } })).json();
  assert.equal(JSON.parse(legRead.v).b, pdfB64);
  const legEmpDl = await mf.dispatchFetch('https://dev.test/api/kho-file?id=legkf1', { headers: { cookie: `qtt_nv=${tokNv}` } });
  assert.equal(legEmpDl.status, 200);
  assert.equal(Buffer.from(await legEmpDl.arrayBuffer()).toString('base64'), pdfB64);

  // 5. Delete removes from both R2 and D1
  const delRes = await mf.dispatchFetch('https://dev.test/api/qt/kv-xoa', {
    method: 'POST', headers: { cookie: `qtt_qt=${tokSys}`, 'content-type': 'application/json' },
    body: JSON.stringify({ k: 'kho:f1' }),
  });
  assert.equal(delRes.status, 200);
  assert.equal(await r2.get('kv/kho:f1'), null);

  // 6. R2 Avatar storage: admin anh-ho-so + employee anh-dai-dien + /api/anh for both cookies + r2-migrate anh & anh-put
  const jpgBytes = Buffer.from([255, 216, 255, 224, 0, 16, 74, 70, 73, 70, 0, 1]);
  const jpgB64 = jpgBytes.toString('base64');
  const jpgDataUrl = 'data:image/jpeg;base64,' + jpgB64;

  // Admin saves avatar via /api/qt/anh-ho-so -> stored in R2 (avatar/NV01), D1 has tiny 'r2' sentinel
  const avSave = await (await mf.dispatchFetch('https://dev.test/api/qt/anh-ho-so', {
    method: 'POST',
    headers: { cookie: `qtt_qt=${tokSys}`, 'content-type': 'application/json' },
    body: JSON.stringify({ unit: 'U1', ma: 'NV01', base: 0, data: jpgDataUrl, xoa: 0 }),
  })).json();
  assert.equal(avSave.ok, true);
  assert.match(avSave.url, /^\/api\/anh\?ma=NV01&t=\d+$/);
  const anhRow = await db.prepare("SELECT data, at FROM anh WHERE ma = 'NV01'").first();
  assert.equal(anhRow.data, 'r2', 'D1 anh.data must hold r2 sentinel when R2 is enabled');
  assert.ok(await r2.get('avatar/NV01'), 'R2 object avatar/NV01 must exist');

  // Lightweight meta=1 & list=1 return URL without base64 bloat
  const avMeta = await (await mf.dispatchFetch('https://dev.test/api/qt/anh-ho-so?meta=1&unit=U1&ma=NV01', {
    headers: { cookie: `qtt_qt=${tokHr}` },
  })).json();
  assert.equal(avMeta.ok, true);
  assert.equal(avMeta.url, avSave.url);
  assert.equal(avMeta.data, undefined);

  const avList = await (await mf.dispatchFetch('https://dev.test/api/qt/anh-ho-so?list=1&unit=U1', {
    headers: { cookie: `qtt_qt=${tokHr}` },
  })).json();
  assert.equal(avList.ok, true);
  assert.equal(avList.list.length, 1);
  assert.equal(avList.list[0].url, avSave.url);

  // Legacy full GET still returns base64 data from R2
  const avFull = await (await mf.dispatchFetch('https://dev.test/api/qt/anh-ho-so?unit=U1&ma=NV01', {
    headers: { cookie: `qtt_qt=${tokHr}` },
  })).json();
  assert.equal(avFull.data, jpgDataUrl);

  // GET /api/anh serves binary JPEG from R2 to BOTH admin cookie (qtt_qt) AND employee cookie (qtt_nv), rejects unauth
  assert.equal((await mf.dispatchFetch('https://dev.test' + avSave.url)).status, 401);
  for (const ck of [`qtt_qt=${tokHr}`, `qtt_nv=${tokNv}`]) {
    const imgRes = await mf.dispatchFetch('https://dev.test' + avSave.url, { headers: { cookie: ck } });
    assert.equal(imgRes.status, 200);
    assert.equal(imgRes.headers.get('content-type'), 'image/jpeg');
    assert.match(imgRes.headers.get('cache-control'), /immutable/);
    assert.deepEqual(Buffer.from(await imgRes.arrayBuffer()), jpgBytes);
  }

  // Delete via employee app removes R2 object and preserves tombstone in D1
  const avDel = await (await mf.dispatchFetch('https://dev.test/api/anh-dai-dien', {
    method: 'POST',
    headers: { cookie: `qtt_nv=${tokNv}`, 'content-type': 'application/json' },
    body: JSON.stringify({ xoa: 1 }),
  })).json();
  assert.equal(avDel.ok, true);
  assert.equal(await r2.get('avatar/NV01'), null);
  assert.equal((await db.prepare("SELECT data FROM anh WHERE ma = 'NV01'").first()).data, '');
  assert.equal((await mf.dispatchFetch('https://dev.test/api/anh?ma=NV01', { headers: { cookie: `qtt_qt=${tokHr}` } })).status, 404);

  // Legacy D1 anh row -> migrate via kind: 'anh' AND unit-only avatar via kind: 'anh-put'
  await db.prepare("UPDATE anh SET data = ?, at = ? WHERE ma = 'NV01'").bind(jpgB64, now + 5000).run();
  const migAnh = await (await mf.dispatchFetch('https://dev.test/api/qt/r2-migrate', {
    method: 'POST', headers: { cookie: `qtt_qt=${tokSys}`, 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'anh', limit: 10 }),
  })).json();
  assert.equal(migAnh.ok, true);
  assert.equal(migAnh.migrated, 1);
  assert.equal(migAnh.remaining, 0);
  assert.equal((await db.prepare("SELECT data FROM anh WHERE ma = 'NV01'").first()).data, 'r2');

  const migPut = await (await mf.dispatchFetch('https://dev.test/api/qt/r2-migrate', {
    method: 'POST', headers: { cookie: `qtt_qt=${tokSys}`, 'content-type': 'application/json' },
    body: JSON.stringify({ kind: 'anh-put', ma: 'NV02', data: jpgDataUrl }),
  })).json();
  assert.equal(migPut.ok, true);
  assert.match(migPut.url, /^\/api\/anh\?ma=NV02&t=\d+$/);
  assert.equal(migPut.sha256, sha(jpgBytes));
  const nv2Img = await mf.dispatchFetch('https://dev.test' + migPut.url, { headers: { cookie: `qtt_qt=${tokSys}` } });
  assert.equal(nv2Img.status, 200);
  assert.deepEqual(Buffer.from(await nv2Img.arrayBuffer()), jpgBytes);
});
