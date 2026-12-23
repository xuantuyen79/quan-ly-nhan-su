import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../src/phan-mem.html', import.meta.url), 'utf8');

// Zero-dependency HTML DOMParser for unit-testing tplBlocks/tplHtml/tplDocx
function createMiniDOMParser() {
  const VOID = new Set(['BR', 'HR', 'IMG', 'INPUT', 'COL']);
  function decodeEnt(s) {
    return s.replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  }
  function makeEl(tag, attrs, parent) {
    const style = {};
    if (attrs.style) {
      for (const part of attrs.style.split(';')) {
        const i = part.indexOf(':');
        if (i > 0) {
          const k = part.slice(0, i).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          style[k] = part.slice(i + 1).trim();
        }
      }
    }
    const el = {
      nodeType: 1, tagName: tag.toUpperCase(), attrs, style, childNodes: [], parentNode: parent || null,
      get children() { return this.childNodes.filter(n => n.nodeType === 1); },
      hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      closest(sel) {
        const up = sel.toUpperCase();
        let p = this;
        while (p) { if (p.tagName === up) return p; p = p.parentNode; }
        return null;
      },
      querySelectorAll(sel) {
        const up = sel.toUpperCase(), out = [];
        const walk = n => { for (const c of n.childNodes) if (c.nodeType === 1) { if (c.tagName === up) out.push(c); walk(c); } };
        walk(this);
        return out;
      }
    };
    return el;
  }
  return class MiniDOMParser {
    parseFromString(src) {
      const m = /<body>([\s\S]*)<\/body>/i.exec(src);
      const bodyStr = m ? m[1] : src;
      const body = makeEl('BODY', {}, null);
      const stack = [body];
      const tok = /<!--[\s\S]*?-->|<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)([^>]*?)(\/?)>|([^<]+)/g;
      let match;
      while ((match = tok.exec(bodyStr))) {
        const cur = stack[stack.length - 1];
        if (match[1]) {
          const end = match[1].toUpperCase();
          for (let i = stack.length - 1; i > 0; i--) {
            if (stack[i].tagName === end) { stack.length = i; break; }
          }
        } else if (match[2]) {
          const tag = match[2].toUpperCase(), rawAttrs = match[3] || '', selfClose = !!match[4] || VOID.has(tag);
          const attrs = {};
          const ar = /([a-zA-Z0-9_-]+)(?:\s*=\s*"([^"]*)"|\s*=\s*'([^']*)')?/g;
          let am;
          while ((am = ar.exec(rawAttrs))) attrs[am[1]] = am[2] != null ? decodeEnt(am[2]) : am[3] != null ? decodeEnt(am[3]) : '';
          const el = makeEl(tag, attrs, cur);
          cur.childNodes.push(el);
          if (!selfClose) stack.push(el);
        } else if (match[5]) {
          cur.childNodes.push({ nodeType: 3, nodeValue: decodeEnt(match[5]), parentNode: cur });
        }
      }
      return { body };
    }
  };
}

function extractSlice(startMarker, endMarker) {
  const a = html.indexOf(startMarker);
  assert.ok(a >= 0, 'Missing start marker: ' + startMarker);
  const b = html.indexOf(endMarker, a);
  assert.ok(b > a, 'Missing end marker: ' + endMarker);
  return html.slice(a, b);
}

