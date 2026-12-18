-- Bước C `public_profile_media` (docs/28 §2.6, §2.8, §2.14, §9.1) — phần 1/5: bảng, RLS, search_text, backfill.
-- Tất cả bảng mới: RLS bật ngay ở đây. Ghi chỉ qua RPC (các migration sau); anon không có quyền gì.
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

-- ============================================================ photographer_public (1-1 với profiles)
create table public.photographer_public (
  owner_id uuid primary key references public.profiles(id) on delete cascade,
  tagline text check (char_length(tagline) <= 80),
  style_slugs text[] not null default '{}' check (cardinality(style_slugs) <= 3),
  years_experience smallint check (years_experience between 0 and 60),
  cover_media_id uuid,
  avatar_media_id uuid,
  discovery_enabled boolean not null default false,
  is_listed boolean not null default false,
  blocked_reasons text[] not null default '{}',
  listed_at timestamptz,
  verified_at timestamptz,
  rating_count integer not null default 0,
  rating_sum integer not null default 0,
  approved_sample_count smallint not null default 0,
  min_price_vnd bigint,
  max_price_vnd bigint,
  min_duration_min smallint,
  next_free_date date,
  next_free_at timestamptz,
  search_text text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.photographer_public enable row level security;
create policy photographer_public_owner_select on public.photographer_public
  for select to authenticated using (owner_id = (select auth.uid()));
grant select on public.photographer_public to authenticated;
create index photographer_public_search_trgm on public.photographer_public
  using gin (search_text extensions.gin_trgm_ops);

-- ============================================================ khu vực / thể loại của thợ
create table public.photographer_regions (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  region_id smallint not null references public.regions(id),
  is_primary boolean not null default false,
  primary key (owner_id, region_id)
);
create unique index photographer_regions_one_primary on public.photographer_regions (owner_id) where is_primary;
create index photographer_regions_region on public.photographer_regions (region_id, owner_id);
alter table public.photographer_regions enable row level security;
create policy photographer_regions_owner_select on public.photographer_regions
  for select to authenticated using (owner_id = (select auth.uid()));
grant select on public.photographer_regions to authenticated;

create table public.photographer_categories (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  category_id smallint not null references public.shoot_categories(id),
  primary key (owner_id, category_id)
);
create index photographer_categories_category on public.photographer_categories (category_id, owner_id);
alter table public.photographer_categories enable row level security;
create policy photographer_categories_owner_select on public.photographer_categories
  for select to authenticated using (owner_id = (select auth.uid()));
grant select on public.photographer_categories to authenticated;

-- ============================================================ portfolio_media
create table public.portfolio_media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null check (kind in ('sample', 'avatar')),
  category_id smallint references public.shoot_categories(id),
  caption text check (char_length(caption) <= 120),
  alt_text text check (char_length(alt_text) <= 200),
  sort_order integer not null default 0,
  original_path text,
  mime text check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  bytes integer check (bytes between 1 and 10485760),
  width smallint,
  height smallint,
  has_people boolean not null default false,
  subjects_consent boolean not null default false,
  subjects_consent_at timestamptz,
  subjects_consent_version text,
  check (not has_people or (subjects_consent and subjects_consent_at is not null)),
  check (kind = 'sample' or category_id is null),
  content_sha256 text check (content_sha256 ~ '^[0-9a-f]{64}$'),
  phash bigint,
  blurhash text check (char_length(blurhash) <= 40),
  status text not null default 'uploading' check (status in
    ('uploading', 'processing', 'pending_review', 'approved', 'rejected', 'removed')),
  reject_code text check (reject_code ~ '^[A-Za-z0-9_]{1,40}$'),
  hidden_by_owner boolean not null default false,
  hidden_by_operator boolean not null default false,
  reviewed_at timestamptz,
  reviewed_by uuid,
  process_attempts smallint not null default 0,
  next_attempt_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
alter table public.portfolio_media enable row level security;
create policy portfolio_media_owner_select on public.portfolio_media
  for select to authenticated using (owner_id = (select auth.uid()) and status <> 'removed');
grant select on public.portfolio_media to authenticated;

create unique index portfolio_media_owner_sha on public.portfolio_media (owner_id, content_sha256)
  where status <> 'removed' and content_sha256 is not null;
create unique index portfolio_media_one_avatar on public.portfolio_media (owner_id)
  where kind = 'avatar' and status = 'approved';
create index portfolio_media_owner_list on public.portfolio_media (owner_id, sort_order, created_at)
  where status <> 'removed';
create index portfolio_media_public on public.portfolio_media (owner_id, category_id, sort_order)
  where status = 'approved' and not hidden_by_owner and not hidden_by_operator;
create index portfolio_media_queue on public.portfolio_media (created_at) where status = 'pending_review';
create index portfolio_media_jobs on public.portfolio_media (next_attempt_at) where status = 'processing';
create index portfolio_media_phash on public.portfolio_media (phash) where status in ('pending_review', 'approved');

alter table public.photographer_public
  add constraint photographer_public_cover_fk foreign key (cover_media_id) references public.portfolio_media(id) on delete set null,
  add constraint photographer_public_avatar_fk foreign key (avatar_media_id) references public.portfolio_media(id) on delete set null;

-- ============================================================ vận hành / kiểm duyệt (không grant cho anon/authenticated)
create table public.operators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('moderator', 'admin')),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.operators enable row level security;

