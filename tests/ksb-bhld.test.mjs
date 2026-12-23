import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { coreUnitView, coreUnitGuard } from '../src/ksb-core-v108.js';

const html = fs.readFileSync(new URL('../src/phan-mem.html', import.meta.url), 'utf8');

function extractSlice(startMarker, endMarker) {
  const a = html.indexOf(startMarker);
  assert.ok(a >= 0, 'Missing start marker: ' + startMarker);
  const b = html.indexOf(endMarker, a);
  assert.ok(b > a, 'Missing end marker: ' + endMarker);
  return html.slice(a, b);
}

const bhldCode = extractSlice('  var BHLD_NHOM =', '  ACTS[\'bhld-xl\'] =');

function makeEnv() {
  const saved = [];
  const u = {
    id: 'umwlvah146e7w',
    name: 'CTCP Khoáng sản và Xây dựng Bình Dương',
    data: {
      NV: [
        { 'Mã NV': 'KSB0001', 'Họ và tên': 'Trần Đình Hà', 'Phòng ban': 'Ban Điều Hành', 'Chức danh công việc': 'Tổng Giám đốc' },
        { 'Mã NV': 'KSB0038', 'Họ và tên': 'Đinh Quang Toàn', 'Phòng ban': 'P.KT Mỏ - MT', 'Chức danh công việc': 'Trưởng phòng' },
        { 'Mã NV': 'KSB0023', 'Họ và tên': 'Hà Vân', 'Phòng ban': 'P.HCNS', 'Chức danh công việc': 'Nhân viên' },
        { 'Mã NV': 'KSB0080', 'Họ và tên': 'Phan Văn Đỉnh', 'Phòng ban': 'XN Phước Vĩnh', 'Chức danh công việc': 'Giám đốc' },
        { 'Mã NV': 'KSB0112', 'Họ và tên': 'Trần Trung Kiên', 'Phòng ban': 'XN Tân Mỹ', 'Chức danh công việc': 'Giám đốc' }
      ],
      PB: [{ 'Tên phòng ban': 'P.HCNS' }, { 'Tên phòng ban': 'XN Phước Vĩnh' }, { 'Tên phòng ban': 'XN Tân Mỹ' }]
    }
  };
  const ctx = {
    PAGES: {}, BINDS: {}, ACTS: {}, MODS: [{ id: 'ksk', g: 'ns' }], IC: {},
    HR: {
      stripAcc: s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd'),
      staffState: () => 'active',
      maternitySet: () => new Set()
    },
    norm: s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim(),
    cmp: (a, b) => String(a || '').localeCompare(String(b || ''), 'vi'),
    nvIndex: unit => Object.fromEntries(unit.data.NV.map(e => [e['Mã NV'], e])),
    refDate: () => '2026-12-23',
    nowVn: () => '23/12/2026 15:10',
    ccUser: () => 'tuyennx',
    shortUnit: s => s,
    saveUnits: () => saved.push(1),
    log: () => {},
    pqLvl: () => 's',
    selUnits: () => [u]
  };
  vm.createContext(ctx);
  vm.runInContext(bhldCode, ctx);
  return { ctx, u, saved };
}

test('BHLĐ initializes 28 official KSB 2026 items and isolates year catalogs', () => {
  const { ctx, u } = makeEnv();
  const c2026 = ctx.bhldCat(u, '2026', true);
  assert.equal(c2026.length, 28);
  assert.equal(c2026[0].ten, 'Bộ BHLĐ màu xanh đen');
  assert.equal(c2026[0].dt, 66);
  assert.equal(c2026[27].ten, 'Áo phao');

  const c2027 = ctx.bhldCat(u, '2027', true);
  assert.equal(c2027.length, 28);
  assert.equal(c2027[0].dt, 0); // new year budget starts clean at 0
  c2027.push({ id: 'b29', ten: 'Dây đai an toàn', dvt: 'Bộ', nhom: 'Áo mưa & Khác', dt: 10, gia: 0, on: 1 });
  assert.equal(ctx.bhldCat(u, '2026', false).length, 28);
  assert.equal(ctx.bhldCat(u, '2027', false).length, 29);
});

