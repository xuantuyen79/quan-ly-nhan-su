import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withTableUI } from '../src/ksb-table-ui.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const outDir = path.join(root, 'dist-assets');

fs.mkdirSync(outDir, { recursive: true });

const HRM_SOURCE = src('phan-mem.html');
const APP_SOURCE = src('app.html');
const QLTS_PORT = src('qlts-port.html');
const TABLE_UI_SCRIPT = src('ksb-table-ui-runtime.txt');
const FAMILY_RUNTIME = src('ksb-family-runtime.txt');
const ASSET_ENGINE = src('ksb-assets-engine.txt');
const QLTS_ADAPTER = src('qlts-port-adapter.txt');

const styleIdx = HRM_SOURCE.indexOf('<style>');
const headClose = HRM_SOURCE.indexOf('</head>');
const bodyClose = HRM_SOURCE.lastIndexOf('</body>');
if (styleIdx < 0 || headClose < 0 || bodyClose < 0) {
  throw new Error('phan-mem.html is missing expected <style>, </head>, or </body> markers');
}

const bootTag = '<script src="/quan-tri-boot.js"></script>\n';
const headInject = '<script>' + FAMILY_RUNTIME + '\n' + ASSET_ENGINE + QLTS_ADAPTER + '\nwindow.KSBQLTSSource=' + JSON.stringify(withTableUI(QLTS_PORT, TABLE_UI_SCRIPT)).replace(/</g, '\\u003c') + ';</script>';
const hrmHtml = HRM_SOURCE.slice(0, styleIdx)
  + bootTag
  + HRM_SOURCE.slice(styleIdx, headClose)
  + headInject
  + HRM_SOURCE.slice(headClose, bodyClose)
  + '<script>' + TABLE_UI_SCRIPT + '</script>'
  + HRM_SOURCE.slice(bodyClose);

const appHtml = withTableUI(APP_SOURCE, TABLE_UI_SCRIPT);

for (const oldFile of ['_ksb_hrm_head.html', '_ksb_hrm_body.html']) {
  const p = path.join(outDir, oldFile);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}
fs.writeFileSync(path.join(outDir, '_ksb_hrm.html'), hrmHtml, 'utf8');
fs.writeFileSync(path.join(outDir, '_ksb_app.html'), appHtml, 'utf8');

console.log('Built dist-assets:', {
  hrmKB: +(Buffer.byteLength(hrmHtml) / 1024).toFixed(1),
  appKB: +(Buffer.byteLength(appHtml) / 1024).toFixed(1),
});
