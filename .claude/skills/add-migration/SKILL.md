---
name: add-migration
description: Tạo/sửa schema Postgres của Shotbook bằng migration Supabase kèm RLS và test pgTAP. Dùng mỗi khi thêm bảng, cột, ràng buộc, RPC hoặc policy.
---

# add-migration

## Quy tắc
- Chỉ đổi schema bằng file mới trong `supabase/migrations/NNNN_ten_ngan.sql` (số tăng dần, 4 chữ số). **Không sửa** migration đã merge; sửa lỗi bằng migration mới.
- Migration đầu tiên (`0001_init.sql`) lấy từ DDL trong `docs/03-data-model.md`.
- Bảng mới: `alter table ... enable row level security;` **ngay trong cùng migration** + policy cho chủ sở hữu (`owner_id = auth.uid()`). Bảng nội bộ không cho client (ví dụ `rate_limits`): bật RLS, không policy.
- Tiền `bigint` VND; thời gian `timestamptz`; có `created_at`; có `updated_at` + trigger nếu sửa được.
- Hàm `SECURITY DEFINER`: `set search_path = public`, `revoke all on function ... from public, anon, authenticated;` rồi `grant execute ... to service_role` (hoặc `authenticated` cho RPC của thợ, có kiểm `auth.uid()` bên trong).
- Ràng buộc nghiệp vụ quan trọng đặt ở DB (check, exclusion, unique), không chỉ ở code.

## Các bước
1. Viết SQL migration.
2. Viết test `supabase/tests/NNNN_*.sql` (pgTAP): RLS (thợ A không thấy dữ liệu thợ B; `anon` không đọc), ràng buộc mới, RPC mới (đường đi đúng + lỗi).
3. `pnpm db:reset && pnpm db:test` → phải xanh.
4. Sinh lại kiểu: `supabase gen types typescript --local > packages/shared/src/db.types.ts`.
5. Cập nhật `docs/03-data-model.md` nếu schema đổi so với tài liệu.

## Kiểm tra trước khi xong
- [ ] Mọi bảng mới có RLS + policy + test
- [ ] Không có hàm DEFINER nào mở cho `anon`/`public`
- [ ] Có index cho cột lọc/join chính
- [ ] Migration chạy lại từ DB trống thành công (`db:reset`)
