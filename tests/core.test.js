const assert = require('assert');
const { PLB, memStore, goodAnswers, ctxWith } = require('./helpers.js');

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { console.error('FAIL  ' + name + '\n      ' + (e.stack || e).split('\n').slice(0, 4).join('\n      ')); process.exitCode = 1; }
}
const sub = (st, ctx, over, meta, nonce) => PLB.handle(st, { action: 'submit', nonce: nonce || ('n' + Math.random()), answers: goodAnswers(over), meta: Object.assign({ thoi_luong_giay: 400, thiet_bi: 'ios' }, meta || {}) }, ctx);

test('schema: id câu hỏi không trùng, mọi câu có lý do hỏi', () => {
  const ids = {};
  PLB.allQuestions().forEach((q) => {
    assert(!ids[q.id], 'trùng ' + q.id); ids[q.id] = 1;
    assert(q.why && q.why.length > 10, 'thiếu why ' + q.id);
    assert(q.kpi, 'thiếu kpi ' + q.id);
    if (q.type === 'grid') q.rows.forEach((r) => assert(r.why || q.why, 'thiếu why dòng ' + r.id));
    if (q.type === 'single' || q.type === 'multi') { const v = {}; q.options.forEach((o) => { assert(!v[o.v], 'trùng option ' + q.id + '.' + o.v); v[o.v] = 1; }); }
  });
});

test('nộp phiếu hợp lệ: mã 6 số, có hàng trong KhaoSat và MaKhach', () => {
  const st = memStore(), ctx = ctxWith();
  const r = sub(st, ctx);
  assert(r.ok, JSON.stringify(r));
  assert(/^[1-9]\d{5}$/.test(r.code), r.code);
  assert.strictEqual(st.t.KhaoSat.length, 1);
  assert.strictEqual(st.t.KhaoSat[0].hop_le, 1);
  assert.strictEqual(st.t.KhaoSat[0].ma_khach, r.code);
  assert.strictEqual(st.t.MaKhach[0].trang_thai, 'chua_quay');
});

test('nộp lại cùng nonce không tạo phiếu hay mã mới', () => {
  const st = memStore(), ctx = ctxWith();
  const a = sub(st, ctx, null, null, 'x1'), b = sub(st, ctx, null, null, 'x1');
  assert.strictEqual(a.code, b.code); assert(b.repeat);
  assert.strictEqual(st.t.KhaoSat.length, 1);
});

test('phiếu thiếu câu bắt buộc bị từ chối kèm danh sách lỗi', () => {
  const st = memStore(), ctx = ctxWith();
  const a = goodAnswers(); delete a.tom; delete a.cn.am_ap;
  const r = PLB.handle(st, { action: 'submit', nonce: 'q', answers: a, meta: {} }, ctx);
  assert(!r.ok && r.errors.tom && r.errors.cn);
  assert.strictEqual((st.t.KhaoSat || []).length, 0);
});

test('lựa chọn ngoài danh sách bị chặn', () => {
  const st = memStore(), ctx = ctxWith();
  const r = PLB.handle(st, { action: 'submit', nonce: 'q', answers: goodAnswers({ gioi_tinh: 'hack' }), meta: {} }, ctx);
  assert(!r.ok && r.errors.gioi_tinh);
});

test('chống chèn công thức vào Sheet', () => {
  const st = memStore(), ctx = ctxWith();
  sub(st, ctx, { k1_ke_lai: '=HYPERLINK("http://x","y") tâm giao ủ lâu' });
  assert(st.t.KhaoSat[0].k1_ke_lai.startsWith("'="));
});

test('câu gài sai → phiếu bị loại, vẫn được mã', () => {
  const st = memStore(), ctx = ctxWith();
  const r1 = sub(st, ctx, { khu_dau: 'giao' });
  const r2 = sub(st, ctx, { tra_duoi_moi: 1, tra_duoc_moi: 'ca_phe' });
  assert(r1.ok && r2.ok);
  assert.strictEqual(st.t.KhaoSat[0].hop_le, 0); assert(/gai_khu_dau/.test(st.t.KhaoSat[0].ly_do_loai));
  assert.strictEqual(st.t.KhaoSat[1].hop_le, 0); assert(/gai_tra_duoc_moi/.test(st.t.KhaoSat[1].ly_do_loai));
});