create table public.moderation_items (
  id bigint generated always as identity primary key,
  subject_type text not null check (subject_type in ('media', 'verification', 'report', 'appeal')),
  subject_id uuid,
  subject_num bigint,                     -- id số (vd. moderation_appeals.id) khi đối tượng không có uuid
  owner_id uuid,
  priority smallint not null default 0,
  flags text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending', 'claimed', 'decided')),
  claimed_by uuid,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (subject_id is not null or subject_num is not null)
);
alter table public.moderation_items enable row level security;
create index moderation_items_open on public.moderation_items (status, priority desc, created_at) where status <> 'decided';
create unique index moderation_items_one_open on public.moderation_items (subject_type, coalesce(subject_id::text, ''), coalesce(subject_num, 0))
  where status <> 'decided';

create table public.moderation_decisions (
  id bigint generated always as identity primary key,
  item_id bigint,                         -- không FK: moderation_items bị dọn sau 90 ngày, quyết định giữ 24 tháng
  subject_type text not null check (subject_type in ('media', 'verification', 'report', 'appeal')),
  subject_id uuid,
  decision text not null check (decision in ('approve', 'reject', 'hide', 'restore', 'revoke')),
  reason_code text check (reason_code ~ '^[A-Za-z0-9_]{1,40}$'),
  note text check (char_length(note) <= 500),
  decided_by uuid not null,
  created_at timestamptz not null default now()
);
alter table public.moderation_decisions enable row level security;
create trigger moderation_decisions_append_only before update or delete on public.moderation_decisions
  for each row execute function public.prevent_mutation();

create table public.moderation_actions (
  id bigint generated always as identity primary key,
  level smallint not null check (level between 0 and 4),
  kind text not null check (kind in ('warning', 'hide_content', 'discovery_hidden', 'restrict_customer',
                                      'suspend_profile', 'suspend_customer', 'terminate')),
  subject_type text not null check (subject_type in ('profile', 'media', 'review', 'customer')),
  subject_id uuid,
  owner_id uuid,
  customer_id uuid,
  reason_code text not null check (reason_code ~ '^[A-Za-z0-9_]{1,40}$'),
  report_id uuid,
  active boolean not null default true,
  expires_at timestamptz,
  created_by uuid,
  auto boolean not null default false,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid,
  check (auto or created_by is not null)
);
alter table public.moderation_actions enable row level security;
create index moderation_actions_subject on public.moderation_actions (subject_type, subject_id) where active;
create index moderation_actions_owner on public.moderation_actions (owner_id) where active;

-- Chỉ active/revoked_at/revoked_by đổi được; không xoá (docs/28 §2.14).
create function public.moderation_actions_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'APPEND_ONLY' using errcode = '42501';
  end if;
  if (new.id, new.level, new.kind, new.subject_type, new.subject_id, new.owner_id, new.customer_id,
      new.reason_code, new.report_id, new.expires_at, new.created_by, new.auto, new.created_at)
     is distinct from
     (old.id, old.level, old.kind, old.subject_type, old.subject_id, old.owner_id, old.customer_id,
      old.reason_code, old.report_id, old.expires_at, old.created_by, old.auto, old.created_at) then
    raise exception 'APPEND_ONLY' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger moderation_actions_guard before update or delete on public.moderation_actions
  for each row execute function public.moderation_actions_guard();

