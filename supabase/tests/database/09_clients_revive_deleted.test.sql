-- A3: booking mới cùng SĐT với khách đã xoá mềm không được gắn vào khách ẩn (BR-10, docs/15)
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000009a', 'a9@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000009b', 'b9@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-00000000009a', 'photographer-r9a', 'A', 'v1', now()),
  ('00000000-0000-0000-0000-00000000009b', 'photographer-r9b', 'B', 'v1', now());
insert into public.packages (id, owner_id, name, price_vnd, duration_min, deposit_percent) values
  ('00000000-0000-0000-0000-0000000009a1', '00000000-0000-0000-0000-00000000009a', 'Chân dung', 1000000, 60, 30);
insert into public.availability_rules (owner_id, weekday, start_time, end_time)
  select '00000000-0000-0000-0000-00000000009a', d, '06:00', '22:00' from generate_series(0, 6) d;
insert into public.clients (id, owner_id, name, phone, note, deleted_at) values
  ('00000000-0000-0000-0000-0000000009c1', '00000000-0000-0000-0000-00000000009a', 'Khách cũ', '+84909000001',
   'ghi chú cũ', now() - interval '1 day'),
  ('00000000-0000-0000-0000-0000000009c2', '00000000-0000-0000-0000-00000000009a', 'Khách còn', '+84909000002',
   'ghi chú còn', null),
  ('00000000-0000-0000-0000-0000000009c3', '00000000-0000-0000-0000-00000000009a', 'Khách cũ 2', '+84909000003',
   null, now() - interval '1 day'),
  -- cùng SĐT với c1 nhưng của thợ khác, đã xoá mềm: không được đụng tới
  ('00000000-0000-0000-0000-0000000009d1', '00000000-0000-0000-0000-00000000009b', 'Khách thợ B', '+84909000001',
   'của B', now() - interval '2 days');

create function pg_temp.t1() returns timestamptz language sql stable as $$
  select (date_trunc('day', now() at time zone 'Asia/Ho_Chi_Minh') + interval '3 days 10 hours')
         at time zone 'Asia/Ho_Chi_Minh'
$$;

-- ---------------------------------------------------------------- RPC thợ (booking thủ công)
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000009a","role":"authenticated"}', true);
create temp table r (name text primary key, res jsonb);
grant all on r to authenticated;

insert into r values ('m1', public.owner_create_manual_booking(
  null, '{"name":"Tên mới","phone":"+84909000001"}'::jsonb,
  '00000000-0000-0000-0000-0000000009a1', null, pg_temp.t1(), 0, null, null));
select is((select (res ->> 'ok')::boolean from r where name = 'm1'), true, 'manual booking for a deleted client succeeds');

select is((select count(*)::int from public.clients
            where owner_id = '00000000-0000-0000-0000-00000000009a' and phone = '+84909000001'), 1,
          'no duplicate client row');
select is((select deleted_at from public.clients where id = '00000000-0000-0000-0000-0000000009c1'), null,
          'soft-deleted client is restored and visible to the owner again');
select is((select name from public.clients where id = '00000000-0000-0000-0000-0000000009c1'), 'Tên mới',
          'restored client takes the newly entered name');
select is((select note from public.clients where id = '00000000-0000-0000-0000-0000000009c1'), null,
          'old private note of a deleted client is not resurrected');
select is((select client_id from public.bookings b join r on r.res ->> 'bookingId' = b.id::text
            where r.name = 'm1'), '00000000-0000-0000-0000-0000000009c1'::uuid,
          'booking points at the restored client');

-- Khách còn sống: không bị ghi đè (BR-10)
insert into r values ('m2', public.owner_create_manual_booking(
  null, '{"name":"Tên khác","phone":"+84909000002"}'::jsonb,
  '00000000-0000-0000-0000-0000000009a1', null, pg_temp.t1() + interval '3 hours', 0, null, null));
select is((select name || '/' || note from public.clients where id = '00000000-0000-0000-0000-0000000009c2'),
          'Khách còn/ghi chú còn', 'live client is not overwritten (BR-10)');

-- Thợ không hồi sinh được khách của thợ khác bằng chèn trực tiếp (RLS)
select lives_ok($$insert into public.clients (owner_id, name, phone)
                  values ('00000000-0000-0000-0000-00000000009a', 'Chèn trực tiếp', '+84909000003')$$,
                'direct insert of own deleted phone is allowed');
select is((select deleted_at from public.clients where id = '00000000-0000-0000-0000-0000000009c3'), null,
          'direct insert also restores the owner''s own deleted client');
select throws_ok($$insert into public.clients (owner_id, name, phone)
                   values ('00000000-0000-0000-0000-00000000009b', 'Giả mạo', '+84909000001')$$,
                 '42501', null, 'cannot insert as another owner (RLS)');
reset role;
select is((select name || '/' || (deleted_at is not null)::text from public.clients
            where id = '00000000-0000-0000-0000-0000000009d1'),
          'Khách thợ B/true', 'another owner''s deleted client is untouched');

-- ---------------------------------------------------------------- RPC công khai
update public.clients set deleted_at = now() where id = '00000000-0000-0000-0000-0000000009c1';
insert into r values ('p1', public.public_create_booking('photographer-r9a', '00000000-0000-0000-0000-0000000009a1',
  pg_temp.t1() + interval '6 hours', '{"name":"Khách web","phone":"+84909000001"}'::jsonb, null, null, 'privacy-v1'));
select is((select (res ->> 'ok')::boolean from r where name = 'p1'), true, 'public booking for a deleted client succeeds');
select is((select c.deleted_at is null and c.name = 'Khách web'
             from public.bookings b join public.clients c on c.id = b.client_id
             join r on r.res ->> 'publicToken' = b.public_token where r.name = 'p1'),
          true, 'public booking attaches to a restored, visible client');

select * from finish();
rollback;
