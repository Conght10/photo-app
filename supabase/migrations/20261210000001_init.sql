-- Shotbook — schema khởi tạo. Nguồn: docs/03-data-model.md (v2), phân quyền: docs/13-authorization.md.

create extension if not exists btree_gist with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ============================================================ helpers
create function public.set_updated_at() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- booking_events / audit_log chỉ ghi thêm; job xoá/ẩn danh bật cờ app.allow_purge trong transaction.
create function public.prevent_mutation() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  if coalesce(current_setting('app.allow_purge', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  raise exception 'APPEND_ONLY' using errcode = '42501';
end $$;

create function public.gen_public_token() returns text
language sql volatile set search_path = pg_catalog, extensions as $$
  select translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_')
$$;

create function public.gen_deposit_code() returns text
language plpgsql volatile set search_path = pg_catalog, extensions as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  b bytea := extensions.gen_random_bytes(6);
  s text := 'SB';
begin
  for i in 0..5 loop
    s := s || substr(alphabet, (get_byte(b, i) % length(alphabet)) + 1, 1);
  end loop;
  return s;
end $$;

-- BR-01 — phải khớp packages/shared/src/money.ts
create function public.compute_deposit_vnd(p_total bigint, p_pct smallint) returns bigint
language sql immutable set search_path = pg_catalog as $$
  select least(p_total, ((p_total * p_pct + 99999) / 100000) * 1000)
$$;

-- ============================================================ profiles
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$'),
  slug_changed_at timestamptz,
  display_name text not null check (char_length(display_name) between 1 and 80),
  phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  bio text check (char_length(bio) <= 500),
  avatar_url text check (char_length(avatar_url) <= 500),
  cancel_policy text check (char_length(cancel_policy) <= 500),
  timezone text not null default 'Asia/Ho_Chi_Minh',
  bank_bin text check (bank_bin ~ '^[0-9]{6}$'),
  bank_account_no text check (bank_account_no ~ '^[0-9]{4,19}$'),
  bank_account_name text check (bank_account_name ~ '^[A-Z0-9 ]{1,50}$'),
  bank_updated_at timestamptz,
  hold_hours smallint not null default 6 check (hold_hours in (2, 6, 24, 48)),
  buffer_min smallint not null default 0 check (buffer_min in (0, 15, 30, 60)),
  min_notice_hours smallint not null default 24 check (min_notice_hours between 0 and 168),
  max_pending_holds smallint not null default 10 check (max_pending_holds between 5 and 30),
  plan text not null default 'free' check (plan in ('free', 'pro')),
  plan_until timestamptz,
  status text not null default 'active' check (status in ('active', 'suspended', 'deleted')),
  status_reason text,
  terms_version text not null,
  accepted_terms_at timestamptz not null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.slug_history (
  old_slug text primary key,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  released_at timestamptz not null default now()
);

create table public.reserved_slugs (slug text primary key);

-- ============================================================ packages & availability
create table public.packages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  description text check (char_length(description) <= 500),
  price_vnd bigint not null check (price_vnd between 0 and 1000000000),
  duration_min smallint not null check (duration_min between 15 and 960),
  deposit_percent smallint not null default 30 check (deposit_percent between 0 and 100),
  active boolean not null default true,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index packages_owner_active on public.packages(owner_id) where active;

create table public.availability_rules (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  check (end_time > start_time)
);
create index availability_owner_wd on public.availability_rules(owner_id, weekday);

create table public.time_off (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text check (char_length(reason) <= 200),
  check (ends_at > starts_at)
);
create index time_off_owner on public.time_off(owner_id, starts_at);

-- ============================================================ clients
create table public.clients (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  zalo text check (char_length(zalo) <= 50),
  email text check (char_length(email) <= 254),
  note text check (char_length(note) <= 1000),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, phone)
);

-- ============================================================ bookings
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  client_id uuid not null references public.clients(id),
  client_name text not null check (char_length(client_name) between 1 and 80),
  client_phone text not null check (client_phone ~ '^\+[1-9][0-9]{7,14}$'),
  package_id uuid references public.packages(id) on delete set null,
  package_name text not null check (char_length(package_name) between 1 and 80),
  total_vnd bigint not null check (total_vnd >= 0),
  deposit_vnd bigint not null check (deposit_vnd >= 0 and deposit_vnd <= total_vnd),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text check (char_length(location) <= 300),
  note text check (char_length(note) <= 1000),
  status text not null check (status in
    ('awaiting_deposit', 'pending_confirmation', 'confirmed', 'completed', 'cancelled', 'expired', 'no_show')),
  source text not null check (source in ('public', 'manual')),
  hold_expires_at timestamptz,
  hold_extended boolean not null default false,
  client_claimed_paid_at timestamptz,
  deposit_code text not null unique default public.gen_deposit_code()
    check (deposit_code ~ '^SB[2-9A-HJ-NP-Z]{6}$'),
  public_token text not null unique default public.gen_public_token()
    check (char_length(public_token) = 32),
  privacy_ack_at timestamptz,
  privacy_version text,
  cancel_reason text check (char_length(cancel_reason) <= 300),
  anonymized_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at),
  check (source <> 'public' or (privacy_ack_at is not null and privacy_version is not null)),
  check (status <> 'awaiting_deposit' or source = 'manual' or hold_expires_at is not null),
  -- BR-03
  constraint bookings_no_overlap exclude using gist (
    owner_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('awaiting_deposit', 'pending_confirmation', 'confirmed') and deleted_at is null)
);
create index bookings_owner_start on public.bookings(owner_id, starts_at);
create index bookings_hold on public.bookings(hold_expires_at) where status = 'awaiting_deposit';
create index bookings_phone_pending on public.bookings(owner_id, client_phone) where status = 'awaiting_deposit';
create index bookings_client on public.bookings(client_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('deposit', 'balance', 'refund')),
  amount_vnd bigint not null check (amount_vnd > 0),
  confirmed_at timestamptz not null default now(),
  note text check (char_length(note) <= 300)
);
create index payments_booking on public.payments(booking_id);
create unique index payments_one_deposit on public.payments(booking_id) where kind = 'deposit';

