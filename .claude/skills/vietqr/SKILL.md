---
name: vietqr
description: Cài đặt hoặc sửa phần sinh mã VietQR (payload EMVCo/NAPAS, CRC16, danh sách ngân hàng, hiển thị QR). Dùng khi đụng tới thanh toán cọc, trang /b/<token>, hoặc packages/shared/src/vietqr.ts.
---

# vietqr

Nguồn sự thật: `docs/06-vietqr.md`. Đọc trước khi làm.

## Quy trình
1. Cài `crc16`, `buildVietQrPayload`, `sanitizeAddInfo` trong `packages/shared/src/vietqr.ts` — **hàm thuần**, không phụ thuộc framework.
2. Viết test trước: vector `crc16("123456789") === "29B1"`; payload mẫu; hàm `parseVietQr` (chỉ trong test) round-trip; input sai (BIN không đủ 6 số, số tiền ≤ 0, addInfo dài/ký tự lạ).
3. Nội dung chuyển khoản = `deposit_code`, đã qua `sanitizeAddInfo` (ASCII hoa/số/khoảng trắng, ≤25 ký tự).
4. Vẽ QR ở client từ chuỗi payload (web: `qrcode`; mobile: `react-native-qrcode-svg`), mức sửa lỗi M. Không đưa số tài khoản vào URL gọi dịch vụ ngoài.
5. Số tài khoản chỉ trả về qua `GET /api/public/bookings/:token` khi booking đang `awaiting_deposit` và `depositVnd > 0`.

## Bắt buộc trước khi coi là xong
- Quét thử bằng app ngân hàng **thật** ở ≥3 ngân hàng, ghi kết quả vào bảng ở cuối `docs/06-vietqr.md`. Đặc tả trong docs **chưa được kiểm chứng ngoài đời** — nếu quét không ra đúng, sửa code + docs theo kết quả thật, đừng đoán.
- Đối chiếu BIN trong `banks.ts` với danh sách chính thức của NAPAS.
- UI không được ghi "đã thanh toán"; chỉ "Chờ thợ xác nhận" (ADR-006).