test('chọn "mình không nhớ" ở câu gài vẫn hợp lệ', () => {
  const st = memStore(), ctx = ctxWith();
  sub(st, ctx, { khu_dau: 'khong_nho', tra_duoc_moi: 'khong_nho' });
  assert.strictEqual(st.t.KhaoSat[0].hop_le, 1);
});

test('dòng gài trong lưới phải bằng 1', () => {
  const st = memStore(), ctx = ctxWith();
  const a = goodAnswers(); a.cn.gai = 4;
  PLB.handle(st, { action: 'submit', nonce: 'a', answers: a, meta: { thoi_luong_giay: 400 } }, ctx);
  const b = goodAnswers(); b.f_thich.gai = 3;
  PLB.handle(st, { action: 'submit', nonce: 'b', answers: b, meta: { thoi_luong_giay: 400 } }, ctx);
  assert(/gai_cn_gai/.test(st.t.KhaoSat[0].ly_do_loai));
  assert(/gai_f_thich_gai/.test(st.t.KhaoSat[1].ly_do_loai));
});

test('điền quá nhanh (<60s) bị loại, <150s chỉ cảnh báo', () => {
  const st = memStore(), ctx = ctxWith();
  sub(st, ctx, null, { thoi_luong_giay: 40 }); sub(st, ctx, null, { thoi_luong_giay: 100 });
  assert.strictEqual(st.t.KhaoSat[0].hop_le, 0); assert(/qua_nhanh/.test(st.t.KhaoSat[0].ly_do_loai));
  assert.strictEqual(st.t.KhaoSat[1].hop_le, 1); assert(/nhanh_duoi_150s/.test(st.t.KhaoSat[1].co_nhac));
});

test('hai câu mở vô nghĩa bị loại, một câu ngắn chỉ cảnh báo', () => {
  const st = memStore(), ctx = ctxWith();
  sub(st, ctx, { k1_ke_lai: 'aaaaaaaaaaaa', k2_khac: 'khong biet' });
  sub(st, ctx, { k1_ke_lai: 'aaaaaaaaaaaa' });
  assert.strictEqual(st.t.KhaoSat[0].hop_le, 0);
  assert.strictEqual(st.t.KhaoSat[1].hop_le, 1); assert(/mot_cau_mo_ngan/.test(st.t.KhaoSat[1].co_nhac));
});

test('chọn một mức cho mọi dòng → cờ cảnh báo mềm', () => {
  const st = memStore(), ctx = ctxWith();
  const a = goodAnswers();
  ['cn', 'thuoc_tinh'].forEach((id) => PLB.QINDEX[id].rows.forEach((r) => { if (!r.trap) a[id][r.id] = 4; }));
  PLB.handle(st, { action: 'submit', nonce: 's', answers: a, meta: { thoi_luong_giay: 400 } }, ctx);
  assert(/chon_mot_muc/.test(st.t.KhaoSat[0].co_nhac)); assert.strictEqual(st.t.KhaoSat[0].hop_le, 1);
});

test('khách dưới 18: không lưu phiếu, vẫn có mã', () => {
  const st = memStore(), ctx = ctxWith();
  const bad = PLB.handle(st, { action: 'submit', nonce: 'u', answers: goodAnswers({ tuoi: 'duoi18' }), meta: {} }, ctx);
  assert(!bad.ok && bad.error === 'duoi18'); assert.strictEqual((st.t.KhaoSat || []).length, 0);
  const r = PLB.handle(st, { action: 'submit', nonce: 'u2', mode: 'duoi18' }, ctx);
  assert(r.ok && /^\d{6}$/.test(r.code)); assert.strictEqual((st.t.KhaoSat || []).length, 0);
  assert.strictEqual(st.t.MaKhach[0].loai, 'duoi18');
});

test('mã khách không trùng trong 3000 mã', () => {
  const st = memStore(), ctx = ctxWith(); const seen = {};
  for (let i = 0; i < 3000; i++) {
    const r = PLB.handle(st, { action: 'submit', nonce: 'm' + i, mode: 'duoi18' }, ctx);
    assert(!seen[r.code]); seen[r.code] = 1;
  }
});

test('quay: mã đúng quay được 1 lần, lần 2 trả lại kết quả cũ', () => {
  const st = memStore(), ctx = ctxWith();
  const { code } = sub(st, ctx);
  const chk = PLB.handle(st, { action: 'check', code }, ctx); assert.strictEqual(chk.state, 'chua_quay');
  const s1 = PLB.handle(st, { action: 'spin', code }, ctx); assert(s1.ok && !s1.already && s1.prize.id);
  const s2 = PLB.handle(st, { action: 'spin', code }, ctx); assert(s2.ok && s2.already && s2.prize.id === s1.prize.id);
  assert.strictEqual(PLB.handle(st, { action: 'check', code }, ctx).state, 'da_quay');
  assert.strictEqual(st.t.VongQuay.length, 1);
});