create table public.booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  actor text not null check (actor in ('client', 'owner', 'system', 'operator')),
  event text not null,
  from_status text,
  to_status text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index booking_events_booking on public.booking_events(booking_id, created_at);

-- ============================================================ notifications
create table public.device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  expo_token text not null unique check (char_length(expo_token) <= 200),
  platform text not null check (platform in ('ios', 'android')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create table public.notifications_outbox (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in
    ('booking_created', 'claimed_paid', 'hold_expiring', 'hold_limit', 'tomorrow_reminder',
     'bank_changed', 'pending_reminder', 'plan_changed', 'profile_suspended')),
  dedupe_key text unique,
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts smallint not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);
create index outbox_pending on public.notifications_outbox(created_at) where status = 'pending';

-- ============================================================ plans & operations
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete restrict,
  plan text not null check (plan in ('pro')),
  period_start date not null,
  period_end date not null,
  amount_vnd bigint not null check (amount_vnd > 0),
  paid_at timestamptz not null,
  reference text check (char_length(reference) <= 100),
  created_at timestamptz not null default now(),
  check (period_end > period_start)
);

create table public.abuse_reports (
  id uuid primary key default gen_random_uuid(),
  target_owner_id uuid references public.profiles(id) on delete set null,
  target_slug text not null,
  reason text not null check (reason in ('scam', 'impersonation', 'inappropriate', 'other')),
  detail text check (char_length(detail) <= 1000),
  reporter_contact text check (char_length(reporter_contact) <= 100),
  status text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at timestamptz not null default now(),
  closed_at timestamptz
);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor text not null check (actor in ('owner', 'operator', 'system')),
  actor_id uuid,
  subject_owner_id uuid,
  action text not null,
  reason text,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_subject on public.audit_log(subject_owner_id, created_at);

create table public.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count int not null
);

-- ============================================================ triggers
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger packages_updated_at before update on public.packages
  for each row execute function public.set_updated_at();
create trigger clients_updated_at before update on public.clients
  for each row execute function public.set_updated_at();
create trigger bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

create trigger booking_events_append_only before update or delete on public.booking_events
  for each row execute function public.prevent_mutation();
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function public.prevent_mutation();

-- ============================================================ privileges (deny by default)
-- Supabase cấp sẵn quyền rộng cho anon/authenticated: thu hồi hết rồi cấp lại tối thiểu.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, phone, bio, avatar_url, cancel_policy, hold_hours, buffer_min,
              min_notice_hours, max_pending_holds) on public.profiles to authenticated;
grant select, insert, update, delete on public.packages, public.availability_rules, public.time_off
  to authenticated;
grant select, insert, update on public.clients to authenticated;
grant select on public.bookings, public.payments, public.booking_events, public.notifications_outbox,
  public.subscriptions, public.slug_history, public.audit_log to authenticated;
grant select, delete on public.device_tokens to authenticated;
-- rate_limits, abuse_reports, reserved_slugs: không cấp gì (chỉ service_role).

-- ============================================================ RLS
alter table public.profiles enable row level security;
alter table public.slug_history enable row level security;
alter table public.reserved_slugs enable row level security;
alter table public.packages enable row level security;
alter table public.availability_rules enable row level security;
alter table public.time_off enable row level security;
alter table public.clients enable row level security;
alter table public.bookings enable row level security;
alter table public.payments enable row level security;
alter table public.booking_events enable row level security;
alter table public.device_tokens enable row level security;
alter table public.notifications_outbox enable row level security;
alter table public.subscriptions enable row level security;
alter table public.abuse_reports enable row level security;
alter table public.audit_log enable row level security;
alter table public.rate_limits enable row level security;

create policy profiles_select_self on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy packages_owner on public.packages for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy availability_owner on public.availability_rules for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy time_off_owner on public.time_off for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy clients_owner on public.clients for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy bookings_owner_select on public.bookings for select to authenticated
  using (owner_id = (select auth.uid()));
create policy payments_owner_select on public.payments for select to authenticated
  using (owner_id = (select auth.uid()));
create policy booking_events_owner_select on public.booking_events for select to authenticated
  using (owner_id = (select auth.uid()));
create policy outbox_owner_select on public.notifications_outbox for select to authenticated
  using (user_id = (select auth.uid()));
create policy subscriptions_owner_select on public.subscriptions for select to authenticated
  using (owner_id = (select auth.uid()));
create policy slug_history_owner_select on public.slug_history for select to authenticated
  using (owner_id = (select auth.uid()));
create policy audit_owner_select on public.audit_log for select to authenticated
  using (subject_owner_id = (select auth.uid()));
create policy device_tokens_owner on public.device_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
