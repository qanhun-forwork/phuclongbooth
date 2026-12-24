/* Giao diện khảo sát dạng từng bước, tối ưu cho điện thoại. */
(function () {
  var app = document.getElementById('app');
  var SECT = PLB.SECTIONS;
  var DRAFT = 'plb_draft_v1';
  var qs = new URLSearchParams(location.search);
  var state = { view: 'intro', step: 0, ans: {}, errors: {}, t0: 0, stepT: {}, stepStart: 0, nonce: '', order: {}, consent: false, busy: false, code: '', msg: '' };

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rid() { return 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- lưu nháp ---------- */
  function saveDraft() {
    try { localStorage.setItem(DRAFT, JSON.stringify({ ans: state.ans, step: state.step, nonce: state.nonce, order: state.order, t0: state.t0, stepT: state.stepT, consent: state.consent, view: state.view, code: state.code })); } catch (e) {}
  }
  function loadDraft() {
    try {
      var d = JSON.parse(localStorage.getItem(DRAFT));
      if (d && d.t0 && Date.now() - d.t0 < 6 * 3600 * 1000) {
        if (d.view === 'done' && d.code) { state.view = 'done'; state.code = d.code; return; }
        if (d.view === 'form') { state.ans = d.ans || {}; state.step = d.step || 0; state.nonce = d.nonce; state.order = d.order || {}; state.t0 = d.t0; state.stepT = d.stepT || {}; state.consent = true; state.view = 'form'; }
      }
    } catch (e) {}
  }
  function clearDraft() { try { localStorage.removeItem(DRAFT); } catch (e) {} }

  /* ---------- thứ tự ngẫu nhiên giữ cố định trong phiên ---------- */
  function orderFor(q) {
    if (state.order[q.id]) return state.order[q.id];
    var ids;
    if (q.type === 'grid') ids = (q.shuffleRows ? shuffleKeep(q.rows, function (r) { return !!r.trap; }) : q.rows).map(function (r) { return r.id; });
    else if (q.shuffle) ids = shuffleKeep(q.options, function (o) { return !!o.fixed; }).map(function (o) { return o.v; });
    else ids = (q.options || []).map(function (o) { return o.v; });
    state.order[q.id] = ids;
    return ids;
  }
  function shuffleKeep(list, isFixed) {
    var free = list.filter(function (x) { return !isFixed(x); }), fixed = list.filter(isFixed);
    return shuffle(free).concat(fixed);
  }

  /* ---------- vẽ ---------- */
  function render() {
    window.scrollTo(0, 0);
    if (state.view === 'intro') return renderIntro();
    if (state.view === 'under18') return renderUnder18();
    if (state.view === 'done') return renderDone();
    return renderForm();
  }

  function renderIntro() {
    app.innerHTML =
      '<div class="hero"><img class="logo" src="assets/logo.png" alt="Phúc Long"><h1>Ủ Vị Tâm Giao</h1>' +
      '<p>Cảm ơn bạn đã ghé gian Phúc Long. Hãy dành vài phút kể cho nhóm nghe cảm nhận của bạn.</p>' +
      '<img class="booth" src="assets/booth.jpg" alt="Gian trải nghiệm Ủ Vị Tâm Giao"></div>' +
      '<div class="wrap">' +
      '<div class="card"><h2>Trước khi bắt đầu</h2>' +
      '<div class="perks"><span>Khoảng 8–12 phút</span><span>Ẩn danh</span><span>Nhận mã quay quà</span></div>' +
      '<p class="muted" style="margin-top:0">Khảo sát này là hoạt động học tập của nhóm sinh viên (Nhóm 2, lớp 261_71BRAN40442_05, Đại học Văn Lang), không phải khảo sát chính thức của Phúc Long. ' +
      'Nhóm không hỏi tên, số điện thoại hay email. Câu trả lời chỉ dùng để viết báo cáo môn học.</p>' +
      '<p class="muted">Vui lòng trả lời thật lòng, kể cả khi điều đó không dễ nghe. Có vài câu kiểm tra trí nhớ, nên bạn hãy nhớ lại thật kỹ.</p>' +
      '<label class="checkrow"><input type="checkbox" id="consent"' + (state.consent ? ' checked' : '') + '><span>Mình đồng ý để nhóm dùng câu trả lời ẩn danh này cho báo cáo môn học. Nếu mình dưới 18 tuổi, nhóm sẽ không lưu câu trả lời của mình.</span></label>' +
      '<div style="margin-top:14px"><button class="btn" id="start" style="width:100%"' + (state.consent ? '' : ' disabled') + '>Bắt đầu khảo sát</button></div>' +
      '<p class="muted" style="margin-bottom:0">Bạn không muốn làm khảo sát? Hãy hỏi bạn đại sứ tại quầy.</p>' +
      '</div></div>';
    PLBApi.banner();
    var c = document.getElementById('consent'), b = document.getElementById('start');
    c.onchange = function () { state.consent = c.checked; b.disabled = !c.checked; };
    b.onclick = function () {
      PLBApi.call('config').then(function (r) {
        if (r && r.ok === true && r.cho_phep_nop === false) { alert('Khảo sát đang tạm đóng. Vui lòng hỏi bạn đại sứ.'); return; }
        startForm();
      });
    };
  }

  function startForm() {
    state.view = 'form'; state.step = 0; state.t0 = Date.now(); state.nonce = rid(); state.stepStart = Date.now(); state.stepT = {};
    saveDraft(); render();
  }

  function progressHtml() {
    var total = SECT.length, pct = Math.round(state.step / total * 100);
    return '<div class="progress"><div class="lbl"><span>Phần ' + (state.step + 1) + '/' + total + '</span><span>' + pct + '%</span></div><div class="bar"><i style="width:' + Math.max(4, pct) + '%"></i></div></div>';
  }

  function renderForm() {
    var s = SECT[state.step];
    var h = '<div class="wrap">' + progressHtml() +
      '<div class="card"><div class="sec-no">PHẦN ' + s.icon + '</div><h2>' + esc(s.title) + '</h2><p class="muted" style="margin-top:0">' + esc(s.why.replace(/^Để (biết|đo)[^.]*\.\s*/, function (m) { return m; })) + '</p>';
    s.questions.forEach(function (q, i) { h += qHtml(q, i); });
    h += '</div>';
    if (state.msg) h += '<div class="err" role="alert">' + esc(state.msg) + '</div>';
    h += '</div><div class="nav">' +
      (state.step > 0 ? '<button class="btn ghost" id="back">Quay lại</button>' : '') +
      '<button class="btn" id="next"' + (state.busy ? ' disabled' : '') + '>' + (state.step === SECT.length - 1 ? (state.busy ? 'Đang gửi…' : 'Gửi và nhận mã') : 'Tiếp tục') + '</button></div>';
    app.innerHTML = h;
    PLBApi.banner();
    bind(s);
    var firstBad = app.querySelector('.q.bad'); if (firstBad) firstBad.scrollIntoView({ block: 'center' });
  }

  function qHtml(q, i) {
    var bad = state.errors[q.id], h = '<div class="q' + (bad ? ' bad' : '') + '" id="q_' + q.id + '">' +
      '<div class="t">' + esc(q.label) + (q.required ? ' <em>*</em>' : ' <span class="muted">(không bắt buộc)</span>') + '</div>';
    var v = state.ans[q.id];
    if (q.type === 'single' || q.type === 'multi') {
      var kind = q.type === 'single' ? 'radio' : 'checkbox';
      orderFor(q).forEach(function (val) {
        var o = q.options.filter(function (x) { return x.v === val; })[0];
        var on = q.type === 'single' ? v === val : (v || []).indexOf(val) >= 0;
        h += '<label class="opt"><input type="' + kind + '" name="' + q.id + '" value="' + esc(val) + '"' + (on ? ' checked' : '') + '><span>' + esc(o.t) + '</span></label>';
      });
    } else if (q.type === 'text') {
      h += '<input type="text" data-q="' + q.id + '" maxlength="' + q.max + '" value="' + esc(v) + '" placeholder="' + esc(q.placeholder || '') + '" autocomplete="off">';
    } else if (q.type === 'longtext') {
      h += '<textarea data-q="' + q.id + '" maxlength="' + q.max + '" placeholder="' + esc(q.placeholder || '') + '">' + esc(v) + '</textarea><div class="cnt"><span id="c_' + q.id + '">' + (v ? v.length : 0) + '</span>/' + q.max + (q.min ? ' · tối thiểu ' + q.min + ' ký tự' : '') + '</div>';
    } else if (q.type === 'scale10') {
      h += '<div class="n10">';
      for (var n = 0; n <= 10; n++) h += '<label><input type="radio" name="' + q.id + '" value="' + n + '"' + (v === n ? ' checked' : '') + '><span>' + n + '</span></label>';
      h += '</div><div class="n10-ends"><span>Chắc chắn không</span><span>Chắc chắn có</span></div>';
    } else if (q.type === 'grid') {
      var scale = q.likert || PLB.LIKERT;
      h += '<div class="grid">';
      orderFor(q).forEach(function (rid) {
        var r = q.rows.filter(function (x) { return x.id === rid; })[0], cur = v ? v[rid] : undefined;
        h += '<div class="grow"><div class="rt">' + esc(r.t) + '</div><div class="scale">';
        scale.forEach(function (sc) {
          h += '<label><input type="radio" name="' + q.id + '__' + rid + '" value="' + sc.v + '"' + (cur === sc.v ? ' checked' : '') + '><span><b>' + sc.v + '</b>' + esc(sc.t) + '</span></label>';
        });
        h += '</div></div>';
      });
      h += '</div>';
    }
    if (bad) h += '<div class="err">' + esc(bad) + '</div>';
    return h + '</div>';
  }

  function bind(s) {
    s.questions.forEach(function (q) {
      var root = document.getElementById('q_' + q.id);
      if (q.type === 'single') {
        root.querySelectorAll('input').forEach(function (el) { el.onchange = function () { state.ans[q.id] = el.value; clearErr(q.id, root); saveDraft(); if (q.id === 'tuoi') under18Hint(); }; });
      } else if (q.type === 'multi') {
        root.querySelectorAll('input').forEach(function (el) {
          el.onchange = function () {
            var opt = q.options.filter(function (x) { return x.v === el.value; })[0], cur = (state.ans[q.id] || []).slice();
            if (el.checked) {
              if (opt.exclusive) { cur = [el.value]; root.querySelectorAll('input').forEach(function (o) { if (o !== el) o.checked = false; }); }
              else { cur = cur.filter(function (x) { var o = q.options.filter(function (y) { return y.v === x; })[0]; return !o.exclusive; }); cur.push(el.value); root.querySelectorAll('input').forEach(function (o) { var oo = q.options.filter(function (y) { return y.v === o.value; })[0]; if (oo.exclusive) o.checked = false; }); }
            } else cur = cur.filter(function (x) { return x !== el.value; });
            state.ans[q.id] = cur; clearErr(q.id, root); saveDraft();
          };
        });
      } else if (q.type === 'text' || q.type === 'longtext') {
        var el = root.querySelector('[data-q]');
        el.oninput = function () { state.ans[q.id] = el.value; var c = document.getElementById('c_' + q.id); if (c) c.textContent = el.value.length; clearErr(q.id, root); saveDraft(); };
      } else if (q.type === 'scale10') {
        root.querySelectorAll('input').forEach(function (el) { el.onchange = function () { state.ans[q.id] = Number(el.value); clearErr(q.id, root); saveDraft(); }; });
      } else if (q.type === 'grid') {
        root.querySelectorAll('input').forEach(function (el) {
          el.onchange = function () {
            var rid = el.name.split('__')[1]; state.ans[q.id] = state.ans[q.id] || {}; state.ans[q.id][rid] = Number(el.value); clearErr(q.id, root); saveDraft();
          };
        });
      }
    });
    var nx = document.getElementById('next'), bk = document.getElementById('back');
    if (bk) bk.onclick = function () { lap(); state.step--; state.msg = ''; state.errors = {}; state.stepStart = Date.now(); saveDraft(); render(); };
    nx.onclick = onNext;
  }
  function clearErr(id, root) { if (state.errors[id]) { delete state.errors[id]; root.classList.remove('bad'); var e = root.querySelector('.err'); if (e) e.remove(); } }
  function under18Hint() { /* nhắc nhẹ tại chỗ, xử lý thật ở bước Tiếp tục */ }

  function lap() { var s = SECT[state.step].id; state.stepT[s] = (state.stepT[s] || 0) + Math.round((Date.now() - state.stepStart) / 1000); }

  function validateStep(s) {
    var errs = {};
    s.questions.forEach(function (q) {
      var v = state.ans[q.id];
      if (q.type === 'single') { if (q.required && !v) errs[q.id] = 'Bạn chưa chọn đáp án.'; }
      else if (q.type === 'multi') { if (q.required && !(v && v.length)) errs[q.id] = 'Hãy chọn ít nhất một đáp án.'; }
      else if (q.type === 'text' || q.type === 'longtext') {
        var t = (v || '').trim();
        if (q.required && !t) errs[q.id] = 'Bạn chưa trả lời.';
        else if (t && q.min && t.length < q.min) errs[q.id] = 'Vui lòng viết ít nhất ' + q.min + ' ký tự.';
      } else if (q.type === 'scale10') { if (q.required && (v === undefined || v === null)) errs[q.id] = 'Hãy chọn một số từ 0 đến 10.'; }
      else if (q.type === 'grid') {
        var miss = q.rows.filter(function (r) { return !(v && v[r.id]); }).length;
        if (miss) errs[q.id] = 'Còn ' + miss + ' dòng chưa chọn.';
      }
    });
    return errs;
  }

  function onNext() {
    if (state.busy) return;
    var s = SECT[state.step];
    state.errors = validateStep(s); state.msg = '';
    if (Object.keys(state.errors).length) { state.msg = 'Còn câu chưa trả lời. Các câu cần bổ sung được tô màu.'; return render(); }
    lap();
    if (s.id === 'a' && state.ans.tuoi === 'duoi18') return submitUnder18();
    if (state.step < SECT.length - 1) { state.step++; state.stepStart = Date.now(); saveDraft(); return render(); }
    submitAll();
  }

  function submitUnder18() {
    state.busy = true;
    PLBApi.call('submit', { nonce: state.nonce, mode: 'duoi18' }, { retries: 2 }).then(function (r) {
      state.busy = false;
      if (r && r.ok) { state.code = r.code; state.ans = {}; state.view = 'under18'; saveDraftCode(); render(); }
      else { state.msg = (r && r.message) || 'Gửi không thành công'; render(); }
    });
    render();
  }
  function saveDraftCode() { try { localStorage.setItem(DRAFT, JSON.stringify({ view: 'done', code: state.code, t0: Date.now() })); } catch (e) {} }

  function deviceClass() {
    var u = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(u)) return 'ios';
    if (/Android/.test(u)) return 'android';
    return 'may_tinh';
  }

  function submitAll() {
    state.busy = true; render();
    var meta = {
      thoi_luong_giay: Math.round((Date.now() - state.t0) / 1000),
      giay_tung_buoc: Object.keys(state.stepT).map(function (k) { return k + ':' + state.stepT[k]; }).join('|'),
      thiet_bi: deviceClass(), man_hinh: window.innerWidth + 'x' + window.innerHeight, nguon: qs.get('src') || ''
    };
    PLBApi.call('submit', { nonce: state.nonce, answers: state.ans, meta: meta }, { retries: 2 }).then(function (r) {
      state.busy = false;
      if (r && r.ok) { state.code = r.code; state.view = 'done'; state.ans = {}; saveDraftCode(); render(); return; }
      if (r && r.error === 'duoi18') { return submitUnder18(); }
      if (r && r.errors) {
        state.errors = r.errors;
        var first = Object.keys(r.errors)[0], sid = PLB.SECT_OF[first], idx = SECT.map(function (x) { return x.id; }).indexOf(sid);
        if (idx >= 0) state.step = idx;
        state.msg = 'Máy chủ phát hiện câu chưa hợp lệ. Vui lòng kiểm tra lại.';
      } else state.msg = (r && r.message) || 'Gửi không thành công. Bạn thử lại nhé, câu trả lời vẫn được giữ.';
      render();
    });
  }

  function codeBlock() {
    return '<div class="codebox"><div class="muted" style="margin-bottom:6px">MÃ KHÁCH CỦA BẠN</div><div class="num" id="codenum" aria-label="Mã khách ' + esc(state.code.split('').join(' ')) + '">' + esc(state.code) + '</div>' +
      '<p style="margin:10px 0 0">Đọc mã này cho bạn đại sứ ở quầy Phúc Long để chơi vòng quay may mắn.</p></div>';
  }
  function bindAgain() {
    var b = document.getElementById('again');
    if (!b) return;
    b.onclick = function () {
      clearDraft();
      state.view = 'intro'; state.step = 0; state.ans = {}; state.errors = {}; state.order = {}; state.stepT = {};
      state.nonce = ''; state.code = ''; state.consent = false; state.busy = false; state.msg = '';
      render(); try { window.scrollTo(0, 0); } catch (e) {}
    };
  }
  function renderDone() {
    app.innerHTML = '<div class="hero" style="padding-bottom:22px"><img class="logo" src="assets/logo.png" alt="Phúc Long"><h1>Cảm ơn bạn!</h1><p>Bạn đã hoàn thành khảo sát.</p></div><div class="wrap">' + codeBlock() +
      '<div class="card" style="margin-top:14px"><p style="margin:0">Hãy chụp màn hình mã này để không bị mất. Mã chỉ dùng được một lần.</p></div>' +
      '<p class="muted" style="text-align:center">Ủ Vị Tâm Giao · Nhóm 2 · Đại học Văn Lang</p>' +
      '<div style="text-align:center;margin-top:10px"><button class="btn ghost" id="again" type="button">Làm lại khảo sát (nhận mã mới)</button></div></div>';
    bindAgain();
    PLBApi.banner();
  }
  function renderUnder18() {
    app.innerHTML = '<div class="hero" style="padding-bottom:22px"><img class="logo" src="assets/logo.png" alt="Phúc Long"><h1>Cảm ơn bạn!</h1><p>Vì bạn dưới 18 tuổi, nhóm sẽ không lưu câu trả lời của bạn. Bạn vẫn có mã quay quà.</p></div><div class="wrap">' + codeBlock() +
      '<p class="muted" style="text-align:center">Đọc mã này cho bạn đại sứ để chơi vòng quay may mắn.</p>' +
      '<div style="text-align:center;margin-top:10px"><button class="btn ghost" id="again" type="button">Làm lại khảo sát (nhận mã mới)</button></div></div>';
    bindAgain();
    PLBApi.banner();
  }

  window.addEventListener('pageshow', function () { });
  loadDraft();
  render();
})();
