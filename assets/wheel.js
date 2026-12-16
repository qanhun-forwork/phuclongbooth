/* Vòng quay vẽ bằng canvas. Kết quả do máy chủ quyết định, vòng quay chỉ làm hoạt cảnh dừng đúng ô. */
(function () {
  function Wheel(canvas) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.slices = []; this.byId = {}; this.rot = 0; this.spinning = false; this.size = 0;
    var self = this;
    this.resize = function () {
      var r = canvas.getBoundingClientRect(), d = Math.max(200, Math.floor(Math.min(r.width, r.height || r.width))), dpr = window.devicePixelRatio || 1;
      canvas.width = d * dpr; canvas.height = d * dpr; self.size = d; self.dpr = dpr; self.draw();
    };
    window.addEventListener('resize', this.resize);
  }
  Wheel.prototype.set = function (prizes) {
    var self = this; this.byId = {};
    prizes.forEach(function (p) { self.byId[p.id] = p; });
    this.slices = PLB.buildSlices(prizes.map(function (p) { return { id: p.id, bat: p.bat }; }), 8);
    this.resize();
  };
  function lum(hex) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
  function fit(ctx, text, maxW, size) {
    ctx.font = '700 ' + size + 'px Inter, sans-serif';
    while (ctx.measureText(text).width > maxW && size > 9) { size -= 1; ctx.font = '700 ' + size + 'px Inter, sans-serif'; }
    return size;
  }
  Wheel.prototype.draw = function () {
    var ctx = this.ctx, n = this.slices.length, S = this.size * this.dpr;
    if (!S) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, S, S);
    var cx = S / 2, cy = S / 2, R = S / 2 - S * 0.035;
    ctx.save(); ctx.translate(cx, cy);
    // viền ngoài
    ctx.beginPath(); ctx.arc(0, 0, R + S * 0.03, 0, Math.PI * 2); ctx.fillStyle = '#013E20'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, R + S * 0.012, 0, Math.PI * 2); ctx.fillStyle = '#FFF2BC'; ctx.fill();
    if (!n) { ctx.restore(); return; }
    ctx.rotate(this.rot);
    var sa = Math.PI * 2 / n, i;
    for (i = 0; i < n; i++) {
      var p = this.byId[this.slices[i]] || { ten: '?', mau: '#888' }, out = p.het;
      var a0 = -Math.PI / 2 + i * sa, a1 = a0 + sa;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, a0, a1); ctx.closePath();
      ctx.fillStyle = out ? '#c9ccc0' : p.mau; ctx.fill();
      ctx.lineWidth = Math.max(2, S * 0.004); ctx.strokeStyle = '#FFF2BC'; ctx.stroke();
      ctx.save(); ctx.rotate(a0 + sa / 2);
      var light = out ? true : lum(p.mau) > 0.62;
      ctx.fillStyle = out ? '#6a6f63' : (light ? '#013E20' : '#fff');
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      var maxW = R * 0.66, size = fit(ctx, p.ten, maxW, Math.round(S * 0.042));
      ctx.fillText(p.ten, R * 0.9, out ? -size * 0.35 : 0);
      if (out) { ctx.font = '700 ' + Math.round(size * 0.8) + 'px Inter, sans-serif'; ctx.fillText('HẾT', R * 0.9, size * 0.7); }
      ctx.restore();
    }
    // tâm
    ctx.beginPath(); ctx.arc(0, 0, S * 0.07, 0, Math.PI * 2); ctx.fillStyle = '#FFF2BC'; ctx.fill();
    ctx.lineWidth = S * 0.01; ctx.strokeStyle = '#013E20'; ctx.stroke();
    ctx.restore();
    // kim chỉ
    ctx.save(); ctx.translate(cx, S * 0.012);
    ctx.beginPath(); ctx.moveTo(-S * 0.04, 0); ctx.lineTo(S * 0.04, 0); ctx.lineTo(0, S * 0.1); ctx.closePath();
    ctx.fillStyle = '#A15D3F'; ctx.fill(); ctx.lineWidth = S * 0.007; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore();
  };
  /** Quay và dừng ở một ô thuộc món prizeId. Trả về Promise khi dừng xong. */
  Wheel.prototype.spinTo = function (prizeId, ms) {
    var self = this, n = this.slices.length, cands = [], i;
    for (i = 0; i < n; i++) if (this.slices[i] === prizeId) cands.push(i);
    if (!cands.length) cands = [0];
    var k = cands[Math.floor(Math.random() * cands.length)], sa = Math.PI * 2 / n;
    var target = -((k + 0.5) * sa) + (Math.random() - 0.5) * sa * 0.7;
    var cur = ((this.rot % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    var base = this.rot - cur;
    var end = base + Math.PI * 2 * 6 + ((target % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    var start = this.rot, t0 = performance.now(), dur = ms || 5800;
    this.spinning = true;
    return new Promise(function (resolve) {
      function frame(t) {
        var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4);
        self.rot = start + (end - start) * e; self.draw();
        if (p < 1) requestAnimationFrame(frame); else { self.spinning = false; resolve(); }
      }
      requestAnimationFrame(frame);
    });
  };
  window.PLBWheel = Wheel;
})();
