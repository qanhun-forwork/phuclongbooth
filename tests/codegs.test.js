// Chạy file Code.gs thật với SpreadsheetApp / LockService / ContentService giả để kiểm tra bộ chuyển Google Sheet.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8').replace("var ADMIN_PASSWORD = 'DOI_MAT_KHAU';", "var ADMIN_PASSWORD = 'mk-test';");
const { goodAnswers } = require('./helpers.js');

function makeBook() {
  const sheets = {};
  const mk = (name) => {
    const g = []; // g[r][c]
    let fmt = {};
    const sh = {
      name, grid: g,
      getLastRow: () => g.length, getLastColumn: () => g.reduce((m, r) => Math.max(m, r.length), 0), getMaxRows: () => 1000,
      setFrozenRows() {}, deleteRow: (n) => { g.splice(n - 1, 1); },
      appendRow: (arr) => { g.push(arr.slice()); },
      getRange(r, c, nr, nc) {
        nr = nr || 1; nc = nc || 1;
        const api = {
          getValues: () => { const o = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) row.push(((g[r - 1 + i] || [])[c - 1 + j]) === undefined ? '' : g[r - 1 + i][c - 1 + j]); o.push(row); } return o; },
          setValues: (v) => { for (let i = 0; i < v.length; i++) { g[r - 1 + i] = g[r - 1 + i] || []; for (let j = 0; j < v[i].length; j++) g[r - 1 + i][c - 1 + j] = v[i][j]; } return api; },
          setValue: (x) => { g[r - 1] = g[r - 1] || []; g[r - 1][c - 1] = x; return api; },
          clearContent: () => { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) if (g[r - 1 + i]) g[r - 1 + i][c - 1 + j] = ''; return api; },
          setFontWeight: () => api, setBackground: () => api, setFontColor: () => api, setNumberFormat: () => api
        };
        return api;
      }
    };
    return sh;
  };
  return {
    getSheetByName: (n) => sheets[n] || null,
    insertSheet: (n) => (sheets[n] = mk(n)),
    toast() {}, sheets
  };
}

const book = makeBook();
let locks = 0, unlocks = 0;
const sandbox = {
  SpreadsheetApp: { getActiveSpreadsheet: () => book },
  LockService: { getScriptLock: () => ({ waitLock: () => locks++, releaseLock: () => unlocks++ }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ t, setMimeType() { return this; }, getContent() { return t; } }) },
  console, Math, Date, JSON
};
vm.createContext(sandbox);
vm.runInContext(src + '\n;this.__api = { doPost, doGet, setup, PLB };', sandbox);
const { doPost, doGet, setup } = sandbox.__api;
const post = (o) => JSON.parse(doPost({ postData: { contents: JSON.stringify(o) } }).getContent());

let n = 0; const ok = (name) => { n++; console.log('  ok  ' + name); };

setup();
assert(['KhaoSat', 'MaKhach', 'QuaTang', 'VongQuay', 'CaiDat', 'NhatKy'].every((t) => book.sheets[t])); ok('setup tạo đủ 6 tab');
assert.strictEqual(book.sheets.QuaTang.grid.length, 5); ok('quà mặc định đã nạp (4 ô)');

const cfg = JSON.parse(doGet({ parameter: { action: 'config' } }).getContent());
assert(cfg.ok && cfg.prizes.length === 4); ok('doGet config');

const r = post({ action: 'submit', nonce: 'a1', answers: goodAnswers(), meta: { thoi_luong_giay: 500, thiet_bi: 'ios' } });
assert(r.ok && /^\d{6}$/.test(r.code), JSON.stringify(r)); ok('nộp phiếu qua Code.gs, trả mã 6 số');
assert.strictEqual(book.sheets.KhaoSat.grid.length, 2);
const hdr = book.sheets.KhaoSat.grid[0], row = book.sheets.KhaoSat.grid[1];
assert.strictEqual(row[hdr.indexOf('id')], 'KS001'); assert.strictEqual(row[hdr.indexOf('hop_le')], 1); assert.strictEqual(String(row[hdr.indexOf('ma_khach')]), r.code); ok('cột Sheet khớp header');

const r2 = post({ action: 'submit', nonce: 'a1', answers: goodAnswers(), meta: { thoi_luong_giay: 500 } });
assert(r2.repeat && r2.code === r.code && book.sheets.KhaoSat.grid.length === 2); ok('nonce chống gửi trùng');

const sp = post({ action: 'spin', code: r.code });
assert(sp.ok && sp.prize.id); ok('quay: ' + sp.prize.ten);
const sp2 = post({ action: 'spin', code: r.code }); assert(sp2.already && sp2.prize.id === sp.prize.id); ok('quay lần 2 trả kết quả cũ');

// mã là số có thể bị Sheets lưu thành number: vẫn phải tra đúng
book.sheets.MaKhach.grid.forEach((rw, i) => { if (i > 0) rw[0] = Number(rw[0]); });
assert.strictEqual(post({ action: 'check', code: r.code }).state, 'da_quay'); ok('mã lưu kiểu số vẫn tra được');

for (let i = 0; i < 60; i++) { const c = post({ action: 'submit', nonce: 'x' + i, mode: 'duoi18' }).code; post({ action: 'spin', code: c }); }
const q = {}; book.sheets.QuaTang.grid.slice(1).forEach((rw) => { q[rw[0]] = rw[4]; });
assert(q.mk >= 0 && q.oh >= 0 && q.tc >= 0, JSON.stringify(q)); assert.strictEqual(q.mk + q.oh + q.tc, 0); ok('sau 61 lượt: kho về 0, không âm ' + JSON.stringify(q));

assert.strictEqual(post({ action: 'a_overview', password: 'sai' }).error, 'sai_mat_khau'); ok('admin sai mật khẩu bị chặn');
const ov = post({ action: 'a_overview', password: 'mk-test' });
assert(ov.ok && ov.surveys.length === 1 && ov.codes.length === 61 && ov.surveys[0].khu_di.length === 4); ok('admin overview đọc lại đúng kiểu dữ liệu');
assert(ov.codes.every((c) => typeof c.ma === 'string' || typeof c.ma === 'number'));

const prizes = ov.prizes.map((p) => (p.id === 'mk' ? Object.assign({}, p, { con_lai: 4 }) : p));
assert(post({ action: 'a_prizes_save', password: 'mk-test', prizes }).ok);
assert.strictEqual(post({ action: 'config' }).prizes.find((p) => p.id === 'mk').con_lai, 4); ok('admin nạp lại 4 móc khóa');
assert(unlocks === locks && locks > 0); ok('mọi thao tác ghi đều lấy và nhả khoá (' + locks + ')');

assert.strictEqual(post({ action: 'a_login', password: 'x' }).ok, false);
const bad = JSON.parse(doPost({ postData: { contents: '{hỏng' } }).getContent()); assert.strictEqual(bad.error, 'json_sai'); ok('JSON hỏng không làm sập');
console.log('\n' + n + ' kiểm tra Code.gs đạt');
