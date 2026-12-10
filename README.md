# Shotbook

Ứng dụng giúp thợ chụp ảnh tự do ở Việt Nam **nhận lịch đặt, thu cọc bằng VietQR và quản lý khách** — thay cho nhắn Zalo + Excel.

- **Thợ chụp:** app mobile (Expo).
- **Khách:** mở link web `shotbook.app/<ten-tho>` (gửi qua Zalo), không cần cài app.

Trạng thái: giai đoạn khởi tạo. Xem `docs/07-roadmap.md`.

## Cấu trúc
```
apps/mobile      Expo (thợ chụp)
apps/web         Next.js (trang đặt lịch công khai + trang thanh toán)
packages/shared  zod schema, VietQR, tính slot, kiểu dùng chung
supabase/        migrations, seed, tests SQL
docs/            tài liệu sản phẩm & kỹ thuật
.claude/skills/  skill hướng dẫn quy trình cho Claude Code
CLAUDE.md        quy tắc bắt buộc
```

## Bắt đầu
Yêu cầu: Node 20+, pnpm 9+, Docker (cho Supabase local), Supabase CLI.
```
cp .env.example .env.local     # điền giá trị
pnpm i
pnpm db:start && pnpm db:reset
pnpm dev:web
pnpm dev:mobile
```

## Tài liệu
| File | Nội dung |
|---|---|
| docs/00-vision.md | Vấn đề, người dùng, định vị, mô hình thu tiền |
| docs/01-prd.md | Yêu cầu sản phẩm MVP, user story, tiêu chí nghiệm thu |
| docs/02-architecture.md | Kiến trúc, luồng dữ liệu, bảo mật |
| docs/03-data-model.md | Schema DB, ràng buộc, RLS |
| docs/04-api.md | Route công khai, RPC, Edge Function |
| docs/05-ux-flows.md | Màn hình & luồng |
| docs/06-vietqr.md | Đặc tả tạo mã VietQR |
| docs/07-roadmap.md | Lộ trình & checklist theo tuần |
| docs/08-testing.md | Chiến lược kiểm thử |
| docs/09-conventions.md | Quy ước code, cấu trúc thư mục |
| docs/10-validation.md | Kế hoạch kiểm chứng nhu cầu, câu hỏi phỏng vấn |
| docs/11-decisions.md | ADR — các quyết định đã chốt |
| docs/12-business-flows.md | Luồng nghiệp vụ BF-01..15, vòng đời booking, quy tắc BR-xx |
| docs/13-authorization.md | Vai trò, ma trận quyền, ánh xạ RLS/RPC |
| docs/14-security.md | Threat model STRIDE, biện pháp kiểm soát, xử lý sự cố |
| docs/15-data-governance.md | Phân loại, kiểm kê, lưu giữ, quyền chủ thể, pháp lý VN, backup |
| docs/16-resources.md | Hạ tầng, chi phí, dung lượng, nhân lực, tài khoản |
| docs/17-technology.md | Lựa chọn công nghệ theo lớp, mẫu kỹ thuật, rủi ro |
| docs/18-review-log.md | Nhật ký rà soát phân tích |
