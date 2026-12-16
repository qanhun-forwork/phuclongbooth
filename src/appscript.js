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
