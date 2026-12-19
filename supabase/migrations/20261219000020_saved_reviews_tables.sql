-- Bước F `saved_and_reviews` (docs/28 §2.10, §2.11, §2.13, §9.2, §9.3; BR-66..BR-70, D6, X20, X24) — phần 1/3:
-- bảng, RLS, trigger, review_eligible, mở rộng abuse_reports (cần cho owner_report kiểu review; §2.13 làm trọn ở đây).

-- ============================================================ saved_photographers (§2.10)
create table public.saved_photographers (
  customer_id uuid not null references public.customer_profiles(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (customer_id, owner_id)
);
create index saved_photographers_owner on public.saved_photographers (owner_id);
alter table public.saved_photographers enable row level security;
create policy saved_photographers_customer_select on public.saved_photographers
  for select to authenticated using (customer_id = (select auth.uid()));
grant select on public.saved_photographers to authenticated;      -- ghi qua customer_save_/unsave_photographer

-- ============================================================ reviews (§2.11)
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  customer_id uuid references auth.users(id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  body text check (char_length(body) <= 1000),
  author_display text not null check (char_length(author_display) <= 40),
  status text not null default 'published' check (status in ('published', 'held', 'hidden')),
  hold_reason_codes text[] not null default '{}',
  hidden_reason_code text check (hidden_reason_code ~ '^[A-Za-z0-9_]{1,40}$'),
  counts_in_score boolean not null default true,
  edit_deadline timestamptz not null,
  edited_at timestamptz,
  owner_reply text check (char_length(owner_reply) <= 500),
  owner_replied_at timestamptz,
  created_at timestamptz not null default now(),
  check (owner_reply is null or owner_replied_at is not null),
  check (customer_id is distinct from owner_id)
);
create index reviews_owner_public on public.reviews (owner_id, created_at desc) where status = 'published';
create index reviews_customer on public.reviews (customer_id) where customer_id is not null;
create index reviews_customer_owner on public.reviews (customer_id, owner_id, created_at desc) where customer_id is not null;   -- X24
create index reviews_held on public.reviews (created_at) where status = 'held';
alter table public.reviews enable row level security;
-- X20: thợ đọc đánh giá của mình, KHÔNG có customer_id, hold_reason_codes, counts_in_score, edit_deadline. Không grant ghi.
-- Lệch nhỏ so với phác thảo: policy ẩn hàng `held` với thợ (chờ vận hành; cột `status = 'held'` sẽ lộ tín hiệu rủi ro cho thợ né).
create policy reviews_owner_select on public.reviews
  for select to authenticated using (owner_id = (select auth.uid()) and status <> 'held');
grant select (id, booking_id, owner_id, rating, body, author_display, status, hidden_reason_code, edited_at,
              owner_reply, owner_replied_at, created_at) on public.reviews to authenticated;

create table public.review_edits (
  id bigint generated always as identity primary key,
  review_id uuid not null references public.reviews(id) on delete cascade,
  rating smallint,
  body text,
  edited_at timestamptz not null default now()
);
alter table public.review_edits enable row level security;       -- không policy, không grant: chỉ vận hành/hệ thống

-- Bản cũ → review_edits trước khi sửa rating/body.
create function public.reviews_log_edit() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.rating is distinct from old.rating or new.body is distinct from old.body then
    insert into public.review_edits (review_id, rating, body) values (old.id, old.rating, old.body);
  end if;
  return new;
end $$;
revoke all on function public.reviews_log_edit() from public, anon, authenticated, service_role;
create trigger reviews_log_edit before update on public.reviews
  for each row execute function public.reviews_log_edit();

-- Cột bảo vệ: không đổi booking/thợ/ngày tạo/hạn sửa; customer_id chỉ về null (xoá/ẩn danh tài khoản);
-- trả lời của thợ không sửa/xoá khi đã có (BR-69, X9).
create function public.reviews_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.booking_id is distinct from old.booking_id or new.owner_id is distinct from old.owner_id
     or new.created_at is distinct from old.created_at or new.edit_deadline is distinct from old.edit_deadline then
    raise exception 'REVIEW_PROTECTED' using errcode = '42501';
  end if;
  if new.customer_id is distinct from old.customer_id and new.customer_id is not null then
    raise exception 'REVIEW_PROTECTED' using errcode = '42501';
  end if;
  if old.owner_reply is not null
     and (new.owner_reply is distinct from old.owner_reply or new.owner_replied_at is distinct from old.owner_replied_at) then
    raise exception 'REVIEW_REPLY_LOCKED' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger reviews_guard before update on public.reviews
  for each row execute function public.reviews_guard();

-- ============================================================ điểm (BR-67): chỉ published + counts_in_score
create function public.internal_recompute_rating(p_owner uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.photographer_public pp
     set rating_count = r.c, rating_sum = r.s
    from (select count(*)::integer as c, coalesce(sum(rating), 0)::integer as s
            from public.reviews where owner_id = p_owner and status = 'published' and counts_in_score) r
   where pp.owner_id = p_owner and (pp.rating_count, pp.rating_sum) is distinct from (r.c, r.s)
$$;
revoke all on function public.internal_recompute_rating(uuid) from public, anon, authenticated, service_role;

create function public.reviews_aggregate() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then
    perform public.internal_recompute_rating(old.owner_id);
  elsif tg_op = 'INSERT' then
    perform public.internal_recompute_rating(new.owner_id);
  elsif (new.rating, new.status, new.counts_in_score) is distinct from (old.rating, old.status, old.counts_in_score) then
    perform public.internal_recompute_rating(new.owner_id);
  end if;
  return null;
end $$;
revoke all on function public.reviews_aggregate() from public, anon, authenticated, service_role;
create trigger reviews_aggregate after insert or update or delete on public.reviews
  for each row execute function public.reviews_aggregate();

-- ============================================================ review_eligible (§2.11): MỘT nơi duy nhất định nghĩa điều kiện
-- Trả { eligible: true, deadline } hoặc { eligible: false, reason }. Nội bộ: chỉ customer_get_review_context /
-- customer_submit_review (và danh sách lịch hẹn) gọi.
create function public.review_eligible(p_booking_id uuid, p_customer_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  b public.bookings%rowtype;
  p public.profiles%rowtype;
  c public.customer_profiles%rowtype;
  v_deadline timestamptz;
begin
  select * into b from public.bookings where id = p_booking_id and deleted_at is null;
  -- 1. chỉ booking 'app' của chính khách (booking public/manual không có customer_id: D12)
  if not found or b.source <> 'app' or b.customer_id is distinct from p_customer_id then
    return jsonb_build_object('eligible', false, 'reason', 'NOT_APP_BOOKING');
  end if;
  select * into p from public.profiles where id = b.owner_id;
  select * into c from public.customer_profiles where id = p_customer_id;
  -- 2. không tự đánh giá: cùng tài khoản hoặc cùng SĐT với thợ (R2)
  if p_customer_id = b.owner_id
     or (p.phone is not null and (c.phone = p.phone or b.client_phone = p.phone)) then
    return jsonb_build_object('eligible', false, 'reason', 'SELF_REVIEW');
  end if;
  -- 6. khách và thợ đang active lúc viết
  if c.id is null or c.status <> 'active' or p.id is null or p.status <> 'active' then
    return jsonb_build_object('eligible', false, 'reason', 'ACCOUNT_INACTIVE');
  end if;
  -- 6. chưa có đánh giá cho booking (kể cả đã bị ẩn)
  if exists (select 1 from public.reviews where booking_id = b.id) then
    return jsonb_build_object('eligible', false, 'reason', 'ALREADY_REVIEWED');
  end if;
  -- 3. completed và đã qua giờ kết thúc, hoặc confirmed + khách bấm "buổi chụp đã diễn ra" (X15)
  if not ((b.status = 'completed' and now() > b.ends_at)
          or (b.status = 'confirmed' and b.shoot_marked_by_customer_at is not null)) then
    return jsonb_build_object('eligible', false, 'reason', 'NOT_COMPLETED');
  end if;
  -- 4. lịch từng được thợ chốt (xác nhận cọc hoặc duyệt gói cọc 0%)
  if b.confirmed_at is null then
    return jsonb_build_object('eligible', false, 'reason', 'NOT_CONFIRMED');
  end if;
  -- 5. cửa sổ: greatest bỏ qua null
  v_deadline := greatest(b.ends_at + interval '30 days', b.completed_at + interval '14 days',
                         b.shoot_marked_by_customer_at + interval '14 days');
  if now() > v_deadline then
    return jsonb_build_object('eligible', false, 'reason', 'WINDOW_CLOSED');
  end if;
  -- 7. (X24) chưa có đánh giá còn hiệu lực cho cùng thợ trong 30 ngày
  if exists (select 1 from public.reviews r
              where r.customer_id = p_customer_id and r.owner_id = b.owner_id and r.status in ('published', 'held')
                and r.created_at > now() - interval '30 days') then
    return jsonb_build_object('eligible', false, 'reason', 'RECENT_REVIEW');
  end if;
  return jsonb_build_object('eligible', true, 'deadline', v_deadline);
end $$;
revoke all on function public.review_eligible(uuid, uuid) from public, anon, authenticated, service_role;

-- Tên hiển thị mặc định "Họ + chữ cái đầu": 'Trần Văn B' → 'Trần B.'
create function public.internal_author_display(p_name text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select left(case
    when cardinality(string_to_array(btrim(p_name), ' ')) < 2 then btrim(p_name)
    else (string_to_array(btrim(p_name), ' '))[1] || ' ' ||
         upper(left((string_to_array(btrim(p_name), ' '))[cardinality(string_to_array(btrim(p_name), ' '))], 1)) || '.'
  end, 40)
$$;
revoke all on function public.internal_author_display(text) from public, anon, authenticated, service_role;

-- Nội dung đánh giá có thông tin liên hệ (SĐT/Zalo/email/URL) → tín hiệu rủi ro (held), không từ chối.
create function public.internal_review_contact_info(p_text text) returns boolean
language sql immutable set search_path = public, pg_temp as $$
  select p_text is not null and (public.internal_text_rejected(p_text) or p_text ~* '\mzalo\M')
$$;
revoke all on function public.internal_review_contact_info(text) from public, anon, authenticated, service_role;

-- ============================================================ abuse_reports mở rộng (§2.13) — làm ở F vì owner_report(review) cần
alter table public.abuse_reports
  add column target_type text not null default 'profile'
    check (target_type in ('profile', 'media', 'review', 'customer', 'booking')),
  add column target_id uuid,
  add column severity text check (severity in ('s1', 's2', 's3')),
  add column claim_basis text check (claim_basis in ('author', 'depicted_person', 'guardian')),
  add column reporter_id uuid references auth.users(id) on delete set null,
  add column reporter_role text check (reporter_role in ('customer', 'owner', 'visitor')) default 'visitor',
  add column ip_hash text check (char_length(ip_hash) <= 128),
  add column snapshot jsonb not null default '{}'::jsonb,
  add column resolution text check (resolution in ('no_action', 'hidden', 'removed', 'suspended', 'warned')),
  add column handled_by uuid,
  add column handled_at timestamptz;
alter table public.abuse_reports alter column target_slug drop not null;
alter table public.abuse_reports drop constraint abuse_reports_reason_check;
alter table public.abuse_reports add constraint abuse_reports_reason_check check (reason in (
  'scam', 'impersonation', 'inappropriate', 'other', 'stolen_photo', 'fake_review', 'harassment', 'wrong_info', 'spam',
  'minor_content', 'image_rights', 'unpaid_deposit', 'coerced_review', 'fake_booking'));
alter table public.abuse_reports drop constraint abuse_reports_status_check;
alter table public.abuse_reports add constraint abuse_reports_status_check
  check (status in ('open', 'in_review', 'actioned', 'dismissed'));
create unique index abuse_reports_one_open on public.abuse_reports (reporter_id, target_type, coalesce(target_id, target_owner_id))
  where status in ('open', 'in_review') and reporter_id is not null;
create index abuse_reports_queue on public.abuse_reports (status, created_at) where status in ('open', 'in_review');
create index abuse_reports_target on public.abuse_reports (target_type, target_id, created_at) where target_id is not null;

-- Mức nghiêm trọng suy từ lý do + loại đối tượng (27 §6.2): S1 = an toàn trẻ em / lừa đảo cọc; S2 = quấy rối, mạo danh,
-- xâm phạm hình ảnh; còn lại S3. Một nơi duy nhất; internal_apply_report_severity (bước I) dùng lại.
create function public.internal_report_severity(p_reason text, p_target_type text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case
    when p_reason = 'minor_content' then 's1'
    when p_reason = 'unpaid_deposit' then 's2'
    when p_reason in ('scam', 'impersonation', 'image_rights', 'harassment', 'coerced_review') then 's2'
    else 's3' end
$$;
revoke all on function public.internal_report_severity(text, text) from public, anon, authenticated, service_role;
