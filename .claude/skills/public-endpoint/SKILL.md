---
name: public-endpoint
description: Thêm hoặc sửa route công khai cho khách (apps/web/app/api/public/*) và RPC public_* tương ứng. Dùng khi đụng tới đặt lịch, xem booking theo token, claim-paid.
---

# public-endpoint

Nguồn: `docs/04-api.md` và ADR-004.

## Khuôn mẫu một route công khai
1. File `apps/web/app/api/public/<...>/route.ts`, `import 'server-only'` cho phần dùng service role.
2. Parse input bằng schema zod trong `packages/shared/src/schemas` (giới hạn độ dài, kiểu, khoảng ngày ≤ 31 ngày hoặc ≤ 180 ngày tới).
3. Nếu là hành động ghi: verify Turnstile → rate limit (IP và, nếu có, số điện thoại/token) → mới gọi DB.
4. Chỉ gọi **RPC `public_*`**, không truy vấn bảng trực tiếp bằng service role cho dữ liệu công khai.
5. Trả lỗi dạng `{ error: { code, message } }` với mã ổn định (`SLOT_TAKEN`, `VALIDATION`, `RATE_LIMITED`, `CAPTCHA`, `NOT_FOUND`).
6. Header: `Cache-Control: no-store` cho dữ liệu theo token; `X-Robots-Tag: noindex` cho `/b/*`.
7. Không phân biệt "không tồn tại" và "không có quyền" trong phản hồi (tránh dò).

## Kiểm thử bắt buộc
- Validate: input thiếu/thừa/quá dài → 400.
- Captcha sai → 403; vượt rate limit → 429.
- Token sai → 404 đồng nhất.
- Đồng thời: nhiều yêu cầu cùng giờ → đúng 1 thành công.
- Phản hồi không chứa trường nhạy cảm ngoài danh sách cho phép.

## Cấm
- Trả số tài khoản/điện thoại của thợ ở API danh sách hoặc profile.
- Dùng `anon` key để ghi từ trình duyệt khách.
- Tin dữ liệu từ client về giá/tiền: **luôn tính lại** `total_vnd`/`deposit_vnd` ở server từ `packages`.
