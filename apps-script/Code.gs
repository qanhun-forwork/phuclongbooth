/* Tệp này được tạo tự động từ src/core.js + src/appscript.js. Dán toàn bộ vào Apps Script. */
/* ====================================================================
 * PHẦN GOOGLE APPS SCRIPT (cầu nối giữa PLB core và Google Sheet)
 * ====================================================================
 * ĐỔI HAI DÒNG DƯỚI TRƯỚC KHI DEPLOY:
 *   ADMIN_PASSWORD : mật khẩu vào trang admin (bắt buộc đổi, để nguyên sẽ khoá admin)
 *   STAFF_PIN      : PIN quầy cho iPad vòng quay. Để trống '' nếu không cần.
 */
var ADMIN_PASSWORD = 'DOI_MAT_KHAU';
var STAFF_PIN = '';

var WRITE_ACTIONS = { submit: 1, spin: 1, claim: 1, config: 1 };

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function SheetsStore_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var cache = {};
  function sheetOf(table) {
    if (cache[table]) return cache[table];
    var sh = ss.getSheetByName(table);
    if (!sh) {
      sh = ss.insertSheet(table);
      var h = PLB.TABLES[table];
      sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#016836').setFontColor('#FFF2BC');
      sh.setFrozenRows(1);
      for (var c = 0; c < h.length; c++) if (/_at$/.test(h[c])) sh.getRange(1, c + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    }
    cache[table] = sh;
    return sh;
  }
  function headers(sh) {
    var n = sh.getLastColumn();
    if (n < 1) return [];
    return sh.getRange(1, 1, 1, n).getValues()[0].map(String);
  }
  function ensureHeaders(sh, keys) {
    var h = headers(sh), added = false;
    keys.forEach(function (k) {
      if (h.indexOf(k) < 0) {
        h.push(k); sh.getRange(1, h.length).setValue(k).setFontWeight('bold').setBackground('#016836').setFontColor('#FFF2BC');
        if (/_at$/.test(k)) sh.getRange(1, h.length, sh.getMaxRows(), 1).setNumberFormat('@');
        added = true;
      }
    });
    return h;
  }
  function cell(v) {
    if (v instanceof Date) return v.toISOString();
    return v === null || v === undefined ? '' : v;
  }
  return {
    readAll: function (table) {
      var sh = sheetOf(table), h = headers(sh), last = sh.getLastRow();
      if (last < 2 || !h.length) return [];
      var vals = sh.getRange(2, 1, last - 1, h.length).getValues();
      return vals.map(function (row) {
        var o = {};
        for (var i = 0; i < h.length; i++) o[h[i]] = cell(row[i]);
        return o;
      });
    },
    append: function (table, obj) {
      var sh = sheetOf(table), h = ensureHeaders(sh, Object.keys(obj));
      sh.appendRow(h.map(function (k) { return obj[k] === undefined ? '' : obj[k]; }));
    },
    update: function (table, key, val, patch) {
      var sh = sheetOf(table), h = ensureHeaders(sh, Object.keys(patch)), last = sh.getLastRow();
      var ki = h.indexOf(key);
      if (ki < 0 || last < 2) return false;
      var col = sh.getRange(2, ki + 1, last - 1, 1).getValues();
      for (var i = 0; i < col.length; i++) {
        if (String(cell(col[i][0])) === String(val)) {
          Object.keys(patch).forEach(function (k) { sh.getRange(i + 2, h.indexOf(k) + 1).setValue(patch[k] === undefined ? '' : patch[k]); });
          return true;
        }
      }
      return false;
    },
    remove: function (table, key, val) {
      var sh = sheetOf(table), h = headers(sh), last = sh.getLastRow(), ki = h.indexOf(key);
      if (ki < 0 || last < 2) return false;
      var col = sh.getRange(2, ki + 1, last - 1, 1).getValues();
      for (var i = 0; i < col.length; i++) {
        if (String(cell(col[i][0])) === String(val)) { sh.deleteRow(i + 2); return true; }
      }
      return false;
    },
    writeAll: function (table, rows) {
      var sh = sheetOf(table), keys = [];
      rows.forEach(function (r) { Object.keys(r).forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); }); });
      var h = ensureHeaders(sh, keys), last = sh.getLastRow();
      if (last > 1) sh.getRange(2, 1, last - 1, Math.max(1, h.length)).clearContent();
      if (rows.length) sh.getRange(2, 1, rows.length, h.length).setValues(rows.map(function (r) { return h.map(function (k) { return r[k] === undefined ? '' : r[k]; }); }));
    }
  };
}

function handleRequest_(req) {
  var write = !!WRITE_ACTIONS[req.action] || String(req.action || '').indexOf('a_') === 0;
  var lock = null;
  if (write) { lock = LockService.getScriptLock(); lock.waitLock(25000); }
  try {
    var store = SheetsStore_();
    return PLB.handle(store, req, { random: Math.random, adminPassword: ADMIN_PASSWORD, staffPin: STAFF_PIN });
  } finally {
    if (lock) lock.releaseLock();
  }
}

function doPost(e) {
  var req;
  try { req = JSON.parse(e.postData.contents); } catch (x) { return jsonOut_({ ok: false, error: 'json_sai' }); }
  return jsonOut_(handleRequest_(req));
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'config' || p.action === 'ping') return jsonOut_(handleRequest_({ action: p.action }));
  return jsonOut_({ ok: true, name: 'phuclongbooth api', version: PLB.VERSION });
}

/** Chạy hàm này MỘT LẦN trong trình soạn thảo (nút Run) để tạo sẵn các tab và quà mặc định, và cấp quyền. */
function setup() {
  var store = SheetsStore_();
  Object.keys(PLB.TABLES).forEach(function (t) { store.readAll(t); });
  PLB.handle(store, { action: 'config' }, { random: Math.random, adminPassword: ADMIN_PASSWORD, staffPin: STAFF_PIN });
  SpreadsheetApp.getActiveSpreadsheet().toast('Đã tạo xong các tab. Giờ bấm Deploy > New deployment > Web app.', 'Phúc Long booth', 8);
}


/* ===== PHẦN LÕI (không cần sửa) ===== */
/*
 * PLB core: bộ câu hỏi, luật kiểm tra phiếu, sinh mã khách, chọn quà và tính KPI.
 * Một nguồn duy nhất: file này chạy ở cả trình duyệt (chế độ demo, trang admin) và Google Apps Script.
 * Không sửa trực tiếp assets/core.js hay apps-script/Code.gs; sửa file này rồi chạy: node tools/build.js
 */