test('mã không tồn tại / sai định dạng', () => {
  const st = memStore(), ctx = ctxWith();
  assert.strictEqual(PLB.handle(st, { action: 'check', code: '123456' }, ctx).state, 'khong_ton_tai');
  assert.strictEqual(PLB.handle(st, { action: 'spin', code: '123456' }, ctx).error, 'khong_ton_tai');
  assert.strictEqual(PLB.handle(st, { action: 'check', code: '1234567' }, ctx).error, 'ma_sai_dinh_dang');
  assert.strictEqual(PLB.handle(st, { action: 'check', code: 'abc' }, ctx).error, 'ma_sai_dinh_dang');
});

test('QUÀ không bao giờ vượt tồn kho: 300 lượt quay → 10 móc khóa, 5 ổi hồng, 5 chanh', () => {
  const st = memStore(), ctx = ctxWith();
  const tally = {};
  for (let i = 0; i < 300; i++) {
    const { code } = PLB.handle(st, { action: 'submit', nonce: 'k' + i, mode: 'duoi18' }, ctx);
    const r = PLB.handle(st, { action: 'spin', code }, ctx);
    assert(r.ok, JSON.stringify(r)); tally[r.prize.id] = (tally[r.prize.id] || 0) + 1;
  }
  assert.strictEqual(tally.mk, 10); assert.strictEqual(tally.oh, 5); assert.strictEqual(tally.tc, 5);
  assert.strictEqual(tally.ml, 280);
  const left = PLB.handle(st, { action: 'config' }, ctx).prizes;
  left.filter((p) => !p.vo_han).forEach((p) => { assert.strictEqual(p.con_lai, 0); assert(p.het); });
  assert(!left.find((p) => p.id === 'ml').het);
});

test('hết món nào thì không quay vào món đó nhưng vẫn nằm trong danh sách vòng quay', () => {
  const st = memStore(), ctx = ctxWith();
  PLB.handle(st, { action: 'config' }, ctx);
  st.update('QuaTang', 'id', 'mk', { con_lai: 0 });
  for (let i = 0; i < 80; i++) {
    const { code } = PLB.handle(st, { action: 'submit', nonce: 'h' + i, mode: 'duoi18' }, ctx);
    assert.notStrictEqual(PLB.handle(st, { action: 'spin', code }, ctx).prize.id, 'mk');
  }
  const pr = PLB.handle(st, { action: 'config' }, ctx).prizes;
  assert(pr.find((p) => p.id === 'mk' && p.het));
  assert.strictEqual(pr.length, 4);
  assert(PLB.buildSlices(pr).filter((x) => x === 'mk').length >= 2);
});

test('tỷ lệ theo trọng số (kiểm tra thống kê, tồn kho lớn)', () => {
  const prizes = [
    { id: 'a', trong_so: 3, con_lai: 1e9, bat: 1, vo_han: 0 }, { id: 'b', trong_so: 1, con_lai: 1e9, bat: 1, vo_han: 0 }];
  const ctx = ctxWith(); let a = 0;
  for (let i = 0; i < 4000; i++) if (PLB.pickPrize(prizes, ctx.random).id === 'a') a++;
  assert(a > 2800 && a < 3200, 'a=' + a);
});

test('buildSlices: ≥ 8 ô, hai ô kề nhau không cùng món', () => {
  const pr = PLB.DEFAULT_PRIZES;
  const s = PLB.buildSlices(pr); assert.strictEqual(s.length, 8);
  for (let i = 0; i < s.length; i++) assert.notStrictEqual(s[i], s[(i + 1) % s.length]);
  assert.strictEqual(PLB.buildSlices(pr.concat([{ id: 'x', bat: 1 }, { id: 'y', bat: 1 }, { id: 'z', bat: 1 }])).length, 14);
  assert.strictEqual(PLB.buildSlices([{ id: 'x', bat: 0 }]).length, 0);
});

