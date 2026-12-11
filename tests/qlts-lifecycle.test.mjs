import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { qltsSourceData, qltsSourceCommand } from '../src/qlts-port-adapter.js';
import * as E from '../src/ksb-assets-engine.js';
import { assetsTransactionAPI } from '../src/ksb-assets-api.js';

const engine = {
  reports: E.assetReportData,
  catalogs: E.getAssetCatalogs,
  templates: E.getAssetTemplates,
  eligibility: E.assetActionEligibility,
  lifecycle: E.assetLifecycleInfo
};

function makeUnits() {
  const u1 = {
    id: 'ksb-main',
    name: 'CTCP Khoáng sản và Xây dựng Bình Dương',
    ver: 1,
    data: {
      NV: [
        { 'Mã NV': 'KSB0001', 'Họ và tên': 'Nguyễn Văn A', 'Phòng ban': 'P.HCNS', 'Chức vụ': 'Chuyên viên' },
        { 'Mã NV': 'KSB0002', 'Họ và tên': 'Trần Thị B', 'Phòng ban': 'P.Kế toán', 'Chức vụ': 'Kế toán' }
      ],
      PB: [{ 'Tên phòng ban': 'P.HCNS' }, { 'Tên phòng ban': 'P.Kế toán' }]
    },
    ts: {
      v: 1,
      ds: [
        {
          id: 'ts1', loai: 'vl', ma: 'TS-IT-00001', ten: 'Laptop Dell sắp hết BH', nhom: 'Thiết bị IT',
          ngay: '2025-12-20', ngaySuDung: '2025-12-25', baoHanhThang: 12, baoHanh: '2026-12-25',
          gia: 22000000, khNam: 3, giu: 'KSB0001', phongBan: 'P.HCNS', viTri: 'Văn phòng', ksbStatus: 'Đang sử dụng', tt: 'Sử dụng tốt'
        },
        {
          id: 'ts2', loai: 'vl', ma: 'TS-IT-00002', ten: 'Laptop HP hết BH chưa đánh giá', nhom: 'Thiết bị IT',
          ngay: '2024-06-01', ngaySuDung: '2024-06-05', baoHanhThang: 24, baoHanh: '2026-06-05',
          gia: 18500000, khNam: 3, giu: 'KSB0002', phongBan: 'P.Kế toán', viTri: 'Văn phòng', ksbStatus: 'Đang sử dụng', tt: 'Sử dụng tốt'
        },
        {
          id: 'ts3', loai: 'vl', ma: 'TS-VP-00001', ten: 'Máy in Canon đến hạn SD', nhom: 'Thiết bị VP',
          ngay: '2021-01-10', ngaySuDung: '2021-01-15', baoHanhThang: 12, baoHanh: '2022-01-15',
          tuoiThoNam: 5, chiPhiThayThe: 8500000,
          danhGiaCuoi: '2025-12-01', ketQuaDanhGia: 'Hoạt động tốt — Tiếp tục sử dụng', danhGiaTiep: '2026-12-01',
          gia: 6500000, khNam: 5, giu: '', phongBan: 'P.HCNS', viTri: 'Văn phòng', ksbStatus: 'Đang sử dụng', tt: 'Sử dụng tốt'
        },
        {
          id: 'ts4', loai: 'vl', ma: 'TS-NT-00001', ten: 'Bàn làm việc thiếu thông tin BH', nhom: 'Nội thất',
          ngay: '2023-05-01', gia: 3200000, khNam: 5, giu: '', phongBan: '', viTri: 'Kho chính', ksbStatus: 'Trong kho', tt: 'Sử dụng tốt'
        }
      ],
      pg: [],
      ksb: { gd: [], bt: [], mt: [], tl: [], kk: [], dg: [], nk: [] },
      ksbConfig: { baoTruocBH: 30, baoTruocBT: 7, tuoiThoNhom: { 'Thiết bị IT': 4 } }
    }
  };
  const u2 = {
    id: 'ksb-sub',
    name: 'Công ty TNHH MTV Đá KSB',
    ver: 1,
    data: {
      NV: [{ 'Mã NV': 'DA0001', 'Họ và tên': 'Lê Văn C', 'Phòng ban': 'P.Kỹ thuật' }],
      PB: [{ 'Tên phòng ban': 'P.Kỹ thuật' }]
    },
    ts: {
      v: 1,
      ds: [
        {
          id: 'sub1', loai: 'vl', ma: 'DA-IT-00001', ten: 'Máy trạm CAD cần thay thế', nhom: 'Thiết bị IT',
          ngay: '2021-03-01', ngaySuDung: '2021-03-10', baoHanhThang: 36, baoHanh: '2024-03-10',
          tuoiThoNam: 5, ngayThayThe: '2027-02-15', chiPhiThayThe: 45000000,
          danhGiaCuoi: '2026-11-20', ketQuaDanhGia: 'Đề xuất thay thế', danhGiaTiep: '',
          gia: 42000000, khNam: 5, giu: 'DA0001', phongBan: 'P.Kỹ thuật', viTri: 'Xưởng', ksbStatus: 'Đang sử dụng', tt: 'Sử dụng tốt'
        }
      ],
      pg: [],
      ksb: {
        gd: [], bt: [], mt: [], tl: [], kk: [], nk: [],
        dg: [{ id: 'DG000001', ma: 'DA-IT-00001', ngay: '2026-11-20', ketQua: 'Đề xuất thay thế', nguoiDanhGia: 'Nguyễn Văn Đông', ngayTiep: '', chiPhiThayThe: 45000000, ngayThayThe: '2027-02-15', ghiChu: 'Cấu hình yếu không chạy nổi bản vẽ mới', taoLuc: '2026-11-20T09:00:00Z' }]
      },
      ksbConfig: { baoTruocBH: 30, baoTruocBT: 7, tuoiThoNhom: { 'Thiết bị IT': 4 } }
    }
  };
  return [u1, u2];
}

