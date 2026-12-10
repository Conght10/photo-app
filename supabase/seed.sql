-- Dữ liệu mẫu cho môi trường local. KHÔNG dùng dữ liệu thật.
-- Thợ mẫu: slug demo-photographer, đăng nhập bằng email demo@shotbook.local (OTP qua Supabase local).

insert into auth.users (id, instance_id, email, aud, role, email_confirmed_at, raw_app_meta_data, raw_user_meta_data)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000',
        'demo@shotbook.local', 'authenticated', 'authenticated', now(),
        '{"provider":"email","providers":["email"]}', '{}');

insert into public.reserved_slugs (slug) values
  ('admin'), ('api'), ('app'), ('b'), ('book'), ('help'), ('login'), ('logout'), ('privacy'),
  ('report'), ('settings'), ('shotbook'), ('signup'), ('support'), ('terms'), ('www'),
  ('vietcombank'), ('vietinbank'), ('bidv'), ('agribank'), ('techcombank'), ('mbbank'),
  ('acb'), ('vpbank'), ('tpbank'), ('sacombank'), ('momo'), ('zalopay'), ('zalo'), ('napas');

insert into public.profiles (id, slug, display_name, phone, bio, cancel_policy, terms_version, accepted_terms_at,
                             bank_bin, bank_account_no, bank_account_name)
values ('11111111-1111-1111-1111-111111111111', 'demo-photographer', 'Nguyễn Demo', '+84900000000',
        'Chụp chân dung, gia đình và ảnh cưới tại Hà Nội.',
        'Huỷ trước 72 giờ được hoàn 100% cọc. Sau đó không hoàn cọc.',
        'terms-v1', now(), '970436', '0000000000', 'NGUYEN DEMO');

insert into public.packages (owner_id, name, description, price_vnd, duration_min, deposit_percent, sort_order) values
  ('11111111-1111-1111-1111-111111111111', 'Chân dung ngoài trời', '1 địa điểm, 30 ảnh chỉnh màu', 1500000, 120, 30, 1),
  ('11111111-1111-1111-1111-111111111111', 'Ảnh gia đình', 'Tối đa 6 người, 50 ảnh', 2500000, 120, 30, 2),
  ('11111111-1111-1111-1111-111111111111', 'Ảnh thẻ / CV', 'Tại studio, 5 ảnh', 300000, 30, 0, 3);

insert into public.availability_rules (owner_id, weekday, start_time, end_time)
select '11111111-1111-1111-1111-111111111111', d, t.s, t.e
  from generate_series(1, 6) d
  cross join (values ('08:00'::time, '11:30'::time), ('14:00'::time, '18:00'::time)) t(s, e);

insert into public.clients (id, owner_id, name, phone, note) values
  ('22222222-2222-2222-2222-222222222221', '11111111-1111-1111-1111-111111111111', 'Trần Khách', '+84911111111', 'Khách quen'),
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111', 'Lê Mẫu', '+84922222222', null);

-- Một booking ở mỗi trạng thái chính (giờ VN: các ngày tới, 08:00 / 14:00)
insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd,
                             starts_at, ends_at, status, source, hold_expires_at, privacy_ack_at, privacy_version)
select '11111111-1111-1111-1111-111111111111', c.id, c.name, c.phone, 'Chân dung ngoài trời', 1500000, 450000,
       s.start_at, s.start_at + interval '2 hours', s.status, s.source,
       case when s.status = 'awaiting_deposit' and s.source = 'public' then now() + interval '6 hours' end,
       case when s.source = 'public' then now() end,
       case when s.source = 'public' then 'privacy-v1' end
  from (values
    ('22222222-2222-2222-2222-222222222221'::uuid, 'awaiting_deposit', 'public', 3),
    ('22222222-2222-2222-2222-222222222222'::uuid, 'confirmed', 'public', 4),
    ('22222222-2222-2222-2222-222222222221'::uuid, 'confirmed', 'manual', 5),
    ('22222222-2222-2222-2222-222222222222'::uuid, 'cancelled', 'public', 6)
  ) as v(client_id, status, source, day_offset)
  join public.clients c on c.id = v.client_id
  cross join lateral (
    select (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') + make_interval(days => v.day_offset) + interval '8 hours')
             at time zone 'Asia/Ho_Chi_Minh' as start_at,
           v.status, v.source
  ) s;

insert into public.payments (booking_id, owner_id, kind, amount_vnd)
select id, owner_id, 'deposit', deposit_vnd from public.bookings where status = 'confirmed';