test('không còn ô nào quay được → lỗi rõ ràng, không trừ mã', () => {
  const st = memStore(), ctx = ctxWith();
  PLB.handle(st, { action: 'config' }, ctx);
  st.update('QuaTang', 'id', 'ml', { bat: 0 });
  ['mk', 'oh', 'tc'].forEach((id) => st.update('QuaTang', 'id', id, { con_lai: 0 }));
  const { code } = PLB.handle(st, { action: 'submit', nonce: 'z', mode: 'duoi18' }, ctx);
  const r = PLB.handle(st, { action: 'spin', code }, ctx);
  assert.strictEqual(r.error, 'het_qua');
  assert.strictEqual(PLB.handle(st, { action: 'check', code }, ctx).state, 'chua_quay');
});

test('PIN quầy: bật thì thiếu/sai PIN bị chặn', () => {
  const st = memStore(), ctx = ctxWith({ staffPin: '4321' });
  const { code } = PLB.handle(st, { action: 'submit', nonce: 'p', mode: 'duoi18' }, ctx);
  assert.strictEqual(PLB.handle(st, { action: 'spin', code }, ctx).error, 'sai_pin');
  assert.strictEqual(PLB.handle(st, { action: 'spin', code, pin: '0000' }, ctx).error, 'sai_pin');
  assert(PLB.handle(st, { action: 'spin', code, pin: '4321' }, ctx).ok);
});

test('admin: sai mật khẩu, khoá sau nhiều lần, mật khẩu mặc định bị chặn', () => {
  const st = memStore(); let ms = 1e12; const ctx = ctxWith({ nowMs: () => ms });
  assert.strictEqual(PLB.handle(st, { action: 'a_overview', password: 'x' }, ctx).error, 'sai_mat_khau');
  assert(PLB.handle(st, { action: 'a_login', password: 'mat-khau-thu' }, ctx).ok);
  for (let i = 0; i < 8; i++) PLB.handle(st, { action: 'a_login', password: 'sai' }, ctx);
  assert.strictEqual(PLB.handle(st, { action: 'a_login', password: 'mat-khau-thu' }, ctx).error, 'bi_khoa');
  ms += 6 * 60 * 1000;
  assert(PLB.handle(st, { action: 'a_login', password: 'mat-khau-thu' }, ctx).ok);
  const def = ctxWith({ adminPassword: 'DOI_MAT_KHAU' });
  assert.strictEqual(PLB.handle(st, { action: 'a_login', password: 'DOI_MAT_KHAU' }, def).error, 'chua_dat_mat_khau');
  assert.strictEqual(PLB.handle(st, { action: 'a_login', password: '' }, ctxWith({ adminPassword: '' })).error, 'chua_dat_mat_khau');
});

test('admin: sửa quà (số lượng, tên, thêm/xoá, trọng số) và ghi nhật ký', () => {
  const st = memStore(), ctx = ctxWith();
  const ov = PLB.handle(st, { action: 'a_overview', password: 'mat-khau-thu' }, ctx);
  const list = ov.prizes.map((p) => Object.assign({}, p));
  list.find((p) => p.id === 'mk').con_lai = 3;
  list.find((p) => p.id === 'oh').ten = 'Trà ổi hồng size M';
  list.push({ id: '', ten: 'Voucher 20K', mau: '#4F7DBF', ban_dau: 4, con_lai: 4, trong_so: 2, vo_han: 0, la_qua: 1, bat: 1, thu_tu: 9 });
  const r = PLB.handle(st, { action: 'a_prizes_save', password: 'mat-khau-thu', prizes: list }, ctx);
  assert(r.ok, JSON.stringify(r)); assert.strictEqual(r.prizes.length, 5);
  assert.strictEqual(PLB.handle(st, { action: 'config' }, ctx).prizes.find((p) => p.id === 'mk').con_lai, 3);
  const ids = r.prizes.map((p) => p.id); assert.strictEqual(new Set(ids).size, 5);
  assert(st.t.NhatKy.some((l) => /sua_qua/.test(l.hanh_dong) && /3/.test(l.chi_tiet)));
  const bad = list.map((p) => Object.assign({}, p, { bat: 0 }));
  assert.strictEqual(PLB.handle(st, { action: 'a_prizes_save', password: 'mat-khau-thu', prizes: bad }, ctx).error, 'khong_co_o_quay');
});