test('bhldXlParse parses exact KSB 2026 matrix Excel (no Ma NV, multi-line headers, group headers, reserves, budget, signatures)', () => {
  const { ctx, u } = makeEnv();
  const rows = [
    ['', 'CÔNG TY CỔ PHẦN KHOÁNG SẢN VÀ XÂY DỰNG BÌNH DƯƠNG'],
    ['DANH SÁCH ĐĂNG KÝ BẢO HỘ LAO ĐỘNG NĂM 2026'],
    [],
    ['STT', 'STT', 'Nội dung', 'Chức danh', 'Đơn vị', 'Bộ BHLĐ màu xanh đen', 'Áo BHLĐ', 'Áo \nthun', 'Giày vải', 'Giày \nbảo vệ', 'Nón nhựa BH màu trắng', 'Khẩu trang sợi hoạt tính (Cái)', 'Áo mưa cánh dơi', 'Áo phao', 'Ghi chú'],
    ['I', '1', 'Văn phòng công ty', '', '', '28', '1', '6', '10', '9', '6', '108', '37', '', ''],
    ['1', '', 'Trần Đình Hà', '', '', '', '1', '', '', '', '', '', '', '', ''],
    ['16', '', 'Đinh Quang Toàn', 'Trưởng phòng', 'Phòng KT Mỏ MT', '2', '', '', '1', '', '', '', '', '', ''],
    ['39', '', 'Hà Vân', 'Nhân viên', 'Phòng HCNS', '', '', '', '', '', '', '', '1', '', ''],
    ['II', '2', 'Xí nghiệp Phước Vĩnh', '', '', '6', '5', '6', '82', '5', '25', '540', '7', '2', ''],
    ['1', '', 'Phan Văn Đỉnh', 'Giám đốc', '', '2', '', '', '2', '', '1', '12', '1', '', ''],
    ['', '', 'Dự phòng', '', '', '', '5', '', '', '', '10', '', '', '2', ''],
    ['III', '3', 'Xí nghiệp Tân Mỹ', '', '', '18', '2', '', '50', '1', '10', '168', '1', '', ''],
    ['1', '', 'Trần Trung Kiên', 'Giám đốc', 'Giám Đốc', '', '2', '', '', '', '', '', '', '', ''],
    ['', '', 'Dự phòng', '', '', '', '', '', '', '', '5', '', '', '', ''],
    ['', '4', 'Tổng thực tế', '', '', '52', '8', '12', '142', '15', '41', '816', '45', '2', ''],
    ['', '5', 'Dự toán', '', '', '66', '5', '12', '142', '14', '41', '816', '55', '2', ''],
    ['', '6', 'Chênh lệch', '', '', '-14', '3', '', '', '1', '', '', '-10', '', ''],
    ['', '', '', '', '', '', '', '', '', '', '', '', 'Ngày 01 tháng 12 năm 2026'],
    ['', '', 'Hà Vân', '', '', '', '', '', '', '', '', '', '', '', ''] // signature line with 0 qty must be ignored
  ];
  const wb = { sheetNames: ['Tong hop dang ky BHLĐ 2026'], getRows: () => rows };
  const res = ctx.bhldXlParse(u, wb, '2026');
  assert.equal(res.itemCols.length, 9);
  assert.equal(res.newCols.length, 0);
  assert.equal(res.matched.length, 5);
  assert.equal(res.unmatched.length, 0);
  assert.equal(res.reserves.length, 2);
  assert.equal(res.reserves[0].ten, 'Dự phòng – Xí nghiệp Phước Vĩnh');
  assert.equal(res.reserves[0].qty, 17); // 5 + 10 + 2
  assert.equal(res.reserves[1].ten, 'Dự phòng – Xí nghiệp Tân Mỹ');
  assert.equal(res.reserves[1].qty, 5);
  assert.equal(res.budgets.b01, 66);
  assert.equal(res.budgets.b19, 816);
  const dinh = res.matched.find(x => x.ma === 'KSB0080');
  assert.equal(dinh.items.b01, 2);
  assert.equal(dinh.items.b09, 2);
  assert.equal(dinh.items.b15, 1);
  assert.equal(dinh.items.b19, 12);
  assert.equal(dinh.items.b26, 1);
});

test('bhldXlParse supports Ma NV template and detects new custom PPE columns', () => {
  const { ctx, u } = makeEnv();
  const rows = [
    ['STT', 'Mã NV', 'Họ và tên', 'Giày vải', 'Áo mưa bộ', 'Dây đai an toàn (Bộ)'],
    [1, 'KSB0001', 'Trần Đình Hà', 1, 1, 2]
  ];
  const wb = { sheetNames: ['Sheet1'], getRows: () => rows };
  const res = ctx.bhldXlParse(u, wb, '2026');
  assert.equal(res.matched.length, 1);
  assert.equal(res.newCols.length, 1);
  assert.equal(res.newCols[0].ten, 'Dây đai an toàn');
  assert.equal(res.newCols[0].dvt, 'Bộ');
  assert.equal(res.matched[0].qty, 4);
});

