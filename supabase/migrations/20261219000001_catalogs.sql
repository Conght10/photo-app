-- Bước A `catalogs` (docs/28 §2.7, §5.5, §9.1): danh mục khu vực, thể loại, phong cách + seed NGAY TRONG MIGRATION
-- (seed.sql không chạy ở prod). Ghi chỉ qua service_role (admin_upsert_* làm ở bước I); authenticated chỉ đọc hàng active.
--
-- regions: 34 tỉnh/thành theo Nghị quyết 202/2025/QH15 (Quốc hội, 12/06/2025, Điều 1; hiệu lực từ 01/07/2025):
-- 6 thành phố + 28 tỉnh; 11 đơn vị giữ nguyên + 23 đơn vị sau sắp xếp. Văn bản này KHÔNG có mã hành chính, nên cột `code`
-- tạm là khoá ổn định 'NQ202-NN' (thứ tự trong bảng dưới), CHƯA phải mã thống kê của Tổng cục Thống kê. Khi có bảng mã chính thức
-- thì cập nhật bằng admin_upsert_region (hoặc migration mới). Không có cấp quận/huyện, không có cờ mở thành phố (D18).
create table public.regions (
  id smallint primary key,
  code text not null unique,
  name text not null check (char_length(name) between 1 and 60),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  admin_unit_version text not null,
  sort_order smallint not null default 0,
  active boolean not null default true
);

create table public.shoot_categories (
  id smallint primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 60),
  icon_key text,
  sort_order smallint not null default 0,
  active boolean not null default true
);

create table public.style_tags (
  id smallint primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 60),
  sort_order smallint not null default 0,
  active boolean not null default true
);

alter table public.regions enable row level security;
alter table public.shoot_categories enable row level security;
alter table public.style_tags enable row level security;

grant select on public.regions, public.shoot_categories, public.style_tags to authenticated;
create policy regions_select_active on public.regions for select to authenticated using (active);
create policy shoot_categories_select_active on public.shoot_categories for select to authenticated using (active);
create policy style_tags_select_active on public.style_tags for select to authenticated using (active);

insert into public.regions (id, code, name, slug, admin_unit_version, sort_order) values
  (1, 'NQ202-01', 'Hà Nội', 'ha-noi', '2025', 1),
  (2, 'NQ202-02', 'TP. Hồ Chí Minh', 'ho-chi-minh', '2025', 2),
  (3, 'NQ202-03', 'Đà Nẵng', 'da-nang', '2025', 3),
  (4, 'NQ202-04', 'Hải Phòng', 'hai-phong', '2025', 4),
  (5, 'NQ202-05', 'Cần Thơ', 'can-tho', '2025', 5),
  (6, 'NQ202-06', 'Huế', 'hue', '2025', 6),
  (7, 'NQ202-07', 'An Giang', 'an-giang', '2025', 7),
  (8, 'NQ202-08', 'Bắc Ninh', 'bac-ninh', '2025', 8),
  (9, 'NQ202-09', 'Cà Mau', 'ca-mau', '2025', 9),
  (10, 'NQ202-10', 'Cao Bằng', 'cao-bang', '2025', 10),
  (11, 'NQ202-11', 'Đắk Lắk', 'dak-lak', '2025', 11),
  (12, 'NQ202-12', 'Điện Biên', 'dien-bien', '2025', 12),
  (13, 'NQ202-13', 'Đồng Nai', 'dong-nai', '2025', 13),
  (14, 'NQ202-14', 'Đồng Tháp', 'dong-thap', '2025', 14),
  (15, 'NQ202-15', 'Gia Lai', 'gia-lai', '2025', 15),
  (16, 'NQ202-16', 'Hà Tĩnh', 'ha-tinh', '2025', 16),
  (17, 'NQ202-17', 'Hưng Yên', 'hung-yen', '2025', 17),
  (18, 'NQ202-18', 'Khánh Hòa', 'khanh-hoa', '2025', 18),
  (19, 'NQ202-19', 'Lai Châu', 'lai-chau', '2025', 19),
  (20, 'NQ202-20', 'Lâm Đồng', 'lam-dong', '2025', 20),
  (21, 'NQ202-21', 'Lạng Sơn', 'lang-son', '2025', 21),
  (22, 'NQ202-22', 'Lào Cai', 'lao-cai', '2025', 22),
  (23, 'NQ202-23', 'Nghệ An', 'nghe-an', '2025', 23),
  (24, 'NQ202-24', 'Ninh Bình', 'ninh-binh', '2025', 24),
  (25, 'NQ202-25', 'Phú Thọ', 'phu-tho', '2025', 25),
  (26, 'NQ202-26', 'Quảng Ngãi', 'quang-ngai', '2025', 26),
  (27, 'NQ202-27', 'Quảng Ninh', 'quang-ninh', '2025', 27),
  (28, 'NQ202-28', 'Quảng Trị', 'quang-tri', '2025', 28),
  (29, 'NQ202-29', 'Sơn La', 'son-la', '2025', 29),
  (30, 'NQ202-30', 'Tây Ninh', 'tay-ninh', '2025', 30),
  (31, 'NQ202-31', 'Thái Nguyên', 'thai-nguyen', '2025', 31),
  (32, 'NQ202-32', 'Thanh Hóa', 'thanh-hoa', '2025', 32),
  (33, 'NQ202-33', 'Tuyên Quang', 'tuyen-quang', '2025', 33),
  (34, 'NQ202-34', 'Vĩnh Long', 'vinh-long', '2025', 34);

