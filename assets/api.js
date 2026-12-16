/* Lớp gọi API: Google Apps Script (thật) hoặc kho localStorage (demo). */
(function () {
  var cfg = window.PLB_CONFIG || {};
  var qs = new URLSearchParams(location.search);
  var demo = !cfg.API_URL || qs.get('demo') === '1';
  var KEY = 'plb_demo_db_v1';

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }
  function demoStore(db) {
    var get = function (n) { return (db[n] = db[n] || []); };
    return {
      readAll: function (n) { return get(n).map(function (r) { return Object.assign({}, r); }); },
      append: function (n, o) { get(n).push(Object.assign({}, o)); },
      update: function (n, k, v, p) { var r = get(n).filter(function (x) { return String(x[k]) === String(v); })[0]; if (!r) return false; Object.assign(r, p); return true; },
      remove: function (n, k, v) { var a = get(n), i = a.map(function (x) { return String(x[k]); }).indexOf(String(v)); if (i < 0) return false; a.splice(i, 1); return true; },
      writeAll: function (n, rows) { db[n] = rows.map(function (r) { return Object.assign({}, r); }); }
    };
  }
  function demoCall(payload) {
    var db = load(), res;
    if (payload.action === 'a_reset_demo') {
      if (payload.password !== 'demo') res = { ok: false, error: 'sai_mat_khau', message: 'Mật khẩu demo là: demo' };
      else { localStorage.removeItem(KEY); res = { ok: true }; }
    } else {
      res = PLB.handle(demoStore(db), payload, { random: Math.random, adminPassword: 'demo', staffPin: '' });
      save(db);
    }
    return new Promise(function (ok) { setTimeout(function () { ok(res); }, 250); });
  }

  function remote(payload) {
    return fetch(cfg.API_URL, {
      method: 'POST', redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.text(); }).then(function (t) {
      try { return JSON.parse(t); } catch (e) { throw new Error('Máy chủ trả về dữ liệu lạ'); }
    });
  }

  window.PLBApi = {
    demo: demo,
    call: function (action, data, opts) {
      var payload = Object.assign({ action: action }, data || {});
      if (demo) return demoCall(payload);
      var tries = (opts && opts.retries) || 0;
      function attempt(n) {
        return remote(payload).catch(function (e) {
          if (n < tries) return new Promise(function (r) { setTimeout(r, 1200 * (n + 1)); }).then(function () { return attempt(n + 1); });
          return { ok: false, error: 'mang', message: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.' };
        });
      }
      return attempt(0);
    },
    banner: function () {
      if (!demo || document.querySelector('.demo-banner')) return;
      var b = document.createElement('div');
      b.className = 'demo-banner';
      b.textContent = 'CHẾ ĐỘ DEMO · dữ liệu chỉ nằm trong trình duyệt này · mật khẩu admin: demo';
      document.body.insertBefore(b, document.body.firstChild);
    }
  };
})();
