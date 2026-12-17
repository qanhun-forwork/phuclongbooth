"""E2E ở chế độ demo: khảo sát → mã → vòng quay → admin. Chạy: python3 tests/e2e.py (cần playwright + chromium)."""
import http.server, threading, os, sys, re, json, functools, pathlib
from playwright.sync_api import sync_playwright

ROOT = str(pathlib.Path(__file__).resolve().parent.parent)
OUT = os.environ.get('SHOTS', '/tmp/shots'); os.makedirs(OUT, exist_ok=True)

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def translate_path(self, path):  # giả lập cleanUrls của Vercel
        base = path.split('?')[0]
        if base in ('/minigame', '/admin'): path = base + '.html'
        return super().translate_path(path)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{srv.server_address[1]}'

def block_fonts(ctx):
    ctx.route(re.compile(r'https://fonts\.(googleapis|gstatic)\.com/.*'), lambda r: r.abort())
    # luôn chạy demo: không bao giờ ghi vào Google Sheet thật
    ctx.route(re.compile(r'.*/assets/config\.js.*'), lambda r: r.fulfill(status=200, content_type='application/javascript', body="window.PLB_CONFIG={API_URL:''};"))

errors = []
def watch(page, tag):
    page.on('pageerror', lambda e: errors.append(f'{tag}: {e}'))
    page.on('console', lambda m: errors.append(f'{tag} console: {m.text}') if m.type == 'error' else None)

SCHEMA = None
def fill_section(page, a):
    """Điền các câu của phần đang hiển thị theo bộ đáp án a (dict id -> giá trị)."""
    for q in page.query_selector_all('.q'):
        qid = q.get_attribute('id')[2:]
        v = a.get(qid)
        if v is None: continue
        if isinstance(v, dict):
            for rid, sc in v.items():
                q.query_selector(f'input[name="{qid}__{rid}"][value="{sc}"] + span').click()
        elif isinstance(v, list):
            for x in v: q.query_selector(f'input[value="{x}"] + span').click()
        elif isinstance(v, (int, float)) and q.query_selector('.n10'):
            q.query_selector(f'input[value="{int(v)}"] + span').click()
        elif q.query_selector('textarea') or q.query_selector('input[type=text]'):
            el = q.query_selector('textarea') or q.query_selector('input[type=text]'); el.fill(str(v))
        else:
            q.query_selector(f'input[value="{v}"] + span').click()

GOOD = json.load(open(os.path.join(ROOT, 'tests', 'e2e_answers.json')))

