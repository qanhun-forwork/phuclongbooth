/* Vòng quay vẽ bằng canvas. Kết quả do máy chủ quyết định, vòng quay chỉ làm hoạt cảnh dừng đúng ô. */
(function () {
  var TAU = Math.PI * 2;

  /* ---------- màu ---------- */
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function mix(hex, to, k) { var a = rgb(hex), b = rgb(to); return 'rgb(' + a.map(function (v, i) { return Math.round(v + (b[i] - v) * k); }).join(',') + ')'; }
  function lum(hex) { var c = rgb(hex); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; }

  /* ---------- biểu tượng vẽ bằng đường dẫn, gốc ở giữa, đơn vị u ---------- */
  function iconKind(p) {
    var n = (window.PLB ? PLB.norm(p.ten) : String(p.ten).toLowerCase());
    if (/khoa|movk|key/.test(n)) return 'key';
    if (/\btra\b|tra |cafe|ca phe|ly /.test(n)) return 'cup';
    if (p.la_qua === 0 || p.la_qua === '0') return 'leaf';
    return 'gift';
  }
  function drawIcon(ctx, kind, u, fill, line) {
    ctx.save(); ctx.fillStyle = fill; ctx.strokeStyle = line || fill; ctx.lineWidth = u * 0.14; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (kind === 'leaf') {
      ctx.rotate(-0.5);
      ctx.beginPath(); ctx.moveTo(-u, 0); ctx.quadraticCurveTo(-u * 0.1, -u * 1.05, u, 0); ctx.quadraticCurveTo(-u * 0.1, u * 1.05, -u, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = line || 'rgba(0,0,0,.35)'; ctx.lineWidth = u * 0.09; ctx.beginPath(); ctx.moveTo(-u * 1.1, 0); ctx.lineTo(u * 0.7, 0);
      ctx.moveTo(-u * 0.1, 0); ctx.lineTo(u * 0.25, -u * 0.38); ctx.moveTo(-u * 0.25, 0); ctx.lineTo(0.05 * u, u * 0.32); ctx.stroke();
    } else if (kind === 'cup') {
      ctx.beginPath(); ctx.moveTo(-u * 0.8, -u * 0.25); ctx.lineTo(u * 0.8, -u * 0.25); ctx.quadraticCurveTo(u * 0.75, u * 0.95, 0, u * 0.95); ctx.quadraticCurveTo(-u * 0.75, u * 0.95, -u * 0.8, -u * 0.25); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.arc(u * 0.82, u * 0.15, u * 0.34, -Math.PI / 2, Math.PI / 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-u * 0.4, -u * 0.55); ctx.quadraticCurveTo(-u * 0.2, -u * 0.8, -u * 0.4, -u * 1.05); ctx.moveTo(u * 0.1, -u * 0.55); ctx.quadraticCurveTo(u * 0.3, -u * 0.8, u * 0.1, -u * 1.05); ctx.stroke();
    } else if (kind === 'key') {
      ctx.beginPath(); ctx.arc(-u * 0.55, -u * 0.55, u * 0.42, 0, TAU); ctx.stroke();
      ctx.save(); ctx.rotate(0.55); ctx.beginPath(); ctx.moveTo(-u * 0.25, -u * 0.05); ctx.lineTo(u * 0.55, -u * 0.05); ctx.arcTo(u * 0.85, -u * 0.05, u * 0.85, u * 0.25, u * 0.2); ctx.lineTo(u * 0.85, u * 0.75); ctx.arcTo(u * 0.85, u * 1.05, u * 0.55, u * 1.05, u * 0.2); ctx.lineTo(-u * 0.25, u * 1.05); ctx.arcTo(-u * 0.55, u * 1.05, -u * 0.55, u * 0.75, u * 0.2); ctx.lineTo(-u * 0.55, u * 0.25); ctx.arcTo(-u * 0.55, -u * 0.05, -u * 0.25, -u * 0.05, u * 0.2); ctx.closePath(); ctx.moveTo(u * 0.28, u * 0.2); ctx.arc(u * 0.15, u * 0.2, u * 0.13, 0, TAU); ctx.fill('evenodd'); ctx.restore();
    } else {
      ctx.fillRect(-u * 0.8, -u * 0.1, u * 1.6, u * 1.0); ctx.fillRect(-u * 0.9, -u * 0.5, u * 1.8, u * 0.4);
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(-u * 0.1, -u * 0.5, u * 0.2, u * 1.4); ctx.fillStyle = fill;
      ctx.beginPath(); ctx.moveTo(0, -u * 0.5); ctx.bezierCurveTo(-u * 0.9, -u * 1.3, -u * 0.9, -u * 0.5, 0, -u * 0.5); ctx.bezierCurveTo(u * 0.9, -u * 1.3, u * 0.9, -u * 0.5, 0, -u * 0.5); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- âm thanh tổng hợp (không cần file) ---------- */
  var Sfx = {
    ctx: null, on: true,
    init: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      try { this.ctx = new AC(); } catch (e) {}
    },
    note: function (f, t0, dur, vol, type) {
      var c = this.ctx; if (!c || !this.on) return;
      var o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, c.currentTime + t0); g.gain.exponentialRampToValueAtTime(vol, c.currentTime + t0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
      o.connect(g); g.connect(c.destination); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.05);
    },
    tick: function (k) { this.note(1100 + 500 * (k || 0), 0, 0.05, 0.05, 'triangle'); },
    win: function () { var s = this; [523, 659, 784, 1047, 1319].forEach(function (f, i) { s.note(f, i * 0.11, 0.5, 0.09, 'triangle'); }); s.note(1047, 0.6, 0.9, 0.06, 'sine'); },
    lose: function () { var s = this; [523, 440, 392].forEach(function (f, i) { s.note(f, i * 0.18, 0.5, 0.07, 'sine'); }); }
  };

  /* ---------- bánh xe ---------- */
  function Wheel(canvas, opts) {
    opts = opts || {};
    this.c = canvas; this.ctx = canvas.getContext('2d'); this.animate = !!opts.animate;
    this.idle = !!opts.idle && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.onTick = opts.onTick || null;
    this.slices = []; this.byId = {}; this.rot = -0.2; this.spinning = false; this.size = 0; this.kick = 0; this.lastIdx = -1; this.anim = null; this.lastT = 0; this.speed = 0;
    var self = this;
    this.logo = new Image(); this.logo.onload = function () { self.draw(performance.now()); }; this.logo.src = 'assets/logo.png';
    this.resize = function () {
      var r = canvas.getBoundingClientRect(), d = Math.max(200, Math.floor(Math.min(r.width, r.height || r.width))), dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(d * dpr); canvas.height = Math.round(d * dpr); self.size = d; self.dpr = dpr; self.draw(performance.now());
    };
    window.addEventListener('resize', this.resize);
    if (this.animate) requestAnimationFrame(function f(t) { self.step(t); requestAnimationFrame(f); });
  }
  Wheel.prototype.set = function (prizes) {
    var self = this; this.byId = {};
    prizes.forEach(function (p) { self.byId[p.id] = p; });
    this.slices = PLB.buildSlices(prizes.map(function (p) { return { id: p.id, bat: p.bat }; }), 8);
    this.resize();
  };
  Wheel.prototype.step = function (t) {
    var dt = Math.min(0.05, Math.max(0.001, (t - (this.lastT || t)) / 1000)); this.lastT = t;
    var n = this.slices.length, sa = n ? TAU / n : 1;
    if (this.anim) {
      var a = this.anim, p = Math.min(1, (t - a.t0) / a.dur), e = 1 - Math.pow(1 - p, 4.2), prev = this.rot;
      this.rot = a.start + (a.end - a.start) * e; this.speed = Math.abs(this.rot - prev) / dt;
      if (p >= 1) { this.anim = null; this.spinning = false; this.speed = 0; a.resolve(); }
    } else if (this.idle && n) { this.rot += 0.07 * dt; }
    if (this.spinning && n) {
      var idx = Math.floor((((-this.rot) % TAU) + TAU) % TAU / sa);
      if (idx !== this.lastIdx) {
        if (this.lastIdx >= 0) { this.kick = -Math.min(0.5, 0.12 + this.speed * 0.02); if (this.onTick) this.onTick(Math.min(1, this.speed / 12)); }
        this.lastIdx = idx;
      }
    }
    this.kick *= Math.exp(-dt * 11);
    this.draw(t);
  };

  function lines(ctx, text, maxW, size) {
    ctx.font = '700 ' + size + 'px Inter, sans-serif';
    if (ctx.measureText(text).width <= maxW) return [text];
    var w = text.split(' '), best = null, i;
    for (i = 1; i < w.length; i++) {
      var a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), m = Math.max(ctx.measureText(a).width, ctx.measureText(b).width);
      if (!best || m < best.m) best = { l: [a, b], m: m };
    }
    return best ? best.l : [text];
  }

  Wheel.prototype.draw = function (t) {
    t = t || 0;
    var ctx = this.ctx, n = this.slices.length, S = this.size * this.dpr, self = this, i;
    if (!S) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, S, S);
    var cx = S / 2, cy = S / 2 + S * 0.012, Rout = S / 2 - S * 0.03, R = Rout - S * 0.062;

    // viền ngoài có bóng
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = S * 0.035; ctx.shadowOffsetY = S * 0.014;
    var g = ctx.createLinearGradient(0, cy - Rout, 0, cy + Rout); g.addColorStop(0, '#0a7a42'); g.addColorStop(1, '#012a16');
    ctx.beginPath(); ctx.arc(cx, cy, Rout, 0, TAU); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, Rout - S * 0.004, 0, TAU); ctx.lineWidth = S * 0.006; ctx.strokeStyle = '#D9C3A0'; ctx.stroke();
    // đèn LED
    var N = 28, chase = Math.floor(t / (this.spinning ? 80 : 420));
    for (i = 0; i < N; i++) {
      var ang = i / N * TAU - Math.PI / 2, on = (i + chase) % 2 === 0, bx = cx + Math.cos(ang) * (Rout - S * 0.026), by = cy + Math.sin(ang) * (Rout - S * 0.026);
      if (on) { ctx.save(); ctx.shadowColor = 'rgba(255,230,140,.95)'; ctx.shadowBlur = S * 0.02; ctx.beginPath(); ctx.arc(bx, by, S * 0.0095, 0, TAU); ctx.fillStyle = '#FFF2BC'; ctx.fill(); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(bx, by, S * 0.0085, 0, TAU); ctx.fillStyle = '#8c7a3c'; ctx.fill(); }
    }
    // vành kem
    ctx.beginPath(); ctx.arc(cx, cy, R + S * 0.012, 0, TAU); ctx.fillStyle = '#FFF2BC'; ctx.fill();
    if (!n) return;

    // các ô
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(this.rot);
    var sa = TAU / n;
    for (i = 0; i < n; i++) {
      var p = this.byId[this.slices[i]] || { ten: '?', mau: '#888888' }, out = p.het, base = out ? '#cfd2c6' : p.mau;
      var a0 = -Math.PI / 2 + i * sa, a1 = a0 + sa;
      var rg = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R);
      rg.addColorStop(0, out ? '#e3e5dc' : mix(base, '#ffffff', 0.22)); rg.addColorStop(1, out ? '#b9bcb0' : mix(base, '#000000', 0.12));
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath(); ctx.fillStyle = rg; ctx.fill();
      ctx.lineWidth = Math.max(2, S * 0.004); ctx.strokeStyle = '#FFF2BC'; ctx.stroke();
      ctx.save(); ctx.rotate(a0 + sa / 2);
      var light = out ? true : lum(p.mau) > 0.62, ink = out ? '#6a6f63' : (light ? '#013E20' : '#ffffff');
      // biểu tượng
      ctx.save(); ctx.translate(R * 0.375, 0); ctx.rotate(Math.PI / 2); ctx.globalAlpha = out ? 0.55 : 1;
      drawIcon(ctx, iconKind(p), S * 0.03, out ? '#9a9f92' : (light ? 'rgba(1,62,32,.92)' : 'rgba(255,242,188,.97)'), out ? '#9a9f92' : (light ? 'rgba(1,62,32,.92)' : 'rgba(255,242,188,.97)'));
      ctx.restore();
      // chữ
      var maxW = R * 0.44, size = Math.round(S * 0.04), ls;
      for (;;) { ls = lines(ctx, p.ten, maxW, size); var wmax = 0; ls.forEach(function (x) { wmax = Math.max(wmax, ctx.measureText(x).width); }); if ((wmax <= maxW && ls.length * size * 1.1 < R * sa * 0.62) || size <= 9) break; size -= 1; }
      ctx.font = '700 ' + size + 'px Inter, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillStyle = ink;
      var lh = size * 1.1, y0 = -(ls.length - 1) * lh / 2 - (out ? lh * 0.35 : 0);
      ls.forEach(function (x, k) { ctx.fillText(x, R * 0.93, y0 + k * lh); });
      if (out) { ctx.font = '800 ' + Math.round(size * 0.8) + 'px Inter, sans-serif'; ctx.fillStyle = '#a33a30'; ctx.fillText('HẾT', R * 0.93, y0 + ls.length * lh * 0.95 + size * 0.15); }
      ctx.restore();
    }
    // đinh ở các đường chia
    for (i = 0; i < n; i++) {
      var aa = -Math.PI / 2 + i * sa, px = Math.cos(aa) * (R - S * 0.014), py = Math.sin(aa) * (R - S * 0.014);
      ctx.beginPath(); ctx.arc(px, py, S * 0.0095, 0, TAU); ctx.fillStyle = '#FFF2BC'; ctx.fill(); ctx.lineWidth = S * 0.003; ctx.strokeStyle = '#A15D3F'; ctx.stroke();
    }
    ctx.restore();

    // ánh bóng
    var gl = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.45, R * 0.05, cx, cy, R);
    gl.addColorStop(0, 'rgba(255,255,255,.22)'); gl.addColorStop(0.5, 'rgba(255,255,255,0)'); gl.addColorStop(1, 'rgba(0,0,0,.12)');
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fillStyle = gl; ctx.fill();

    // tâm có logo
    var hr = S * 0.095; ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = S * 0.015; ctx.shadowOffsetY = S * 0.006;
    ctx.beginPath(); ctx.arc(cx, cy, hr, 0, TAU); ctx.fillStyle = '#FFF2BC'; ctx.fill(); ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, hr, 0, TAU); ctx.lineWidth = S * 0.012; ctx.strokeStyle = '#013E20'; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, hr - S * 0.012, 0, TAU); ctx.lineWidth = S * 0.003; ctx.strokeStyle = '#D9C3A0'; ctx.stroke();
    if (this.logo.complete && this.logo.naturalWidth) { var lw = hr * 1.5, lh2 = lw * this.logo.naturalHeight / this.logo.naturalWidth; ctx.drawImage(this.logo, cx - lw / 2, cy - lh2 / 2, lw, lh2); }

    // kim chỉ (rung khi lướt qua đinh)
    ctx.save(); ctx.translate(cx, cy - Rout + S * 0.03); ctx.rotate(this.kick);
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = S * 0.012; ctx.shadowOffsetY = S * 0.006;
    ctx.beginPath(); ctx.moveTo(0, S * 0.135); ctx.bezierCurveTo(-S * 0.062, S * 0.06, -S * 0.052, -S * 0.04, 0, -S * 0.04); ctx.bezierCurveTo(S * 0.052, -S * 0.04, S * 0.062, S * 0.06, 0, S * 0.135); ctx.closePath();
    var pg = ctx.createLinearGradient(-S * 0.05, 0, S * 0.05, 0); pg.addColorStop(0, '#c07a56'); pg.addColorStop(0.5, '#A15D3F'); pg.addColorStop(1, '#7a4430'); ctx.fillStyle = pg; ctx.fill();
    ctx.shadowColor = 'transparent'; ctx.lineWidth = S * 0.007; ctx.strokeStyle = '#FFF2BC'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, S * 0.012, S * 0.014, 0, TAU); ctx.fillStyle = '#FFF2BC'; ctx.fill();
    ctx.restore();
  };

  /** Quay và dừng ở một ô thuộc món prizeId. Trả về Promise khi dừng xong. */
  Wheel.prototype.spinTo = function (prizeId, ms) {
    var self = this, n = this.slices.length, cands = [], i;
    for (i = 0; i < n; i++) if (this.slices[i] === prizeId) cands.push(i);
    if (!cands.length) cands = [0];
    var k = cands[Math.floor(Math.random() * cands.length)], sa = TAU / n;
    var target = -((k + 0.5) * sa) + (Math.random() - 0.5) * sa * 0.62;
    var cur = ((this.rot % TAU) + TAU) % TAU, base = this.rot - cur;
    var end = base + TAU * 7 + ((target % TAU) + TAU) % TAU;
    this.spinning = true; this.lastIdx = -1;
    return new Promise(function (resolve) {
      self.anim = { start: self.rot, end: end, t0: performance.now(), dur: ms || 7200, resolve: resolve };
      if (!self.animate) { self.rot = end; self.spinning = false; self.anim = null; self.draw(0); resolve(); }
    });
  };

  Wheel.drawIcon = drawIcon; Wheel.iconKind = iconKind; Wheel.Sfx = Sfx;
  window.PLBWheel = Wheel;
})();
