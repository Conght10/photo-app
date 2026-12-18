-- Slug cấm trước đây chỉ nằm trong seed.sql (chỉ chạy ở local) → prod không chặn 'api', 'admin', tên ngân hàng…
-- Đưa danh sách vào migration để mọi môi trường đều có, thêm đường dẫn tĩnh mới của web
-- (dieu-khoan, chinh-sach-rieng-tu, xoa-tai-khoan) và vài đường dẫn dự phòng (ops ADR-024, phía khách GĐ 6).
-- Slug hợp lệ dài 3–30 ký tự (owner_check_slug), nên không cần liệt kê tên 1–2 ký tự như 'b'.
-- Bảng reserved_slugs không cấp quyền cho client (RLS bật, không policy) — giữ nguyên.
insert into public.reserved_slugs (slug) values
  ('admin'), ('api'), ('app'), ('book'), ('help'), ('login'), ('logout'), ('privacy'),
  ('report'), ('settings'), ('shotbook'), ('signup'), ('support'), ('terms'), ('www'),
  ('vietcombank'), ('vietinbank'), ('bidv'), ('agribank'), ('techcombank'), ('mbbank'),
  ('acb'), ('vpbank'), ('tpbank'), ('sacombank'), ('momo'), ('zalopay'), ('zalo'), ('napas'),
  ('dieu-khoan'), ('chinh-sach-rieng-tu'), ('xoa-tai-khoan'), ('bao-cao'),
  ('ops'), ('pay'), ('kham-pha'), ('tai-khoan'), ('dang-nhap'), ('dang-ky'), ('tro-giup'),
  ('robots'), ('sitemap'), ('static'), ('assets'), ('null'), ('undefined')
on conflict (slug) do nothing;
