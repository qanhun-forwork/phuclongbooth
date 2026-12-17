# Phúc Long booth · Ủ Vị Tâm Giao (Nhóm 10, ĐH Văn Lang)

Website khảo sát sau trải nghiệm booth, mã khách 6 số, vòng quay may mắn cho iPad và trang admin.

| Trang | Đường dẫn | Dùng cho |
|---|---|---|
| Khảo sát | `/` (gắn vào mã QR ở quầy 4) | Khách điền bằng điện thoại, xong nhận mã 6 số |
| Vòng quay | `/minigame` | iPad ở quầy Phúc Long. Nhập mã khách, bấm QUAY. Không gắn link công khai |
| Admin | `/admin` | Xem KPI, phiếu, sửa quà và số lượng, cấp mã thủ công, xuất CSV |
| Tài liệu | `/tailieu` | Trang chỉ có tệp và nút tải về. Tệp nằm trong `files/`. Thêm tệp mới: chép vào `files/`, thêm một khối `.file` trong `tailieu.html`, sửa dòng "Cập nhật lần cuối" |

Mã QR có thể thêm `?src=ten` để biết khách vào từ mã nào, ví dụ `/?src=quay4`.

Trang `/minigame` có sẵn một mã QR ở góc trái dưới (iPad dọc: góc trái trên) dẫn tới trang khảo sát, cho khách chưa có mã quét ngay tại quầy. Chạm vào để phóng to. Mã tự lấy tên miền đang chạy và gắn `?src=minigame`. Muốn trỏ tới địa chỉ khác, thêm `SURVEY_URL: 'https://...'` vào `assets/config.js`.

## Cài đặt (một lần, khoảng 10 phút)

Dữ liệu lưu trong Google Sheet của bạn, qua một Google Apps Script. Website (Vercel) chỉ là giao diện. `vercel.json` bật đường dẫn gọn `/minigame` và `/admin`.

1. Tạo Google Sheet mới (tên tuỳ ý, ví dụ "Phuc Long booth - du lieu").
2. Vào **Tiện ích mở rộng → Apps Script**. Xoá code mẫu, dán toàn bộ nội dung file `apps-script/Code.gs`.
3. Ở đầu file, `ADMIN_PASSWORD` đang là `phuclong`. Đổi nếu muốn. Nếu muốn iPad cần PIN, đặt `STAFF_PIN = '1234'`.
4. Chọn hàm `setup` rồi bấm **Chạy**, cấp quyền khi Google hỏi. Hàm này tạo 6 tab (KhaoSat, MaKhach, QuaTang, VongQuay, CaiDat, NhatKy) và nạp 4 ô quà mặc định.
5. **Triển khai → Tạo bản triển khai mới → Loại: Ứng dụng web**. Thực thi với tư cách: **Tôi**. Ai có quyền truy cập: **Bất kỳ ai**. Sao chép URL kết thúc bằng `/exec`.
6. Mở `assets/config.js`, dán URL vào `API_URL`, commit và push. Sau vài phút website cập nhật.
7. Mở `/admin`, đăng nhập, vào tab "Quà & vòng quay" kiểm tra số lượng.

Nếu sửa Code.gs sau này, phải chọn **Triển khai → Quản lý bản triển khai → Sửa → Phiên bản mới** thì thay đổi mới có hiệu lực.

Khi `API_URL` còn trống, website chạy **chế độ demo** (dữ liệu chỉ nằm trong trình duyệt, không có thanh báo). Chỉ để xem thử, không dùng cho sự kiện thật.

## Vòng quay hoạt động thế nào

- Kết quả do máy chủ bốc thăm, không phải do hoạt cảnh. Chỉ bốc trong các ô còn quay được (đang bật, còn quà hoặc không giới hạn).
- Ô hết quà vẫn hiện trên vòng quay (xám, ghi HẾT) nhưng không bao giờ trúng. Việc trừ kho nằm trong một khoá ghi duy nhất nên không thể âm.
- Mỗi mã chỉ quay một lần. Nhập lại mã cũ thì hiện lại kết quả cũ. Quay nhầm hoặc lỗi mạng: admin dùng "Huỷ lượt quay" để hoàn quà và mở lại mã.
- Mặc định trọng số 10 / 5 / 5 / 10 (móc khóa, ổi hồng, chanh, chúc may mắn), tức xác suất ban đầu khoảng 33% / 17% / 17% / 33% trong các ô còn quà. Chỉnh trong admin.

## Dữ liệu và đạo đức

- Không thu tên, số điện thoại, email. Có tích đồng ý trước khi làm.
- Khách dưới 18 tuổi: câu trả lời không được lưu, vẫn nhận mã.
- Khách không muốn làm khảo sát: admin cấp mã thủ công.
- Phiếu có câu kiểm tra (khu đầu tiên, ly trà được mời, hai dòng gài trong lưới) và luật thời lượng. Phiếu vi phạm bị đánh dấu loại khỏi KPI nhưng vẫn giữ trong Sheet. Admin có thể ghi đè.
- Tab "Từ điển dữ liệu" giải thích từng cột: câu hỏi, đáp án, KPI liên quan, lý do thu thập.

## Phát triển

```
src/core.js        bộ câu hỏi, luật kiểm tra, quà, KPI (nguồn duy nhất)
src/appscript.js   cầu nối Google Sheet
node tools/build.js   tạo assets/core.js và apps-script/Code.gs
node tests/core.test.js && node tests/codegs.test.js
python3 tests/e2e.py  (cần playwright + chromium)
```
Không sửa trực tiếp `assets/core.js` và `apps-script/Code.gs`; sửa trong `src/` rồi chạy build.
