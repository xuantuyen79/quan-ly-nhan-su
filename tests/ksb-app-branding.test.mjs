import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const runtime = createRequire(require.resolve('wrangler/package.json'));
const { build } = runtime('esbuild');
const { Miniflare, convertV4MiniflareOptions } = runtime('miniflare');

const app = await readFile(new URL('../src/app.html', import.meta.url), 'utf8');
const bundle = await build({
  entryPoints: [new URL('../src/worker.js', import.meta.url).pathname],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'browser',
  loader: { '.html': 'text' }
});

test('employee app CSS and meta theme-color are synced to KSB brand colors while preserving attendance action rules', () => {
  assert.match(app, /<meta name="theme-color" content="#0A4E9B">/);
  assert.match(app, /--accent:#0A4E9B;/);
  assert.match(app, /--brand-red:#ED1C24;/);
  assert.match(app, /\.nvx\{--m:#0A4E9B;/);
  assert.match(app, /\.nvx-hero\{[^}]*#0A4E9B/);
  assert.match(app, /\.ksb-login-card::before\{[^}]*#0A4E9B[^}]*#ED1C24/);
  assert.match(app, /\.nvx-big\.ra\{background:#8A5A1F/);
  assert.doesNotMatch(app, /#2F7D4F|#3F6B35|#3B6532/);
  for (const m of app.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
    if (m[1].trim()) new vm.Script(m[1]);
  }
});

test('login screen and home screen use settings logo (window.QTT_BR.logo) with safe fallback when unset', () => {
  const helperCode = app.slice(app.indexOf('function esc('), app.indexOf('function pad('))
    + '\n'
    + app.slice(app.indexOf('function brLogo('), app.indexOf('function hdr('));

  const withLogo = vm.createContext({
    window: { QTT_BR: { name: 'CTCP Khoáng sản và Xây dựng Bình Dương', logo: '/logo.png', cty: 'KSB' } }
  });
  vm.runInContext(helperCode, withLogo);
  assert.equal(withLogo.brLogo(), '/logo.png');
  const imgWithLogo = withLogo.brLogoHtml('KSB');
  assert.match(imgWithLogo, /src="\/logo\.png"/);
  assert.match(imgWithLogo, /onerror="this\.onerror=null;this\.src='\/icon\.svg'"/);

  const withoutLogo = vm.createContext({ window: { QTT_BR: { name: '', logo: '', cty: '' } } });
  vm.runInContext(helperCode, withoutLogo);
  assert.equal(withoutLogo.brLogo(), '');
  assert.match(withoutLogo.brLogoHtml('KSB'), /src="\/icon\.svg"/);

  const loginBlock = app.slice(app.indexOf('function loginView('), app.indexOf('var LW ='));
  assert.match(loginBlock, /ksb-login-card/);
  assert.match(loginBlock, /ksb-login-brand/);
  assert.match(loginBlock, /brLogoHtml\(/);
  assert.match(loginBlock, /id="ma"/);
  assert.match(loginBlock, /id="pin"/);
  assert.match(loginBlock, /id="go"/);

  const homeBlock = app.slice(app.indexOf("if (T === 'home') h += '<header"), app.indexOf("else if (T === 'toi')"));
  assert.match(homeBlock, /nvx-brand/);
  assert.match(homeBlock, /nvx-logo-pill/);
  assert.match(homeBlock, /brLogoHtml\(/);
});

test('worker injects settings logo into employee app HTML and manifest uses KSB theme_color', async (t) => {
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true,
    script: bundle.outputFiles[0].text,
    compatibilityDate: '2025-09-01',
    d1Databases: { DB: 'ksb-app-branding-test' }
  }));
  t.after(async () => mf.dispose());

  await mf.dispatchFetch('https://ksb.local/api/qt/toi');
  const db = await mf.getD1Database('DB');
  const pngLogo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWZkAAAAASUVORK5CYII=';
  await db.batch([
    db.prepare("INSERT INTO cfg(k,v) VALUES ('br_ten',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind('CTCP Khoáng sản và Xây dựng Bình Dương'),
    db.prepare("INSERT INTO cfg(k,v) VALUES ('br_logo',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(pngLogo)
  ]);

  const html = await (await mf.dispatchFetch('https://ksb.local/')).text();
  assert.match(html, /window\.QTT_BR=\{[^}]*"logo":"\/logo\.png"/);
  assert.match(html, /<meta name="theme-color" content="#0A4E9B">/);

  const logoRes = await mf.dispatchFetch('https://ksb.local/logo.png');
  assert.equal(logoRes.status, 200);
  assert.equal(logoRes.headers.get('content-type'), 'image/png');

  const manifest = await (await mf.dispatchFetch('https://ksb.local/manifest.webmanifest')).json();
  assert.equal(manifest.theme_color, '#0A4E9B');
  assert.equal(manifest.background_color, '#F2F6FC');
  assert.equal(manifest.icons[0].src, '/logo.png');
});
