-- Hàng đợi push: lấy lô có thuê, thử lại có giới hạn, xoá token chết, phân quyền (docs/04 §5)
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000007a', 'p@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000007b', 'q@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at, timezone) values
  ('00000000-0000-0000-0000-00000000007a', 'photographer-push', 'P', 'v1', now(), 'Asia/Ho_Chi_Minh'),
  ('00000000-0000-0000-0000-00000000007b', 'photographer-nodev', 'Q', 'v1', now(), 'Asia/Ho_Chi_Minh');
insert into public.device_tokens (user_id, expo_token, platform) values
  ('00000000-0000-0000-0000-00000000007a', 'ExponentPushToken[aaaaaaaaaaaa]', 'android'),
  ('00000000-0000-0000-0000-00000000007a', 'ExponentPushToken[bbbbbbbbbbbb]', 'ios');

-- Chỉ xử lý tin của test này: đẩy mọi tin cũ ra xa
update public.notifications_outbox set next_attempt_at = now() + interval '1 day' where status = 'pending';

insert into public.notifications_outbox (user_id, kind, payload) values
  ('00000000-0000-0000-0000-00000000007a', 'bank_changed', '{"accountLast4":"1234"}'),
  ('00000000-0000-0000-0000-00000000007b', 'hold_limit', '{"pending":10}');

create temp table c as select public.system_claim_notifications(10) as rows;
create temp table ids as
  select (e ->> 'id')::bigint as id, e from c, jsonb_array_elements(c.rows) e;

select is((select count(*)::int from ids), 2, 'claims due notifications');
select is((select jsonb_array_length(e -> 'tokens') from ids where e ->> 'kind' = 'bank_changed'), 2,
          'claim returns all device tokens of the owner');
select is((select e ->> 'timeZone' from ids where e ->> 'kind' = 'bank_changed'), 'Asia/Ho_Chi_Minh',
          'claim returns profile timezone');
select is((select e -> 'payload' from ids where e ->> 'kind' = 'bank_changed'), '{"accountLast4":"1234"}'::jsonb,
          'claim returns payload as stored');
select is(jsonb_array_length(public.system_claim_notifications(10)), 0,
          'leased rows are not claimed twice (no double send)');

-- Kết quả: thành công / không có thiết bị
select is(public.system_complete_notifications(
  (select jsonb_agg(case when e ->> 'kind' = 'bank_changed'
                         then jsonb_build_object('id', id, 'ok', true)
                         else jsonb_build_object('id', id, 'ok', false, 'error', 'NO_DEVICE') end) from ids),
  '["ExponentPushToken[bbbbbbbbbbbb]"]'), 2, 'completes results');
select is((select status from public.notifications_outbox o join ids using (id) where o.kind = 'bank_changed'),
          'sent', 'ok → sent');
select isnt((select sent_at from public.notifications_outbox o join ids using (id) where o.kind = 'bank_changed'),
            null, 'sent_at recorded');
select is((select status || ':' || last_error from public.notifications_outbox o join ids using (id)
            where o.kind = 'hold_limit'), 'failed:NO_DEVICE', 'no device → failed without retry');
select is((select count(*)::int from public.device_tokens where expo_token = 'ExponentPushToken[bbbbbbbbbbbb]'), 0,
          'DeviceNotRegistered token deleted');

-- Lỗi tạm thời → thử lại có giãn cách, tối đa 3 lần
insert into public.notifications_outbox (user_id, kind, payload) values
  ('00000000-0000-0000-0000-00000000007a', 'hold_limit', '{"pending":11}');
create temp table retry as
  select (e ->> 'id')::bigint as id from jsonb_array_elements(public.system_claim_notifications(10)) e;
select public.system_complete_notifications(
  (select jsonb_agg(jsonb_build_object('id', id, 'ok', false, 'error', 'HTTP_503; drop table x')) from retry));
select is((select status || ':' || last_error from public.notifications_outbox where id = (select id from retry)),
          'pending:HTTP_503droptablex', 'transient error → pending, error code sanitised');
select ok((select next_attempt_at > now() from public.notifications_outbox where id = (select id from retry)),
          'retry is delayed');
update public.notifications_outbox set attempts = 3, next_attempt_at = now() where id = (select id from retry);
select public.system_complete_notifications(
  (select jsonb_agg(jsonb_build_object('id', id, 'ok', false, 'error', 'HTTP_503')) from retry));
select is((select status from public.notifications_outbox where id = (select id from retry)), 'failed',
          'gives up after 3 attempts');

-- Không có cấu hình Vault (test) → dispatch không làm gì, và không chặn ghi outbox
select is(public.system_dispatch_notifications(), (select count(*) = 2 from vault.decrypted_secrets
                                                   where name in ('notify_url', 'notify_secret')),
          'dispatch only when vault is configured');

-- Phân quyền: chỉ service_role
select ok(has_function_privilege('service_role', 'public.system_claim_notifications(integer)', 'execute')
          and has_function_privilege('service_role', 'public.system_complete_notifications(jsonb, jsonb)', 'execute'),
          'service_role can claim/complete');
select ok(not has_function_privilege('authenticated', 'public.system_claim_notifications(integer)', 'execute')
          and not has_function_privilege('anon', 'public.system_complete_notifications(jsonb, jsonb)', 'execute'),
          'clients cannot claim/complete');
select ok(not has_function_privilege('authenticated', 'public.system_dispatch_notifications()', 'execute')
          and not has_function_privilege('anon', 'public.system_dispatch_notifications()', 'execute'),
          'clients cannot trigger dispatch');

select * from finish();
rollback;
