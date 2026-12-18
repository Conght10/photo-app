-- Bước B `packages_includes` (docs/28 §2.5, §9.1; F-T04): "gói gồm gì". Tất cả cột nullable → gói cũ chỉ có `description`
-- vẫn hợp lệ. RLS `packages_owner` + grant theo bảng có sẵn nên thợ sửa cột mới qua supabase-js như cột cũ.
alter table public.packages
  add column category_id smallint references public.shoot_categories(id),
  add column photo_count smallint check (photo_count between 1 and 2000),
  add column location_count smallint check (location_count between 1 and 10),
  add column delivery_days smallint check (delivery_days between 0 and 180),
  add column extras text[] not null default '{}' check (cardinality(extras) <= 8),
  add column inclusions_complete boolean generated always as (
    category_id is not null and photo_count is not null
    and location_count is not null and delivery_days is not null) stored;

create index packages_owner_price on public.packages (owner_id, price_vnd) where active;
create index packages_category on public.packages (category_id) where category_id is not null;

-- extras: mỗi mục 1..60 ký tự (đã cắt khoảng trắng), không chứa đường dẫn/SĐT (kênh liên hệ ngoài app); thể loại phải còn active
-- khi gán mới hoặc đổi. Lỗi ném check_violation (23514) với message là mã để app map sang VALIDATION:
-- EXTRAS_INVALID | CONTENT_REJECTED | CATEGORY_INACTIVE. (Danh sách chữ cấm cụ thể chưa được chốt ở docs → bộ lọc cấu trúc.)
create function public.packages_extras_check() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare
  v text;
begin
  foreach v in array new.extras loop
    if char_length(btrim(v)) < 1 or char_length(v) > 60 then
      raise exception 'EXTRAS_INVALID' using errcode = '23514';
    end if;
    if v ~* '(https?://|www\.|\.(com|vn|net|me)\y)' or v ~ '\d[\d .-]{7,}\d' or v ~ '@' then
      raise exception 'CONTENT_REJECTED' using errcode = '23514';
    end if;
  end loop;
  if new.category_id is not null
     and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id)
     and not exists (select 1 from public.shoot_categories c where c.id = new.category_id and c.active) then
    raise exception 'CATEGORY_INACTIVE' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger packages_extras_check before insert or update on public.packages
  for each row execute function public.packages_extras_check();

-- public_get_profile: chỉ THÊM khoá `includes` cho mỗi gói (khoá cũ giữ nguyên; giá trị null/rỗng được bỏ).
create or replace function public.public_get_profile(p_slug text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  p public.profiles%rowtype;
  v_new_slug text;
begin
  select * into p from public.profiles where slug = p_slug and status = 'active';
  if not found then
    -- BF-12: slug cũ còn trong 90 ngày → chuyển hướng
    select pr.slug into v_new_slug
      from public.slug_history h join public.profiles pr on pr.id = h.owner_id
     where h.old_slug = p_slug and h.released_at > now() - interval '90 days' and pr.status = 'active';
    if v_new_slug is not null then
      return jsonb_build_object('ok', true, 'redirectTo', v_new_slug);
    end if;
    return public.rpc_error('NOT_FOUND');
  end if;

  return jsonb_build_object(
    'ok', true,
    'profile', jsonb_build_object(
      'slug', p.slug, 'displayName', p.display_name, 'bio', p.bio, 'avatarUrl', p.avatar_url,
      'timezone', p.timezone, 'cancelPolicy', p.cancel_policy,
      'acceptsDeposit', p.bank_account_no is not null),
    'packages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', k.id, 'name', k.name, 'description', k.description, 'priceVnd', k.price_vnd,
               'durationMin', k.duration_min, 'depositPercent', k.deposit_percent,
               'depositVnd', public.compute_deposit_vnd(k.price_vnd, k.deposit_percent),
               'includes', jsonb_strip_nulls(jsonb_build_object(
                 'photoCount', k.photo_count, 'locationCount', k.location_count,
                 'deliveryDays', k.delivery_days, 'categoryId', k.category_id,
                 'extras', case when cardinality(k.extras) > 0 then to_jsonb(k.extras) end)))
             order by k.sort_order, k.created_at)
        from public.packages k where k.owner_id = p.id and k.active), '[]'::jsonb));
end $$;

revoke all on function public.packages_extras_check() from public, anon, authenticated;