test('lifecycle projection never auto-fills missing warranty/lifespan and computes group default + 5 alerts accurately', () => {
  const [u1, u2] = makeUnits();
  const snap = qltsSourceData(u1, engine, { date: '2026-12-11', canWrite: true, allUnits: [u1, u2] });
  const byMa = Object.fromEntries(snap.ts.map(x => [x.ma, x]));

  // TS-IT-00001: uses group default (4y) -> 2025-12-25 + 4y = 2029-12-25; warranty expires in 14 days
  assert.equal(byMa['TS-IT-00001'].tuoiThoNam, null);
  assert.equal(byMa['TS-IT-00001'].tuoiThoHieuLuc, 4);
  assert.equal(byMa['TS-IT-00001'].tuoiThoTheoNhom, true);
  assert.equal(byMa['TS-IT-00001'].ngayThayTheDuKien, '2029-12-25');
  assert.equal(byMa['TS-IT-00001'].sapHetBH, true);
  assert.equal(byMa['TS-IT-00001'].hetBHCanDanhGia, false);

  // TS-IT-00002: expired warranty, no evaluation -> hetBHCanDanhGia = true, NOT deXuatThayThe
  assert.equal(byMa['TS-IT-00002'].sapHetBH, false);
  assert.equal(byMa['TS-IT-00002'].hetBHCanDanhGia, true);
  assert.equal(byMa['TS-IT-00002'].deXuatThayThe, false);

  // TS-VP-00001: evaluated before next eval date 2026-12-01 (today 2026-12-11) & lifespan ended 2026-01-15
  assert.equal(byMa['TS-VP-00001'].hetBHCanDanhGia, false);
  assert.equal(byMa['TS-VP-00001'].denHanDanhGia, true);
  assert.equal(byMa['TS-VP-00001'].denHanSuDung, true);

  // TS-NT-00001: missing warranty & useful life -> stays empty, no alerts
  assert.equal(byMa['TS-NT-00001'].hanBH, '');
  assert.equal(byMa['TS-NT-00001'].baoHanhThang, null);
  assert.equal(byMa['TS-NT-00001'].tuoiThoHieuLuc, null);
  assert.equal(byMa['TS-NT-00001'].ngayThayTheDuKien, '');
  assert.equal(byMa['TS-NT-00001'].sapHetBH, false);
  assert.equal(byMa['TS-NT-00001'].hetBHCanDanhGia, false);
  assert.equal(byMa['TS-NT-00001'].denHanDanhGia, false);
  assert.equal(byMa['TS-NT-00001'].denHanSuDung, false);

  // Multi-unit replacement report includes sub-company proposed asset
  assert.equal(snap.dsPhapNhan.length, 2);
  assert.equal(snap.tsThayTheAll.length, 1);
  assert.equal(snap.tsThayTheAll[0].phapNhan, 'Công ty TNHH MTV Đá KSB');
  assert.equal(snap.tsThayTheAll[0].chiPhiThayThe, 45000000);
  assert.equal(snap.tsThayTheAll[0].namDuKien, '2027');
});

