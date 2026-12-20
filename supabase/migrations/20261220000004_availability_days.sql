-- Bước H `discovery` — phần 1/4 (docs/28 §2.9, §4.4, §4.5; P28-31, P28-32): giờ trống tính sẵn cho thợ `is_listed`.
-- Bảng tính sẵn là BỘ LỌC SƠ BỘ, không phải sự thật (§4.1): không bao giờ dùng để tạo booking.
-- Sai lệch cho phép một chiều (có thể nói "còn" khi vừa hết); không làm tròn lưới 30 phút để không bao giờ nói "hết" sai.

create table public.availability_days (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,                                 -- ngày địa phương của thợ (profiles.timezone)
  first_free_at timestamptz not null,
  max_free_block_min integer not null check (max_free_block_min > 0),
  primary key (owner_id, day)
);
create index availability_days_day on public.availability_days (day, owner_id) include (first_free_at, max_free_block_min);
alter table public.availability_days enable row level security;   -- không policy, không grant: chỉ DEFINER đọc/ghi

create table public.availability_dirty (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  marked_at timestamptz not null default now()
);
alter table public.availability_dirty enable row level security;  -- không policy, không grant
revoke all on public.availability_days, public.availability_dirty from public, anon, authenticated;

-- ============================================================ mark dirty (chỉ thợ is_listed; thợ bật hiện sẽ tính ngay lần đầu)
create function public.mark_availability_dirty(p_owner uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.availability_dirty (owner_id)
  select pp.owner_id from public.photographer_public pp where pp.owner_id = p_owner and pp.is_listed
  on conflict (owner_id) do update set marked_at = now()
$$;
revoke all on function public.mark_availability_dirty(uuid) from public, anon, authenticated, service_role;

-- Trigger hàng (NOTE(P6): spec ghi statement-level; trigger hàng đơn giản hơn, gộp bằng on conflict, chi phí không đáng kể).
create function public.availability_mark_dirty_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_owner uuid;
begin
  if tg_table_name = 'profiles' then
    v_owner := new.id;
  else
    v_owner := coalesce(new.owner_id, old.owner_id);
  end if;
  perform public.mark_availability_dirty(v_owner);
  return null;
end $$;
revoke all on function public.availability_mark_dirty_trg() from public, anon, authenticated, service_role;

create trigger availability_rules_dirty after insert or update or delete on public.availability_rules
  for each row execute function public.availability_mark_dirty_trg();
create trigger time_off_dirty after insert or update or delete on public.time_off
  for each row execute function public.availability_mark_dirty_trg();
create trigger bookings_availability_dirty after insert or delete or update of status, starts_at, ends_at, deleted_at on public.bookings
  for each row execute function public.availability_mark_dirty_trg();
create trigger profiles_availability_dirty after update of buffer_min, min_notice_hours, timezone on public.profiles
  for each row execute function public.availability_mark_dirty_trg();

-- ============================================================ packages → photographer_public (min/max giá, thời lượng ngắn nhất)
create function public.packages_sync_public() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_owner uuid := coalesce(new.owner_id, old.owner_id);
begin
  update public.photographer_public pp
     set min_price_vnd = s.mn, max_price_vnd = s.mx, min_duration_min = s.md
    from (select min(price_vnd) as mn, max(price_vnd) as mx, min(duration_min)::smallint as md
            from public.packages where owner_id = v_owner and active) s
   where pp.owner_id = v_owner
     and (pp.min_price_vnd, pp.max_price_vnd, pp.min_duration_min) is distinct from (s.mn, s.mx, s.md);
  perform public.mark_availability_dirty(v_owner);
  -- PACKAGE_ACTIVE phụ thuộc gói: tính lại ngay (job 5 phút là lưới an toàn)
  perform public.refresh_discovery_listing(v_owner);
  return null;
end $$;
revoke all on function public.packages_sync_public() from public, anon, authenticated, service_role;
create trigger packages_sync_public after insert or delete or update of active, price_vnd, duration_min, category_id,
    photo_count, location_count, delivery_days on public.packages
  for each row execute function public.packages_sync_public();

-- Backfill số liệu gói cho thợ hiện có
update public.photographer_public pp
   set min_price_vnd = s.mn, max_price_vnd = s.mx, min_duration_min = s.md
  from (select owner_id, min(price_vnd) as mn, max(price_vnd) as mx, min(duration_min)::smallint as md
          from public.packages where active group by owner_id) s
 where pp.owner_id = s.owner_id;

-- ============================================================ system_refresh_availability
-- Tính lại 60 ngày tới cho một thợ (multirange: rảnh − bận). Thợ không is_listed → xoá hàng + next_free_* = null.
create function public.system_refresh_availability(p_owner uuid) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  p public.profiles%rowtype;
  pp public.photographer_public%rowtype;
  v_today date;
  n integer := 0;
begin
  select * into pp from public.photographer_public where owner_id = p_owner;
  select * into p from public.profiles where id = p_owner;
  if not found or pp.owner_id is null then
    return 0;
  end if;
  if not pp.is_listed or p.status <> 'active' or pp.min_duration_min is null then
    delete from public.availability_days where owner_id = p_owner;
    update public.photographer_public set next_free_date = null, next_free_at = null
     where owner_id = p_owner and (next_free_date is not null or next_free_at is not null);
    return 0;
  end if;

  v_today := (now() at time zone p.timezone)::date;
  delete from public.availability_days where owner_id = p_owner;

  with days as (
    select g::date as d from generate_series(v_today::timestamp, (v_today + 59)::timestamp, interval '1 day') g
  ), win as (
    select d.d, range_agg(tstzrange((d.d + r.start_time) at time zone p.timezone, (d.d + r.end_time) at time zone p.timezone)) as w
      from days d join public.availability_rules r on r.owner_id = p_owner and r.weekday = extract(dow from d.d)
     group by d.d
  ), busy as (
    select coalesce(range_agg(x.rg), '{}'::tstzmultirange) as b from (
      -- cùng điều kiện với public_get_busy (hold/chờ duyệt quá hạn coi là trống — BR-07, BR-81), đệm hai phía (BR-03)
      select tstzrange(b.starts_at - make_interval(mins => p.buffer_min), b.ends_at + make_interval(mins => p.buffer_min)) as rg
        from public.bookings b
       where b.owner_id = p_owner and b.deleted_at is null and public.is_occupying(b.status)
         and not (b.status = 'awaiting_deposit' and public.is_public_source(b.source) and b.hold_expires_at <= now())
         and not (b.status = 'pending_confirmation' and b.approval_expires_at <= now())
         and b.ends_at > now() - interval '1 day'
      union all
      select tstzrange(t.starts_at, t.ends_at) from public.time_off t where t.owner_id = p_owner and t.ends_at > now()
      union all
      select tstzrange('-infinity', now() + make_interval(hours => p.min_notice_hours))   -- BR-04
    ) x
  ), free as (
    select w.d, lower(f.r) as lo, upper(f.r) as hi
      from win w cross join busy bz
      cross join lateral unnest(w.w - bz.b) as f(r)
     where extract(epoch from (upper(f.r) - lower(f.r))) / 60 >= pp.min_duration_min
  ), agg as (
    select f.d, min(f.lo) as first_free_at, max(extract(epoch from (f.hi - f.lo)) / 60)::integer as max_block
      from free f group by f.d
  )
  insert into public.availability_days (owner_id, day, first_free_at, max_free_block_min)
  select p_owner, a.d, a.first_free_at, a.max_block from agg a;
  get diagnostics n = row_count;

  update public.photographer_public x
     set next_free_date = s.d, next_free_at = s.at
    from (select min(day) as d, min(first_free_at) as at from public.availability_days where owner_id = p_owner) s
   where x.owner_id = p_owner and (x.next_free_date, x.next_free_at) is distinct from (s.d, s.at);
  return n;
end $$;

create function public.system_refresh_dirty_availability(p_limit integer default 200) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  n integer := 0;
begin
  for r in
    select owner_id from public.availability_dirty order by marked_at limit greatest(1, least(coalesce(p_limit, 200), 1000))
     for update skip locked
  loop
    perform public.system_refresh_availability(r.owner_id);
    delete from public.availability_dirty where owner_id = r.owner_id;
    n := n + 1;
  end loop;
  return n;
end $$;

-- Thời gian trôi (min_notice, qua nửa đêm, cửa sổ 60 ngày dịch): tính lại mọi thợ is_listed; cũng dọn hàng của thợ không còn listed.
create function public.system_refresh_listed_availability() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record;
  n integer := 0;
begin
  for r in select owner_id from public.photographer_public where is_listed loop
    perform public.system_refresh_availability(r.owner_id);
    n := n + 1;
  end loop;
  delete from public.availability_days d
   where not exists (select 1 from public.photographer_public pp where pp.owner_id = d.owner_id and pp.is_listed);
  delete from public.availability_dirty d
   where not exists (select 1 from public.photographer_public pp where pp.owner_id = d.owner_id and pp.is_listed);
  return n;
end $$;

revoke all on function public.system_refresh_availability(uuid), public.system_refresh_dirty_availability(integer),
  public.system_refresh_listed_availability() from public, anon, authenticated;
grant execute on function public.system_refresh_availability(uuid), public.system_refresh_dirty_availability(integer),
  public.system_refresh_listed_availability() to service_role;

select cron.schedule('shotbook-availability-dirty', '* * * * *', $$select public.system_refresh_dirty_availability(200)$$);
select cron.schedule('shotbook-availability-listed', '*/15 * * * *', $$select public.system_refresh_listed_availability()$$);