test('admin: huỷ lượt quay hoàn quà và mở lại mã', () => {
  const st = memStore(), ctx = ctxWith();
  PLB.handle(st, { action: 'config' }, ctx);
  st.update('QuaTang', 'id', 'ml', { bat: 0 }); st.update('QuaTang', 'id', 'oh', { bat: 0 }); st.update('QuaTang', 'id', 'tc', { bat: 0 });
  const { code } = PLB.handle(st, { action: 'submit', nonce: 'v', mode: 'duoi18' }, ctx);
  const sp = PLB.handle(st, { action: 'spin', code }, ctx); assert.strictEqual(sp.prize.id, 'mk');
  assert.strictEqual(PLB.handle(st, { action: 'config' }, ctx).prizes.find((p) => p.id === 'mk').con_lai, 9);
  assert(PLB.handle(st, { action: 'a_spin_void', password: 'mat-khau-thu', code }, ctx).ok);
  assert.strictEqual(PLB.handle(st, { action: 'config' }, ctx).prizes.find((p) => p.id === 'mk').con_lai, 10);
  assert.strictEqual(PLB.handle(st, { action: 'check', code }, ctx).state, 'chua_quay');
});

test('admin: cấp mã thủ công, huỷ mã, sửa/xoá phiếu, ghi đè hợp lệ', () => {
  const st = memStore(), ctx = ctxWith();
  const r = sub(st, ctx);
  const ac = PLB.handle(st, { action: 'a_code_create', password: 'mat-khau-thu', ly_do: 'khách từ chối khảo sát' }, ctx);
  assert(ac.ok && /^\d{6}$/.test(ac.code));
  assert(PLB.handle(st, { action: 'a_code_cancel', password: 'mat-khau-thu', code: ac.code }, ctx).ok);
  assert.strictEqual(PLB.handle(st, { action: 'check', code: ac.code }, ctx).state, 'huy');
  assert.strictEqual(PLB.handle(st, { action: 'spin', code: ac.code }, ctx).error, 'ma_bi_huy');
  assert(PLB.handle(st, { action: 'a_survey_update', password: 'mat-khau-thu', id: 'KS001', patch: { hop_le_admin: 'loai', ma_hoa_k1: 'mot_phan', ghi_chu_admin: 'thử' } }, ctx).ok);
  assert.strictEqual(st.t.KhaoSat[0].hop_le_admin, 'loai'); assert.strictEqual(st.t.KhaoSat[0].ma_hoa_k1, 'mot_phan');
  assert.strictEqual(PLB.handle(st, { action: 'a_survey_update', password: 'mat-khau-thu', id: 'KS999', patch: {} }, ctx).error, 'khong_ton_tai');
  assert(PLB.handle(st, { action: 'a_survey_delete', password: 'mat-khau-thu', id: 'KS001' }, ctx).ok);
  assert.strictEqual(st.t.KhaoSat.length, 0);
  assert.strictEqual(PLB.handle(st, { action: 'check', code: r.code }, ctx).state, 'chua_quay');
});

test('claim: đánh dấu đã trao quà', () => {
  const st = memStore(), ctx = ctxWith();
  const { code } = sub(st, ctx); PLB.handle(st, { action: 'spin', code }, ctx);
  assert(PLB.handle(st, { action: 'claim', code }, ctx).ok);
  assert.strictEqual(PLB.handle(st, { action: 'check', code }, ctx).da_trao, true);
});

test('đóng nhận phiếu qua cài đặt', () => {
  const st = memStore(), ctx = ctxWith();
  PLB.handle(st, { action: 'a_settings_save', password: 'mat-khau-thu', settings: { cho_phep_nop: '0' } }, ctx);
  assert.strictEqual(sub(st, ctx).error, 'dong_phieu');
});

