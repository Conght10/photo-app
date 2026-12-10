---
name: new-feature
description: Quy trình bắt đầu một feature/task mới của Shotbook. Dùng khi được giao làm một tính năng, user story (A1..F2) hoặc sửa hành vi sản phẩm, trước khi viết code.
---

# new-feature

Làm theo thứ tự, không bỏ bước.

1. **Xác định story.** Tìm mã story trong `docs/01-prd.md` (ví dụ B4, C3). Nếu task không có trong PRD → dừng, hỏi chủ repo (có thể là ngoài phạm vi MVP, xem `CLAUDE.md` mục 1).
2. **Đọc tài liệu liên quan** (chỉ phần cần): `docs/03-data-model.md` (bảng, ràng buộc, RLS), `docs/04-api.md` (route/RPC), `docs/05-ux-flows.md` (màn hình), `docs/11-decisions.md` (ADR).
3. **Viết checklist ngắn** (5–10 dòng) vào câu trả lời: bảng/migration nào đổi, RPC/route nào, màn hình nào, test nào, chuỗi tiếng Việt nào. Nêu rõ điều **chưa biết**.
4. **Thứ tự cài đặt:** (a) migration + test pgTAP (skill `add-migration`) → (b) logic thuần trong `packages/shared` + unit test → (c) route/RPC → (d) UI → (e) E2E nếu là luồng chính.
5. **Kiểm tra bắt buộc khi xong:** chạy `pnpm typecheck && pnpm lint && pnpm test` (+ `pnpm db:test` nếu đổi DB). Báo kết quả thật; nếu không chạy được, nói rõ.
6. **Chạy skill `review-checklist`** trước khi báo hoàn thành.
7. **Cập nhật tài liệu** nếu hành vi/schema đổi (PRD, data-model, api, roadmap tick).

## Cấm
- Thêm tính năng ngoài story. Thêm thư viện mới không lý do. Sửa migration đã merge. Đưa service_role vào client. Chuỗi UI cứng trong JSX.
