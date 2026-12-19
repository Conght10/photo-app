-- Bước G `verification` (docs/28 §2.12, §3.1, §3.5, §5.4, §9.2; P28-09, P28-49, P28-57; BR-63, BR-64) — phần 1/3:
-- bảng, RLS, bucket + Storage policy, trigger hàng chờ duyệt, hàm nội bộ.
-- Đã làm ở P4 (20261219000013): `internal_photographer_verified` đọc bảng này qua to_regclass; phần 3 thay bằng bản không guard.

-- ============================================================ photographer_verifications
create table public.photographer_verifications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  method text not null default 'manual_id' check (method in ('manual_id', 'ekyc')),
  status text not null default 'draft' check (status in
    ('draft', 'pending', 'approved', 'needs_recheck', 'rejected', 'revoked', 'expired')),
  doc_front_path text,                 -- bucket verification-private; KHÔNG thu mặt sau giấy tờ (BR-64)
  selfie_path text,
  declared_name text check (char_length(declared_name) <= 80),
  verified_name_norm text,             -- vận hành gõ lại tên trên giấy tờ, chuẩn hoá in hoa không dấu
  name_matches_bank boolean,
  bank_check jsonb,                    -- { last4, payerName, at }; không lưu số TK đầy đủ
  bank_fingerprint text,               -- băm có pepper của (bank_bin || số TK); không lưu số TK thô ở bảng này
  recheck_deadline timestamptz,
  reject_code text check (reject_code ~ '^[A-Za-z0-9_]{1,40}$'),
  verification_code text,              -- X18: mã một lần 6 ký tự cho selfie cầm giấy + nội dung chuyển khoản thử
  code_expires_at timestamptz,
  transfer_claimed_at timestamptz,
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid,
  files_purge_after timestamptz,
  files_purged_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.photographer_verifications enable row level security;

create unique index verifications_one_open on public.photographer_verifications (owner_id)
  where status in ('draft', 'pending');
create index verifications_queue on public.photographer_verifications (submitted_at) where status = 'pending';
create index verifications_owner_recent on public.photographer_verifications (owner_id, created_at desc);
create index verifications_purge on public.photographer_verifications (files_purge_after)
  where files_purge_after is not null and files_purged_at is null;
create index verifications_recheck on public.photographer_verifications (recheck_deadline)
  where status = 'needs_recheck';
-- BR-63: một tài khoản nhận cọc không gắn hai hồ sơ đang hiện
create unique index verifications_one_bank on public.photographer_verifications (bank_fingerprint)
  where status in ('approved', 'needs_recheck') and bank_fingerprint is not null;

-- Thợ chỉ đọc cột không nhạy cảm (không đường dẫn tệp, reviewed_by, mã, bank_*); không grant ghi.
create policy verifications_owner_select on public.photographer_verifications
  for select to authenticated using (owner_id = (select auth.uid()));
grant select (id, owner_id, method, status, reject_code, submitted_at, reviewed_at)
  on public.photographer_verifications to authenticated;

-- ============================================================ bucket + Storage policy (§3.1, §3.5)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('verification-private', 'verification-private', false, 5242880, array['image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Chủ chỉ insert `{uid}/{verification_id}/{front|selfie}.{jpg|png}` khi hàng đang `draft` còn hạn mã.
-- DEFINER vì authenticated không có quyền đọc cột đủ ở bảng; chỉ nhìn auth.uid() của chính người gọi.
create function public.storage_can_upload_verification(p_name text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select p_name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}/(front|selfie)\.(jpg|png)$')
     and exists (
       select 1 from public.photographer_verifications v
        where v.id::text = (storage.foldername(p_name))[2]
          and v.owner_id = (select auth.uid()) and v.status = 'draft'
          and v.code_expires_at > now())
$$;
revoke all on function public.storage_can_upload_verification(text) from public, anon, authenticated;
grant execute on function public.storage_can_upload_verification(text) to authenticated;
create policy vp_owner_insert on storage.objects for insert to authenticated
with check (bucket_id = 'verification-private' and public.storage_can_upload_verification(name));
-- KHÔNG policy select/update/delete cho authenticated: chỉ insert, không đọc lại; vận hành ký URL bằng service_role.

-- ============================================================ hàm nội bộ
insert into public.app_secrets (key, value) values ('bank_pepper', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

create function public.internal_bank_fingerprint(p_bin text, p_account_no text) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select encode(extensions.digest(p_bin || '|' || p_account_no || '|' ||
                                  (select value from public.app_secrets where key = 'bank_pepper'), 'sha256'), 'hex')
$$;
revoke all on function public.internal_bank_fingerprint(text, text) from public, anon, authenticated, service_role;

-- Tên chủ TK chuẩn hoá để so sánh: in hoa, không dấu, gộp khoảng trắng.
create function public.internal_norm_name(p_name text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select btrim(regexp_replace(upper(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_name, ''))), '\s+', ' ', 'g'))
$$;
revoke all on function public.internal_norm_name(text) from public, anon, authenticated, service_role;

-- Mã một lần: 6 ký tự A–Z/2–9 bỏ I, O (và 0, 1) = 32 ký tự.
create function public.internal_verification_code() returns text
language plpgsql volatile set search_path = public, pg_temp as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_b bytea := extensions.gen_random_bytes(6);
  v_out text := '';
  i integer;
begin
  for i in 0..5 loop
    v_out := v_out || substr(v_alphabet, (get_byte(v_b, i) % 32) + 1, 1);
  end loop;
  return v_out;
end $$;
revoke all on function public.internal_verification_code() from public, anon, authenticated, service_role;

-- Hàng chờ duyệt: hồ sơ vào `pending` → moderation_items (subject_type = 'verification').
create function public.photographer_verifications_enqueue() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from 'pending') then
    insert into public.moderation_items (subject_type, subject_id, owner_id, priority, flags)
    values ('verification', new.id, new.owner_id, 0,
            case when exists (select 1 from public.photographer_verifications o
                               where o.owner_id = new.owner_id and o.status = 'needs_recheck' and o.id <> new.id)
                 then array['RECHECK'] else '{}'::text[] end)
    on conflict do nothing;
  end if;
  return null;
end $$;
revoke all on function public.photographer_verifications_enqueue() from public, anon, authenticated, service_role;
create trigger photographer_verifications_enqueue after insert or update of status on public.photographer_verifications
  for each row execute function public.photographer_verifications_enqueue();