test('evaluating expired-warranty asset as continue-using clears expired-warranty alert and re-alerts at next evaluation date', () => {
  const [u1] = makeUnits();
  // Evaluate TS-IT-00002 on 2026-12-11 as Hoạt động tốt — Tiếp tục sử dụng, next eval 2027-06-11
  const cmd = qltsSourceCommand(u1, 'saveEvaluation', [{
    ma: 'TS-IT-00002',
    ngay: '2026-12-11',
    ketQua: 'Hoạt động tốt — Tiếp tục sử dụng',
    nguoiDanhGia: 'Nguyễn Xuân Tuyên',
    ngayTiep: '2027-06-11',
    ghiChu: 'Máy chạy ổn định sau khi hết bảo hành'
  }]);
  const out = E.runAssetAction(u1, cmd.action, cmd.payload, 'Nguyễn Xuân Tuyên', '2026-12-11T10:00:00Z');
  assert.equal(out.unit.ts.ksb.dg.length, 1);
  assert.equal(out.unit.ts.ksb.dg[0].id, 'DG000001');

  // On 2026-12-11: expired-warranty alert is CLEARED, next evaluation not due yet
  const snapNow = qltsSourceData(out.unit, engine, { date: '2026-12-11', canWrite: true });
  const aNow = snapNow.ts.find(x => x.ma === 'TS-IT-00002');
  assert.equal(aNow.hetBHCanDanhGia, false);
  assert.equal(aNow.denHanDanhGia, false);
  assert.equal(aNow.deXuatThayThe, false);
  assert.equal(aNow.ngayDanhGiaCuoi, '2026-12-11');
  assert.equal(aNow.ngayDanhGiaTiep, '2027-06-11');

  // On 2027-06-11: next evaluation alert APPEARS automatically
  const snapFuture = qltsSourceData(out.unit, engine, { date: '2027-06-11', canWrite: true });
  const aFuture = snapFuture.ts.find(x => x.ma === 'TS-IT-00002');
  assert.equal(aFuture.hetBHCanDanhGia, false);
  assert.equal(aFuture.denHanDanhGia, true);

  // Second evaluation on 2027-06-11 proposes replacement with cost -> history keeps both & appears in replacement report
  const out2 = E.runAssetAction(out.unit, 'saveEvaluation', {
    ma: 'TS-IT-00002',
    ngay: '2027-06-11',
    ketQua: 'Đề xuất thay thế',
    nguoiDanhGia: 'Nguyễn Xuân Tuyên',
    chiPhiThayThe: 24000000,
    ngayThayThe: '2027-09-01',
    ghiChu: 'Pin chai, bàn phím hỏng, đề xuất mua máy mới'
  }, 'Nguyễn Xuân Tuyên', '2027-06-11T10:00:00Z');
  assert.equal(out2.unit.ts.ksb.dg.length, 2);
  const snap2 = qltsSourceData(out2.unit, engine, { date: '2027-06-11', canWrite: true });
  const a2 = snap2.ts.find(x => x.ma === 'TS-IT-00002');
  assert.equal(a2.deXuatThayThe, true);
  assert.equal(a2.chiPhiThayThe, 24000000);
  assert.equal(snap2.tsThayTheAll.length, 1);
  assert.equal(snap2.tsThayTheAll[0].chiPhiThayThe, 24000000);

  // Deleting second evaluation restores first evaluation cleanly
  const out3 = E.runAssetAction(out2.unit, 'deleteEvaluation', { id: 'DG000002' }, 'Nguyễn Xuân Tuyên', '2027-06-12T10:00:00Z');
  assert.equal(out3.unit.ts.ksb.dg.length, 1);
  const a3 = qltsSourceData(out3.unit, engine, { date: '2027-06-12', canWrite: true }).ts.find(x => x.ma === 'TS-IT-00002');
  assert.equal(a3.ketQuaDanhGia, 'Hoạt động tốt — Tiếp tục sử dụng');
  assert.equal(a3.deXuatThayThe, false);
});

