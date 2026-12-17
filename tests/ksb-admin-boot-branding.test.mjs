import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const runtime = createRequire(require.resolve('wrangler/package.json'));
const { build } = runtime('esbuild');
const { Miniflare, convertV4MiniflareOptions } = runtime('miniflare');

const builtHrm = await readFile(new URL('../dist-assets/_ksb_hrm.html', import.meta.url), 'utf8');
const srcHrm = await readFile(new URL('../src/phan-mem.html', import.meta.url), 'utf8');
const bundle = await build({
  entryPoints: [new URL('../src/worker.js', import.meta.url).pathname],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'browser',
  loader: { '.html': 'text', '.txt': 'text' }
});

test('built _ksb_hrm.html puts KSB metadata and /quan-tri-boot.js at top of head with zero upstream branding flash', () => {
  const top = builtHrm.slice(0, 1200);
  assert.match(top, /<meta charset="utf-8">/);
  assert.match(top, /<title>QLNS-KSB · Quản trị nhân sự<\/title>/);
  assert.match(top, /<link rel="icon" id="favIco" href="\/logo\.png">/);
  assert.match(top, /<script src="\/quan-tri-boot\.js"><\/script>/);
  assert.ok(top.indexOf('<title>') < top.indexOf('/quan-tri-boot.js'));
  assert.ok(builtHrm.indexOf('/quan-tri-boot.js') < builtHrm.indexOf('window.KSBQLTSSource='));
  assert.ok(builtHrm.indexOf('window.KSBQLTSSource=') < builtHrm.indexOf('</head>\n<body>'));

  const shellStart = srcHrm.indexOf('<body>');
  const shellEnd = srcHrm.indexOf('<script>!function(f)');
  const shellHtml = srcHrm.slice(shellStart, shellEnd);
  assert.doesNotMatch(shellHtml, /Quản trị tử tế/i);
  assert.match(shellHtml, /id="svSplash"/);
  assert.match(shellHtml, /id="brName">QLNS-KSB</);
  assert.match(shellHtml, /id="brSub">KSB System · bản 1\.0\.12</);

  const brandBlock = srcHrm.slice(srcHrm.indexOf('function brLogo()'), srcHrm.indexOf('var BK_DAYS'));
  assert.doesNotMatch(brandBlock, /Quản trị tử tế/i);

  for (const m of builtHrm.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc=/.test(m[1]) || !m[2].trim()) continue;
    new vm.Script(m[2]);
  }
});

test('sync notice moves into top-right #svSt, admin login logo keeps aspect ratio, and avatars enforce cover crop', async () => {
  const appHtml = await readFile(new URL('../src/app.html', import.meta.url), 'utf8');
  assert.match(srcHrm, /\.pq-box img\{width:auto;max-width:176px;height:48px;object-fit:contain/);
  assert.match(srcHrm, /\.op-av img\{width:100%;height:100%;object-fit:cover;object-position:center 20%;display:block\}/);
  assert.match(srcHrm, /\.sv-note\.new\{color:#0A4E9B\}/);
  assert.match(srcHrm, /vừa cập nhật ' \+ svWhen\(SV\.newer\.at\)\.slice\(0, 5\) \+ ' · Tải mới'/);
  assert.doesNotMatch(srcHrm, /bar\.className = 'sv-new'/);
  assert.match(srcHrm, /sy = H0 > W0 \? Math\.round\(\(H0 - S0\) \* 0\.2\) : 0/);
  assert.match(appHtml, /\.nvx-logo-pill\{[^}]*padding:4px 8px/);
  assert.match(appHtml, /\.nvx-logo-pill img\{[^}]*height:22px/);
  assert.match(appHtml, /function brTrimLogo\(img\)/);
  assert.match(appHtml, /\.nvx-avi img\{width:100%;height:100%;object-fit:cover;object-position:center 20%;display:block\}/);
  assert.match(appHtml, /sy = h > w \? Math\.round\(\(h - s\) \* 0\.2\) : 0/);
});

test('worker serves /quan-tri-boot.js dynamically and passes through /quan-tri static asset with ETag/304', async (t) => {
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: '2025-09-01',
    d1Databases: { DB: 'ksb-admin-boot-test' },
    assets: { directory: new URL('../dist-assets', import.meta.url).pathname, binding: 'ASSETS', routerConfig: { has_user_worker: true } }
  }));
  t.after(async () => mf.dispose());

  await mf.dispatchFetch('https://ksb.local/api/qt/toi');
  const db = await mf.getD1Database('DB');
  const pngLogo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZkAAAAASUVORK5CYII=';
  await db.batch([
    db.prepare("INSERT INTO cfg(k,v) VALUES ('br_ten',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind('CTCP Khoáng sản và Xây dựng Bình Dương'),
    db.prepare("INSERT INTO cfg(k,v) VALUES ('br_logo',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(pngLogo)
  ]);

  const bootRes = await mf.dispatchFetch('https://ksb.local/quan-tri-boot.js');
  assert.equal(bootRes.status, 200);
  assert.match(bootRes.headers.get('content-type') || '', /application\/javascript/);
  assert.equal(bootRes.headers.get('cache-control'), 'no-store');
  const bootJs = await bootRes.text();
  assert.match(bootJs, /window\.QTT_SV=\{[^}]*"api":"\/api\/qt\/"[^}]*"ksbCodes":true/);
  assert.match(bootJs, /window\.QTT_BR=\{[^}]*"logo":"\/logo\.png"/);
  const ctx = vm.createContext({ window: {} });
  vm.runInContext(bootJs, ctx);
  assert.equal(ctx.window.QTT_SV.api, '/api/qt/');
  assert.equal(ctx.window.QTT_BR.logo, '/logo.png');

  const hrmRes = await mf.dispatchFetch('https://ksb.local/quan-tri');
  assert.equal(hrmRes.status, 200);
  assert.match(hrmRes.headers.get('content-type') || '', /text\/html/);
  const html = await hrmRes.text();
  assert.match(html.slice(0, 1200), /<title>QLNS-KSB · Quản trị nhân sự<\/title>/);
  assert.match(html.slice(0, 1200), /<script src="\/quan-tri-boot\.js"><\/script>/);

  const etag = hrmRes.headers.get('etag');
  if (etag) {
    const res304 = await mf.dispatchFetch('https://ksb.local/quan-tri', { headers: { 'if-none-match': etag } });
    assert.equal(res304.status, 304);
  }
});
