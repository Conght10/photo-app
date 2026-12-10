---
name: review-checklist
description: Danh sách kiểm tra trước khi báo hoàn thành một thay đổi trong Shotbook (bảo mật RLS/service role, tiền & múi giờ, trùng lịch, chuỗi tiếng Việt, test). Dùng cuối mỗi task hoặc khi review diff.
---

# review-checklist

Xem diff hiện tại và trả lời từng mục bằng bằng chứng (đường dẫn file/dòng), không trả lời suông "ổn".

## Bảo mật & dữ liệu
- [ ] Bảng mới đều bật RLS + policy + test pgTAP?
- [ ] `service_role` có lọt vào mobile, `NEXT_PUBLIC_*`, hay file client không? (`grep -r SERVICE_ROLE apps/mobile apps/web/src` chỉ được thấy ở file `server-only`)
- [ ] Input công khai đều qua zod; endpoint công khai có captcha + rate limit + giới hạn kích thước?
- [ ] Phản hồi công khai có lộ số điện thoại/tài khoản ngoài đúng booking theo token?
- [ ] Log có chứa PII (phone, số tài khoản, token)?
- [ ] Không có `.env`, khoá, dữ liệu thật trong diff?
- [ ] Hàm `SECURITY DEFINER` mới có `search_path` cố định, `revoke from public`, grant đúng role (13 §4)?
- [ ] Hành động nhạy cảm (tài khoản ngân hàng, email, xoá TK) vẫn yêu cầu xác thực lại (BR-12)?
- [ ] Chuyển trạng thái ghi `booking_events`; thao tác vận hành ghi `audit_log`?
- [ ] Push/log không chứa SĐT, địa điểm, ghi chú, token?
- [ ] Endpoint công khai vẫn đáp ứng BR-05/06/07 (chống chiếm giữ lịch)?

## Đúng nghiệp vụ
- [ ] Tiền là `bigint`/số nguyên VND; không float; làm tròn cọc theo `money.ts`?
- [ ] Thời gian lưu UTC, hiển thị theo `Asia/Ho_Chi_Minh`; không so sánh ngày bằng chuỗi?
- [ ] Trùng lịch được chặn bằng exclusion constraint, có test đồng thời?
- [ ] Chuyển trạng thái booking chỉ qua RPC và theo bảng hợp lệ?
- [ ] UI nói "chờ xác nhận" thay vì "đã thanh toán" khi thợ chưa xác nhận?

## Chất lượng
- [ ] Không `any`, không `@ts-ignore` vô cớ, không `console.log`?
- [ ] Chuỗi UI tiếng Việt nằm trong `strings.ts`?
- [ ] Có trạng thái đang tải/trống/lỗi/mất mạng?
- [ ] Logic mới có unit test; luồng quan trọng có E2E?
- [ ] Không thêm phạm vi ngoài story; không thư viện mới không lý do?
- [ ] `pnpm typecheck && pnpm lint && pnpm test` (+ `db:test`) đã chạy — kết quả thật?
- [ ] Tài liệu liên quan đã cập nhật?

Kết thúc bằng danh sách: **Đã đạt / Chưa đạt (kèm lý do) / Chưa kiểm tra được**.