create table public.moderation_appeals (
  id bigint generated always as identity primary key,
  subject_type text not null check (subject_type in ('media', 'action')),
  media_id uuid references public.portfolio_media(id) on delete cascade,
  action_id bigint references public.moderation_actions(id),
  appellant_id uuid not null references auth.users(id) on delete cascade,
  appellant_role text not null check (appellant_role in ('owner', 'customer')),
  body text not null check (char_length(body) between 1 and 1000),
  evidence_path text check (char_length(evidence_path) <= 300),
  status text not null default 'open' check (status in ('open', 'upheld', 'rejected')),
  decided_by uuid,
  decision_reason_code text check (decision_reason_code ~ '^[A-Za-z0-9_]{1,40}$'),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check ((subject_type = 'media' and media_id is not null and action_id is null)
      or (subject_type = 'action' and action_id is not null and media_id is null))
);
alter table public.moderation_appeals enable row level security;
create unique index moderation_appeals_one_media on public.moderation_appeals (media_id) where media_id is not null;
create unique index moderation_appeals_one_action on public.moderation_appeals (action_id) where action_id is not null;

-- ============================================================ search_text (không dấu, chữ thường)
create function public.internal_compute_search_text(p_owner uuid, p_tagline text, p_styles text[]) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select btrim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, concat_ws(' ',
    (select display_name from public.profiles where id = p_owner),
    p_tagline,
    (select string_agg(c.name, ' ') from public.photographer_categories pc
       join public.shoot_categories c on c.id = pc.category_id where pc.owner_id = p_owner),
    (select string_agg(r.name, ' ') from public.photographer_regions pr
       join public.regions r on r.id = pr.region_id where pr.owner_id = p_owner),
    (select string_agg(t.name, ' ') from public.style_tags t where t.slug = any (p_styles))))), '\s+', ' ', 'g'))
$$;
revoke all on function public.internal_compute_search_text(uuid, text, text[]) from public, anon, authenticated, service_role;

create function public.photographer_public_search_text() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.search_text := public.internal_compute_search_text(new.owner_id, new.tagline, new.style_slugs);
  new.updated_at := now();
  return new;
end $$;
revoke all on function public.photographer_public_search_text() from public, anon, authenticated, service_role;
create trigger photographer_public_search_text before insert or update on public.photographer_public
  for each row execute function public.photographer_public_search_text();

-- Đổi tên hiển thị / khu vực / thể loại → tính lại search_text bằng cách "chạm" hàng (trigger BEFORE ở trên chạy).
create function public.photographer_public_touch() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_owner uuid := coalesce(new.owner_id, old.owner_id);
begin
  update public.photographer_public set updated_at = now() where owner_id = v_owner;
  return null;
end $$;
revoke all on function public.photographer_public_touch() from public, anon, authenticated, service_role;
create trigger photographer_regions_touch after insert or update or delete on public.photographer_regions
  for each row execute function public.photographer_public_touch();
create trigger photographer_categories_touch after insert or update or delete on public.photographer_categories
  for each row execute function public.photographer_public_touch();

-- Hàng 1-1: tạo cùng lúc với hồ sơ thợ (mọi đường tạo profiles, kể cả owner_complete_onboarding).
create function public.profiles_create_public() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.photographer_public (owner_id) values (new.id) on conflict do nothing;
  return null;
end $$;
revoke all on function public.profiles_create_public() from public, anon, authenticated, service_role;
create trigger profiles_create_public after insert on public.profiles
  for each row execute function public.profiles_create_public();

create function public.profiles_touch_public() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.photographer_public set updated_at = now() where owner_id = new.id;
  return null;
end $$;
revoke all on function public.profiles_touch_public() from public, anon, authenticated, service_role;
create trigger profiles_touch_public after update of display_name on public.profiles
  for each row when (old.display_name is distinct from new.display_name)
  execute function public.profiles_touch_public();

-- Backfill: mọi hồ sơ đang có → hàng công khai, discovery_enabled = false (mặc định cột).
insert into public.photographer_public (owner_id) select id from public.profiles on conflict do nothing;
