## Cái gì & Vì sao

<!-- Mô tả ngắn thay đổi và lý do. Ghi story/BR liên quan (ví dụ A1, BR-05). Mỗi PR chỉ làm một việc. -->

## Cách kiểm thử

<!-- Ghi lệnh đã chạy và kết quả thật. Nếu test bị bỏ qua hoặc không chạy được, nói rõ lý do. -->

- [ ] `pnpm typecheck` — kết quả:
- [ ] `pnpm lint` — kết quả:
- [ ] `pnpm test` — kết quả:
- [ ] `pnpm db:test` (nếu đổi schema/RLS) — kết quả:

## Checklist

**Bảo mật & dữ liệu**
- [ ] Bảng mới đã bật RLS, có policy và test pgTAP
- [ ] `service_role` không lọt vào mobile, `NEXT_PUBLIC_*` hay code client
- [ ] Input công khai qua zod; endpoint công khai có captcha, rate limit, giới hạn kích thước
- [ ] Không lộ SĐT/số tài khoản ngoài đúng booking theo token; log và push không chứa PII/token
- [ ] Không có `.env`, khoá hay dữ liệu thật trong diff
- [ ] Hàm `SECURITY DEFINER` mới có `search_path` cố định, `revoke from public`, grant đúng role
- [ ] Hành động nhạy cảm vẫn yêu cầu xác thực lại (BR-12); chuyển trạng thái ghi `booking_events`

**Đúng nghiệp vụ**
- [ ] Tiền là số nguyên VND (không float), tính lại ở server
- [ ] Thời gian lưu UTC, hiển thị theo `Asia/Ho_Chi_Minh`
- [ ] Trùng lịch chặn bằng exclusion constraint, có test
- [ ] UI không nói "đã thanh toán" khi thợ chưa xác nhận

**Chất lượng**
- [ ] Không `any`, không `@ts-ignore` vô cớ, không `console.log`
- [ ] Chuỗi UI tiếng Việt nằm trong file `strings`
- [ ] Có trạng thái đang tải/trống/lỗi/mất mạng (nếu có UI)
- [ ] Logic mới có unit test; ghi mã BR trong test tương ứng
- [ ] Không thêm phạm vi ngoài story; không thêm thư viện mới khi chưa có lý do
- [ ] Tài liệu liên quan đã cập nhật

## Ảnh chụp màn hình (nếu có UI)

<!-- Dán ảnh/video trước và sau. Bỏ trống nếu không đổi giao diện. -->
