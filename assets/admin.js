/* Trang quản trị: tổng quan KPI, phiếu, quà tặng, mã & vòng quay, phân tích, từ điển dữ liệu, xuất CSV. */
(function () {
  var root = document.getElementById('root');
  var pw = '', data = null, tab = 'tong', timer = 0, drafts = null, filter = { text: '', status: 'all' };
  try { pw = sessionStorage.getItem('plb_admin_pw') || ''; } catch (e) {}

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function pct(x, d) { return x === null || x === undefined ? '–' : (x * 100).toFixed(d === undefined ? 1 : d).replace('.', ',') + '%'; }
  function dec(x) { return x === null || x === undefined ? '–' : x.toFixed(2).replace('.', ','); }
  function toast(t, err) { var d = document.createElement('div'); d.className = 'toast' + (err ? ' err' : ''); d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600); }
  function call(action, extra) { return PLBApi.call(action, Object.assign({ password: pw }, extra || {})); }
  function localTime(iso) { if (!iso) return ''; var d = new Date(iso); return isNaN(d) ? iso : d.toLocaleString('vi-VN', { hour12: false }); }
  function optLabel(q, v) { var o = (q.options || []).filter(function (x) { return x.v === v; })[0]; return o ? o.t : v; }
  var STATUS = { dat: 'Đạt', gan_dat: 'Gần đạt', chua_dat: 'Chưa đạt', chua_co: 'Chưa có dữ liệu' };

  /* ---------- đăng nhập ---------- */
  function loginView(msg) {
    root.innerHTML = '<div class="login card"><h2>Quản trị booth</h2><p class="muted">Ủ Vị Tâm Giao · Phúc Long</p>' +
      '<label class="f" for="pw">Mật khẩu admin</label><input type="password" id="pw" autocomplete="current-password">' +
      (msg ? '<div class="err">' + esc(msg) + '</div>' : '') + '<div style="margin-top:12px"><button class="btn" id="lg" style="width:100%">Đăng nhập</button></div></div>';
    PLBApi.banner();
    var go = function () { pw = $('#pw').value; refresh(true); };
    $('#lg').onclick = go; $('#pw').onkeydown = function (e) { if (e.key === 'Enter') go(); }; $('#pw').focus();
  }

  function refresh(first) {
    return call('a_overview').then(function (r) {
      if (!r || !r.ok) {
        if (first || !data) { pw = ''; try { sessionStorage.removeItem('plb_admin_pw'); } catch (e) {} return loginView((r && r.message) || 'Không đăng nhập được'); }
        return toast((r && r.message) || 'Không tải được', true);
      }
      try { sessionStorage.setItem('plb_admin_pw', pw); } catch (e) {}
      data = r; if (!drafts) drafts = data.prizes.map(function (p) { return Object.assign({}, p); });
      render();
    });
  }

  /* ---------- khung ---------- */
  var TABS = [['tong', 'Tổng quan'], ['phieu', 'Phiếu khảo sát'], ['qua', 'Quà & vòng quay'], ['ma', 'Mã khách'], ['pt', 'Phân tích câu hỏi'], ['dd', 'Từ điển dữ liệu'], ['xuat', 'Xuất dữ liệu'], ['nk', 'Nhật ký']];
  function render() {
    var an = PLB.analyze(data.surveys, data.settings);
    root.innerHTML = '<div class="top"><h1>Quản trị · Ủ Vị Tâm Giao</h1><span style="font-size:13px;opacity:.85">' + esc(localTime(data.now)) + '</span><button class="btn sm alt" id="rf">Làm mới</button><button class="btn sm ghost" id="lo" style="color:#fff;border-color:#fff">Đăng xuất</button></div>' +
      '<div class="tabs">' + TABS.map(function (t) { return '<button data-t="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div><div class="main" id="body"></div>';
    PLBApi.banner();
    $('#rf').onclick = function () { refresh(); toast('Đã làm mới'); };
    $('#lo').onclick = function () { pw = ''; data = null; drafts = null; try { sessionStorage.removeItem('plb_admin_pw'); } catch (e) {} clearInterval(timer); loginView(); };
    root.querySelectorAll('.tabs button').forEach(function (b) { b.onclick = function () { tab = b.getAttribute('data-t'); render(); }; });
    var body = $('#body');
    ({ tong: tongView, phieu: phieuView, qua: quaView, ma: maView, pt: ptView, dd: ddView, xuat: xuatView, nk: nkView })[tab](body, an);
    clearInterval(timer);
    if (tab === 'tong' || tab === 'ma') timer = setInterval(function () { if (!document.hidden) silent(); }, 20000);
  }
  function silent() { call('a_overview').then(function (r) { if (r && r.ok) { data = r; if (tab === 'tong' || tab === 'ma') { var y = window.scrollY; render(); window.scrollTo(0, y); } } }); }

  /* ---------- tổng quan ---------- */
  function tongView(body, an) {
    var c = an.counts, o = an.overall, codes = data.codes, spun = codes.filter(function (x) { return x.trang_thai === 'da_quay'; }).length;
    var h = '<div class="grid4">' +
      kpiBox('Phiếu nhận được', c.tong_phieu, 'Hợp lệ ' + c.hop_le + ' · Bị loại ' + c.bi_loai) +
      kpiBox('Mã đã cấp', codes.length, 'Đã quay ' + spun + ' · Chưa quay ' + codes.filter(function (x) { return x.trang_thai === 'chua_quay'; }).length) +
      kpiBox('Phiếu có cờ cảnh báo', c.co_nhac, 'Vẫn tính, nhưng nên xem lại') +
      kpiBox('NPS thương hiệu', an.nps_pl ? an.nps_pl.nps : '–', an.nps_pl ? 'Giới thiệu ' + an.nps_pl.promoters + ' · Chê ' + an.nps_pl.detractors + ' (n=' + an.nps_pl.n + ')' : 'Chưa có') +
      kpiBox('NPS gian trải nghiệm', an.nps_gian ? an.nps_gian.nps : '–', an.nps_gian ? 'n=' + an.nps_gian.n : 'Chưa có') + '</div>';
    h += '<div class="card" style="margin-top:14px"><div class="row" style="margin:0"><div><label class="f">Số khách đã bắt đầu trải nghiệm (sổ đếm của người điều phối, dùng tính K7)</label><input type="number" id="kbd" min="0" value="' + esc(data.settings.khach_bat_dau || '') + '" style="max-width:160px"></div>' +
      '<div style="align-self:flex-end"><button class="btn sm" id="kbds">Lưu</button></div>' +
      '<div style="align-self:flex-end"><label class="checkrow" style="padding:0"><input type="checkbox" id="nop"' + (data.settings.cho_phep_nop === '0' ? '' : ' checked') + '><span>Đang nhận phiếu</span></label></div></div></div>';
    h += '<div class="card"><h3>Kết quả KPI</h3>' +
      (o.chi_xu_huong ? '<p class="err" style="margin-top:0">Mới có ' + c.hop_le + ' phiếu hợp lệ (dưới 30): chỉ xem là xu hướng, chưa đủ để kết luận.</p>' : '') +
      '<p class="muted" style="margin-top:0">Thành công khi K1 đạt và có ít nhất 4 trong 7 KPI còn lại đạt. Hiện K1: <b>' + STATUS[an.kpis[0].status] + '</b>, KPI còn lại đạt: <b>' + o.so_kpi_con_lai_dat + '/7</b> → ' + (o.chi_xu_huong ? '<b>tạm thời ' + (o.thanh_cong ? 'đạt' : 'chưa đạt') + ' (chưa đủ mẫu)</b>' : (o.thanh_cong ? '<b style="color:var(--ok)">ĐẠT</b>' : '<b>chưa đạt</b>')) + '.</p>' +
      '<div class="tbl"><table class="t"><thead><tr><th>KPI</th><th>Chỉ số</th><th>Chỉ tiêu</th><th>Kết quả</th><th>Khoảng tin cậy 95%</th><th>Mẫu</th><th>Trạng thái</th><th>Mốc giữa kỳ</th><th>Cách tính</th></tr></thead><tbody>' +
      an.kpis.map(function (k) {
        var isMean = k.unit === 'mean5';
        return '<tr><td><b>' + k.id + '</b></td><td>' + esc(k.name) + '</td><td>' + (isMean ? '≥ ' + dec(k.target) : '≥ ' + pct(k.target, 0)) + '</td><td><b>' + (isMean ? dec(k.value) : pct(k.value)) + '</b>' + (k.k !== null && k.k !== undefined && k.id !== 'K7' ? ' <span class="muted">(' + k.k + '/' + k.n + ')</span>' : '') + '</td><td>' + (k.ci ? pct(k.ci[0]) + ' – ' + pct(k.ci[1]) : '–') + '</td><td>' + k.n + '</td><td><span class="pill ' + k.status + '">' + STATUS[k.status] + '</span></td><td>' + esc(k.baseline) + '</td><td class="muted">' + esc(k.formula) + (k.note ? '<br><b>' + esc(k.note) + '</b>' : '') + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="muted">K1, K2 dùng mã hoá tự động theo từ khoá làm gợi ý. Hãy để hai người mã hoá độc lập ở tab "Phiếu khảo sát", mã hoá tay sẽ thay mã tự động. K8 ở đây là số tự khai; số chính thức lấy từ phiếu quan sát tại booth.</p></div>';
    h += '<div class="card"><h3>Đối chiếu nhớ tự do và nhớ có gợi ý</h3><p class="muted" style="margin-top:0">Chênh lệch lớn cho thấy khách nhận ra khi được gợi ý nhưng chưa tự nhớ.</p>' +
      '<p>K1 trắc nghiệm (chọn đúng thông điệp): <b>' + pct(an.k1_trac_nghiem) + '</b> · K2 trắc nghiệm (chọn "Ủ bằng tay"): <b>' + pct(an.k2_trac_nghiem) + '</b></p>' +
      '<p>Nhận biết đầu tiên (top-of-mind): ' + Object.keys(an.tom).sort(function (a, b) { return an.tom[b] - an.tom[a]; }).map(function (k) { return esc(({phuclong:'Phúc Long',highlands:'Highlands',starbucks:'Starbucks',tch:'The Coffee House',cong:'Cộng',katinat:'Katinat',khac:'Khác'})[k] || k) + ' ' + an.tom[k] + ' (' + pct(an.tom[k] / Math.max(1, c.hop_le), 0) + ')'; }).join(' · ') + '</p></div>';
    body.innerHTML = h;
    $('#kbds').onclick = function () { call('a_settings_save', { settings: { khach_bat_dau: $('#kbd').value } }).then(function (r) { if (r.ok) { toast('Đã lưu'); refresh(); } else toast(r.message, true); }); };
    $('#nop').onchange = function () { call('a_settings_save', { settings: { cho_phep_nop: $('#nop').checked ? '1' : '0' } }).then(function (r) { toast(r.ok ? 'Đã lưu' : r.message, !r.ok); refresh(); }); };
  }
  function kpiBox(l, n, f) { return '<div class="kpi"><div class="l">' + esc(l) + '</div><div class="n">' + esc(n) + '</div><div class="f">' + esc(f) + '</div></div>'; }

  /* ---------- phiếu ---------- */
  function phieuView(body) {
    var rows = data.surveys.slice().reverse().filter(function (r) {
      if (filter.status === 'valid' && !PLB.isValid(r)) return false;
      if (filter.status === 'bad' && PLB.isValid(r)) return false;
      if (filter.status === 'flag' && !r.co_nhac) return false;
      if (filter.text) { var t = PLB.norm(filter.text); if (PLB.norm([r.id, r.ma_khach, r.k1_ke_lai, r.k2_khac, r.thich_nhat, r.cai_thien, r.ghi_chu].join(' ')).indexOf(t) < 0) return false; }
      return true;
    });
    var h = '<div class="row"><input type="text" id="ft" placeholder="Tìm theo mã phiếu, mã khách, nội dung" value="' + esc(filter.text) + '" style="max-width:340px"><select id="fs" style="max-width:220px">' +
      [['all', 'Tất cả'], ['valid', 'Hợp lệ'], ['bad', 'Bị loại'], ['flag', 'Có cờ cảnh báo']].map(function (x) { return '<option value="' + x[0] + '"' + (filter.status === x[0] ? ' selected' : '') + '>' + x[1] + '</option>'; }).join('') + '</select><span class="muted">' + rows.length + ' phiếu</span></div>';
    h += '<div class="tbl"><table class="t"><thead><tr><th>Phiếu</th><th>Mã</th><th>Giờ nộp</th><th>Giây</th><th>Hợp lệ</th><th>Cờ / lý do loại</th><th>K1 kể lại</th><th>Mã K1 (gợi ý → tay)</th><th>K2 khác</th><th>Mã K2</th><th></th></tr></thead><tbody>';
    rows.forEach(function (r) {
      var ok = PLB.isValid(r);
      h += '<tr data-id="' + esc(r.id) + '"><td><b>' + esc(r.id) + '</b></td><td>' + esc(r.ma_khach) + '</td><td>' + esc(localTime(r.nop_luc_at)) + '</td><td>' + esc(r.thoi_luong_giay) + '</td>' +
        '<td><span class="pill ' + (ok ? 'yes' : 'no') + '">' + (ok ? 'Hợp lệ' : 'Loại') + '</span>' + (r.hop_le_admin ? '<div class="muted">admin: ' + esc(r.hop_le_admin) + '</div>' : '') + '</td>' +
        '<td class="muted">' + esc([r.ly_do_loai, r.co_nhac].filter(Boolean).join(' | ')) + '</td>' +
        '<td style="max-width:260px">' + esc(r.k1_ke_lai) + '</td>' +
        '<td>' + codeSel('k1', PLB.autoK1(r.k1_ke_lai), r.ma_hoa_k1, ['dung', 'mot_phan', 'sai']) + '</td>' +
        '<td style="max-width:260px">' + esc(r.k2_khac) + '</td>' +
        '<td>' + codeSel('k2', PLB.autoK2(r.k2_khac), r.ma_hoa_k2, ['dung', 'sai']) + '</td>' +
        '<td style="white-space:nowrap"><button class="btn sm alt" data-a="giu">Giữ</button> <button class="btn sm ghost" data-a="loai">Loại</button> <button class="btn sm ghost" data-a="auto">Tự động</button> <button class="btn sm ghost" data-a="xem">Xem</button> <button class="btn sm danger" data-a="xoa">Xoá</button></td></tr>';
    });
    h += '</tbody></table></div>';
    body.innerHTML = h;
    $('#ft').oninput = function () { filter.text = this.value; var p = this.selectionStart; phieuView(body); var n = $('#ft'); n.focus(); n.setSelectionRange(p, p); };
    $('#fs').onchange = function () { filter.status = this.value; phieuView(body); };
    body.querySelectorAll('select[data-c]').forEach(function (s) {
      s.onchange = function () {
        var id = s.closest('tr').getAttribute('data-id'), patch = {}; patch[s.getAttribute('data-c') === 'k1' ? 'ma_hoa_k1' : 'ma_hoa_k2'] = s.value;
        call('a_survey_update', { id: id, patch: patch }).then(function (r) { toast(r.ok ? 'Đã lưu mã hoá' : r.message, !r.ok); if (r.ok) refreshQuiet(); });
      };
    });
    body.querySelectorAll('button[data-a]').forEach(function (b) {
      b.onclick = function () {
        var id = b.closest('tr').getAttribute('data-id'), a = b.getAttribute('data-a');
        if (a === 'xem') return detail(id);
        if (a === 'xoa') { if (!confirm('Xoá phiếu ' + id + '? Mã khách vẫn giữ nguyên. Không hoàn tác được.')) return; return call('a_survey_delete', { id: id }).then(function (r) { toast(r.ok ? 'Đã xoá' : r.message, !r.ok); refresh(); }); }
        call('a_survey_update', { id: id, patch: { hop_le_admin: a === 'auto' ? '' : a } }).then(function (r) { toast(r.ok ? 'Đã lưu' : r.message, !r.ok); refresh(); });
      };
    });
  }
  function refreshQuiet() { call('a_overview').then(function (r) { if (r && r.ok) data = r; }); }
  function codeSel(k, auto, manual, opts) {
    var lbl = { dung: 'Đúng', mot_phan: 'Một phần', sai: 'Sai' };
    return '<select data-c="' + k + '" style="min-width:110px"><option value="">Tự động: ' + lbl[auto] + '</option>' + opts.map(function (o) { return '<option value="' + o + '"' + (manual === o ? ' selected' : '') + '>' + lbl[o] + '</option>'; }).join('') + '</select>';
  }
  function detail(id) {
    var r = data.surveys.filter(function (x) { return x.id === id; })[0], h = '<h3>Phiếu ' + esc(id) + '</h3><div class="tbl" style="max-height:70vh"><table class="t"><tbody>';
    PLB.allQuestions().forEach(function (q) {
      var v = r[q.id], t;
      if (q.type === 'grid') t = q.rows.map(function (x) { return esc(x.t) + ': <b>' + esc(v ? v[x.id] : '') + '</b>'; }).join('<br>');
      else if (q.type === 'multi') t = (v || []).map(function (x) { return esc(optLabel(q, x)); }).join(', ');
      else if (q.type === 'single') t = esc(optLabel(q, v));
      else t = esc(v);
      h += '<tr><td style="width:36%"><b>' + esc(q.id) + '</b><br><span class="muted">' + esc(q.label) + '</span></td><td>' + t + '</td></tr>';
    });
    h += '</tbody></table></div><div class="row"><button class="btn sm" id="dc">Đóng</button></div>';
    var d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:60;display:flex;align-items:center;justify-content:center;padding:16px';
    d.innerHTML = '<div class="card" style="max-width:820px;width:100%;margin:0;max-height:92vh;overflow:auto">' + h + '</div>'; document.body.appendChild(d);
    d.onclick = function (e) { if (e.target === d || e.target.id === 'dc') d.remove(); };
  }

  /* ---------- quà & vòng quay ---------- */
  function quaView(body) {
    var h = '<div class="card"><h3>Quà trên vòng quay</h3><p class="muted" style="margin-top:0">Ô nào hết quà vẫn nằm trên vòng quay (hiện màu xám, ghi "HẾT") nhưng máy chủ không bao giờ quay vào ô đó. Sửa "Còn lại" để nạp thêm hoặc bớt. Trọng số là mức dễ trúng tương đối giữa các ô còn quay được: ví dụ 10 và 5 thì ô đầu dễ trúng gấp đôi.</p>' +
      '<div class="tbl"><table class="t"><thead><tr><th>Thứ tự</th><th>Tên ô</th><th>Màu</th><th>Ban đầu</th><th>Còn lại</th><th>Không giới hạn</th><th>Là quà thật</th><th>Trọng số</th><th>Bật</th><th>Đã quay trúng</th><th></th></tr></thead><tbody>';
    var wins = {}; data.codes.forEach(function (c) { if (c.qua_id) wins[c.qua_id] = (wins[c.qua_id] || 0) + 1; });
    drafts.forEach(function (p, i) {
      h += '<tr data-i="' + i + '"><td><input type="number" data-f="thu_tu" value="' + esc(p.thu_tu) + '" style="width:64px"></td><td><input type="text" data-f="ten" value="' + esc(p.ten) + '" style="min-width:170px"></td>' +
        '<td><input type="color" data-f="mau" value="' + esc(p.mau) + '"></td><td><input type="number" min="0" data-f="ban_dau" value="' + esc(p.ban_dau) + '" style="width:76px"></td>' +
        '<td><input type="number" min="0" data-f="con_lai" value="' + esc(p.con_lai) + '" style="width:76px"' + (+p.vo_han ? ' disabled' : '') + '></td>' +
        '<td><input type="checkbox" data-f="vo_han"' + (+p.vo_han ? ' checked' : '') + '></td><td><input type="checkbox" data-f="la_qua"' + (+p.la_qua ? ' checked' : '') + '></td>' +
        '<td><input type="number" min="0" step="0.5" data-f="trong_so" value="' + esc(p.trong_so) + '" style="width:76px"></td><td><input type="checkbox" data-f="bat"' + (+p.bat ? ' checked' : '') + '></td>' +
        '<td>' + (wins[p.id] || 0) + '</td><td><button class="btn sm danger" data-del="' + i + '">Xoá</button></td></tr>';
    });
    h += '</tbody></table></div><div class="row"><button class="btn sm alt" id="addp">+ Thêm ô quà</button><button class="btn" id="savep">Lưu thay đổi</button><button class="btn ghost sm" id="resetp">Hoàn tác chưa lưu</button></div></div>' +
      '<div class="card"><h3>Xem trước vòng quay</h3><div style="max-width:420px"><canvas id="wprev" style="width:100%;aspect-ratio:1"></canvas></div></div>';
    body.innerHTML = h;
    var w = new PLBWheel($('#wprev')); w.set(previewPrizes());
    body.querySelectorAll('tr[data-i] [data-f]').forEach(function (el) {
      el.onchange = function () {
        var i = +el.closest('tr').getAttribute('data-i'), f = el.getAttribute('data-f');
        drafts[i][f] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : (el.type === 'number' ? Number(el.value) : el.value);
        if (f === 'vo_han') { quaView(body); return; }
        w.set(previewPrizes());
      };
    });
    body.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-del'); if (confirm('Xoá ô "' + drafts[i].ten + '" khỏi vòng quay?')) { drafts.splice(i, 1); quaView(body); } }; });
    $('#addp').onclick = function () { drafts.push({ id: '', ten: 'Quà mới', mau: '#4F7DBF', ban_dau: 5, con_lai: 5, trong_so: 5, vo_han: 0, la_qua: 1, bat: 1, thu_tu: drafts.length + 1 }); quaView(body); };
    $('#resetp').onclick = function () { drafts = data.prizes.map(function (p) { return Object.assign({}, p); }); quaView(body); };
    $('#savep').onclick = function () {
      call('a_prizes_save', { prizes: drafts }).then(function (r) {
        if (!r.ok) return toast(r.message, true);
        toast('Đã lưu vòng quay'); drafts = null; refresh();
      });
    };
  }
  function previewPrizes() { return drafts.map(function (p) { var q = Object.assign({}, p); return Object.assign(q, { het: !PLB.available(p) }); }); }

  /* ---------- mã khách ---------- */
  function maView(body) {
    var spun = data.codes.filter(function (c) { return c.trang_thai === 'da_quay'; });
    var h = '<div class="card"><h3>Cấp mã thủ công</h3><p class="muted" style="margin-top:0">Dùng khi khách không muốn làm khảo sát nhưng vẫn muốn tham gia vòng quay (mã này không gắn phiếu).</p><div class="row"><input type="text" id="lydo" placeholder="Ghi chú (không bắt buộc)" style="max-width:320px"><button class="btn" id="mk">Cấp mã mới</button><b id="mkout" style="font-size:26px;font-family:Lora,serif"></b></div></div>';
    h += '<div class="card"><h3>Danh sách mã (' + data.codes.length + ')</h3><div class="tbl"><table class="t"><thead><tr><th>Mã</th><th>Loại</th><th>Trạng thái</th><th>Phiếu</th><th>Quà</th><th>Giờ quay</th><th>Đã trao</th><th></th></tr></thead><tbody>';
    data.codes.slice().reverse().forEach(function (c) {
      var L = { khao_sat: 'Khảo sát', duoi18: 'Dưới 18', admin: 'Thủ công' }, S = { chua_quay: 'Chưa quay', da_quay: 'Đã quay', huy: 'Đã huỷ' };
      h += '<tr data-m="' + esc(c.ma) + '"><td><b>' + esc(c.ma) + '</b></td><td>' + (L[c.loai] || '') + '</td><td>' + (S[c.trang_thai] || '') + '</td><td>' + esc(c.khao_sat_id) + '</td><td>' + esc(c.qua_ten) + '</td><td>' + esc(localTime(c.quay_luc_at)) + '</td>' +
        '<td>' + (c.trang_thai === 'da_quay' && c.qua_id && !data.prizes.filter(function (p) { return p.id === c.qua_id && !+p.la_qua; }).length ? '<input type="checkbox" data-claim' + (c.da_trao ? ' checked' : '') + '>' : '') + '</td>' +
        '<td>' + (c.trang_thai === 'da_quay' ? '<button class="btn sm ghost" data-v="void">Huỷ lượt quay</button>' : '') + (c.trang_thai === 'chua_quay' ? ' <button class="btn sm ghost" data-v="cancel">Huỷ mã</button>' : '') + '</td></tr>';
    });
    h += '</tbody></table></div><p class="muted">"Huỷ lượt quay" hoàn lại 1 quà vào kho và mở lại mã để quay lần nữa (dùng khi quay nhầm, lỗi mạng).</p></div>';
    body.innerHTML = h;
    $('#mk').onclick = function () { call('a_code_create', { ly_do: $('#lydo').value }).then(function (r) { if (r.ok) { $('#mkout').textContent = r.code; toast('Đã cấp mã ' + r.code); refreshQuiet(); } else toast(r.message, true); }); };
    body.querySelectorAll('[data-v]').forEach(function (b) {
      b.onclick = function () {
        var m = b.closest('tr').getAttribute('data-m'), v = b.getAttribute('data-v');
        if (!confirm((v === 'void' ? 'Huỷ lượt quay của mã ' : 'Huỷ mã ') + m + '?')) return;
        call(v === 'void' ? 'a_spin_void' : 'a_code_cancel', { code: m }).then(function (r) { toast(r.ok ? 'Xong' : r.message, !r.ok); drafts = null; refresh(); });
      };
    });
    body.querySelectorAll('[data-claim]').forEach(function (cb) { cb.onchange = function () { var m = cb.closest('tr').getAttribute('data-m'); PLBApi.call('claim', { code: m, da_trao: cb.checked }).then(function (r) { toast(r.ok ? 'Đã cập nhật' : r.message, !r.ok); refreshQuiet(); }); }; });
  }

  /* ---------- phân tích câu hỏi ---------- */
  function ptView(body) {
    var h = '<p class="muted">Chỉ tính phiếu hợp lệ (' + data.surveys.filter(PLB.isValid).length + ' phiếu).</p>';
    PLB.SECTIONS.forEach(function (s) {
      h += '<h3 style="margin-top:18px">Phần ' + s.icon + ' · ' + esc(s.title) + '</h3>';
      s.questions.forEach(function (q) {
        var d = PLB.distribution(q, data.surveys);
        h += '<details class="q"><summary>' + esc(q.label) + ' <span class="muted">(n=' + d.n + ')</span></summary><p class="muted"><b>Vì sao hỏi:</b> ' + esc(q.why) + '</p>';
        if (q.type === 'grid') {
          h += '<table class="t"><thead><tr><th>Dòng</th><th>Trung bình</th><th>% chọn 4–5</th><th>1 · 2 · 3 · 4 · 5</th></tr></thead><tbody>' + d.rows.map(function (r) { return '<tr><td>' + esc(r.t) + '</td><td>' + dec(r.mean) + '</td><td>' + pct(r.top2) + '</td><td>' + r.dist.join(' · ') + '</td></tr>'; }).join('') + '</tbody></table>';
        } else if (d.items.length) {
          h += '<table class="t"><tbody>' + d.items.map(function (i) { return '<tr><td style="width:44%">' + esc(i.t) + '</td><td style="width:110px">' + i.k + ' (' + pct(i.p, 0) + ')</td><td><div class="bar2"><i style="width:' + Math.round(i.p * 100) + '%"></i></div></td></tr>'; }).join('') + '</tbody></table>' + (d.mean !== undefined && d.mean !== null ? '<p>Trung bình: <b>' + dec(d.mean) + '</b></p>' : '');
        } else {
          var texts = data.surveys.filter(PLB.isValid).map(function (r) { return r[q.id]; }).filter(Boolean);
          h += '<ul style="padding-left:18px;max-height:260px;overflow:auto">' + texts.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
        }
        h += '</details>';
      });
    });
    body.innerHTML = h;
  }

  /* ---------- từ điển dữ liệu ---------- */
  function dictRows() {
    var rows = [];
    PLB.META_FIELDS.forEach(function (m) { rows.push({ cot: m[0], phan: 'Hệ thống', cau_hoi: m[1], loai: 'tự động', dap_an: '', kpi: '', ly_do: m[2] }); });
    rows.push({ cot: 'dong_y', phan: 'Hệ thống', cau_hoi: 'Khách đã tích đồng ý', loai: 'tự động', dap_an: '1', kpi: 'Đạo đức dữ liệu', ly_do: 'Bằng chứng khách đồng ý trước khi làm phiếu.' });
    PLB.SECTIONS.forEach(function (s) {
      s.questions.forEach(function (q) {
        var T = { single: 'Chọn một', multi: 'Chọn nhiều (nối bằng |)', text: 'Văn bản ngắn', longtext: 'Văn bản dài', scale10: 'Thang 0–10', grid: 'Lưới 1–5' };
        if (q.type === 'grid') q.rows.forEach(function (r) { rows.push({ cot: PLB.fieldName(q.id, r.id), phan: s.icon + ' ' + s.title, cau_hoi: q.label + ' → ' + r.t, loai: T[q.type], dap_an: (q.likert || PLB.LIKERT).map(function (x) { return x.v + '=' + x.t; }).join('; '), kpi: r.kpi || q.kpi, ly_do: r.why || q.why }); });
        else rows.push({ cot: q.id, phan: s.icon + ' ' + s.title, cau_hoi: q.label, loai: T[q.type], dap_an: (q.options || []).map(function (o) { return o.v + '=' + o.t; }).join('; '), kpi: q.kpi, ly_do: q.why + (q.correct ? ' Đáp án đúng: ' + q.correct.join(', ') + '.' : '') });
      });
    });
    return rows;
  }
  function ddView(body) {
    var rows = dictRows();
    body.innerHTML = '<p class="muted">Mọi cột dữ liệu đều có lý do thu thập và KPI liên quan. Bấm "Xuất từ điển" ở tab Xuất dữ liệu để đính kèm báo cáo.</p><div class="tbl" style="max-height:75vh"><table class="t"><thead><tr><th>Cột</th><th>Phần</th><th>Câu hỏi</th><th>Loại</th><th>Đáp án (mã=nhãn)</th><th>KPI</th><th>Vì sao thu thập</th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr><td><code>' + esc(r.cot) + '</code></td><td>' + esc(r.phan) + '</td><td>' + esc(r.cau_hoi) + '</td><td>' + esc(r.loai) + '</td><td class="muted">' + esc(r.dap_an) + '</td><td>' + esc(r.kpi) + '</td><td>' + esc(r.ly_do) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }

  /* ---------- xuất ---------- */
  function csv(rows, cols) {
    var q = function (v) { v = v === undefined || v === null ? '' : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
    return '﻿' + [cols.map(q).join(',')].concat(rows.map(function (r) { return cols.map(function (c) { return q(r[c]); }).join(','); })).join('\r\n');
  }
  function download(name, text) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  function flatRows(labels) {
    return data.surveys.map(function (r) {
      var f = PLB.flattenAnswers(r), o = {};
      PLB.TABLES.KhaoSat.forEach(function (c) { o[c] = r[c] === undefined ? '' : r[c]; });
      PLB.allQuestions().forEach(function (q) {
        if (q.type === 'grid') q.rows.forEach(function (x) { o[PLB.fieldName(q.id, x.id)] = r[q.id] ? r[q.id][x.id] : ''; });
        else if (q.type === 'multi') o[q.id] = labels ? (r[q.id] || []).map(function (v) { return optLabel(q, v); }).join(' | ') : (r[q.id] || []).join('|');
        else if (q.type === 'single') o[q.id] = labels ? optLabel(q, r[q.id]) : r[q.id];
        else o[q.id] = r[q.id] === null ? '' : r[q.id];
      });
      o.ma_hoa_k1_cuoi = PLB.finalK1(r); o.ma_hoa_k2_cuoi = PLB.finalK2(r); o.hop_le_cuoi = PLB.isValid(r) ? 1 : 0;
      return o;
    });
  }
  function xuatView(body) {
    var today = new Date().toISOString().slice(0, 10);
    body.innerHTML = '<div class="card"><h3>Xuất dữ liệu (CSV, mở được bằng Excel và Google Sheets)</h3><div class="row">' +
      '<button class="btn" id="x1">Phiếu khảo sát · mã đáp án</button><button class="btn" id="x2">Phiếu khảo sát · nhãn tiếng Việt</button><button class="btn alt" id="x3">Danh sách mã khách</button><button class="btn alt" id="x4">Lịch sử vòng quay</button><button class="btn alt" id="x5">Từ điển dữ liệu</button><button class="btn alt" id="x6">KPI</button></div>' +
      '<p class="muted">Bản "mã đáp án" dùng để phân tích bằng công thức; bản "nhãn" dùng để đọc và trích dẫn. Cả hai đều kèm các cột kết quả mã hoá cuối cùng (<code>ma_hoa_k1_cuoi</code>, <code>ma_hoa_k2_cuoi</code>, <code>hop_le_cuoi</code>). Dữ liệu gốc luôn nằm trong Google Sheet của bạn.</p></div>';
    var hdr = function (labels) { var c = PLB.TABLES.KhaoSat.slice(); c.push('ma_hoa_k1_cuoi', 'ma_hoa_k2_cuoi', 'hop_le_cuoi'); return c; };
    $('#x1').onclick = function () { download('khao_sat_ma_' + today + '.csv', csv(flatRows(false), hdr())); };
    $('#x2').onclick = function () { download('khao_sat_nhan_' + today + '.csv', csv(flatRows(true), hdr())); };
    $('#x3').onclick = function () { download('ma_khach_' + today + '.csv', csv(data.codes, PLB.TABLES.MaKhach)); };
    $('#x4').onclick = function () { download('vong_quay_' + today + '.csv', csv(data.spins, PLB.TABLES.VongQuay)); };
    $('#x5').onclick = function () { download('tu_dien_du_lieu.csv', csv(dictRows(), ['cot', 'phan', 'cau_hoi', 'loai', 'dap_an', 'kpi', 'ly_do'])); };
    $('#x6').onclick = function () {
      var an = PLB.analyze(data.surveys, data.settings);
      download('kpi_' + today + '.csv', csv(an.kpis.map(function (k) { return { id: k.id, chi_so: k.name, chi_tieu: k.target, ket_qua: k.value, tu: k.ci ? k.ci[0] : '', den: k.ci ? k.ci[1] : '', so_dat: k.k, mau: k.n, trang_thai: STATUS[k.status], cach_tinh: k.formula }; }), ['id', 'chi_so', 'chi_tieu', 'ket_qua', 'tu', 'den', 'so_dat', 'mau', 'trang_thai', 'cach_tinh']));
    };
  }

  function nkView(body) {
    body.innerHTML = '<div class="tbl"><table class="t"><thead><tr><th>Giờ</th><th>Ai</th><th>Hành động</th><th>Chi tiết</th></tr></thead><tbody>' + data.log.map(function (l) { return '<tr><td>' + esc(localTime(l.luc_at)) + '</td><td>' + esc(l.ai) + '</td><td>' + esc(l.hanh_dong) + '</td><td>' + esc(l.chi_tiet) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      (PLBApi.demo ? '<div class="row"><button class="btn danger sm" id="rs">Xoá toàn bộ dữ liệu demo</button></div>' : '');
    var rs = $('#rs'); if (rs) rs.onclick = function () { if (confirm('Xoá hết dữ liệu demo trong trình duyệt này?')) call('a_reset_demo').then(function () { drafts = null; refresh(); }); };
  }

  if (pw) refresh(true); else loginView();
})();