-- Thể loại / phong cách: tài liệu chỉ nêu ví dụ (docs/28 §2.7, docs/22 "chân dung, cặp đôi, gia đình, kỷ yếu"); danh sách
-- dưới đây là bản khởi đầu, vận hành chỉnh sau bằng admin_upsert_* (không xoá cứng, chỉ active = false).
insert into public.shoot_categories (id, slug, name, icon_key, sort_order) values
  (1, 'chan-dung', 'Chân dung', 'portrait', 1),
  (2, 'cap-doi', 'Cặp đôi', 'couple', 2),
  (3, 'gia-dinh', 'Gia đình', 'family', 3),
  (4, 'cuoi', 'Cưới', 'wedding', 4),
  (5, 'ky-yeu', 'Kỷ yếu', 'graduation', 5),
  (6, 'tre-em', 'Trẻ em', 'kids', 6),
  (7, 'su-kien', 'Sự kiện', 'event', 7),
  (8, 'san-pham', 'Sản phẩm', 'product', 8),
  (9, 'the-cv', 'Ảnh thẻ / CV', 'id-photo', 9);

insert into public.style_tags (id, slug, name, sort_order) values
  (1, 'tu-nhien', 'Tự nhiên', 1),
  (2, 'phim', 'Phim', 2),
  (3, 'dien-anh', 'Điện ảnh', 3),
  (4, 'toi-gian', 'Tối giản', 4),
  (5, 'tuoi-sang', 'Tươi sáng', 5),
  (6, 'tong-tram', 'Tông trầm', 6),
  (7, 'co-dien', 'Cổ điển', 7),
  (8, 'duong-pho', 'Đường phố', 8);

-- Danh mục cho khách chưa đăng nhập (route server /api/public/catalog, cache 1 giờ ở edge). Chỉ hàng active.
create function public.public_list_catalog() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'ok', true,
    'regions', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'slug', r.slug, 'name', r.name)
                                          order by r.sort_order, r.id)
                           from public.regions r where r.active), '[]'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'slug', c.slug, 'name', c.name,
                                                                  'iconKey', c.icon_key)
                                             order by c.sort_order, c.id)
                              from public.shoot_categories c where c.active), '[]'::jsonb),
    'styles', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'slug', t.slug, 'name', t.name)
                                         order by t.sort_order, t.id)
                          from public.style_tags t where t.active), '[]'::jsonb))
$$;

revoke all on function public.public_list_catalog() from public, anon, authenticated;
grant execute on function public.public_list_catalog() to service_role;