def run_survey(page, answers, expect_code=True):
    page.goto(BASE + '/index.html')
    page.check('#consent'); page.click('#start')
    n = len(page.evaluate('PLB.SECTIONS'))
    for i in range(n):
        page.wait_for_selector('.q')
        fill_section(page, answers)
        page.click('#next')
        if i == 0 and answers.get('tuoi') == 'duoi18': break
        page.wait_for_timeout(120)
    page.wait_for_selector('#codenum', timeout=8000)
    return page.inner_text('#codenum').strip()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    block_fonts(ctx)
    page = ctx.new_page(); watch(page, 'survey')
    # tăng tốc đồng hồ x40 để giả lập khách điền phiếu mất vài phút
    page.add_init_script('(()=>{const s=Date.now(),r=Date.now.bind(Date);Date.now=()=>s+(r()-s)*40})()')

    page.goto(BASE + '/index.html'); page.wait_for_selector('#start')
    assert page.is_disabled('#start'), 'nút bắt đầu phải khoá khi chưa đồng ý'
    page.screenshot(path=f'{OUT}/01_intro.png', full_page=False)
    page.check('#consent'); assert not page.is_disabled('#start')
    page.click('#start'); page.wait_for_selector('.q')
    # thử Tiếp tục khi chưa điền → báo lỗi
    page.click('#next'); page.wait_for_selector('.q.bad')
    assert page.query_selector_all('.q.bad'), 'phải tô các câu thiếu'
    page.screenshot(path=f'{OUT}/02_errors.png')
    page.reload(); page.wait_for_selector('.q')  # nháp phải còn

    # làm đủ phiếu
    n = len(page.evaluate('PLB.SECTIONS'))
    for i in range(n):
        page.wait_for_selector('.q'); fill_section(page, GOOD)
        if i in (0, 4): page.screenshot(path=f'{OUT}/03_form_{i}.png', full_page=True)
        page.click('#next'); page.wait_for_timeout(120)
    page.wait_for_selector('#codenum', timeout=8000)
    code1 = page.inner_text('#codenum').strip(); assert re.fullmatch(r'\d{6}', code1), code1
    page.screenshot(path=f'{OUT}/04_code.png')
    # tải lại vẫn thấy cùng mã
    page.reload(); page.wait_for_selector('#codenum'); assert page.inner_text('#codenum').strip() == code1
    print('ok  khảo sát → mã', code1)

    # khách làm xong có thể làm lại: nút "Làm lại khảo sát" đưa về màn hình đầu, mã cũ vẫn hợp lệ
    page.click('#again'); page.wait_for_selector('#start')
    assert page.evaluate('localStorage.getItem("plb_draft_v1")') is None, 'làm lại phải xoá nháp/mã cũ trên máy'
    print('ok  nút làm lại khảo sát')
    # mã thứ 2 và thứ 3 (dưới 18)
    page.evaluate('localStorage.removeItem("plb_draft_v1")')
    young = dict(GOOD); young['tuoi'] = 'duoi18'
    code_u = run_survey(page, young); assert re.fullmatch(r'\d{6}', code_u)
    print('ok  dưới 18 → mã', code_u)
    db = page.evaluate('JSON.parse(localStorage.getItem("plb_demo_db_v1"))')
    assert len(db['KhaoSat']) == 1, 'dưới 18 không được lưu phiếu'
    assert db['KhaoSat'][0]['hop_le'] == 1

    # iPad quay
    ipad = b.new_context(viewport={'width': 1180, 'height': 820}, device_scale_factor=1); block_fonts(ipad)
    # dùng chung localStorage: nạp trạng thái từ context 1
    st = ctx.storage_state(); ipad.close()
    ipad = b.new_context(viewport={'width': 1180, 'height': 820}, storage_state=st); block_fonts(ipad)
    q = ipad.new_page(); watch(q, 'quay')
    q.goto(BASE + '/minigame'); q.wait_for_selector('#pad button')
    q.wait_for_timeout(400); q.screenshot(path=f'{OUT}/05_quay.png')
    # mã QR tới trang khảo sát
    assert q.evaluate('PLBSurveyQR.url') == BASE + '/?src=minigame'
    assert q.query_selector('#qrsmall svg path')
    q.click('#qrbox'); q.wait_for_selector('#qrbig.on'); q.screenshot(path=f'{OUT}/05b_qr.png')
    q.keyboard.press('1'); assert q.inner_text('#disp') != '1'  # đang mở QR thì không nhận phím số
    q.click('#qrclose'); assert not q.is_visible('#qrbig'); print('ok  mã QR khảo sát')
    for d in code1: q.click(f'#pad button[data-k="{d}"]')
    assert q.inner_text('#disp') == code1
    q.click('#go'); q.wait_for_selector("#result.on", timeout=20000)
    prize1 = q.inner_text('#rbig'); q.screenshot(path=f'{OUT}/06_result.png')
    q.click('#rclose'); print('ok  quay mã 1 →', prize1)
    # quay lại cùng mã
    for d in code1: q.click(f'#pad button[data-k="{d}"]')
    q.click('#go'); q.wait_for_selector('#result.on', timeout=6000)
    assert 'đã quay' in q.inner_text('#rsub').lower(), q.inner_text('#rsub'); assert q.inner_text('#rbig') == prize1
    q.click('#rclose')
    # mã sai
    for d in '123456'[:5] + '0': q.click(f'#pad button[data-k="{d}"]')
    q.click('#go'); q.wait_for_function('document.getElementById("msg").textContent.includes("không có")')
    assert 'không có' in q.inner_text('#msg'); print('ok  mã sai báo lỗi')

    # admin
    a = ipad.new_page(); watch(a, 'admin')
    a.goto(BASE + '/admin'); a.fill('#pw', 'sai'); a.click('#lg'); a.wait_for_selector('.err')
    a.fill('#pw', 'phuclong'); a.click('#lg'); a.wait_for_selector('.kpi')
    a.screenshot(path=f'{OUT}/07_admin_tong.png', full_page=True)
    assert a.inner_text('body').count('K1') > 0
    a.click('button[data-t="qua"]'); a.wait_for_selector('tr[data-i]')
    a.fill('tr[data-i="0"] [data-f="con_lai"]', '3'); a.dispatch_event('tr[data-i="0"] [data-f="con_lai"]', 'change')
    a.fill('tr[data-i="1"] [data-f="ten"]', 'Trà ổi hồng size M'); a.dispatch_event('tr[data-i="1"] [data-f="ten"]', 'change')
    a.screenshot(path=f'{OUT}/08_admin_qua.png', full_page=True)
    a.click('#savep'); a.wait_for_selector('.toast')
    cfg = a.evaluate('PLBApi.call("config").then(r=>r.prizes)')
    assert [x for x in cfg if x['id'] == 'oh'][0]['ten'] == 'Trà ổi hồng size M'
    mk = [x for x in cfg if x['id'] == 'mk'][0]; print('ok  admin sửa quà; móc khóa còn', mk['con_lai'])
    a.click('button[data-t="phieu"]'); a.wait_for_selector('td b'); a.screenshot(path=f'{OUT}/09_admin_phieu.png', full_page=True)
    a.click('button[data-t="ma"]'); a.wait_for_selector('#mk'); a.click('#mk'); a.wait_for_function('document.getElementById("mkout").textContent.length==6')
    a.click('button[data-t="pt"]'); a.wait_for_selector('details.q')
    a.click('button[data-t="dd"]'); a.wait_for_selector('code')
    n_dd = len(a.query_selector_all('tbody tr')); assert n_dd > 80, n_dd
    a.click('button[data-t="xuat"]')
    with a.expect_download() as dl: a.click('#x2')
    path = dl.value.path(); txt = open(path, encoding='utf-8-sig').read()
    assert txt.startswith('"id"') and 'KS001' in txt; print('ok  xuất CSV', len(txt), 'ký tự')
    a.click('button[data-t="nk"]'); a.wait_for_selector('table.t')

    # iPad dọc / nhỏ + admin trên mobile
    q.set_viewport_size({'width': 820, 'height': 1180}); q.reload(); q.wait_for_selector('#pad button'); q.wait_for_timeout(400); q.screenshot(path=f'{OUT}/10_quay_portrait.png')
    b.close()

bad = [e for e in errors if 'fonts' not in e and 'ERR_FAILED' not in e and 'not contained in a form' not in e]
if bad:
    print('LỖI JS:'); [print(' ', e) for e in bad]; sys.exit(1)
print('E2E đạt')