test('group default lifespan can be saved, overridden per asset, and migrated on group rename', () => {
  const [u1] = makeUnits();
  const cmd = qltsSourceCommand(u1, 'saveGroupLifespan', [{ 'Thiết bị IT': 5, 'Thiết bị VP': 6, 'Nội thất': '' }]);
  const out = E.runAssetAction(u1, cmd.action, cmd.payload, 'Admin', '2026-12-11T10:00:00Z');
  assert.deepEqual(out.unit.ts.ksbConfig.tuoiThoNhom, { 'Thiết bị IT': 5, 'Thiết bị VP': 6 });

  // Rename group 'Thiết bị IT' -> 'Máy tính & IT' migrates default lifespan
  const out2 = E.runAssetAction(out.unit, 'renameCatalog', { kind: 'loai', old: 'Thiết bị IT', name: 'Máy tính & IT' }, 'Admin', '2026-12-11T10:05:00Z');
  assert.equal(out2.unit.ts.ksbConfig.tuoiThoNhom['Máy tính & IT'], 5);
  assert.equal(out2.unit.ts.ksbConfig.tuoiThoNhom['Thiết bị IT'], undefined);

  // Per-asset save preserves individual override and never fabricates missing fields
  const saveCmd = qltsSourceCommand(out2.unit, 'saveAsset', [{
    ma: 'TS-IT-00001', ten: 'Laptop Dell sắp hết BH', loai: 'Máy tính & IT', ngayMua: '2025-12-20',
    ngaySuDung: '2025-12-25', baoHanhThang: 24, hanBH: '2027-12-25', tuoiThoNam: 3, ngayThayThe: '2028-12-25', chiPhiThayThe: 25000000
  }, false]);
  const out3 = E.runAssetAction(out2.unit, saveCmd.action, saveCmd.payload, 'Admin', '2026-12-11T10:10:00Z');
  const a = qltsSourceData(out3.unit, engine, { date: '2026-12-11', canWrite: true }).ts.find(x => x.ma === 'TS-IT-00001');
  assert.equal(a.tuoiThoNam, 3);
  assert.equal(a.tuoiThoTheoNhom, false);
  assert.equal(a.ngayThayTheDuKien, '2028-12-25');
  assert.equal(a.chiPhiThayThe, 25000000);
});

test('authorization blocks read-only users from saving evaluations or group lifespans', async () => {
  const settings = {
    pq: {
      on: true,
      roles: [{ id: 'r_view', q: { taisan: 'x' } }, { id: 'r_edit', q: { taisan: 's' } }],
      users: [{ nv: 'KSB_VIEW', role: 'r_view' }, { nv: 'KSB_EDIT', role: 'r_edit' }]
    }
  };
  const fakeDb = {
    prepare(sql) {
      return {
        bind() { return this; },
        async first() { if (sql.includes("k='settings'")) return { k: 'settings', z: 0, ver: 1 }; return null; },
        async all() { if (sql.includes("k='settings'")) return { results: [{ v: JSON.stringify(settings) }] }; return { results: [] }; }
      };
    }
  };
  await assert.rejects(
    () => assetsTransactionAPI(fakeDb, { ma: 'KSB_VIEW', ten: 'Viewer', sys: false }, { unit: 'ksb-main', requestId: 'req-000000000001', version: 1, action: 'saveEvaluation', payload: { ma: 'TS-IT-00001', ngay: '2026-12-11', ketQua: 'Đề xuất thay thế' } }),
    err => err.status === 403
  );
  await assert.rejects(
    () => assetsTransactionAPI(fakeDb, { ma: 'KSB_VIEW', ten: 'Viewer', sys: false }, { unit: 'ksb-main', requestId: 'req-000000000002', version: 1, action: 'saveGroupLifespan', payload: { tuoiThoNhom: { 'Thiết bị IT': 4 } } }),
    err => err.status === 403
  );
  // Read-only projection does NOT grant ts.sua or danhmuc
  const [u1] = makeUnits();
  const readOnlySnap = qltsSourceData(u1, engine, { date: '2026-12-11', canWrite: false });
  assert.deepEqual(readOnlySnap.me.perms, ['baocao']);
});

test('qlts-port.html scripts parse cleanly and expose lifecycle alerts, evaluation drawer, and replacement report', () => {
  const html = fs.readFileSync(new URL('../src/qlts-port.html', import.meta.url), 'utf8');
  for (const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
  assert.match(html, /Cảnh báo vòng đời tài sản/);
  assert.match(html, /ACT\.danhGiaTS\s*=/);
  assert.match(html, /ACT\.luuTuoiThoNhom\s*=/);
  assert.match(html, /'thay-the',\s*'Đề xuất thay thế'/);
  assert.match(html, /Ngày đưa vào sử dụng/);
  assert.match(html, /Thời hạn bảo hành \(tháng\)/);
  assert.match(html, /Thời gian sử dụng dự kiến \(năm\)/);
  assert.match(html, /Chi phí thay thế dự kiến/);
});