test('bhldBuildKsbReportSheets outputs exact KSB grouped matrix (I/II/III + Dự phòng + Tổng thực tế/Dự toán/Chênh lệch)', () => {
  const { ctx, u } = makeEnv();
  const B = ctx.bhldOf(u, true);
  B.dot.push({
    id: 'bd2026', nam: '2026', ten: 'Cấp phát BHLĐ năm 2026', ngay: '2026-12-01', st: 'da',
    cp: {
      KSB0001: { items: { b06: 1 }, st: 'da', ngay: '2026-12-01', ghi: '' },
      KSB0038: { items: { b01: 2, b09: 1 }, st: 'da', ngay: '2026-12-01', ghi: '' },
      KSB0080: { items: { b01: 2, b09: 2, b15: 1 }, st: 'da', ngay: '2026-12-01', ghi: '' },
      KSB0112: { items: { b06: 2, b25: 1 }, st: 'da', ngay: '2026-12-01', ghi: '' }
    },
    dp: [
      { id: 'dp1', ten: 'Dự phòng – Xí nghiệp Phước Vĩnh', items: { b06: 5, b15: 10 }, ghi: '' },
      { id: 'dp2', ten: 'Dự phòng – Xí nghiệp Tân Mỹ', items: { b15: 5 }, ghi: '' }
    ]
  });
  const sheets = ctx.bhldBuildKsbReportSheets([u], '2026', '');
  assert.equal(sheets.length, 2);
  const s1 = sheets[0];
  assert.equal(s1.name, 'Tong hop dang ky BHLD 2026');
  assert.equal(s1.cols.length, 5 + 28 + 1); // STT, STT, Nội dung, Chức danh, Đơn vị + 28 items + Ghi chú
  const vpRow = s1.rows.find(r => r[0] === 'I' && r[2] === 'Văn phòng công ty');
  const pvRow = s1.rows.find(r => r[0] === 'II' && r[2] === 'Xí nghiệp Phước Vĩnh');
  const tmRow = s1.rows.find(r => r[0] === 'III' && r[2] === 'Xí nghiệp Tân Mỹ');
  assert.ok(vpRow && pvRow && tmRow);
  assert.equal(vpRow[5], 2); // b01 VP = 2
  assert.equal(pvRow[5], 2); // b01 PV = 2
  assert.equal(pvRow[5 + 14], 11); // b15 PV = 1 (Đỉnh) + 10 (Dự phòng PV)
  assert.equal(tmRow[5 + 14], 5); // b15 TM = 5 (Dự phòng TM)
  const ttRow = s1.rows.find(r => r[2] === 'Tổng thực tế');
  const dtRow = s1.rows.find(r => r[2] === 'Dự toán');
  const clRow = s1.rows.find(r => r[2] === 'Chênh lệch');
  assert.ok(ttRow && dtRow && clRow);
  assert.equal(ttRow[5], 4); // total b01 = 4
  assert.equal(dtRow[5], 66); // budget b01 = 66
  assert.equal(clRow[5], 4 - 66); // diff = -62
  assert.equal(ttRow[5 + 14], 16); // total b15 = 11 + 5
});

test('Server RBAC coreUnitView & coreUnitGuard protect unit.bhld cleanly', () => {
  const unit = { id: 'u1', name: 'KSB', data: { NV: [], PB: [] }, bhld: { v: 1, dmByYear: { '2026': [] }, dot: [{ id: 'bd1' }] } };
  const hrScope = { sys: false, pb: [], q: { nv: 's', bhld: 's' }, can: ms => ms.some(m => m === 'nv' || m === 'bhld') };
  const qltsScope = { sys: false, pb: [], q: { taisan: 's' }, can: ms => ms.includes('taisan') };
  const ktScope = { sys: false, pb: [], q: { bl: 's', cocau: 's' }, can: ms => ms.includes('bl') || ms.includes('cocau') };

  // HR sees bhld; QLTS & payroll-only do not
  assert.ok(coreUnitView(hrScope, structuredClone(unit)).bhld);
  assert.equal(coreUnitView(qltsScope, structuredClone(unit)).bhld, undefined);
  assert.equal(coreUnitView(ktScope, structuredClone(unit)).bhld, undefined);

  // HR can modify bhld
  const hrNext = structuredClone(unit);
  hrNext.bhld.v = 2;
  assert.equal(coreUnitGuard(hrScope, hrNext, unit).bhld.v, 2);

  // Payroll-only omitting bhld preserves current.bhld intact
  const ktSave = structuredClone(unit);
  delete ktSave.bhld;
  assert.deepEqual(coreUnitGuard(ktScope, ktSave, unit).bhld, unit.bhld);

  // Payroll-only attempting to mutate bhld is blocked with 403
  const ktBad = structuredClone(unit);
  ktBad.bhld.v = 99;
  assert.throws(() => coreUnitGuard(ktScope, ktBad, unit), err => err.status === 403);
});