var PLB = (function () {
  'use strict';

  var VERSION = '1.0.0';

  /* ------------------------------------------------------------------ tiện ích */
  function str(v) { return v === null || v === undefined ? '' : String(v); }
  function num(v, d) { var n = parseFloat(v); return isFinite(n) ? n : (d === undefined ? 0 : d); }
  function truthy(v) { return v === true || v === 1 || v === '1' || v === 'true' || v === 'TRUE'; }
  function norm(s) {
    return str(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
  }
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in (b || {})) o[k] = b[k]; return o; }
  function pad(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; }
  function sanitize(s, max) {
    s = str(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
    if (max && s.length > max) s = s.slice(0, max);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // chặn công thức khi mở bằng Google Sheet / Excel
    return s;
  }
  function wilson(k, n) {
    if (!n) return [0, 0];
    var z = 1.96, p = k / n, d = 1 + z * z / n;
    var c = p + z * z / (2 * n), r = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return [Math.max(0, (c - r) / d), Math.min(1, (c + r) / d)];
  }
  function mean(a) { if (!a.length) return null; var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }

  /* ------------------------------------------------------------------ sự kiện */
  var EVENT = {
    ten: 'Ủ Vị Tâm Giao',
    thuong_hieu: 'Phúc Long',
    nhom: 'Nhóm 10',
    lop: '261_71BRAN40442 · ĐH Văn Lang',
    ngay: '17/12/2026'
  };

  /* ------------------------------------------------------------------ bộ câu hỏi */
  var LIKERT = [
    { v: 1, t: 'Hoàn toàn không đồng ý' }, { v: 2, t: 'Không đồng ý' }, { v: 3, t: 'Bình thường' },
    { v: 4, t: 'Đồng ý' }, { v: 5, t: 'Hoàn toàn đồng ý' }
  ];
  function o(v, t, x) { return merge({ v: v, t: t }, x); }
  var NONE = { fixed: true, exclusive: true };
  function Q(type, id, label, x) { return merge({ id: id, type: type, label: label, required: true }, x); }

  var ZONES = [o('cham_ngui', 'Chạm · Ngửi'), o('u', 'Ủ'), o('nem', 'Nếm'), o('giao', 'Giao')];
  function zonesWith(extra) { return ZONES.concat([extra]); }

  var SECTIONS = [
    {
      id: 'a', title: 'Về bạn', icon: '01',
      why: 'Để biết nhóm khách nào đã tham gia và so sánh với mẫu khảo sát giữa kỳ (Gen Z TP.HCM, 18–23 tuổi).',
      questions: [
        Q('text', 'tom', 'Nhắc đến trà hoặc cà phê, thương hiệu đầu tiên bạn nghĩ tới là gì?', {
          max: 60, min: 2, placeholder: 'Ghi một thương hiệu',
          kpi: 'Nhận biết đầu tiên (top-of-mind)',
          why: 'Đo nhận biết thương hiệu ngay sau trải nghiệm. Đặt ở đầu phiếu, trước mọi câu nhắc tên Phúc Long, để câu trả lời không bị gợi ý. So với mốc giữa kỳ: Phúc Long 40,6%, Highlands 28,4% (n=155).'
        }),
        Q('single', 'tuoi', 'Bạn thuộc nhóm tuổi nào?', {
          options: [o('duoi18', 'Dưới 18'), o('t18_22', '18–22'), o('t23_30', '23–30'), o('t31_45', '31–45'), o('t46', 'Trên 45')],
          kpi: 'Phân nhóm',
          why: 'Chia kết quả theo độ tuổi và đối chiếu với mẫu giữa kỳ 18–23. Khách dưới 18 không bị lưu phiếu (rủi ro R2 về dữ liệu cá nhân), vẫn được nhận mã quay.'
        }),
        Q('single', 'gioi_tinh', 'Giới tính của bạn?', {
          options: [o('nu', 'Nữ'), o('nam', 'Nam'), o('khac', 'Khác'), o('khong_noi', 'Không muốn nói', NONE)],
          kpi: 'Phân nhóm', why: 'So sánh cảm nhận giữa các nhóm khách. Có lựa chọn không muốn nói để không ép khách.'
        }),
        Q('single', 'nghe_nghiep', 'Hiện tại bạn là…', {
          options: [o('sv_vlu', 'Sinh viên Văn Lang'), o('sv_khac', 'Sinh viên trường khác'), o('di_lam', 'Đang đi làm'), o('khac', 'Khác')],
          kpi: 'Phân nhóm', why: 'Tách khách nội bộ lớp/trường với khách ngoài để đọc kết quả đúng ngữ cảnh (khách là người quen có thể chấm cao hơn).'
        }),
        Q('single', 'di_cung', 'Hôm nay bạn đến gian cùng ai?', {
          options: [o('mot_minh', 'Một mình'), o('ban_be', 'Với bạn bè'), o('nguoi_than', 'Với người thân'), o('dong_nghiep', 'Với đồng nghiệp')],
          kpi: 'Phân nhóm', why: 'Tâm giao là trải nghiệm đi cùng người khác; xem đi một mình hay đi cùng có khác biệt cảm nhận không.'
        }),
        Q('single', 'biet_pl', 'Trước hôm nay, bạn biết Phúc Long ở mức nào?', {
          options: [o('rat_ro', 'Biết rõ, hay uống'), o('co_nghe', 'Có nghe tên'), o('moi_biet', 'Hôm nay mới biết')],
          kpi: 'Nhận biết nền', why: 'Đối chiếu mốc giữa kỳ (99,4% biết thương hiệu) và tách khách đã quen thương hiệu với khách mới.'
        }),
        Q('single', 'tan_suat', 'Bạn uống Phúc Long thường xuyên đến đâu?', {
          options: [o('tuan', 'Từ 1 lần mỗi tuần'), o('thang', '1–3 lần mỗi tháng'), o('nam', 'Vài lần mỗi năm'), o('hiem', 'Hầu như không'), o('chua', 'Chưa bao giờ')],
          kpi: 'Hành vi nền', why: 'Biết gian tác động mạnh với khách thường xuyên hay khách ít uống; là biến phân tầng khi đọc K3, K4.'
        }),
        Q('multi', 'da_mua', 'Trong 3 tháng qua, bạn đã mua ở những thương hiệu nào?', {
          options: [o('phuclong', 'Phúc Long'), o('highlands', 'Highlands Coffee'), o('starbucks', 'Starbucks'), o('tch', 'The Coffee House'), o('cong', 'Cộng Cà Phê'), o('katinat', 'Katinat'), o('trasua', 'Quán trà sữa khác'), o('khac', 'Thương hiệu khác'), o('khong', 'Mình không mua trà/cà phê', NONE)],
          kpi: 'Hành vi nền', why: 'Đo mức dùng chung với đối thủ. Mẫu giữa kỳ cho thấy 80% người mua Phúc Long cũng mua Highlands.'
        }),
        Q('single', 'quan_nhat', 'Quán bạn ghé thường xuyên nhất?', {
          options: [o('phuclong', 'Phúc Long'), o('highlands', 'Highlands Coffee'), o('starbucks', 'Starbucks'), o('tch', 'The Coffee House'), o('cong', 'Cộng Cà Phê'), o('khac', 'Quán khác')],
          kpi: 'Hành vi nền', why: 'Xác định thương hiệu đang chiếm thói quen của khách để đọc mức độ chuyển dịch cảm nhận.'
        })
      ]
    },
    {
      id: 'b', title: 'Hành trình tại gian', icon: '02',
      why: 'Để biết bạn đã đi qua những gì. Hai câu có đáp án đúng giúp nhóm loại phiếu điền bừa, nên vui lòng nhớ lại thật chính xác.',
      questions: [
        Q('single', 'khu_dau', 'Khu đầu tiên bạn bước vào là khu nào?', {
          options: ZONES.concat([o('khong_nho', 'Mình không nhớ', { fixed: true })]), shuffle: true,
          correct: ['cham_ngui'], trap: { fail: ['u', 'nem', 'giao'] },
          kpi: 'Kiểm tra chất lượng phiếu',
          why: 'Câu kiểm tra. Khu đầu tiên luôn là Chạm · Ngửi. Chọn Ủ, Nếm hoặc Giao làm phiếu bị loại khỏi phân tích (chọn "Mình không nhớ" vẫn được giữ).'
        }),
        Q('multi', 'khu_di', 'Bạn đã đi qua những khu nào?', {
          options: ZONES.concat([o('khong', 'Mình chưa vào khu nào', NONE)]),
          kpi: 'K6 · Đi hết 4 khu',
          why: 'Tính tỷ lệ khách đi hết cả bốn khu. Chỉ tiêu K6 ≥ 85%. Đối chiếu với phiếu quan sát của người ghi chép.'
        }),
        Q('multi', 'hoat_dong', 'Bạn đã làm những gì tại gian? (chọn tất cả)', {
          options: [o('cham', 'Chạm, vò lá trà khô'), o('ngui', 'Ngửi hương trà khô'), o('nhin_tranh', 'Ngắm bức tường 5 tranh'), o('soi_guong', 'Soi gương'), o('xem_u', 'Xem người pha ủ trà'), o('uong', 'Uống thử trà'), o('hoi', 'Hỏi, trò chuyện với bạn đại sứ'), o('chup', 'Chụp ảnh hoặc quay video'), o('doc_la', 'Đọc thẻ lá, câu thương hiệu'), o('khong', 'Mình không làm gì đặc biệt', NONE)],
          kpi: 'K8 · Tương tác chủ động (tự khai)',
          why: 'Tự khai hành vi. K8 tự khai = khách chọn ít nhất 3 trong 4 hành vi mục tiêu: chạm, ngửi, xem pha ủ, uống thử. Chỉ tiêu ≥ 75%. Số đo chính thức vẫn là phiếu quan sát; số này để đối chiếu.'
        }),
        Q('single', 'tra_duoc_moi', 'Ly trà bạn được mời ở khu Nếm là…', {
          options: [o('o_long', 'Trà ô long'), o('oi_hong', 'Trà ổi hồng'), o('tra_sua', 'Trà sữa trân châu'), o('ca_phe', 'Cà phê'), o('nuoc_ngot', 'Nước ngọt có ga'), o('khong_nho', 'Mình không nhớ', { fixed: true })], shuffle: true,
          correct: ['o_long', 'oi_hong'], trap: { fail: ['tra_sua', 'ca_phe', 'nuoc_ngot'] },
          kpi: 'Kiểm tra chất lượng phiếu',
          why: 'Câu kiểm tra. Gian chỉ mời trà ô long và trà ổi hồng; chọn đồ uống không có tại gian làm phiếu bị loại.'
        }),
        Q('single', 'uong_thu', 'Bạn đã uống thử ly trà chưa?', {
          options: [o('het', 'Uống hết'), o('mot_phan', 'Uống một phần'), o('chua', 'Chưa uống')],
          kpi: 'Mức tham gia', why: 'Biết bao nhiêu khách thật sự nếm. Nếm là khoảnh khắc đỉnh của kịch bản, nên tỷ lệ này giải thích điểm cảm xúc.'
        }),
        Q('single', 'thoi_luong', 'Bạn thấy thời gian ở gian là…', {
          options: [o('qua_nhanh', 'Quá nhanh, chưa kịp cảm nhận'), o('vua', 'Vừa đủ'), o('hoi_dai', 'Hơi dài'), o('qua_dai', 'Quá dài')],
          kpi: 'Vận hành · nhịp 5 phút', why: 'Kiểm tra nhịp 5 phút (75 giây · 60 giây · 45 giây · 120 giây) có hợp lý để điều chỉnh nếu tổ chức lại.'
        }),
        Q('single', 'cho_doi', 'Bạn phải chờ bao lâu giữa các khu?', {
          options: [o('khong', 'Không phải chờ'), o('ngan', 'Dưới 2 phút'), o('vua', '2–5 phút'), o('lau', 'Trên 5 phút')],
          kpi: 'Vận hành · công suất', why: 'Kiểm tra điểm nghẽn. Công suất tính toán là 10 lượt, mỗi lượt tối đa 3 khách trong 50 phút.'
        })
      ]
    },
    {
      id: 'c', title: 'Bạn nhớ gì?', icon: '03',
      why: 'Để đo xem thông điệp của gian có đọng lại không. Trả lời theo trí nhớ của bạn, không có đúng hay sai.',
      questions: [
        Q('longtext', 'k1_ke_lai', 'Nếu kể lại cho một người bạn một câu về gian vừa rồi, bạn sẽ nói gì?', {
          min: 10, max: 400, placeholder: 'Viết bằng lời của bạn',
          kpi: 'K1 · Nhắc đúng thông điệp',
          why: 'Câu mở đo trí nhớ không gợi ý. Hai người mã hoá độc lập xem câu trả lời có nhắc đúng "Ủ vị tâm giao" hay "trà ngon cần thời gian ủ". Chỉ tiêu K1 ≥ 60% (mốc giữa kỳ 21,3%).'
        }),
        Q('single', 'thong_diep', 'Theo bạn, gian muốn nói điều gì nhất?', {
          options: [o('dung', 'Trà ngon cần thời gian ủ, tâm giao cũng vậy'), o('giam_gia', 'Phúc Long đang giảm giá'), o('nhanh', 'Trà pha thật nhanh, tiện lợi'), o('re', 'Trà Phúc Long rẻ hơn nơi khác'), o('chua_ro', 'Mình chưa rõ', { fixed: true })], shuffle: true, correct: ['dung'],
          kpi: 'K1 · Nhận ra thông điệp (có gợi ý)',
          why: 'Bản trắc nghiệm của K1, bổ sung cho câu mở. Có đáp án gợi ý nên tỷ lệ thường cao hơn câu mở; báo cáo cả hai để thấy chênh lệch giữa nhớ tự do và nhận ra.'
        }),
        Q('single', 'tam_giao', '"Tâm giao" theo bạn là gì?', {
          options: [o('dung', 'Người hiểu mình, hợp ý như bạn thân'), o('dam', 'Vị trà đậm'), o('qua', 'Quà tặng cho khách'), o('ten_tra', 'Tên một loại trà'), o('chua_ro', 'Mình chưa rõ', { fixed: true })], shuffle: true, correct: ['dung'],
          kpi: 'K1 · Hiểu lớp nghĩa "tâm giao"',
          why: 'Mốc giữa kỳ chỉ 21,3% (33/155) hiểu lớp nghĩa này. Câu hỏi đo gian có kéo được mức hiểu lên không.'
        }),
        Q('multi', 'cau_nho', 'Những câu nào bạn nhớ đã thấy hoặc nghe ở gian? (chọn tất cả)', {
          options: [o('ch_u', 'Trà ngon cần thời gian ủ. Tâm giao cũng vậy.'), o('ch_ngum', 'Ngụm đầu tiên, mời bạn uống thật chậm.'), o('ch_la', 'Mời bạn thử vận may của chiếc lá.'), o('ch_chao', 'Tâm giao xin chào.'), o('mo_1', 'Uống trà là cách nhanh nhất để thư giãn.'), o('mo_2', 'Mỗi ly trà, một câu chuyện đồng hành.'), o('khong', 'Mình không nhớ câu nào', NONE)], shuffle: true,
          kpi: 'K5 · Nhớ ngay sau trải nghiệm',
          why: 'Nhận diện có câu mồi. Bốn câu thật được dùng tại gian; hai câu mồi (mo_1, mo_2) chưa từng xuất hiện. K5 tính khách chọn ít nhất một câu thật và không chọn câu mồi. Chỉ tiêu ≥ 50%. K5 đo nhớ ngay trong buổi vì nhóm không theo dõi sau 7 ngày.'
        }),
        Q('single', 'nho_nhat', 'Câu nào đọng lại nhất với bạn?', {
          options: [o('ch_u', 'Trà ngon cần thời gian ủ. Tâm giao cũng vậy.'), o('ch_ngum', 'Ngụm đầu tiên, mời bạn uống thật chậm.'), o('ch_la', 'Mời bạn thử vận may của chiếc lá.'), o('ch_chao', 'Tâm giao xin chào.'), o('khong', 'Mình không nhớ câu nào', { fixed: true })], shuffle: true,
          kpi: 'K5 · Câu đọng lại nhất', why: 'Biết câu thương hiệu nào hiệu quả nhất để giữ lại hoặc nhấn mạnh.'
        })
      ]
    },
    {
      id: 'd', title: 'Phúc Long khác ở đâu?', icon: '04',
      why: 'Để biết khách có nhận ra tay nghề ủ trà thủ công, điều mà trước đây hầu như chưa ai nhận ra (mốc giữa kỳ 0/155).',
      questions: [
        Q('longtext', 'k2_khac', 'Ly trà Phúc Long vừa rồi khác trà ở quán khác ở điểm nào?', {
          min: 10, max: 400, placeholder: 'Viết bằng lời của bạn',
          kpi: 'K2 · Nhận ra tay nghề ủ',
          why: 'Câu mở đo nhận ra tay nghề ủ thủ công không gợi ý. Hai người mã hoá độc lập. Chỉ tiêu K2 ≥ 40% (mốc giữa kỳ 0/155).'
        }),
        Q('single', 'cach_lam', 'Theo bạn, ly trà này được làm như thế nào?', {
          options: [o('u_tay', 'Ủ bằng tay'), o('hang_loat', 'Làm sẵn hàng loạt'), o('may', 'Pha bằng máy'), o('chua_ro', 'Mình chưa rõ', { fixed: true })], shuffle: true, correct: ['u_tay'],
          kpi: 'K2 · Nhận ra tay nghề (có gợi ý)', why: 'Bản trắc nghiệm của K2; thứ tự đáp án được xáo ngẫu nhiên cho mỗi khách để đáp án đúng không luôn đứng đầu.'
        }),
        Q('multi', 'dau_hieu', 'Điều gì khiến bạn nghĩ như vậy? (chọn tất cả)', {
          options: [o('thay_pha', 'Thấy người pha ủ trà'), o('am_su', 'Ấm sứ, chén sứ'), o('mui_huong', 'Mùi hương lá trà khô'), o('loi_ke', 'Lời kể của bạn đại sứ'), o('khong', 'Mình không thấy dấu hiệu nào', NONE)], shuffle: true,
          kpi: 'K2 · Yếu tố truyền tải tay nghề', why: 'Biết chi tiết nào của gian khiến khách tin đây là trà ủ thủ công, để dồn công sức vào đúng chi tiết.'
        }),
        Q('single', 'khac_dt', 'So với trải nghiệm ở Highlands hoặc quán trà khác, Phúc Long qua gian này…', {
          options: [o('khac_nhieu', 'Khác nhiều'), o('khac_chut', 'Khác một chút'), o('nhu_nhau', 'Như nhau'), o('hon_ve_gan', 'Gần gũi hơn nhưng khác ở điểm khác'), o('khong_biet', 'Mình không biết', { fixed: true })],
          kpi: 'Khác biệt hoá', why: 'Vấn đề gốc của đề: khách mua cả Phúc Long và Highlands (80%) nên không thấy lý do gắn bó. Câu này đo gian có tạo khác biệt không.'
        })
      ]
    },
    {
      id: 'e', title: 'Cảm nhận chung', icon: '05',
      why: 'Để đo mức độ cảm nhận. Mỗi dòng chọn một mức từ 1 (hoàn toàn không đồng ý) đến 5 (hoàn toàn đồng ý).',
      questions: [
        Q('grid', 'cn', 'Bạn đồng ý đến đâu với từng ý sau?', {
          shuffleRows: true,
          rows: [
            { id: 'am_ap', t: 'Trải nghiệm làm mình thấy ấm áp, gần gũi', kpi: 'K3 · Điểm cảm xúc', why: 'K3. Trung bình dòng này, thang 1–5, chỉ tiêu ≥ 4,2. Dòng đo chính của tầng Cảm nhận.' },
            { id: 'khac_biet', t: 'Trải nghiệm này khác với những gì mình thường thấy ở quán trà, cà phê', why: 'Đo độ khác biệt cảm nhận, bổ sung cho câu khác Highlands.' },
            { id: 'dang_nho', t: 'Trải nghiệm này đáng nhớ', why: 'Đo độ đáng nhớ chủ quan, đối chiếu với K5 nhớ thật.' },
            { id: 'nv_than_thien', t: 'Các bạn đại sứ thân thiện, nhiệt tình', why: 'Đánh giá con người ở gian, yếu tố chính của cảm giác "tâm giao".' },
            { id: 'thoi_gian_ok', t: 'Thời lượng 5 phút là hợp lý', why: 'Đo nhịp trải nghiệm theo thang đồng ý, cùng câu thời lượng.' },
            { id: 'de_hieu', t: 'Mình dễ hiểu phải làm gì ở từng khu', why: 'Kiểm tra hướng dẫn và biển đứng có đủ rõ không.' },
            { id: 'dep', t: 'Gian trông đẹp và ấn tượng', why: 'Đánh giá thiết kế phông nền, bàn, đạo cụ.' },
            { id: 'dang_tin', t: 'Mình thấy trải nghiệm này chân thật, không gượng ép', why: 'Đo độ đáng tin, để biết khách có thấy đây chỉ là quảng cáo hay không.' },
            { id: 'hop_pl', t: 'Trải nghiệm này hợp với hình ảnh Phúc Long mình biết', why: 'Đo độ khớp với thương hiệu, tránh ý tưởng đẹp nhưng lệch nhận diện.' },
            { id: 'to_mo', t: 'Mình muốn biết thêm về cách Phúc Long làm trà', why: 'Đo mức tò mò, một chỉ báo sớm của gắn kết.' },
            { id: 'ru_ban', t: 'Mình sẽ rủ một người bạn đến Phúc Long', kpi: 'K4 · Sẵn lòng giới thiệu', why: 'K4. Tỷ lệ khách chọn 4–5 ở dòng này, chỉ tiêu ≥ 70%.' },
            { id: 'sach_se', t: 'Đồ uống và dụng cụ ở gian sạch sẽ, mình thấy an tâm', kpi: 'R4 · Vệ sinh', why: 'Theo dõi rủi ro vệ sinh (R4). Điểm thấp là tín hiệu cần xử lý ngay.' },
            { id: 'di_ung', t: 'Mình được thông tin rõ về nguyên liệu và lưu ý dị ứng', kpi: 'R3 · Sức khoẻ, dị ứng', why: 'Theo dõi rủi ro sức khoẻ, dị ứng (R3).' },
            { id: 'minh_bach', t: 'Mình hiểu đây là hoạt động học tập của sinh viên', kpi: 'R1 · Trung thực thông tin', why: 'Theo dõi rủi ro trung thực thông tin (R1): khách có biết đây là bài thi học tập, không phải quảng cáo chính thức không.' },
            { id: 'gai', t: 'Mình chưa hề tham gia trải nghiệm nào hôm nay', trap: { expect: 1 }, why: 'Dòng kiểm tra. Khách thật chọn "Hoàn toàn không đồng ý" (1). Chọn khác làm phiếu bị loại.' }
          ],
          kpi: 'K3, K4, rủi ro', why: 'Bảng đánh giá chung. Mỗi dòng có mục đích riêng, xem cột "Giải thích" từng dòng.'
        }),
        Q('scale10', 'nps_pl', 'Khả năng bạn giới thiệu Phúc Long cho bạn bè (0 = chắc chắn không, 10 = chắc chắn có)?', {
          kpi: 'NPS thương hiệu', why: 'Chỉ số NPS chuẩn: 9–10 là người giới thiệu, 7–8 trung lập, 0–6 người chê; NPS = %giới thiệu − %chê. Bổ sung cho K4.'
        }),
        Q('scale10', 'nps_gian', 'Khả năng bạn giới thiệu gian trải nghiệm này cho bạn bè (0–10)?', {
          kpi: 'NPS trải nghiệm', why: 'Tách đánh giá gian (ý tưởng, thực thi) khỏi đánh giá thương hiệu để biết điểm mạnh nằm ở đâu.'
        }),
        Q('multi', 'cam_xuc', 'Những từ nào mô tả đúng cảm xúc của bạn khi ở gian? (chọn tất cả)', {
          options: [o('am_ap', 'Ấm áp'), o('thu_gian', 'Thư giãn'), o('to_mo', 'Tò mò'), o('vui', 'Vui'), o('bat_ngo', 'Bất ngờ'), o('hoai_niem', 'Hoài niệm'), o('gan_gui', 'Gần gũi'), o('binh_thuong', 'Bình thường'), o('nham', 'Nhàm'), o('boi_roi', 'Bối rối'), o('voi', 'Bị thúc ép, vội vã')], shuffle: true,
          kpi: 'Hành trình cảm xúc', why: 'Bản đồ cảm xúc dùng cho slide hành trình cảm xúc; từ tiêu cực (nhàm, bối rối, vội vã) cho biết chỗ cần sửa.'
        }),
        Q('single', 'giac_quan', 'Giác quan nào đọng lại nhất với bạn?', {
          options: [o('thi_giac', 'Nhìn: màu sắc, bố cục'), o('khuu_giac', 'Ngửi: hương trà khô'), o('vi_giac', 'Nếm: vị trà'), o('xuc_giac', 'Chạm: lá trà, đạo cụ'), o('thinh_giac', 'Nghe: lời kể, tiếng rót trà')], shuffle: true,
          kpi: 'Trải nghiệm 5 giác quan', why: 'Gian hứa hẹn trải nghiệm đủ 5 giác quan; câu này cho biết giác quan nào thật sự mạnh nhất.'
        })
      ]
    },
    {
      id: 'f', title: 'Từng khu', icon: '06',
      why: 'Để biết khu nào làm tốt, khu nào cần sửa.',
      questions: [
        Q('grid', 'f_thich', 'Bạn thích từng khu đến đâu? (1 = không thích, 5 = rất thích)', {
          likert: [{ v: 1, t: 'Rất không thích' }, { v: 2, t: 'Không thích' }, { v: 3, t: 'Bình thường' }, { v: 4, t: 'Thích' }, { v: 5, t: 'Rất thích' }],
          rows: [
            { id: 'cham_ngui', t: 'Chạm · Ngửi', why: 'Điểm yêu thích khu 1 (75 giây).' },
            { id: 'u', t: 'Ủ', why: 'Điểm yêu thích khu 2 (60 giây).' },
            { id: 'nem', t: 'Nếm', why: 'Điểm yêu thích khu 3 (45 giây), khoảnh khắc đỉnh của kịch bản.' },
            { id: 'giao', t: 'Giao', why: 'Điểm yêu thích khu 4 (120 giây).' },
            { id: 'gai', t: 'Mình chưa bước vào khu nào trong gian', trap: { expect: 1 }, why: 'Dòng kiểm tra, khách thật chọn "Rất không thích" (1). Chọn khác làm phiếu bị loại.' }
          ],
          kpi: 'Đánh giá từng khu', why: 'Điểm hài lòng từng khu, nền để tính khu mạnh/yếu.'
        }),
        Q('grid', 'f_de_hieu', 'Mỗi khu dễ hiểu đến đâu? (1 = rất khó hiểu, 5 = rất dễ hiểu)', {
          likert: [{ v: 1, t: 'Rất khó hiểu' }, { v: 2, t: 'Khó hiểu' }, { v: 3, t: 'Bình thường' }, { v: 4, t: 'Dễ hiểu' }, { v: 5, t: 'Rất dễ hiểu' }],
          rows: [
            { id: 'cham_ngui', t: 'Chạm · Ngửi', why: 'Khách có biết phải làm gì ở khu 1.' },
            { id: 'u', t: 'Ủ', why: 'Khách có hiểu quá trình ủ ở khu 2.' },
            { id: 'nem', t: 'Nếm', why: 'Khách có hiểu cách nếm ba tầng vị ở khu 3.' },
            { id: 'giao', t: 'Giao', why: 'Khách có hiểu quét QR, khảo sát, vòng quay ở khu 4.' }
          ],
          kpi: 'Đánh giá từng khu', why: 'Điểm dễ hiểu từng khu; điểm thấp chỉ ra biển đứng hoặc lời dẫn cần sửa.'
        }),
        Q('single', 'khu_thich_nhat', 'Khu bạn thích nhất?', { options: zonesWith(o('khong', 'Không khu nào', { fixed: true })), kpi: 'Khu mạnh', why: 'Xếp hạng khu mạnh nhất; đối chiếu với điểm thích từng khu.' }),
        Q('single', 'khu_kho_hieu', 'Khu bạn thấy khó hiểu nhất?', { options: zonesWith(o('khong', 'Không khu nào', { fixed: true })), kpi: 'Khu yếu', why: 'Xếp hạng khu cần sửa nhất; đối chiếu với điểm dễ hiểu.' }),
        Q('single', 'khu_keo_dai', 'Khu nào bạn muốn ở lâu hơn?', { options: zonesWith(o('khong', 'Không khu nào', { fixed: true })), kpi: 'Phân bổ thời gian', why: 'Gợi ý chia lại 300 giây nếu tổ chức lần sau.' }),
        Q('single', 'khu_rut_ngan', 'Khu nào bạn thấy nên rút ngắn?', { options: zonesWith(o('khong', 'Không khu nào', { fixed: true })), kpi: 'Phân bổ thời gian', why: 'Cùng mục đích với câu trước, đo từ phía ngược lại.' }),
        Q('longtext', 'khoanh_khac', 'Khoảnh khắc đáng nhớ nhất của bạn tại gian là gì? (không bắt buộc)', { required: false, max: 400, kpi: 'Hành trình cảm xúc', why: 'Câu chuyện thật để trích dẫn trong báo cáo (khi khách cho phép).' })
      ]
    },
    {
      id: 'g', title: 'Sau trải nghiệm', icon: '07',
      why: 'Để biết hình ảnh và ý định của bạn với Phúc Long có đổi sau buổi hôm nay không.',
      questions: [
        Q('single', 'doi_pl', 'So với trước khi vào gian, Phúc Long đối với bạn…', {
          options: [o('gan_hon', 'Gần gũi hơn'), o('nhu_cu', 'Như cũ'), o('kem_gan', 'Kém gần gũi hơn'), o('chua_ro', 'Mình chưa rõ', { fixed: true })],
          kpi: 'Thay đổi cảm nhận', why: 'Đo trực tiếp mức thay đổi nhận thức do gian (không có nhóm đối chứng nên đây là tự đánh giá của khách).'
        }),
        Q('grid', 'thuoc_tinh', 'Sau gian, mình thấy Phúc Long…', {
          shuffleRows: true,
          rows: [
            { id: 'truyen_thong', t: 'Có truyền thống lâu đời', why: 'Gắn với "Since 1968" của thương hiệu.' },
            { id: 'thu_cong', t: 'Làm trà thủ công, tâm huyết', why: 'Thuộc tính trọng tâm của gian (tay nghề ủ).' },
            { id: 'gan_gui', t: 'Gần gũi, như người bạn', why: 'Thuộc tính "tâm giao".' },
            { id: 'hien_dai', t: 'Hiện đại, trẻ trung', why: 'Kiểm tra gian có làm thương hiệu cũ đi không.' },
            { id: 'chat_luong', t: 'Chất lượng trà tốt', why: 'Thuộc tính công năng (tầng dưới của CBBE).' },
            { id: 'dang_gia', t: 'Xứng đáng với giá tiền', why: 'Kiểm tra cảm nhận giá trị.' }
          ],
          kpi: 'Hình ảnh thương hiệu', why: 'Ma trận thuộc tính hình ảnh thương hiệu sau trải nghiệm, nền cho tháp CBBE (tầng Hình ảnh, Đánh giá).'
        }),
        Q('single', 'y_dinh_ghe', 'Sau buổi hôm nay, bạn có dự định ghé Phúc Long trong 2 tuần tới không?', {
          options: [o('chac_chan', 'Chắc chắn có'), o('co_the', 'Có thể'), o('chua', 'Chưa chắc'), o('khong', 'Không')],
          kpi: 'Ý định hành vi', why: 'Chỉ báo ý định mua/ghé quán, bổ sung cho K4.'
        }),
        Q('multi', 'y_dinh_thu', 'Bạn muốn thử loại nào khi ghé Phúc Long? (chọn tất cả)', {
          options: [o('o_long', 'Trà ô long'), o('oi_hong', 'Trà ổi hồng'), o('lai', 'Trà lài'), o('den', 'Trà đen'), o('chanh', 'Trà chanh'), o('tra_sua', 'Trà sữa'), o('khac', 'Món khác'), o('khong', 'Chưa muốn thử', NONE)], shuffle: true,
          kpi: 'Ý định hành vi', why: 'Biết sản phẩm nào được gian kéo quan tâm.'
        }),
        Q('single', 'tra_them', 'Bạn sẵn sàng trả thêm bao nhiêu cho một ly trà ủ tay?', {
          options: [o('khong', 'Không trả thêm'), o('them5', 'Thêm khoảng 5%'), o('them10', 'Thêm khoảng 10%'), o('them20', 'Thêm khoảng 20%'), o('tren20', 'Thêm trên 20%')],
          kpi: 'Giá trị cảm nhận', why: 'Đo giá trị cảm nhận của tay nghề thủ công bằng mức sẵn lòng trả thêm.'
        }),
        Q('multi', 'chia_se', 'Bạn sẽ chia sẻ trải nghiệm này ở đâu? (chọn tất cả)', {
          options: [o('tiktok', 'TikTok'), o('facebook', 'Facebook'), o('instagram', 'Instagram'), o('zalo', 'Zalo'), o('truc_tiep', 'Kể trực tiếp với bạn bè'), o('khong', 'Mình sẽ không chia sẻ', NONE)], shuffle: true,
          kpi: 'Lan toả', why: 'Biết kênh khách sẵn sàng lan toả để chọn kênh truyền thông.'
        })
      ]
    },
    {
      id: 'h', title: 'Góp ý', icon: '08',
      why: 'Phần cuối. Những ý kiến của bạn giúp nhóm sửa trải nghiệm.',
      questions: [
        Q('longtext', 'thich_nhat', 'Điều bạn thích nhất ở gian?', { min: 5, max: 400, kpi: 'Điểm mạnh', why: 'Điều khách thích, dùng cho phần điểm mạnh trong báo cáo.' }),
        Q('longtext', 'cai_thien', 'Một điều bạn muốn nhóm cải thiện?', { min: 5, max: 400, kpi: 'Cần cải thiện', why: 'Danh sách việc cần sửa, ưu tiên theo số khách nêu.' }),
        Q('multi', 'kho_chiu', 'Có điều gì khiến bạn chưa thoải mái? (chọn tất cả)', {
          options: [o('dong', 'Gian chật, đông'), o('on', 'Ồn'), o('nong', 'Nước nóng, sợ bỏng'), o('ve_sinh', 'Lo vệ sinh'), o('kho_hieu', 'Khó hiểu hướng dẫn'), o('cho_lau', 'Phải chờ lâu'), o('khac', 'Điều khác'), o('khong', 'Không có gì', NONE)],
          kpi: 'Rủi ro · an toàn, vệ sinh', why: 'Theo dõi rủi ro R3, R4, R6 (hoà nhập, an toàn, vệ sinh) từ phía khách.'
        }),
        Q('single', 'cho_phep_trich', 'Nhóm có thể trích dẫn ẩn danh góp ý của bạn trong báo cáo không?', {
          options: [o('co', 'Có, ẩn danh'), o('khong', 'Không')],
          kpi: 'Đạo đức dữ liệu', why: 'Chỉ trích dẫn nguyên văn câu trả lời của khách chọn "Có".'
        }),
        Q('longtext', 'ghi_chu', 'Điều gì khác bạn muốn nhắn nhóm? (không bắt buộc)', { required: false, max: 400, kpi: 'Góp ý khác', why: 'Chỗ cho ý kiến ngoài bộ câu hỏi.' })
      ]
    }
  ];

  var META_FIELDS = [
    ['id', 'Mã phiếu (KS001, KS002…)', 'Định danh phiếu, nối với mã khách.'],
    ['nop_luc_at', 'Thời điểm nộp (ISO, giờ UTC)', 'Biết phiếu thuộc lượt nào của buổi 10:00–10:50.'],
    ['thoi_luong_giay', 'Số giây làm phiếu', 'Phát hiện phiếu điền quá nhanh (dưới 60 giây bị loại).'],
    ['giay_tung_buoc', 'Số giây từng bước (a:…|b:…)', 'Xem bước nào làm khách lâu, bước nào bỏ.'],
    ['thiet_bi', 'Loại thiết bị (ios, android, may_tinh)', 'Kiểm tra giao diện chạy tốt trên máy khách.'],
    ['man_hinh', 'Kích thước màn hình', 'Xử lý lỗi hiển thị nếu có.'],
    ['nguon', 'Nguồn truy cập (tham số ?src=)', 'Phân biệt các mã QR nếu dán nhiều chỗ.'],
    ['ma_khach', 'Mã khách 6 số cấp sau phiếu', 'Nối phiếu với lượt quay quà.'],
    ['hop_le', 'Phiếu hợp lệ (1/0) theo luật tự động', 'Chỉ phiếu hợp lệ vào phân tích KPI.'],
    ['ly_do_loai', 'Lý do loại', 'Giải thích vì sao phiếu bị loại (câu gài sai, điền quá nhanh, câu mở vô nghĩa).'],
    ['co_nhac', 'Cờ cảnh báo mềm', 'Phiếu nghi vấn nhưng vẫn giữ: điền hơi nhanh, chọn một mức cho mọi dòng, hai câu mở giống nhau.'],
    ['hop_le_admin', 'Admin ghi đè (giu/loai)', 'Người phụ trách quyết định cuối cùng với phiếu tranh cãi.'],
    ['ma_hoa_k1', 'Mã hoá K1 do người (dung/mot_phan/sai)', 'Kết quả hai người mã hoá độc lập cho câu mở K1.'],
    ['ma_hoa_k2', 'Mã hoá K2 do người (dung/sai)', 'Kết quả hai người mã hoá độc lập cho câu mở K2.'],
    ['ghi_chu_admin', 'Ghi chú admin', 'Ghi chú nội bộ khi xử lý phiếu.']
  ];

  /* ------------------------------------------------------------------ tra cứu schema */
  var QINDEX = {}, SECT_OF = {};
  (function () {
    for (var i = 0; i < SECTIONS.length; i++) for (var j = 0; j < SECTIONS[i].questions.length; j++) {
      var q = SECTIONS[i].questions[j]; QINDEX[q.id] = q; SECT_OF[q.id] = SECTIONS[i].id;
    }
  })();

  function fieldName(qid, rowId) { return rowId ? qid + '__' + rowId : qid; }
  function fieldsOf(q) {
    if (q.type === 'grid') return q.rows.map(function (r) { return fieldName(q.id, r.id); });
    return [q.id];
  }
  function allQuestions() { var a = []; SECTIONS.forEach(function (s) { s.questions.forEach(function (q) { a.push(q); }); }); return a; }
  function surveyHeaders() {
    var h = [];
    META_FIELDS.forEach(function (m) { h.push(m[0]); });
    h.splice(8, 0, 'dong_y');
    allQuestions().forEach(function (q) { h = h.concat(fieldsOf(q)); });
    return h;
  }

  var TABLES = {
    KhaoSat: surveyHeaders(),
    MaKhach: ['ma', 'trang_thai', 'loai', 'tao_luc_at', 'khao_sat_id', 'qua_id', 'qua_ten', 'quay_luc_at', 'da_trao', 'trao_luc_at', 'nonce'],
    QuaTang: ['id', 'ten', 'mau', 'ban_dau', 'con_lai', 'trong_so', 'vo_han', 'la_qua', 'bat', 'thu_tu'],
    VongQuay: ['stt', 'luc_at', 'ma', 'qua_id', 'qua_ten', 'con_lai_sau', 'su_kien'],
    CaiDat: ['khoa', 'gia_tri'],
    NhatKy: ['luc_at', 'ai', 'hanh_dong', 'chi_tiet']
  };

  var DEFAULT_PRIZES = [
    { id: 'mk', ten: 'Móc khóa', mau: '#A15D3F', ban_dau: 10, con_lai: 10, trong_so: 10, vo_han: 0, la_qua: 1, bat: 1, thu_tu: 1 },
    { id: 'oh', ten: 'Trà ổi hồng', mau: '#E26D86', ban_dau: 5, con_lai: 5, trong_so: 5, vo_han: 0, la_qua: 1, bat: 1, thu_tu: 2 },
    { id: 'tc', ten: 'Trà chanh', mau: '#C3B72F', ban_dau: 5, con_lai: 5, trong_so: 5, vo_han: 0, la_qua: 1, bat: 1, thu_tu: 3 },
    { id: 'ml', ten: 'Chúc may mắn lần sau', mau: '#016836', ban_dau: 0, con_lai: 0, trong_so: 10, vo_han: 1, la_qua: 0, bat: 1, thu_tu: 4 }
  ];
  var DEFAULT_SETTINGS = { khach_bat_dau: '', khach_du_kien: '24', cho_phep_nop: '1' };

  /* ------------------------------------------------------------------ kiểm tra & chấm phiếu */
  function optionValues(q) { return (q.options || []).map(function (x) { return x.v; }); }

  function validateAnswers(a) {
    var errors = {}, clean = {};
    allQuestions().forEach(function (q) {
      var v = a ? a[q.id] : undefined;
      if (q.type === 'single') {
        v = str(v);
        if (!v) { if (q.required) errors[q.id] = 'Chưa trả lời'; return; }
        if (optionValues(q).indexOf(v) < 0) { errors[q.id] = 'Lựa chọn không hợp lệ'; return; }
        clean[q.id] = v;
      } else if (q.type === 'multi') {
        var arr = Object.prototype.toString.call(v) === '[object Array]' ? v.map(str) : [];
        var seen = {}, ok = true, out = [];
        arr.forEach(function (x) { if (!seen[x]) { seen[x] = 1; if (optionValues(q).indexOf(x) < 0) ok = false; else out.push(x); } });
        if (!ok) { errors[q.id] = 'Lựa chọn không hợp lệ'; return; }
        if (!out.length) { if (q.required) errors[q.id] = 'Chưa trả lời'; return; }
        clean[q.id] = out;
      } else if (q.type === 'text' || q.type === 'longtext') {
        v = sanitize(v, q.max || 400);
        if (!v) { if (q.required) errors[q.id] = 'Chưa trả lời'; return; }
        if (q.min && v.length < q.min) { errors[q.id] = 'Vui lòng viết ít nhất ' + q.min + ' ký tự'; return; }
        clean[q.id] = v;
      } else if (q.type === 'scale10') {
        var n = (v === '' || v === null || v === undefined) ? NaN : Number(v);
        if (!isFinite(n)) { if (q.required) errors[q.id] = 'Chưa trả lời'; return; }
        if (n < 0 || n > 10 || Math.floor(n) !== n) { errors[q.id] = 'Giá trị không hợp lệ'; return; }
        clean[q.id] = n;
      } else if (q.type === 'grid') {
        var g = v && typeof v === 'object' ? v : {}, row = {}, miss = false;
        q.rows.forEach(function (r) {
          var x = g[r.id], m = (x === '' || x === null || x === undefined) ? NaN : Number(x);
          if (!isFinite(m) || m < 1 || m > 5 || Math.floor(m) !== m) miss = true; else row[r.id] = m;
        });
        if (miss) { errors[q.id] = 'Còn dòng chưa chọn'; return; }
        clean[q.id] = row;
      }
    });
    return { ok: Object.keys(errors).length === 0, errors: errors, clean: clean };
  }

  function isJunk(s) {
    var t = norm(s);
    if (t.length < 8) return true;
    if (!/[a-z]/.test(t)) return true;
    var uniq = {}, i, c = 0;
    for (i = 0; i < t.length; i++) if (!uniq[t[i]]) { uniq[t[i]] = 1; c++; }
    if (c <= 3) return true;
    if (/^(khong biet|ko biet|k biet|khong co gi|khong co|binh thuong|ok|tot|hay|khong)\b.{0,6}$/.test(t)) return true;
    return false;
  }

  function evaluate(clean, meta) {
    var hard = [], soft = [];
    allQuestions().forEach(function (q) {
      if (q.type === 'single' && q.trap && q.trap.fail && q.trap.fail.indexOf(clean[q.id]) >= 0) hard.push('gai_' + q.id);
      if (q.type === 'grid') q.rows.forEach(function (r) {
        if (r.trap && clean[q.id] && clean[q.id][r.id] !== r.trap.expect) hard.push('gai_' + q.id + '_' + r.id);
      });
    });
    var j1 = isJunk(clean.k1_ke_lai), j2 = isJunk(clean.k2_khac);
    if (j1 && j2) hard.push('hai_cau_mo_vo_nghia'); else if (j1 || j2) soft.push('mot_cau_mo_ngan');
    if (norm(clean.k1_ke_lai) && norm(clean.k1_ke_lai) === norm(clean.k2_khac)) soft.push('hai_cau_mo_giong_nhau');
    var dur = num(meta && meta.thoi_luong_giay, 0);
    if (dur && dur < 60) hard.push('qua_nhanh_duoi_60s'); else if (dur && dur < 150) soft.push('nhanh_duoi_150s');
    // chọn một mức cho mọi dòng (không tính dòng gài)
    var vals = [];
    ['cn', 'thuoc_tinh'].forEach(function (id) {
      var q = QINDEX[id];
      q.rows.forEach(function (r) { if (!r.trap && clean[id]) vals.push(clean[id][r.id]); });
    });
    if (vals.length > 8) {
      var same = vals.every(function (x) { return x === vals[0]; });
      if (same) soft.push('chon_mot_muc_moi_dong');
    }
    return { hop_le: hard.length === 0, ly_do_loai: hard, co_nhac: soft };
  }

  function flattenAnswers(clean) {
    var f = {};
    allQuestions().forEach(function (q) {
      var v = clean[q.id];
      if (v === undefined) return;
      if (q.type === 'multi') f[q.id] = v.join('|');
      else if (q.type === 'grid') q.rows.forEach(function (r) { f[fieldName(q.id, r.id)] = v[r.id]; });
      else f[q.id] = v;
    });
    return f;
  }
  function unflattenRow(r) {
    var out = {};
    META_FIELDS.forEach(function (m) { out[m[0]] = r[m[0]] === undefined ? '' : r[m[0]]; });
    out.dong_y = r.dong_y === undefined ? '' : r.dong_y;
    allQuestions().forEach(function (q) {
      if (q.type === 'multi') { var s = str(r[q.id]); out[q.id] = s ? s.split('|') : []; }
      else if (q.type === 'grid') { var g = {}; q.rows.forEach(function (x) { var c = r[fieldName(q.id, x.id)]; g[x.id] = (c === '' || c === undefined) ? null : num(c); }); out[q.id] = g; }
      else if (q.type === 'scale10') out[q.id] = (r[q.id] === '' || r[q.id] === undefined) ? null : num(r[q.id]);
      else out[q.id] = str(r[q.id]);
    });
    return out;
  }

  /* ------------------------------------------------------------------ mã hoá tự động câu mở (gợi ý) */
  function autoK1(text) {
    var t = norm(text);
    if (!t) return '';
    if (/tam giao|u vi\b|can thoi gian|\bu\b.*thoi gian|thoi gian.*\bu\b/.test(t)) return 'dung';
    if (/\bu\b|thoi gian|cham rai|thu cong|tu tu|nhe nhang|thu gian|am ap|gan gui/.test(t)) return 'mot_phan';
    return 'sai';
  }
  function autoK2(text) {
    var t = norm(text);
    if (!t) return '';
    if (/\bu\b|u tay|u tra|thu cong|bang tay|tu tay|pha tay|tu pha|can thoi gian|tam huyet|nhin thay pha|tung chut/.test(t)) return 'dung';
    return 'sai';
  }
  function autoBrand(text) {
    var t = norm(text);
    if (/phuc long|\bpl\b|phuclong/.test(t)) return 'phuclong';
    if (/highland/.test(t)) return 'highlands';
    if (/starbuck/.test(t)) return 'starbucks';
    if (/coffee house|\btch\b/.test(t)) return 'tch';
    if (/\bcong\b/.test(t)) return 'cong';
    if (/katinat/.test(t)) return 'katinat';
    return 'khac';
  }
  function finalK1(r) { return r.ma_hoa_k1 ? r.ma_hoa_k1 : autoK1(r.k1_ke_lai); }
  function finalK2(r) { return r.ma_hoa_k2 ? r.ma_hoa_k2 : autoK2(r.k2_khac); }
  function isValid(r) {
    if (r.hop_le_admin === 'giu') return true;
    if (r.hop_le_admin === 'loai') return false;
    return truthy(r.hop_le);
  }

  /* ------------------------------------------------------------------ KPI */
  var KPIS = [
    { id: 'K1', layer: 'Hiểu', name: 'Nhắc đúng thông điệp "Ủ vị tâm giao"', target: 0.60, unit: 'pct', baseline: '21,3% (33/155, giữa kỳ)', formula: 'Phiếu hợp lệ có câu mở k1_ke_lai được mã hoá "dung" ÷ phiếu hợp lệ (người mã hoá nếu có, nếu chưa thì gợi ý tự động).' },
    { id: 'K2', layer: 'Hiểu', name: 'Nhận ra tay nghề ủ thủ công', target: 0.40, unit: 'pct', baseline: '0% (0/155, giữa kỳ)', formula: 'Phiếu hợp lệ có câu mở k2_khac được mã hoá "dung" ÷ phiếu hợp lệ.' },
    { id: 'K3', layer: 'Cảm nhận', name: 'Điểm cảm xúc ấm áp, gần gũi', target: 4.2, unit: 'mean5', baseline: 'chưa có', formula: 'Trung bình dòng cn__am_ap (thang 1–5) của phiếu hợp lệ.' },
    { id: 'K4', layer: 'Cảm nhận', name: 'Sẵn lòng giới thiệu', target: 0.70, unit: 'pct', baseline: 'chưa có', formula: 'Phiếu hợp lệ chọn 4 hoặc 5 ở dòng cn__ru_ban ÷ phiếu hợp lệ.' },
    { id: 'K5', layer: 'Nhớ', name: 'Nhớ ngay sau trải nghiệm', target: 0.50, unit: 'pct', baseline: 'chưa có', formula: 'Phiếu hợp lệ chọn ít nhất 1 câu thật và không chọn câu mồi ở cau_nho ÷ phiếu hợp lệ.' },
    { id: 'K6', layer: 'Hành vi', name: 'Đi hết 4 khu', target: 0.85, unit: 'pct', baseline: 'chưa có', formula: 'Phiếu hợp lệ chọn đủ Chạm·Ngửi, Ủ, Nếm, Giao ở khu_di ÷ phiếu hợp lệ.' },
    { id: 'K7', layer: 'Hành vi', name: 'Tỷ lệ phản hồi khảo sát', target: 0.80, unit: 'pct', baseline: 'chưa có', formula: 'Phiếu hợp lệ ÷ số khách bắt đầu (sổ đếm của người điều phối, nhập ở tab Tổng quan).' },
    { id: 'K8', layer: 'Hành vi', name: 'Tương tác chủ động (tự khai)', target: 0.75, unit: 'pct', baseline: 'chưa có', formula: 'Phiếu hợp lệ chọn ≥ 3 trong 4 hành vi (chạm, ngửi, xem pha ủ, uống thử) ÷ phiếu hợp lệ. Số chính thức lấy từ phiếu quan sát.' }
  ];
  var REAL_SENT = ['ch_u', 'ch_ngum', 'ch_la', 'ch_chao'];
  var DECOYS = ['mo_1', 'mo_2'];

  function statusFor(value, target, n) {
    if (value === null || value === undefined || !n) return 'chua_co';
    if (value >= target) return 'dat';
    if (value >= target * 0.8) return 'gan_dat';
    return 'chua_dat';
  }

  function analyze(rowsRaw, settings) {
    settings = settings || {};
    var rows = rowsRaw.map(function (r) { return r.__parsed ? r : r; });
    var valid = rows.filter(isValid);
    var n = valid.length;
    function pctKpi(def, k, denom) {
      var d = denom === undefined ? n : denom, v = d ? k / d : null;
      return { id: def.id, layer: def.layer, name: def.name, target: def.target, unit: def.unit, baseline: def.baseline, formula: def.formula, k: k, n: d, value: v, ci: d ? wilson(k, d) : null, status: statusFor(v, def.target, d) };
    }
    var res = {}, i;
    var cnt = { K1: 0, K2: 0, K4: 0, K5: 0, K6: 0, K8: 0 }, k3 = [];
    valid.forEach(function (r) {
      if (finalK1(r) === 'dung') cnt.K1++;
      if (finalK2(r) === 'dung') cnt.K2++;
      if (r.cn && r.cn.ru_ban >= 4) cnt.K4++;
      if (r.cn && r.cn.am_ap) k3.push(r.cn.am_ap);
      var cn = r.cau_nho || [];
      var real = cn.filter(function (x) { return REAL_SENT.indexOf(x) >= 0; }).length;
      var dec = cn.filter(function (x) { return DECOYS.indexOf(x) >= 0; }).length;
      if (real >= 1 && dec === 0) cnt.K5++;
      var kd = r.khu_di || [];
      if (['cham_ngui', 'u', 'nem', 'giao'].every(function (z) { return kd.indexOf(z) >= 0; })) cnt.K6++;
      var hd = r.hoat_dong || [];
      if (['cham', 'ngui', 'xem_u', 'uong'].filter(function (z) { return hd.indexOf(z) >= 0; }).length >= 3) cnt.K8++;
    });
    var out = [];
    KPIS.forEach(function (def) {
      var item;
      if (def.id === 'K3') {
        var m = mean(k3);
        item = { id: def.id, layer: def.layer, name: def.name, target: def.target, unit: def.unit, baseline: def.baseline, formula: def.formula, k: null, n: k3.length, value: m, ci: null, status: statusFor(m, def.target, k3.length) };
      } else if (def.id === 'K7') {
        var started = num(settings.khach_bat_dau, 0);
        item = pctKpi(def, n, started);
        item.value = started ? Math.min(1, n / started) : null;
        item.ci = started ? wilson(Math.min(n, started), started) : null;
        item.status = statusFor(item.value, def.target, started);
        item.note = started ? '' : 'Nhập "số khách bắt đầu" (sổ đếm) để tính K7.';
      } else item = pctKpi(def, cnt[def.id]);
      out.push(item);
    });
    var k1 = out[0], others = out.slice(1), okOthers = others.filter(function (x) { return x.status === 'dat'; }).length;
    var overall = { k1_dat: k1.status === 'dat', so_kpi_con_lai_dat: okOthers, thanh_cong: k1.status === 'dat' && okOthers >= 4, chi_xu_huong: n < 30 };

    // NPS
    function nps(id) {
      var v = valid.map(function (r) { return r[id]; }).filter(function (x) { return x !== null && x !== undefined && x !== ''; });
      if (!v.length) return null;
      var p = v.filter(function (x) { return x >= 9; }).length, d = v.filter(function (x) { return x <= 6; }).length;
      return { n: v.length, nps: Math.round((p - d) / v.length * 100), promoters: p, passives: v.length - p - d, detractors: d };
    }
    // top-of-mind
    var tom = {};
    valid.forEach(function (r) { var b = autoBrand(r.tom); tom[b] = (tom[b] || 0) + 1; });
    var counts = { tong_phieu: rows.length, hop_le: n, bi_loai: rows.length - n, co_nhac: rows.filter(function (r) { return str(r.co_nhac); }).length };
    return { kpis: out, overall: overall, nps_pl: nps('nps_pl'), nps_gian: nps('nps_gian'), tom: tom, counts: counts, k1_trac_nghiem: valid.length ? valid.filter(function (r) { return r.thong_diep === 'dung'; }).length / valid.length : null, k2_trac_nghiem: valid.length ? valid.filter(function (r) { return r.cach_lam === 'u_tay'; }).length / valid.length : null };
  }

  function distribution(q, rows) {
    var valid = rows.filter(isValid), out = { id: q.id, n: 0, items: [] }, i;
    if (q.type === 'single' || q.type === 'multi') {
      var c = {};
      (q.options || []).forEach(function (x) { c[x.v] = 0; });
      valid.forEach(function (r) {
        var v = r[q.id]; if (q.type === 'single') v = v ? [v] : [];
        if (v && v.length) { out.n++; v.forEach(function (x) { c[x] = (c[x] || 0) + 1; }); }
      });
      out.items = (q.options || []).map(function (x) { return { v: x.v, t: x.t, k: c[x.v] || 0, p: out.n ? (c[x.v] || 0) / out.n : 0 }; });
    } else if (q.type === 'scale10') {
      var vals = valid.map(function (r) { return r[q.id]; }).filter(function (x) { return x !== null && x !== ''; });
      out.n = vals.length; out.mean = mean(vals);
      for (i = 0; i <= 10; i++) { var k = vals.filter(function (x) { return x === i; }).length; out.items.push({ v: i, t: String(i), k: k, p: vals.length ? k / vals.length : 0 }); }
    } else if (q.type === 'grid') {
      out.rows = q.rows.filter(function (r) { return !r.trap; }).map(function (r) {
        var vals = valid.map(function (x) { return x[q.id] ? x[q.id][r.id] : null; }).filter(function (x) { return x !== null && x !== undefined; });
        var top2 = vals.filter(function (x) { return x >= 4; }).length;
        var dist = [1, 2, 3, 4, 5].map(function (s) { return vals.filter(function (x) { return x === s; }).length; });
        return { id: r.id, t: r.t, n: vals.length, mean: mean(vals), top2: vals.length ? top2 / vals.length : null, dist: dist };
      });
      out.n = out.rows.length ? out.rows[0].n : 0;
    } else {
      out.n = valid.filter(function (r) { return str(r[q.id]); }).length;
    }
    return out;
  }

  /* ------------------------------------------------------------------ quà tặng & vòng quay */
  function normPrize(p, i) {
    var vo = truthy(p.vo_han);
    return {
      id: str(p.id), ten: sanitize(p.ten, 40), mau: /^#[0-9a-fA-F]{6}$/.test(str(p.mau)) ? str(p.mau) : '#016836',
      ban_dau: Math.max(0, Math.floor(num(p.ban_dau, 0))), con_lai: vo ? 0 : Math.max(0, Math.floor(num(p.con_lai, 0))),
      trong_so: Math.max(0, num(p.trong_so, 1)), vo_han: vo ? 1 : 0, la_qua: truthy(p.la_qua) ? 1 : 0,
      bat: truthy(p.bat) ? 1 : 0, thu_tu: Math.floor(num(p.thu_tu, i + 1))
    };
  }
  function readPrizes(store) {
    var list = store.readAll('QuaTang').map(normPrize);
    list.sort(function (a, b) { return a.thu_tu - b.thu_tu; });
    return list;
  }
  function available(p) { return truthy(p.bat) && (truthy(p.vo_han) || p.con_lai > 0) && p.trong_so > 0; }
  function pickPrize(prizes, rnd) {
    var av = prizes.filter(available), tot = 0, i;
    if (!av.length) return null;
    av.forEach(function (p) { tot += p.trong_so; });
    var x = rnd() * tot;
    for (i = 0; i < av.length; i++) { x -= av[i].trong_so; if (x < 0) return av[i]; }
    return av[av.length - 1];
  }
  function publicPrize(p) {
    return { id: p.id, ten: p.ten, mau: p.mau, con_lai: p.vo_han ? null : p.con_lai, vo_han: truthy(p.vo_han) ? 1 : 0, la_qua: p.la_qua, bat: p.bat, het: !available(p) };
  }
  function buildSlices(prizes, min) {
    var list = prizes.filter(function (p) { return truthy(p.bat); });
    if (!list.length) return [];
    var rounds = Math.max(1, Math.ceil((min || 8) / list.length)), out = [], r, i;
    for (r = 0; r < rounds; r++) for (i = 0; i < list.length; i++) out.push(list[i].id);
    return out;
  }

  /* ------------------------------------------------------------------ xử lý yêu cầu */
  function nowIso(ctx) { return ctx.now ? ctx.now() : new Date().toISOString(); }
  function log(store, ctx, who, act, detail) {
    store.append('NhatKy', { luc_at: nowIso(ctx), ai: who, hanh_dong: act, chi_tiet: sanitize(detail, 500) });
  }
  function getSettings(store) {
    var s = merge(DEFAULT_SETTINGS, {});
    store.readAll('CaiDat').forEach(function (r) { s[str(r.khoa)] = str(r.gia_tri); });
    return s;
  }
  function setSetting(store, k, v) {
    if (!store.update('CaiDat', 'khoa', k, { gia_tri: str(v) })) store.append('CaiDat', { khoa: k, gia_tri: str(v) });
  }
  function seed(store) {
    if (!store.readAll('QuaTang').length) DEFAULT_PRIZES.forEach(function (p) { store.append('QuaTang', p); });
    Object.keys(DEFAULT_SETTINGS).forEach(function (k) {
      var found = store.readAll('CaiDat').filter(function (r) { return str(r.khoa) === k; }).length;
      if (!found) store.append('CaiDat', { khoa: k, gia_tri: DEFAULT_SETTINGS[k] });
    });
  }
  function normCode(c) {
    var s = str(c).replace(/\D/g, '');
    if (!s || s.length > 6) return '';
    return s;
  }
  function newCode(codes, ctx) {
    var used = {}, i;
    codes.forEach(function (c) { used[str(c.ma)] = 1; });
    for (i = 0; i < 2000; i++) {
      var c = String(100000 + Math.floor(ctx.random() * 900000));
      if (!used[c]) return c;
    }
    throw new Error('Không tạo được mã mới');
  }
  function err(code, message) { return { ok: false, error: code, message: message || code }; }
  function resultOf(rec, prizes) {
    var p = prizes.filter(function (x) { return x.id === str(rec.qua_id); })[0];
    return { id: str(rec.qua_id), ten: str(rec.qua_ten) || (p ? p.ten : ''), la_qua: p ? p.la_qua : 1, mau: p ? p.mau : '#016836' };
  }

  function cmpStr(a, b) {
    a = str(a); b = str(b);
    var d = a.length ^ b.length, i;
    for (i = 0; i < a.length && i < b.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }
  function checkAdmin(store, req, ctx) {
    var pw = str(ctx.adminPassword);
    if (!pw || pw === 'DOI_MAT_KHAU') return err('chua_dat_mat_khau', 'Chưa đặt mật khẩu admin trong Code.gs (ADMIN_PASSWORD).');
    var s = getSettings(store), nowMs = ctx.nowMs ? ctx.nowMs() : Date.now();
    var lockUntil = num(s.khoa_den, 0);
    if (lockUntil > nowMs) return err('bi_khoa', 'Nhập sai nhiều lần, thử lại sau ít phút.');
    if (!cmpStr(req.password, pw)) {
      var fails = num(s.sai_lien_tiep, 0) + 1;
      setSetting(store, 'sai_lien_tiep', fails);
      if (fails >= 8) { setSetting(store, 'khoa_den', nowMs + 5 * 60 * 1000); setSetting(store, 'sai_lien_tiep', 0); }
      return err('sai_mat_khau', 'Mật khẩu không đúng.');
    }
    if (num(s.sai_lien_tiep, 0)) setSetting(store, 'sai_lien_tiep', 0);
    return null;
  }
  function checkPin(req, ctx) {
    if (ctx.staffPin && !cmpStr(req.pin, ctx.staffPin)) return err('sai_pin', 'Mã PIN quầy không đúng.');
    return null;
  }

  function doSubmit(store, req, ctx) {
    var s = getSettings(store);
    if (s.cho_phep_nop === '0') return err('dong_phieu', 'Khảo sát đang tạm đóng.');
    var nonce = sanitize(req.nonce, 64);
    if (!nonce) return err('thieu_nonce');
    var codes = store.readAll('MaKhach');
    var dup = codes.filter(function (c) { return str(c.nonce) === nonce; })[0];
    if (dup) return { ok: true, code: str(dup.ma), repeat: true };
    var at = nowIso(ctx);
    if (req.mode === 'duoi18') {
      var c18 = newCode(codes, ctx);
      store.append('MaKhach', { ma: c18, trang_thai: 'chua_quay', loai: 'duoi18', tao_luc_at: at, khao_sat_id: '', nonce: nonce });
      return { ok: true, code: c18 };
    }
    var v = validateAnswers(req.answers || {});
    if (!v.ok) return { ok: false, error: 'phieu_thieu', message: 'Phiếu còn thiếu hoặc sai.', errors: v.errors };
    if (v.clean.tuoi === 'duoi18') return err('duoi18', 'Khách dưới 18 không lưu phiếu.');
    var meta = req.meta || {};
    var ev = evaluate(v.clean, { thoi_luong_giay: meta.thoi_luong_giay });
    var rows = store.readAll('KhaoSat'), maxN = 0;
    rows.forEach(function (r) { var m = /^KS(\d+)$/.exec(str(r.id)); if (m) maxN = Math.max(maxN, parseInt(m[1], 10)); });
    var sid = 'KS' + pad(maxN + 1, 3);
    var code = newCode(codes, ctx);
    var row = flattenAnswers(v.clean);
    row.id = sid; row.nop_luc_at = at; row.dong_y = '1';
    row.thoi_luong_giay = Math.max(0, Math.floor(num(meta.thoi_luong_giay, 0)));
    row.giay_tung_buoc = sanitize(meta.giay_tung_buoc, 120);
    row.thiet_bi = sanitize(meta.thiet_bi, 20);
    row.man_hinh = sanitize(meta.man_hinh, 20);
    row.nguon = sanitize(meta.nguon, 40);
    row.ma_khach = code;
    row.hop_le = ev.hop_le ? 1 : 0;
    row.ly_do_loai = ev.ly_do_loai.join(',');
    row.co_nhac = ev.co_nhac.join(',');
    store.append('KhaoSat', row);
    store.append('MaKhach', { ma: code, trang_thai: 'chua_quay', loai: 'khao_sat', tao_luc_at: at, khao_sat_id: sid, nonce: nonce });
    return { ok: true, code: code };
  }

  function doCheck(store, req, ctx) {
    var pe = checkPin(req, ctx); if (pe) return pe;
    var code = normCode(req.code);
    if (!code) return err('ma_sai_dinh_dang', 'Mã gồm tối đa 6 chữ số.');
    var rec = store.readAll('MaKhach').filter(function (c) { return str(c.ma) === code; })[0];
    if (!rec) return { ok: true, state: 'khong_ton_tai', code: code };
    var prizes = readPrizes(store);
    if (str(rec.trang_thai) === 'huy') return { ok: true, state: 'huy', code: code };
    if (str(rec.trang_thai) === 'da_quay') {
      return { ok: true, state: 'da_quay', code: code, prize: resultOf(rec, prizes), quay_luc: str(rec.quay_luc_at), da_trao: truthy(rec.da_trao) };
    }
    return { ok: true, state: 'chua_quay', code: code };
  }

  function doSpin(store, req, ctx) {
    var pe = checkPin(req, ctx); if (pe) return pe;
    var code = normCode(req.code);
    if (!code) return err('ma_sai_dinh_dang', 'Mã gồm tối đa 6 chữ số.');
    var rec = store.readAll('MaKhach').filter(function (c) { return str(c.ma) === code; })[0];
    if (!rec) return err('khong_ton_tai', 'Không có mã này.');
    var prizes = readPrizes(store);
    if (str(rec.trang_thai) === 'huy') return err('ma_bi_huy', 'Mã này đã bị huỷ.');
    if (str(rec.trang_thai) === 'da_quay') {
      return { ok: true, already: true, prize: resultOf(rec, prizes), quay_luc: str(rec.quay_luc_at), da_trao: truthy(rec.da_trao), prizes: prizes.map(publicPrize) };
    }
    var p = pickPrize(prizes, ctx.random);
    if (!p) return err('het_qua', 'Vòng quay không còn ô nào để quay. Báo admin.');
    var left = p.con_lai;
    if (!truthy(p.vo_han)) { left = p.con_lai - 1; store.update('QuaTang', 'id', p.id, { con_lai: left }); }
    var at = nowIso(ctx);
    store.update('MaKhach', 'ma', code, { trang_thai: 'da_quay', quay_luc_at: at, qua_id: p.id, qua_ten: p.ten });
    var stt = store.readAll('VongQuay').length + 1;
    store.append('VongQuay', { stt: stt, luc_at: at, ma: code, qua_id: p.id, qua_ten: p.ten, con_lai_sau: truthy(p.vo_han) ? '' : left, su_kien: 'quay' });
    var after = readPrizes(store);
    return { ok: true, already: false, prize: { id: p.id, ten: p.ten, la_qua: p.la_qua, mau: p.mau }, prizes: after.map(publicPrize) };
  }

  function handle(store, req, ctx) {
    req = req || {}; ctx = ctx || {};
    if (!ctx.random) ctx.random = Math.random;
    var act = str(req.action);
    try {
      var guard;
      if (act === 'ping') return { ok: true, version: VERSION };
      if (act === 'config') {
        seed(store);
        var s0 = getSettings(store);
        return { ok: true, version: VERSION, prizes: readPrizes(store).map(publicPrize), need_pin: !!ctx.staffPin, cho_phep_nop: s0.cho_phep_nop !== '0', event: EVENT };
      }
      if (act === 'submit') { seed(store); return doSubmit(store, req, ctx); }
      if (act === 'check') return doCheck(store, req, ctx);
      if (act === 'spin') { seed(store); return doSpin(store, req, ctx); }
      if (act === 'claim') {
        guard = checkPin(req, ctx); if (guard) return guard;
        var cc = normCode(req.code);
        if (!store.update('MaKhach', 'ma', cc, { da_trao: req.da_trao === false ? '' : '1', trao_luc_at: req.da_trao === false ? '' : nowIso(ctx) })) return err('khong_ton_tai');
        return { ok: true };
      }
      if (act.indexOf('a_') === 0) {
        guard = checkAdmin(store, req, ctx); if (guard) return guard;
        seed(store);
        return adminAction(store, act, req, ctx);
      }
      return err('khong_ho_tro', 'Hành động không được hỗ trợ.');
    } catch (e) {
      return err('loi_may_chu', String(e && e.message ? e.message : e));
    }
  }

  function adminAction(store, act, req, ctx) {
    var who = 'admin';
    if (act === 'a_login') return { ok: true };
    if (act === 'a_overview') {
      var surveys = store.readAll('KhaoSat').map(unflattenRow);
      return {
        ok: true, now: nowIso(ctx), version: VERSION, surveys: surveys, codes: store.readAll('MaKhach'),
        spins: store.readAll('VongQuay'), prizes: readPrizes(store), settings: getSettings(store),
        log: store.readAll('NhatKy').slice(-150).reverse()
      };
    }
    if (act === 'a_prizes_save') {
      var inp = Object.prototype.toString.call(req.prizes) === '[object Array]' ? req.prizes : null;
      if (!inp || !inp.length) return err('thieu_du_lieu', 'Danh sách quà trống.');
      var used = {}, list = [], i;
      for (i = 0; i < inp.length; i++) {
        var p = normPrize(inp[i], i);
        if (!p.ten) return err('ten_trong', 'Có ô quà chưa có tên.');
        if (!p.id || used[p.id]) p.id = 'q' + (Date.now() % 100000) + i;
        used[p.id] = 1; list.push(p);
      }
      if (!list.some(function (p) { return available(p); })) return err('khong_co_o_quay', 'Phải có ít nhất một ô còn có thể quay (đang bật, còn quà hoặc vô hạn, trọng số > 0).');
      var before = readPrizes(store);
      store.writeAll('QuaTang', list);
      var diffs = [];
      list.forEach(function (n) {
        var o = before.filter(function (b) { return b.id === n.id; })[0];
        if (!o) diffs.push('thêm "' + n.ten + '" ×' + (n.vo_han ? '∞' : n.con_lai));
        else {
          if (o.con_lai !== n.con_lai) diffs.push(n.ten + ': còn ' + o.con_lai + '→' + n.con_lai);
          if (o.trong_so !== n.trong_so) diffs.push(n.ten + ': trọng số ' + o.trong_so + '→' + n.trong_so);
          if (o.ten !== n.ten) diffs.push('đổi tên ' + o.ten + '→' + n.ten);
          if (o.bat !== n.bat) diffs.push(n.ten + ': ' + (n.bat ? 'bật' : 'tắt'));
        }
      });
      before.forEach(function (b) { if (!used[b.id]) diffs.push('xoá "' + b.ten + '"'); });
      log(store, ctx, who, 'sua_qua', diffs.join('; ') || 'lưu không đổi');
      return { ok: true, prizes: list };
    }
    if (act === 'a_survey_update') {
      var patch = {}, rq = req.patch || {};
      if (rq.hop_le_admin !== undefined) patch.hop_le_admin = ['giu', 'loai', ''].indexOf(str(rq.hop_le_admin)) >= 0 ? str(rq.hop_le_admin) : '';
      if (rq.ma_hoa_k1 !== undefined) patch.ma_hoa_k1 = ['dung', 'mot_phan', 'sai', ''].indexOf(str(rq.ma_hoa_k1)) >= 0 ? str(rq.ma_hoa_k1) : '';
      if (rq.ma_hoa_k2 !== undefined) patch.ma_hoa_k2 = ['dung', 'sai', ''].indexOf(str(rq.ma_hoa_k2)) >= 0 ? str(rq.ma_hoa_k2) : '';
      if (rq.ghi_chu_admin !== undefined) patch.ghi_chu_admin = sanitize(rq.ghi_chu_admin, 300);
      if (!store.update('KhaoSat', 'id', str(req.id), patch)) return err('khong_ton_tai');
      log(store, ctx, who, 'sua_phieu', str(req.id) + ' ' + JSON.stringify(patch));
      return { ok: true };
    }
    if (act === 'a_survey_delete') {
      var sid = str(req.id), srow = store.readAll('KhaoSat').filter(function (r) { return str(r.id) === sid; })[0];
      if (!srow) return err('khong_ton_tai');
      store.remove('KhaoSat', 'id', sid);
      log(store, ctx, who, 'xoa_phieu', sid + ' (mã ' + str(srow.ma_khach) + ' giữ nguyên)');
      return { ok: true };
    }
    if (act === 'a_code_create') {
      var codes = store.readAll('MaKhach'), c = newCode(codes, ctx);
      store.append('MaKhach', { ma: c, trang_thai: 'chua_quay', loai: 'admin', tao_luc_at: nowIso(ctx), khao_sat_id: '', nonce: 'admin-' + c });
      log(store, ctx, who, 'cap_ma_thu_cong', c + ' ' + sanitize(req.ly_do, 100));
      return { ok: true, code: c };
    }
    if (act === 'a_code_cancel') {
      var cx = normCode(req.code);
      if (!store.update('MaKhach', 'ma', cx, { trang_thai: 'huy' })) return err('khong_ton_tai');
      log(store, ctx, who, 'huy_ma', cx); return { ok: true };
    }
    if (act === 'a_spin_void') {
      var cv = normCode(req.code), rec = store.readAll('MaKhach').filter(function (x) { return str(x.ma) === cv; })[0];
      if (!rec) return err('khong_ton_tai');
      if (str(rec.trang_thai) !== 'da_quay') return err('chua_quay', 'Mã này chưa quay.');
      var pr = readPrizes(store).filter(function (x) { return x.id === str(rec.qua_id); })[0];
      if (pr && !truthy(pr.vo_han)) store.update('QuaTang', 'id', pr.id, { con_lai: pr.con_lai + 1 });
      store.update('MaKhach', 'ma', cv, { trang_thai: 'chua_quay', qua_id: '', qua_ten: '', quay_luc_at: '', da_trao: '', trao_luc_at: '' });
      store.append('VongQuay', { stt: store.readAll('VongQuay').length + 1, luc_at: nowIso(ctx), ma: cv, qua_id: str(rec.qua_id), qua_ten: str(rec.qua_ten), con_lai_sau: pr && !truthy(pr.vo_han) ? pr.con_lai + 1 : '', su_kien: 'huy_luot_quay' });
      log(store, ctx, who, 'huy_luot_quay', cv + ' hoàn 1 "' + str(rec.qua_ten) + '"');
      return { ok: true };
    }
    if (act === 'a_settings_save') {
      var st = req.settings || {};
      ['khach_bat_dau', 'khach_du_kien', 'cho_phep_nop'].forEach(function (k) {
        if (st[k] !== undefined) setSetting(store, k, sanitize(st[k], 20));
      });
      log(store, ctx, who, 'sua_cai_dat', JSON.stringify(st));
      return { ok: true, settings: getSettings(store) };
    }
    if (act === 'a_reset_demo') {
      return err('khong_ho_tro', 'Chỉ dùng ở chế độ demo.');
    }
    return err('khong_ho_tro', 'Hành động admin không được hỗ trợ.');
  }

  /* ------------------------------------------------------------------ xuất */
  var api = {
    VERSION: VERSION, EVENT: EVENT, SECTIONS: SECTIONS, META_FIELDS: META_FIELDS, TABLES: TABLES, KPIS: KPIS, LIKERT: LIKERT,
    DEFAULT_PRIZES: DEFAULT_PRIZES, DEFAULT_SETTINGS: DEFAULT_SETTINGS, QINDEX: QINDEX, SECT_OF: SECT_OF,
    allQuestions: allQuestions, fieldsOf: fieldsOf, fieldName: fieldName, validateAnswers: validateAnswers, evaluate: evaluate,
    flattenAnswers: flattenAnswers, unflattenRow: unflattenRow, isJunk: isJunk, autoK1: autoK1, autoK2: autoK2, autoBrand: autoBrand,
    finalK1: finalK1, finalK2: finalK2, isValid: isValid, analyze: analyze, distribution: distribution, wilson: wilson,
    pickPrize: pickPrize, available: available, buildSlices: buildSlices, publicPrize: publicPrize, handle: handle,
    norm: norm, sanitize: sanitize, statusFor: statusFor
  };
  return api;
})();

