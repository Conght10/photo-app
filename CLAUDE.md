# Shotbook — quy tắc làm việc cho Claude Code

> Tên làm việc: **Shotbook** (có thể đổi, kiểm tra trùng nhãn hiệu trước khi ra mắt).
> App quản lý lịch chụp + cọc VietQR cho thợ chụp ảnh tự do ở Việt Nam.
> Dự án cá nhân của chủ repo, **không liên quan công ty nào**. Không đưa vào repo này bất kỳ code, tài liệu, dữ liệu, tên hệ thống hay khách hàng của nơi làm việc.

Đọc theo thứ tự trước khi code: `docs/00-vision.md` → `docs/01-prd.md` → `docs/12-business-flows.md` → `docs/02-architecture.md` → `docs/03-data-model.md` → `docs/13-authorization.md` → `docs/14-security.md`. Đụng UI đọc `docs/05-ux-flows.md` và `docs/19-ui-guidelines.md` (điểm nhấn, quy tắc thành phần, checklist §6) và phong cách ở ADR-019/ADR-022/ADR-023 (nền kem chung, phía khách lấy ảnh làm chính, màu "rêu khói": `ink` cho nền, `accent` cho chữ/icon, trạng thái không dùng xanh lá); đụng dữ liệu cá nhân đọc `docs/15-data-governance.md`. Mọi quyết định kỹ thuật đã chốt nằm ở `docs/11-decisions.md`; muốn đổi phải thêm ADR mới, không tự ý đổi. Quy tắc nghiệp vụ `BR-xx` ở `12-business-flows.md` là nguồn sự thật — ghi mã BR trong test tương ứng.

Quy tắc giao diện (app thợ + trang khách):
- Mọi việc giao diện phải theo `docs/20-design-system.md` (nguồn chuẩn bằng chữ) và token trong `apps/mobile/src/ui/tokens.ts` / `packages/shared/src/theme.ts`; chọn template T1–T12 trước khi dựng màn, chỉ dùng component/token có sẵn.
- Cần component/token/quy tắc mới → cập nhật `docs/20` trước (thêm ADR nếu là đổi quyết định), rồi mới sửa code.
- `docs/design-system/index.html` là bản xem bằng mắt của docs/20 (mirror, không phải nguồn chuẩn; nếu lệch thì docs/20 thắng). Khi docs/20 đổi thì cập nhật file HTML này trong cùng thay đổi, rồi đăng lại lên artifact Claude "Shotbook — Hệ thống thiết kế" (slug `c11bbe4c-f541-45cd-b1cd-4c5699f5a684`) bằng cùng slug, không tạo artifact mới.
- Font theo ADR-020 (Jakarta chỉ cho eyebrow/tiêu đề/số chính; còn lại font hệ thống).

## 1. Phạm vi (scope guard)
- MVP chỉ gồm: (1) hồ sơ + gói chụp + giờ rảnh, (2) trang đặt lịch công khai, (3) cọc VietQR + thợ xác nhận, (4) danh sách khách + lịch, (5) push thông báo cho thợ.
- **Không làm** trong MVP: gallery chọn ảnh (giao ảnh cho khách chọn — khác **ảnh mẫu** của thợ ở ADR-021), thanh toán trực tuyến qua cổng, hợp đồng điện tử, chat, đa nhân viên, i18n tiếng Anh. Muốn thêm → hỏi chủ repo trước.
- **Hai phía (ADR-021, ADR-025):** app phục vụ cả thợ và người tìm thợ (chế độ Khách: Khám phá · Đã lưu · Lịch hẹn · Tài khoản). **Phát hành một lần với đủ hai phía (ADR-025, 2026-12-18)**: code phía khách làm ngay theo thứ tự migration `docs/28` §9, mọi phần hiển thị cho khách nằm sau cờ (`EXPO_PUBLIC_CUSTOMER_MODE`, `PUBLIC_DISCOVERY_ENABLED`, `PHOTO_UPLOAD_ENABLED`); **chỉ bật cờ/phát hành công khai khi đủ điều kiện ADR-021** (đăng ký TMĐT trung gian D20, kiểm duyệt + xác minh chạy được, Điều khoản bản hai phía). Không cầm tiền, không thu %, cọc vẫn VietQR thẳng cho thợ (ADR-006). Đặc tả: `docs/21`–`28` (bắt đầu từ `docs/21-requirements-map.md`).
- Mỗi PR/commit chỉ làm một việc. Không refactor lan man ngoài phạm vi task.

## 2. Stack (đã chốt, xem ADR-001..006)
- Monorepo pnpm: `apps/mobile` (Expo + React Native + TypeScript), `apps/web` (Next.js App Router, TypeScript), `packages/shared` (zod schema, kiểu dùng chung, VietQR, tính slot), `supabase/` (migrations, seed, tests).
- Backend: Supabase (Postgres + Auth + Storage + Edge Functions). Không viết server riêng ở MVP.
- Không thêm thư viện mới nếu chưa có lý do ghi trong PR; ưu tiên thư viện đã có.

