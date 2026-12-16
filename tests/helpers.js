const PLB = require('../src/core.js');

// Kho dữ liệu trong bộ nhớ, cùng giao diện với SheetsStore
function memStore() {
  const t = {};
  const get = (n) => (t[n] = t[n] || []);
  return {
    t,
    readAll: (n) => get(n).map((r) => Object.assign({}, r)),
    append: (n, o) => { get(n).push(Object.assign({}, o)); },
    update: (n, k, v, patch) => { const r = get(n).find((x) => String(x[k]) === String(v)); if (!r) return false; Object.assign(r, patch); return true; },
    remove: (n, k, v) => { const i = get(n).findIndex((x) => String(x[k]) === String(v)); if (i < 0) return false; get(n).splice(i, 1); return true; },
    writeAll: (n, rows) => { t[n] = rows.map((r) => Object.assign({}, r)); }
  };
}

// Tạo bộ trả lời tốt (khách thật)
function goodAnswers(over) {
  const a = {};
  PLB.allQuestions().forEach((q) => {
    if (q.type === 'single') a[q.id] = (q.correct && q.correct[0]) || q.options[0].v;
    else if (q.type === 'multi') a[q.id] = [q.options[0].v];
    else if (q.type === 'text') a[q.id] = 'Phúc Long';
    else if (q.type === 'longtext') a[q.id] = q.required ? 'Trà ngon cần thời gian ủ, tâm giao cũng vậy nhé.' : '';
    else if (q.type === 'scale10') a[q.id] = 9;
    else if (q.type === 'grid') { a[q.id] = {}; q.rows.forEach((r, i) => { a[q.id][r.id] = r.trap ? r.trap.expect : 3 + (i % 3); }); }
  });
  a.tuoi = 't18_22';
  a.tom = 'Phúc Long';
  a.khu_di = ['cham_ngui', 'u', 'nem', 'giao'];
  a.hoat_dong = ['cham', 'ngui', 'xem_u', 'uong'];
  a.cau_nho = ['ch_u', 'ch_ngum'];
  a.k2_khac = 'Trà được ủ bằng tay chậm rãi, thấy người pha.';
  a.cn.am_ap = 5; a.cn.ru_ban = 5;
  return Object.assign(a, over || {});
}

function ctxWith(extra) {
  let seed = 12345;
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  let n = 0;
  return Object.assign({ random: rnd, now: () => new Date(Date.UTC(2026, 11, 17, 3, 0, n++)).toISOString(), adminPassword: 'mat-khau-thu', staffPin: '' }, extra || {});
}

module.exports = { PLB, memStore, goodAnswers, ctxWith };
