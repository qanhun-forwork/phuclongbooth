/* Trang iPad ở quầy: nhập mã khách, quay, hiện quà. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var Sfx = PLBWheel.Sfx;
  var wheel = new PLBWheel($('wheel'), { animate: true, idle: true, onTick: function (k) { Sfx.tick(k); } });
  var code = '', busy = false, prizes = [], needPin = false;

  // bàn phím số
  var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Xoá', '0', '⌫'];
  $('pad').innerHTML = keys.map(function (k) { return '<button type="button" data-k="' + k + '"' + (k === 'Xoá' || k === '⌫' ? ' class="fn"' : '') + '>' + k + '</button>'; }).join('');
  $('pad').onclick = function (e) {
    var b = e.target.closest('button'); if (!b || busy) return;
    Sfx.init();
    var k = b.getAttribute('data-k');
    if (k === 'Xoá') code = ''; else if (k === '⌫') code = code.slice(0, -1); else if (code.length < 6) code += k;
    msg('', ''); show();
  };
  document.addEventListener('keydown', function (e) {
    if (busy || $('result').classList.contains('on') || document.activeElement === $('pin') || (window.PLBSurveyQR && PLBSurveyQR.isOpen())) return;
    if (/^\d$/.test(e.key) && code.length < 6) { code += e.key; msg('', ''); show(); }
    else if (e.key === 'Backspace') { code = code.slice(0, -1); show(); }
    else if (e.key === 'Enter' && code) go();
  });
  $('snd').onclick = function () { Sfx.on = !Sfx.on; Sfx.init(); this.textContent = 'Âm thanh: ' + (Sfx.on ? 'bật' : 'tắt'); };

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
    Sfx.init();
    busy = true; show(); msg('Đang kiểm tra mã…', '');
    PLBApi.call('check', { code: code, pin: pinVal() }).then(function (c) {
      if (!c || !c.ok) { fail(c); return; }
      if (c.state === 'khong_ton_tai') { return stop('Mã này không có trong hệ thống. Kiểm tra lại với khách.', 'err'); }
      if (c.state === 'huy') { return stop('Mã này đã bị huỷ.', 'err'); }
      if (c.state === 'da_quay') { busy = false; msg('', ''); return showResult(c.prize, true, c.da_trao); }
      msg('Chúc bạn may mắn!', 'ok');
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

  function isWin(p) { return p.la_qua === 1 || p.la_qua === '1' || p.la_qua === true; }
  function showResult(p, repeat, claimed) {
    var win = isWin(p), res = $('result');
    $('rsub').textContent = repeat ? 'Mã này đã quay trước đó' : (win ? 'Chúc mừng bạn nhận được' : 'Tiếc quá');
    $('rbig').textContent = p.ten;
    $('rnote').textContent = win ? (claimed ? 'Quà đã được trao' : 'Bạn đại sứ trao quà cho khách nhé') : 'Cảm ơn bạn đã tham gia. Hẹn gặp lại ở Phúc Long!';
    $('rcode').textContent = 'Mã ' + code;
    res.setAttribute('data-win', win ? '1' : '0');
    var ic = $('ricon'), c2 = ic.getContext('2d'); c2.setTransform(1, 0, 0, 1, 0, 0); c2.clearRect(0, 0, 200, 200); c2.translate(100, 100);
    PLBWheel.drawIcon(c2, PLBWheel.iconKind(p), 46, '#FFF2BC', '#FFF2BC');
    res.classList.add('on');
    if (!repeat) { if (win) { Sfx.win(); confetti('win'); } else { Sfx.lose(); confetti('leaf'); } }
    var mark = win && !repeat;
    $('rclose').onclick = function () { closeResult(mark); };
  }
  function closeResult(markClaimed) {
    var c = code;
    $('result').classList.remove('on');
    if (markClaimed) PLBApi.call('claim', { code: c, pin: pinVal() });
    code = ''; show(); fxStop();
  }

  /* pháo giấy và lá rơi */
  var fx = $('fx'), fctx = fx.getContext('2d'), parts = [], raf = 0;
  function leafPath(c, s) { c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * .8, s, 0); c.quadraticCurveTo(0, s * .8, -s, 0); c.closePath(); }
  function confetti(mode) {
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    fx.width = innerWidth * dpr; fx.height = innerHeight * dpr; fctx.setTransform(dpr, 0, 0, dpr, 0, 0); parts = [];
    var W = innerWidth, H = innerHeight, i;
    if (mode === 'win') {
      var cols = ['#FFF2BC', '#E8C25A', '#D9C3A0', '#A15D3F', '#4CC38A', '#ffffff', '#F59DB0'];
      [[W * .12, H * .95, 1], [W * .88, H * .95, -1], [W * .5, H * .62, 0]].forEach(function (o) {
        for (i = 0; i < 90; i++) {
          var up = o[2] === 0 ? (Math.random() - .5) * 22 : o[2] * (4 + Math.random() * 14);
          parts.push({ x: o[0], y: o[1], vx: up, vy: -(9 + Math.random() * 17), s: 6 + Math.random() * 9, c: cols[(Math.random() * cols.length) | 0], r: Math.random() * 6, vr: (Math.random() - .5) * .45, shape: Math.random() < .25 ? 'leaf' : (Math.random() < .5 ? 'rect' : 'dot'), g: .42 });
        }
      });
    } else {
      for (i = 0; i < 38; i++) parts.push({ x: Math.random() * W, y: -20 - Math.random() * H * .6, vx: (Math.random() - .5) * 1.4, vy: 1.4 + Math.random() * 1.8, s: 10 + Math.random() * 12, c: ['#4CC38A', '#2f9a64', '#D9C3A0', '#FFF2BC'][i % 4], r: Math.random() * 6, vr: (Math.random() - .5) * .08, shape: 'leaf', g: 0, sway: Math.random() * 6 });
    }
    cancelAnimationFrame(raf);
    (function tick() {
      fctx.clearRect(0, 0, W, H);
      parts.forEach(function (p) {
        p.vy += p.g; p.x += p.vx + (p.sway ? Math.sin(p.y / 40 + p.sway) * 1.2 : 0); p.y += p.vy; p.vx *= p.g ? .992 : 1; p.r += p.vr;
        fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.r); fctx.fillStyle = p.c;
        if (p.shape === 'leaf') { leafPath(fctx, p.s); fctx.fill(); } else if (p.shape === 'dot') { fctx.beginPath(); fctx.arc(0, 0, p.s / 2.2, 0, Math.PI * 2); fctx.fill(); } else fctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .6);
        fctx.restore();
      });
      parts = parts.filter(function (p) { return p.y < H + 40; });
      if (parts.length) raf = requestAnimationFrame(tick); else fctx.clearRect(0, 0, W, H);
    })();
  }
  function fxStop() { cancelAnimationFrame(raf); fctx.clearRect(0, 0, fx.width, fx.height); }

  PLBApi.banner(); show(); loadConfig();
})();