test('KPI: tính đúng trên tập phiếu biết trước', () => {
  const st = memStore(), ctx = ctxWith();
  // 4 phiếu tốt, 1 phiếu bị loại, 1 phiếu K1 sai
  for (let i = 0; i < 4; i++) sub(st, ctx);
  sub(st, ctx, { khu_dau: 'giao' });
  sub(st, ctx, { k1_ke_lai: 'Gian rất đẹp và đông người ghê luôn', cau_nho: ['mo_1'], khu_di: ['cham_ngui'], hoat_dong: ['cham'] });
  const ov = PLB.handle(st, { action: 'a_overview', password: 'mat-khau-thu' }, ctx);
  const an = PLB.analyze(ov.surveys, { khach_bat_dau: '10' });
  assert.strictEqual(an.counts.tong_phieu, 6); assert.strictEqual(an.counts.hop_le, 5); assert.strictEqual(an.counts.bi_loai, 1);
  const k = {}; an.kpis.forEach((x) => (k[x.id] = x));
  assert.strictEqual(k.K1.k, 4); assert.strictEqual(k.K1.n, 5); assert(Math.abs(k.K1.value - 0.8) < 1e-9); assert.strictEqual(k.K1.status, 'dat');
  assert.strictEqual(k.K5.k, 4); assert.strictEqual(k.K6.k, 4); assert.strictEqual(k.K8.k, 4);
  assert.strictEqual(k.K4.k, 5);
  assert(k.K3.value > 4.5);
  assert(Math.abs(k.K7.value - 0.5) < 1e-9); assert.strictEqual(k.K7.status, 'chua_dat');
  assert(an.overall.chi_xu_huong === true);
  // mã hoá tay ghi đè gợi ý tự động
  PLB.handle(st, { action: 'a_survey_update', password: 'mat-khau-thu', id: 'KS006', patch: { ma_hoa_k1: 'dung' } }, ctx);
  const an2 = PLB.analyze(PLB.handle(st, { action: 'a_overview', password: 'mat-khau-thu' }, ctx).surveys, {});
  assert.strictEqual(an2.kpis[0].k, 5); assert.strictEqual(an2.kpis[6].value, null);
});

test('KPI: ngưỡng đạt / gần đạt / chưa đạt', () => {
  assert.strictEqual(PLB.statusFor(0.6, 0.6, 10), 'dat');
  assert.strictEqual(PLB.statusFor(0.48, 0.6, 10), 'gan_dat');
  assert.strictEqual(PLB.statusFor(0.47, 0.6, 10), 'chua_dat');
  assert.strictEqual(PLB.statusFor(null, 0.6, 0), 'chua_co');
  const [lo, hi] = PLB.wilson(33, 155); assert(Math.abs(lo - 0.156) < 0.01 && Math.abs(hi - 0.286) < 0.01, lo + ' ' + hi);
});

test('mã hoá tự động câu mở', () => {
  assert.strictEqual(PLB.autoK1('Trà ngon cần thời gian ủ, tâm giao cũng vậy'), 'dung');
  assert.strictEqual(PLB.autoK1('Gian đẹp, nhân viên dễ thương lắm'), 'sai');
  assert.strictEqual(PLB.autoK2('Trà được ủ bằng tay'), 'dung');
  assert.strictEqual(PLB.autoK2('Giá rẻ hơn'), 'sai');
  assert.strictEqual(PLB.autoBrand('Phúc long'), 'phuclong'); assert.strictEqual(PLB.autoBrand('Highlands'), 'highlands'); assert.strictEqual(PLB.autoBrand('trà sữa'), 'khac');
});

test('dữ liệu phẳng ⇄ phiếu: khứ hồi đầy đủ, header khớp', () => {
  const st = memStore(), ctx = ctxWith(); sub(st, ctx);
  const row = st.t.KhaoSat[0];
  PLB.TABLES.KhaoSat.forEach((h) => { /* mọi cột đều là tên hợp lệ */ assert(/^[a-z0-9_]+$/.test(h), h); });
  Object.keys(row).forEach((k) => assert(PLB.TABLES.KhaoSat.indexOf(k) >= 0, 'cột ngoài header: ' + k));
  const p = PLB.unflattenRow(row);
  assert.deepStrictEqual(p.khu_di, ['cham_ngui', 'u', 'nem', 'giao']);
  assert.strictEqual(p.cn.am_ap, 5); assert.strictEqual(p.nps_pl, 9);
});

test('phân phối câu hỏi cho báo cáo', () => {
  const st = memStore(), ctx = ctxWith(); sub(st, ctx); sub(st, ctx, { tuoi: 't23_30' });
  const rows = PLB.handle(st, { action: 'a_overview', password: 'mat-khau-thu' }, ctx).surveys;
  const d = PLB.distribution(PLB.QINDEX.tuoi, rows);
  assert.strictEqual(d.n, 2); assert.strictEqual(d.items.find((x) => x.v === 't18_22').k, 1);
  const g = PLB.distribution(PLB.QINDEX.cn, rows); assert(g.rows.length === 14 && g.rows[0].mean > 0);
  const s = PLB.distribution(PLB.QINDEX.nps_pl, rows); assert.strictEqual(s.mean, 9);
});

console.log('\n' + passed + ' test đạt' + (process.exitCode ? ', CÓ TEST LỖI' : ''));