// Lightweight ZIP parser to verify DOCX archive integrity and XML parts
function readZipEntries(u8) {
  const buf = Buffer.from(u8);
  const entries = {};
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  assert.ok(eocd >= 0, 'Valid ZIP EOCD not found');
  const cdCount = buf.readUInt16LE(eocd + 10);
  let pos = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i++) {
    assert.equal(buf.readUInt32LE(pos), 0x02014b50);
    const method = buf.readUInt16LE(pos + 10);
    const compSize = buf.readUInt32LE(pos + 20);
    const nameLen = buf.readUInt16LE(pos + 28);
    const extraLen = buf.readUInt16LE(pos + 30);
    const commentLen = buf.readUInt16LE(pos + 32);
    const localOff = buf.readUInt32LE(pos + 42);
    const name = buf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    entries[name] = { method, raw };
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

const engineCode = [
  extractSlice('  function hdCode(', '  function hdIndex('),
  extractSlice('  function ksbIsCoName(', '  // ---------- Trang Kho hợp đồng mẫu ----------'),
  extractSlice('  function fTag(', '  // ---------- Phần mở rộng của bộ soạn thảo'),
  extractSlice('  var WORKER_KEYS =', '  function tplFile('),
  extractSlice('  /* ---------- Mẫu văn bản phụ lục ---------- */', '  function plDocName(')
].join('\n');

// Minimal valid 2x1 PNG data URL for logo test
const SAMPLE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function makeEnv() {
  const DOMParser = createMiniDOMParser();
  const savedSettings = [];
  const u = {
    id: 'umwlvah146e7w',
    name: 'CTCP Khoáng sản và Xây dựng Bình Dương',
    brand: { logo: SAMPLE_PNG },
    info: {},
    data: {
      NV: [
        {
          'Mã NV': 'KSB0011', 'Họ và tên': 'Nguyễn Văn Đông', 'Giới tính': 'Nam',
          'Ngày sinh': '1982-05-10', 'Số CCCD/Mã số thuế': '074082001234',
          'Ngày cấp CCCD': '2021-08-15', 'Nơi cấp CCCD': 'Cục Cảnh sát QLHC về TTXH',
          'Địa chỉ thường trú': 'Phường Phú Cường, TP. Thủ Dầu Một, Bình Dương',
          'Chỗ ở hiện tại': 'Phường Thuận Giao, TP. Hồ Chí Minh',
          'Số điện thoại': '0909123456', 'Phòng ban': 'P.HCNS', 'Chức danh công việc': 'Chuyên viên Nhân sự',
          'Trình độ': 'Cử nhân'
        },
        {
          'Mã NV': 'KSB0099', 'Họ và tên': 'Trần Thị Mai', 'Giới tính': 'Nữ',
          'Ngày sinh': '1990-02-20', 'Số CCCD/Mã số thuế': '074190009999',
          'Ngày cấp CCCD': '2022-03-10', 'Nơi cấp CCCD': 'Cục CSQLHC về TTXH',
          'Địa chỉ thường trú': 'Xã Phú Giáo, TP. Hồ Chí Minh',
          'Số điện thoại': '0918000111', 'Phòng ban': 'XN Phước Vĩnh', 'Chức danh công việc': 'Công nhân vận hành',
          'Trình độ': 'Trung cấp'
        }
      ],
      PB: [{ 'Tên phòng ban': 'P.HCNS' }, { 'Tên phòng ban': 'XN Phước Vĩnh' }],
      CA: [{ 'Giờ bắt đầu': '07:30', 'Giờ kết thúc': '16:30', 'Nghỉ giữa ca': '11:30–12:30' }],
      QT: [{ 'Mã NV': 'KSB0011', 'Loại quá trình': 'Học vấn', 'Trình độ': 'Đại học', 'Chuyên ngành đào tạo': 'Quản trị nhân lực' }],
      HD: [], PL: []
    }
  };
  const ctx = {
    DOMParser,
    Blob, Uint8Array, atob, Buffer,
    ACTS: {},
    HD_PT_F: 'HĐLĐ bán thời gian xác định thời hạn',
    HD_PT_I: 'HĐLĐ bán thời gian không xác định thời hạn',
    HD_CTV: 'Hợp đồng cộng tác viên',
    PL_T: 'Phụ lục hợp đồng',
    PL_BY: {
      luong: { c: 'Mức lương' }, pccv: { c: 'Phụ cấp chức vụ' }, lhs: { c: 'Lương hiệu suất mục tiêu' },
      pck: { c: 'Phụ cấp khác' }, cd: { c: 'Chức danh' }, pb: { c: 'Phòng ban' }, dd: { c: 'Địa điểm làm việc' }, tg: { c: 'Thời giờ làm việc' }
    },
    S: { settings: {}, units: [u] },
    HR: {
      stripAcc: s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd'),
      dnum: iso => iso ? Math.floor(Date.parse(iso + 'T00:00:00Z') / 86400000) : null
    },
    HRR: { isCtv: t => /cộng tác viên/i.test(t || ''), isProb: t => /thử việc/i.test(t || '') },
    esc: s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    p2: n => String(n).padStart(2, '0'),
    fmtInt: n => Math.round(+n || 0).toLocaleString('vi-VN'),
    vn: iso => iso ? iso.slice(8, 10) + '/' + iso.slice(5, 7) + '/' + iso.slice(0, 4) : '',
    refDate: () => '2026-12-23',
    orgOf: () => ({ leaders: [{ e: { 'Họ và tên': 'Trần Đình Hà', 'Chức vụ': 'Tổng Giám đốc' } }] }),
    nvIndex: unit => Object.fromEntries(unit.data.NV.map(e => [e['Mã NV'], e])),
    xungHo: g => g === 'Nam' ? 'Ông' : g === 'Nữ' ? 'Bà' : 'Ông/Bà',
    uLogoOf: unit => unit?.brand?.logo || '',
    selUnits: () => [u],
    ksbEducationRows: (unit, id) => (unit.data.QT || []).filter(q => q['Mã NV'] === id && q['Loại quá trình'] === 'Học vấn'),
    plKs: x => ['luong', 'pccv', 'lhs', 'pck', 'cd', 'pb', 'dd', 'tg', 'khac'].filter(k => {
      if (k === 'khac') return !!x['Nội dung khác'];
      const map = { luong: 'Mức lương mới', pccv: 'Phụ cấp chức vụ mới', lhs: 'Lương hiệu suất mục tiêu mới', pck: 'Phụ cấp khác mới', cd: 'Chức danh mới', pb: 'Phòng ban mới', dd: 'Địa điểm làm việc mới', tg: 'Thời giờ làm việc mới' };
      return x[map[k]] !== undefined && x[map[k]] !== '' && x[map[k]] !== null;
    }),
    plSum: () => 'Điều chỉnh lương',
    brDocName: () => 'QLNS-KSB',
    saveSettings: () => savedSettings.push(JSON.parse(JSON.stringify(ctx.S.settings))),
    fflate: null
  };
  vm.createContext(ctx);
  // Load fflate using a simple uncompressed ZIP builder fallback if bundle slicing differs
  ctx.fflate = {
    strToU8: s => new Uint8Array(Buffer.from(s, 'utf8')),
    zipSync: files => {
      // Minimal valid STORE ZIP encoder (sufficient for unit testing DOCX structure)
      const parts = [], cds = [];
      let offset = 0;
      for (const [name, data] of Object.entries(files)) {
        const nb = Buffer.from(name, 'utf8');
        const db = Buffer.from(data);
        const lh = Buffer.alloc(30 + nb.length);
        lh.writeUInt32LE(0x04034b50, 0);
        lh.writeUInt16LE(20, 4);
        lh.writeUInt32LE(db.length, 18);
        lh.writeUInt32LE(db.length, 22);
        lh.writeUInt16LE(nb.length, 26);
        nb.copy(lh, 30);
        parts.push(lh, db);
        const cd = Buffer.alloc(46 + nb.length);
        cd.writeUInt32LE(0x02014b50, 0);
        cd.writeUInt16LE(20, 4);
        cd.writeUInt16LE(20, 6);
        cd.writeUInt32LE(db.length, 20);
        cd.writeUInt32LE(db.length, 24);
        cd.writeUInt16LE(nb.length, 28);
        cd.writeUInt32LE(offset, 42);
        nb.copy(cd, 46);
        cds.push(cd);
        offset += lh.length + db.length;
      }
      const cdBuf = Buffer.concat(cds);
      const eocd = Buffer.alloc(22);
      eocd.writeUInt32LE(0x06054b50, 0);
      eocd.writeUInt16LE(cds.length, 8);
      eocd.writeUInt16LE(cds.length, 10);
      eocd.writeUInt32LE(cdBuf.length, 12);
      eocd.writeUInt32LE(offset, 16);
      return new Uint8Array(Buffer.concat([...parts, cdBuf, eocd]));
    }
  };
  vm.runInContext(engineCode, ctx);
  return { ctx, u, savedSettings };
}

test('KSB VP contract template renders exact clauses, letterhead, and valid DOCX without generic disclaimer', async () => {
  const { ctx, u } = makeEnv();
  const h = {
    'Mã NV': 'KSB0011', 'Số hợp đồng': '15/2026/HĐLĐ', 'Loại hợp đồng': 'HĐLĐ xác định thời hạn 12 tháng',
    'Ngày ký': '2026-12-23', 'Ngày hiệu lực': '2027-01-01', 'Ngày hết hạn': '2027-12-31',
    'Mức lương theo HĐ': 18000000, 'Chức danh': 'Chuyên viên Nhân sự', 'Phòng ban': 'P.HCNS'
  };
  const tp = ctx.tplDefaults().find(t => t.id === 'goc-ld');
  const V = ctx.tplVals(u, h);
  assert.equal(V.ten_cong_ty_hoa, 'CÔNG TY CỔ PHẦN KHOÁNG SẢN VÀ XÂY DỰNG BÌNH DƯƠNG');
  assert.equal(V.fax_cong_ty, '0274 3823 922');
  assert.equal(V.trinh_do_hoc_van, 'Đại học');
  assert.equal(V.noi_cap_cccd, 'Cục Cảnh sát QLHC về TTXH');
  assert.equal(V.nguoi_dieu_hanh, 'Trưởng phòng HCNS');

  const outHtml = ctx.tplHtml(ctx.tplDoc(tp), V, false);
  assert.match(outHtml, /ksb-lh-h/);
  assert.match(outHtml, /CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM/);
  assert.match(outHtml, /08 giờ\/ngày, 40 giờ\/1 tuần/);
  assert.match(outHtml, /Từ thứ Hai đến thứ Sáu/);
  assert.match(outHtml, /chịu sự điều hành trực tiếp của .*Trưởng phòng HCNS/);
  assert.match(outHtml, /Điều 6\. Điều khoản thi hành/);
  assert.match(outHtml, /ksb-lh-f/);
  assert.doesNotMatch(outHtml, /Mẫu tham khảo/);

  const xml = ctx.contractXml(u, h, tp);
  assert.doesNotMatch(xml, /Mẫu tham khảo/);
  const blob = ctx.docxBlob(xml);
  const zip = readZipEntries(new Uint8Array(await blob.arrayBuffer()));
  assert.ok(zip['word/document.xml']);
  assert.ok(zip['word/header1.xml']);
  assert.ok(zip['word/header2.xml']);
  assert.ok(zip['word/footer1.xml']);
  assert.ok(zip['word/_rels/footer1.xml.rels']);
  assert.ok(zip['word/media/image1.png']);
  assert.ok(zip['word/media/image2.png']);
  const docXml = zip['word/document.xml'].raw.toString('utf8');
  assert.match(docXml, /<w:titlePg\/>/);
  assert.match(docXml, /40 giờ\/1 tuần/);
  assert.match(docXml, /Người lao động/);
  assert.match(docXml, /Người sử dụng lao động/);
  const hdr1 = zip['word/header1.xml'].raw.toString('utf8');
  assert.match(hdr1, /CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM/);
  assert.match(hdr1, /<w:bottom w:val="nil"\/>/);
  assert.match(hdr1, /w:sz="2"/);
  assert.match(zip['word/header2.xml'].raw.toString('utf8'), /PAGE/);
  const ftr1 = zip['word/footer1.xml'].raw.toString('utf8');
  assert.match(ftr1, /info@ksb\.vn/);
  assert.match(ftr1, /KSB Footer Bar/);
  // Extra 2 blank paragraphs per column (4 total) in KSB signature block
  assert.equal((docXml.match(/w:after="80" w:line="300" w:lineRule="auto"\/><\/w:pPr><\/w:p>/g) || []).length, 4);
  assert.match(hdr1, /w:left="1280" w:right="1280"/);
});

test('nextHdNo and ksbFormatDocNo enforce Số / Năm / LoạiHĐ convention', () => {
  const { ctx, u } = makeEnv();
  assert.equal(ctx.ksbFormatDocNo('33/HĐLĐ/2026'), '33/2026/HĐLĐ');
  assert.equal(ctx.ksbFormatDocNo('38/HĐLĐ-15'), '38/2015/HĐLĐ');
  assert.equal(ctx.ksbFormatDocNo('05-1/PLHĐLĐ/2026'), '05-1/2026/PLHĐLĐ');
  assert.equal(ctx.ksbFormatDocNo('15/2026/HĐLĐ'), '15/2026/HĐLĐ');
  u.data.HD = [
    { 'Số hợp đồng': '01/2026/HĐLĐ-KSB' },
    { 'Số hợp đồng': '03/2026/HĐLĐ' },
    { 'Số hợp đồng': '33/HĐLĐ/2026' },
    { 'Số hợp đồng': '12/2025/HĐLĐ' }
  ];
  assert.equal(ctx.nextHdNo(u, 'HĐLĐ xác định thời hạn 12 tháng', '2026-12-23'), '34/2026/HĐLĐ');
  assert.equal(ctx.nextHdNo(u, 'Hợp đồng thử việc', '2026-12-23'), '01/2026/HĐTV');
  assert.equal(ctx.nextHdNo(u, 'HĐLĐ không xác định thời hạn', '2027-01-05'), '01/2027/HĐLĐ');
});

test('KSB XN contract template renders 48h/week, enterprise address, and Giám đốc Xí nghiệp', async () => {
  const { ctx, u } = makeEnv();
  const h = {
    'Mã NV': 'KSB0099', 'Số hợp đồng': '22/2026/HĐLĐ', 'Loại hợp đồng': 'HĐLĐ xác định thời hạn 12 tháng',
    'Ngày ký': '2026-12-23', 'Ngày hiệu lực': '2027-01-01', 'Ngày hết hạn': '2027-12-31',
    'Mức lương theo HĐ': 11500000, 'Chức danh': 'Công nhân vận hành', 'Phòng ban': 'XN Phước Vĩnh'
  };
  const tp = ctx.tplDefaults().find(t => t.id === 'goc-ld-sx');
  const V = ctx.tplVals(u, h);
  assert.match(V.dia_diem_lam_viec_xn, /Xí nghiệp khai thác và chế biến đá Phước Vĩnh, địa chỉ: khu phố 8, xã Phú Giáo, Thành phố Hồ Chí Minh/);
  const outHtml = ctx.tplHtml(ctx.tplDoc(tp), V, false);
  assert.match(outHtml, /08 giờ\/ngày, 48 giờ\/1 tuần/);
  assert.match(outHtml, /Từ thứ Hai đến thứ Bảy/);
  assert.match(outHtml, /Nghỉ hàng tuần: Chủ Nhật/);
  assert.match(outHtml, /chịu sự điều hành trực tiếp của Giám đốc Xí nghiệp/);
});

test('KSB Phụ lục tăng lương renders clean salary adjustment for both populated and blank modes', async () => {
  const { ctx, u } = makeEnv();
  const h = {
    'Mã NV': 'KSB0099', 'Số hợp đồng': '05/2023/HĐLĐ', 'Loại hợp đồng': 'HĐLĐ không xác định thời hạn',
    'Ngày ký': '2023-03-01', 'Ngày hiệu lực': '2023-03-01', 'Mức lương theo HĐ': 9500000,
    'Chức danh': 'Công nhân vận hành', 'Phòng ban': 'XN Phước Vĩnh'
  };
  const pl = {
    'Số phụ lục': '05-1/2026/PLHĐLĐ', 'Số hợp đồng': '05/2023/HĐLĐ', 'Mã NV': 'KSB0099',
    'Ngày ký': '2026-12-20', 'Ngày hiệu lực': '2027-01-01',
    'Mức lương cũ': 9500000, 'Mức lương mới': 11200000, 'Lý do': 'QĐ số 18/QĐ-KSB ngày 18/12/2026'
  };
  const tp = ctx.tplDefaults().find(t => t.id === 'goc-pl');
  const V = ctx.plVals(u, pl, h);
  const outHtml = ctx.tplHtml(ctx.tplDoc(tp), V, false);
  assert.match(outHtml, /PHỤ LỤC HỢP ĐỒNG LAO ĐỘNG/);
  assert.match(outHtml, /\(Số: .*05-1\/2026\/PLHĐLĐ.*\)/);
  assert.match(outHtml, /Mức lương cũ:.*9\.500\.000 đ\/tháng/);
  assert.match(outHtml, /Mức lương mới:.*11\.200\.000 đ\/tháng theo QĐ số 18\/QĐ-KSB ngày 18\/12\/2026/);
  assert.match(outHtml, /Từ tháng .*01.* năm .*2027/);
  assert.match(outHtml, /hợp đồng số: .*05\/2023\/HĐLĐ.* ngày .*01\/03\/2023/);
  assert.doesNotMatch(outHtml, /Bộ phận làm việc:/);

  // Blank mode should show salary lines cleanly and hide unused optional lines
  const blankXml = ctx.tplDocxBlank(tp, u);
  assert.match(blankXml, /Mức lương cũ:/);
  assert.match(blankXml, /Mức lương mới:/);
  assert.doesNotMatch(blankXml, /Bộ phận làm việc:/);
  assert.doesNotMatch(blankXml, /Mẫu tham khảo/);
});

test('ksbTplV upgrades untouched Production defaults while preserving custom edited templates', () => {
  const { ctx, savedSettings } = makeEnv();
  ctx.S.settings = {
    tplV: 7,
    hdTpl: [
      { id: 'goc-ld', ten: 'HĐLĐ – khối văn phòng (mẫu gốc)', khoi: 'vp', loai: ['HĐLĐ không xác định thời hạn'], nd: 'OLD_VP', at: '', goc: 1 },
      { id: 'goc-ld-sx', ten: 'HĐLĐ – khối sản xuất, vận hành (mẫu gốc)', khoi: 'sx', loai: ['HĐLĐ không xác định thời hạn'], nd: 'OLD_SX', html: '<p>Custom user edit</p>', at: '10/12/2026', goc: 1 },
      { id: 'goc-pl', ten: 'Phụ lục HĐLĐ (mẫu gốc)', loai: ['Phụ lục hợp đồng'], nd: 'OLD_PL', at: '', goc: 1 }
    ]
  };
  const out = ctx.tpls();
  assert.equal(ctx.S.settings.ksbTplV, 1);
  assert.equal(savedSettings.length, 1);
  assert.match(out.find(t => t.id === 'goc-ld').nd, /\[KSB_HEAD\]/);
  assert.equal(out.find(t => t.id === 'goc-ld').ten, 'HĐLĐ – Khối Văn phòng (mẫu KSB)');
  assert.equal(out.find(t => t.id === 'goc-ld-sx').html, '<p>Custom user edit</p>');
  assert.match(out.find(t => t.id === 'goc-pl').nd, /\[KSB_HEAD\]/);
  assert.equal(out.find(t => t.id === 'goc-pl').ten, 'Phụ lục HĐLĐ – Điều chỉnh lương (mẫu KSB)');
});
