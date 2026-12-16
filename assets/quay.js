/* Trang iPad ở quầy: nhập mã khách, quay, hiện quà. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var wheel = new PLBWheel($('wheel')), code = '', busy = false, prizes = [], needPin = false;

  // bàn phím số
  var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Xoá', '0', '⌫'];
  $('pad').innerHTML = keys.map(function (k) { return '<button type="button" data-k="' + k + '"' + (k === 'Xoá' || k === '⌫' ? ' class="fn"' : '') + '>' + k + '</button>'; }).join('');
  $('pad').onclick = function (e) {
    var b = e.target.closest('button'); if (!b || busy) return;
    var k = b.getAttribute('data-k');
    if (k === 'Xoá') code = ''; else if (k === '⌫') code = code.slice(0, -1); else if (code.length < 6) code += k;
    msg('', ''); show();
  };
  document.addEventListener('keydown', function (e) {
    if (busy || $('result').classList.contains('on') || document.activeElement === $('pin')) return;
    if (/^\d$/.test(e.key) && code.length < 6) { code += e.key; msg('', ''); show(); }
    else if (e.key === 'Backspace') { code = code.slice(0, -1); show(); }
    else if (e.key === 'Enter' && code) go();
  });
  function show() {
    var d = $('disp');
    d.textContent = code || 'Nhập mã'; d.classList.toggle('ph', !code);
    $('go').disabled = !code || busy;
  }
  function msg(t, cls) { var m = $('msg'); m.textContent = t; m.className = 'msg ' + (cls || ''); }

  function stockHtml() {
    $('stock').innerHTML = prizes.filter(function (p) { return p.la_qua; }).map(function (p) {
      return '<span class="' + (p.het ? 'out' : '') + '">' + p.ten + ': ' + (p.vo_han ? '∞' : p.con_lai) + '</span>';
    }).join('');
  }
  function loadConfig() {
    return PLBApi.call('config', {}, { retries: 2 }).then(function (r) {
      if (!r || !r.ok) { msg((r && r.message) || 'Không tải được cấu hình', 'err'); return; }
      prizes = r.prizes; needPin = r.need_pin; $('pinbox').style.display = needPin ? '' : 'none';
      wheel.set(prizes); stockHtml();
    });
  }

  function pinVal() { return needPin ? $('pin').value : undefined; }

  function go() {
    if (!code || busy) return;
    busy = true; show(); msg('Đang kiểm tra mã…', '');
    PLBApi.call('check', { code: code, pin: pinVal() }).then(function (c) {
      if (!c || !c.ok) { fail(c); return; }
      if (c.state === 'khong_ton_tai') { return stop('Mã này không có trong hệ thống. Kiểm tra lại với khách.', 'err'); }
      if (c.state === 'huy') { return stop('Mã này đã bị huỷ.', 'err'); }
      if (c.state === 'da_quay') {
        busy = false;
        return showResult(c.prize, true, c.da_trao);
      }
      msg('Đang quay…', 'ok');
      PLBApi.call('spin', { code: code, pin: pinVal() }).then(function (r) {
        if (!r || !r.ok) { fail(r); return; }
        prizes = r.prizes; wheel.set(prizes);
        var fresh = !r.already;
        (fresh ? wheel.spinTo(r.prize.id) : Promise.resolve()).then(function () {
          msg('', ''); busy = false; showResult(r.prize, !fresh, r.da_trao); stockHtml();
        });
      });
    });
  }
  function fail(r) { stop((r && r.message) || 'Có lỗi, thử lại.', 'err'); }
  function stop(t, cls) { busy = false; msg(t, cls); show(); }
  $('go').onclick = go;

  function showResult(p, repeat, claimed) {
    var win = p.la_qua === 1 || p.la_qua === '1' || p.la_qua === true;
    $('rsub').textContent = repeat ? 'Mã này đã quay trước đó' : (win ? 'Chúc mừng bạn nhận được' : 'Tiếc quá');
    $('rbig').textContent = win ? p.ten : p.ten;
    $('rnote').textContent = win ? (claimed ? 'Quà đã được trao' : 'Bạn đại sứ trao quà cho khách nhé') : 'Cảm ơn bạn đã tham gia';
    $('result').classList.add('on');
    if (win && !repeat) confetti();
    $('result').setAttribute('data-win', win ? '1' : '0');
    if (win && !repeat) $('rclose').onclick = function () { closeResult(true); }; else $('rclose').onclick = function () { closeResult(false); };
  }
  function closeResult(markClaimed) {
    var c = code;
    $('result').classList.remove('on');
    if (markClaimed) PLBApi.call('claim', { code: c, pin: pinVal() });
    code = ''; show(); fxStop();
  }

  /* confetti đơn giản */
  var fx = $('fx'), fctx = fx.getContext('2d'), parts = [], raf = 0;
  function confetti() {
    fx.width = innerWidth; fx.height = innerHeight; parts = [];
    var cols = ['#FFF2BC', '#D9C3A0', '#A15D3F', '#4CC38A', '#fff'];
    for (var i = 0; i < 160; i++) parts.push({ x: innerWidth / 2, y: innerHeight * .55, vx: (Math.random() - .5) * 18, vy: -Math.random() * 18 - 4, s: 6 + Math.random() * 8, c: cols[i % cols.length], r: Math.random() * 6, vr: (Math.random() - .5) * .4 });
    cancelAnimationFrame(raf);
    (function tick() {
      fctx.clearRect(0, 0, fx.width, fx.height);
      parts.forEach(function (p) { p.vy += .45; p.x += p.vx; p.y += p.vy; p.r += p.vr; fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.r); fctx.fillStyle = p.c; fctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .6); fctx.restore(); });
      parts = parts.filter(function (p) { return p.y < fx.height + 30; });
      if (parts.length) raf = requestAnimationFrame(tick); else fctx.clearRect(0, 0, fx.width, fx.height);
    })();
  }
  function fxStop() { cancelAnimationFrame(raf); fctx.clearRect(0, 0, fx.width, fx.height); }

  PLBApi.banner(); show(); loadConfig();
})();