## 3. Quy tắc bắt buộc
**Tiền & thời gian**
- Tiền lưu `bigint` đơn vị **đồng (VND)**, không bao giờ dùng float. Hiển thị bằng `Intl.NumberFormat('vi-VN')`.
- Thời gian lưu `timestamptz` (UTC). Hiển thị và tính "ngày" theo `Asia/Ho_Chi_Minh` (hoặc timezone của hồ sơ). Không so sánh ngày bằng chuỗi.

**Bảo mật**
- Mọi bảng trong schema `public` **bật RLS** ngay trong migration tạo bảng. Thiếu policy = lỗi.
- `service_role` key chỉ nằm ở server (Next.js route/Edge Function). **Tuyệt đối không** đưa vào mobile, vào biến `NEXT_PUBLIC_*`, hay commit.
- Dữ liệu từ ngoài (form công khai, query, webhook) luôn validate bằng zod ở biên trước khi dùng.
- Endpoint công khai (đặt lịch) phải có rate limit + captcha (Cloudflare Turnstile) + kiểm tra kích thước input.
- Không log số điện thoại, số tài khoản, token. Log dùng id.
- Số tài khoản ngân hàng của thợ chỉ trả về cho khách ở màn thanh toán của đúng booking đó (qua `public_token`), không lộ ở API danh sách.
- Đổi tài khoản nhận cọc, đổi email, xoá tài khoản **bắt buộc xác thực lại** (BR-12). Không được nới lỏng.
- Giá/tiền luôn tính lại ở server từ `packages` (BR-01); không tin số từ client.
- Không đưa SĐT, địa điểm, ghi chú vào nội dung push hay log.
- Ghi nhạy cảm (chuyển trạng thái, tiền, slug, tài khoản ngân hàng) chỉ qua RPC; mọi chuyển trạng thái ghi `booking_events`; thao tác vận hành ghi `audit_log`.
- `docs/` chỉ giữ trên máy, **không** `git add` (đã nằm trong `.gitignore`, quyết định 2026-12-18).
- Mọi hàm `SECURITY DEFINER`: `set search_path = public, pg_temp`, `revoke all ... from public`, grant đúng role theo `13-authorization.md`.
- Không dùng tài nguyên, email, máy hay tài khoản của nơi làm việc cho dự án này.

**Dữ liệu**
- Chỉ đổi schema bằng file migration trong `supabase/migrations` (dùng skill `add-migration`). Không sửa DB tay, không sửa migration đã merge.
- Chặn đặt trùng lịch bằng **exclusion constraint** ở DB, không chỉ kiểm tra ở code.
- Xoá mềm cho `clients` và `bookings` (`deleted_at`), vì liên quan tiền.

**Code**
- TypeScript `strict`, không `any` (dùng `unknown` + zod). Không `// @ts-ignore` nếu không ghi lý do.
- Logic thuần (tính slot, VietQR, tính tiền cọc) đặt trong `packages/shared`, có unit test, không phụ thuộc React/Next/Expo.
- Tên code, biến, commit bằng tiếng Anh. **Chuỗi hiển thị cho người dùng bằng tiếng Việt**, đặt trong file `strings` theo màn hình, không rải chuỗi cứng trong JSX.
- Component nhỏ, một trách nhiệm; không file quá ~300 dòng.

**Trung thực với người dùng**
- Không bịa đánh giá, số liệu người dùng, "đã có X thợ tin dùng". Không hứa tính năng chưa có.
- Xác nhận cọc là **do thợ bấm tay**. Giao diện không được nói "đã thanh toán thành công" trước khi thợ xác nhận.

## 4. Quy trình
- Trước khi code một feature: dùng skill `new-feature` (đọc PRD, viết checklist, xác định bảng/RLS/UI liên quan).
- Đổi DB: skill `add-migration`. Đụng VietQR: skill `vietqr`. Route công khai: skill `public-endpoint`. Trước khi xong: skill `review-checklist`. Trước phát hành: `/security-review` + checklist `docs/14-security.md` §8.
- Chạy trước khi báo xong: `pnpm typecheck && pnpm lint && pnpm test`. Có đổi schema thì thêm `pnpm db:test`.
- Nếu test không chạy được hoặc bị bỏ qua, nói rõ, không báo "đã xong" suông.
- Commit: Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`). Commit message giữ dòng `Co-Authored-By` theo cấu hình. **Không** thêm dòng "Generated with Claude Code" vào tiêu đề/mô tả PR.
- Không commit `.env*` (trừ `.env.example`), key, dump dữ liệu thật.
- Không tự push/tạo PR/gửi thông báo ra ngoài khi chưa được yêu cầu.

## 5. Lệnh thường dùng
```
pnpm i
pnpm dev:web            # Next.js
pnpm dev:mobile         # Expo
pnpm db:start           # supabase start (Docker)
pnpm db:reset           # áp lại migrations + seed
pnpm db:test            # pgTAP (RLS, exclusion constraint)
pnpm test               # vitest toàn repo
pnpm typecheck && pnpm lint
```

## 6. Ngôn ngữ giao tiếp
Trả lời người dùng bằng **tiếng Việt**. Tài liệu trong `docs/` bằng tiếng Việt, thuật ngữ kỹ thuật giữ tiếng Anh.
