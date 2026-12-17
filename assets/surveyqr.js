/* Mã QR dẫn tới trang khảo sát, hiện ở góc trang vòng quay. Chạm vào để phóng to cho khách quét. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var cfg = window.PLB_CONFIG || {};
  // Mặc định: trang khảo sát cùng tên miền, gắn ?src=minigame để admin biết khách vào từ mã này.
  var url = cfg.SURVEY_URL || (location.origin + '/?src=minigame');

  function svg(text) {
    var qr = qrcode(0, 'M'); qr.addData(text); qr.make();
    var n = qr.getModuleCount(), q = 2, d = '';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) d += 'M' + (c + q) + ' ' + (r + q) + 'h1v1h-1z';
    var s = n + q * 2;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + s + ' ' + s + '" shape-rendering="crispEdges" role="img" aria-label="Mã QR tới trang khảo sát">' +
      '<rect width="' + s + '" height="' + s + '" fill="#fff"/><path d="' + d + '" fill="#013E20"/></svg>';
  }

  var tag = svg(url);
  $('qrsmall').innerHTML = tag; $('qrlarge').innerHTML = tag;
  $('qrurl').textContent = url.replace(/^https?:\/\//, '').replace(/\?src=minigame$/, '');

  var big = $('qrbig');
  function open() { big.classList.add('on'); $('qrclose').focus(); }
  function close() { big.classList.remove('on'); }
  $('qrbox').onclick = open;
  big.onclick = close;
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && big.classList.contains('on')) close(); });
  window.PLBSurveyQR = { url: url, isOpen: function () { return big.classList.contains('on'); } };
})();
