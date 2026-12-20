-- Bước J `customer_lifecycle` — phần 2/2 (docs/28 §5.6, §5.7, §8, §8.2; P28-40): job ẩn danh/xoá cứng khách,
-- RPC vận hành, sửa luồng xoá tài khoản thợ cho vai trò kép, cron.

-- ============================================================ system_anonymize_customers
-- Khách đã xoá > 30 ngày: ẩn danh booking/clients/reviews (giữ số liệu tiền). Chưa xoá hàng customer_profiles.
create function public.system_anonymize_customers() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ids uuid[];
  n integer;
begin
  select array_agg(id) into v_ids from public.customer_profiles
   where status = 'deleted' and deleted_at < now() - interval '30 days';
  if v_ids is null then
    return 0;
  end if;
  n := public.internal_anonymize_customer_data(v_ids);
  insert into public.audit_log (actor, action, data)
  values ('system', 'customers_anonymized', jsonb_build_object('count', cardinality(v_ids), 'bookings', n));
  return cardinality(v_ids);
end $$;

-- ============================================================ system_hard_delete_customers
-- Xoá hàng customer_profiles; xoá auth.users CHỈ khi uid không còn hồ sơ thợ sống (profiles.status <> 'deleted').
create function public.system_hard_delete_customers() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_ids uuid[];
  v_users uuid[];
  n integer;
begin
  select array_agg(id) into v_ids from public.customer_profiles
   where status = 'deleted' and deleted_at < now() - interval '30 days';
  if v_ids is null then
    return 0;
  end if;
  perform public.internal_anonymize_customer_data(v_ids);   -- bảo đảm đã ẩn danh dù job anonymize chưa chạy
  select array_agg(u.uid) into v_users from unnest(v_ids) as u(uid)
   where not exists (select 1 from public.profiles p where p.id = u.uid and p.status <> 'deleted');

  perform set_config('app.allow_purge', 'on', true);       -- audit_log append-only
  update public.audit_log set data = '{}'::jsonb, subject_user_id = null where subject_user_id = any (v_ids);
  delete from public.customer_profiles where id = any (v_ids);
  get diagnostics n = row_count;
  if v_users is not null then
    delete from auth.users where id = any (v_users);
  end if;
  perform set_config('app.allow_purge', 'off', true);
  insert into public.audit_log (actor, action, data)
  values ('system', 'customers_hard_deleted', jsonb_build_object('count', n));
  return n;
end $$;

-- ============================================================ owner_request_account_deletion / system_hard_delete: vai trò kép (§8.2)
create or replace function public.owner_request_account_deletion() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not exists (select 1 from public.profiles where id = v_uid and status <> 'deleted') then
    return public.rpc_error('NOT_FOUND');
  end if;
  if not public.recently_authenticated(10) then
    return public.rpc_error('REAUTH_REQUIRED');
  end if;
  update public.profiles set status = 'deleted', deleted_at = now() where id = v_uid;
  delete from public.device_tokens where user_id = v_uid;
  delete from auth.sessions where user_id = v_uid;
  insert into public.audit_log (actor, actor_id, subject_owner_id, action)
  values ('owner', v_uid, v_uid, 'account_deletion_requested');
  -- Xoá tài khoản thợ = xoá cả đăng nhập, nên phần khách (nếu có) cũng bị đặt xoá cùng lúc (huỷ lịch chờ, giữ đánh giá ẩn danh).
  -- Không chặn bởi lịch khách đã xác nhận (khác customer_request_account_deletion); chúng được ẩn danh khi xoá cứng.
  if exists (select 1 from public.customer_profiles where id = v_uid and status <> 'deleted') then
    perform public.internal_delete_customer(v_uid, true, 'owner', v_uid, null);
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.system_hard_delete() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  n integer;
  v_ids uuid[];
begin
  select array_agg(id) into v_ids from public.profiles
   where status = 'deleted' and deleted_at < now() - interval '30 days';
  if v_ids is null then
    return 0;
  end if;
  -- Phần khách của người dùng hai vai trò: ẩn danh lịch/đánh giá ở thợ khác trước khi xoá auth.users (cascade).
  perform public.internal_anonymize_customer_data(v_ids);
  -- cho phép ẩn danh audit_log và cascade xoá booking_events (trigger append-only)
  perform set_config('app.allow_purge', 'on', true);
  update public.audit_log set data = '{}'::jsonb where subject_owner_id = any (v_ids);
  update public.audit_log set data = '{}'::jsonb, subject_user_id = null where subject_user_id = any (v_ids);
  delete from auth.users where id = any (v_ids);
  get diagnostics n = row_count;
  perform set_config('app.allow_purge', 'off', true);
  insert into public.audit_log (actor, action, data)
  values ('system', 'accounts_hard_deleted', jsonb_build_object('count', n));
  return n;
end $$;

-- ============================================================ admin_export_customer_data / admin_delete_customer (§5.7)
create function public.admin_export_customer_data(p_customer uuid, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_result jsonb;
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  select jsonb_build_object(
    'profile', to_jsonb(c) - 'id' - 'device_hash',
    'bookings', coalesce((select jsonb_agg(to_jsonb(b) - 'public_token' order by b.starts_at desc)
                            from public.bookings b where b.customer_id = c.id), '[]'),
    'reviews', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at desc) from public.reviews r where r.customer_id = c.id), '[]'),
    'saved', coalesce((select jsonb_agg(to_jsonb(s)) from public.saved_photographers s where s.customer_id = c.id), '[]'))
    into v_result
    from public.customer_profiles c where c.id = p_customer;
  if v_result is null then
    return public.rpc_error('NOT_FOUND');
  end if;
  insert into public.audit_log (actor, actor_id, subject_user_id, action, reason)
  values ('operator', p_actor, p_customer, 'data_exported', p_reason);
  return jsonb_build_object('ok', true, 'data', v_result);
end $$;

-- Cùng luồng customer_request_account_deletion, bỏ bước xác thực lại; vẫn chặn khi còn lịch đã xác nhận chưa diễn ra
-- (NOTE(P6): spec không nói rõ có chặn không; giữ chặn để thợ không mất lịch đã cọc — vận hành huỷ qua thợ trước).
create function public.admin_delete_customer(p_customer uuid, p_reason text, p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.internal_require_operator(p_actor);
  perform public.admin_require_reason(p_reason);
  perform 1 from public.customer_profiles where id = p_customer and status in ('active', 'suspended') for update;
  if not found then
    return public.rpc_error('NOT_FOUND');
  end if;
  if exists (select 1 from public.bookings
              where customer_id = p_customer and deleted_at is null and status = 'confirmed' and ends_at > now()) then
    return public.rpc_error('ACTIVE_BOOKINGS');
  end if;
  perform public.internal_delete_customer(p_customer, true, 'operator', p_actor, p_reason);
  return jsonb_build_object('ok', true);
end $$;

-- ============================================================ grants + cron
revoke all on function
  public.system_anonymize_customers(), public.system_hard_delete_customers(),
  public.admin_export_customer_data(uuid, text, uuid), public.admin_delete_customer(uuid, text, uuid)
  from public, anon, authenticated;
grant execute on function
  public.system_anonymize_customers(), public.system_hard_delete_customers(),
  public.admin_export_customer_data(uuid, text, uuid), public.admin_delete_customer(uuid, text, uuid)
  to service_role;

select cron.schedule('shotbook-anonymize-customers', '35 19 * * *', $$select public.system_anonymize_customers()$$);
select cron.schedule('shotbook-hard-delete-customers', '50 19 * * *', $$select public.system_hard_delete_customers()$$);
