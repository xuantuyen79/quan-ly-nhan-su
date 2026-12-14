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

const hm = /<head([^>]*)>/i.exec(HRM_SOURCE);
const headEnd = hm ? hm.index + hm[0].length : 0;
const bodyStart = HRM_SOURCE.lastIndexOf('</body>');

const headPrefix = HRM_SOURCE.slice(0, headEnd);
const headInject = '<script>' + FAMILY_RUNTIME + '\n' + ASSET_ENGINE + QLTS_ADAPTER + '\nwindow.KSBQLTSSource=' + JSON.stringify(withTableUI(QLTS_PORT, TABLE_UI_SCRIPT)).replace(/</g, '\\u003c') + ';</script>';
const hrmBody = bodyStart >= 0
  ? headInject + HRM_SOURCE.slice(headEnd, bodyStart) + '<script>' + TABLE_UI_SCRIPT + '</script>' + HRM_SOURCE.slice(bodyStart)
  : headInject + HRM_SOURCE.slice(headEnd);

const appHtml = withTableUI(APP_SOURCE, TABLE_UI_SCRIPT);

fs.writeFileSync(path.join(outDir, '_ksb_hrm_head.html'), headPrefix, 'utf8');
fs.writeFileSync(path.join(outDir, '_ksb_hrm_body.html'), hrmBody, 'utf8');
fs.writeFileSync(path.join(outDir, '_ksb_app.html'), appHtml, 'utf8');

console.log('Built dist-assets:', {
  headBytes: Buffer.byteLength(headPrefix),
  bodyKB: +(Buffer.byteLength(hrmBody) / 1024).toFixed(1),
  appKB: +(Buffer.byteLength(appHtml) / 1024).toFixed(1),
});
