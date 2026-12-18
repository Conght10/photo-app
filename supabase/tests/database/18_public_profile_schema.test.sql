-- Bước C `public_profile_media` — schema, quyền, RLS, backfill, search_text, bucket + Storage RLS
-- (docs/28 §6.4: P28-01, P28-02, P28-07, P28-08, P28-24, P28-28; BR-57, BR-58).
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-0000000018a1', 'a18@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000018a2', 'b18@test.local', 'authenticated', 'authenticated');
insert into public.profiles (id, slug, display_name, terms_version, accepted_terms_at) values
  ('00000000-0000-0000-0000-0000000018a1', 'photographer-t18a', 'Nguyễn Đức Anh', 'v1', now()),
  ('00000000-0000-0000-0000-0000000018a2', 'photographer-t18b', 'B', 'v1', now());
create function pg_temp.err(j jsonb) returns text language sql immutable as $$ select j ->> 'error' $$;

-- ---------------------------------------------------------------- RLS bật trên mọi bảng mới
select is((select count(*)::int from pg_class where relkind = 'r' and relrowsecurity and oid in (
  'public.photographer_public'::regclass, 'public.photographer_regions'::regclass, 'public.photographer_categories'::regclass,
  'public.portfolio_media'::regclass, 'public.moderation_items'::regclass, 'public.moderation_decisions'::regclass,
  'public.operators'::regclass, 'public.moderation_actions'::regclass, 'public.moderation_appeals'::regclass)), 9,
  'P28-01: RLS bật cho 9 bảng mới');

-- ---------------------------------------------------------------- backfill + hàng 1-1
select is((select discovery_enabled or is_listed from public.photographer_public where owner_id = '00000000-0000-0000-0000-0000000018a1'),
  false, 'hồ sơ mới có hàng photographer_public, discovery_enabled = false');
delete from public.photographer_public where owner_id = '00000000-0000-0000-0000-0000000018a2';
insert into public.photographer_public (owner_id) select id from public.profiles on conflict do nothing;  -- đúng câu backfill của migration
select is((select count(*)::int from public.photographer_public pp where pp.owner_id in
  ('00000000-0000-0000-0000-0000000018a1', '00000000-0000-0000-0000-0000000018a2') and not pp.discovery_enabled), 2,
  'backfill: mọi hồ sơ có hàng, discovery_enabled = false');
select is((select count(*)::int from public.profiles p where not exists (select 1 from public.photographer_public x where x.owner_id = p.id)),
  0, 'backfill: không hồ sơ nào thiếu hàng photographer_public');

-- ---------------------------------------------------------------- anon: không bảng, không hàm
set local role anon;
select throws_ok($$select 1 from public.portfolio_media$$, '42501', null, 'P28-01: anon không select portfolio_media');
select throws_ok($$select 1 from public.photographer_public$$, '42501', null, 'P28-01: anon không select photographer_public');
select throws_ok($$select 1 from public.moderation_items$$, '42501', null, 'P28-01: anon không select moderation_items');
select throws_ok($$insert into public.portfolio_media (owner_id, kind) values ('00000000-0000-0000-0000-0000000018a1', 'sample')$$,
  '42501', null, 'P28-01: anon không insert portfolio_media');
reset role;
select ok(not has_function_privilege('anon', 'public.owner_create_media_upload(text, smallint, text, integer, integer, integer, text, boolean, boolean)', 'execute')
      and not has_function_privilege('anon', 'public.owner_finalize_media_upload(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.owner_set_cover(uuid)', 'execute')
      and not has_function_privilege('anon', 'public.public_get_media(text, smallint, integer, integer)', 'execute')
      and not has_function_privilege('anon', 'public.admin_decide_media(uuid, text, text, text, uuid, text)', 'execute')
      and not has_function_privilege('anon', 'public.system_claim_media_jobs(integer)', 'execute'),
  'P28-01: anon không execute owner_*/public_*/admin_*/system_* của bước C');
select ok(not has_function_privilege('authenticated', 'public.public_get_media(text, smallint, integer, integer)', 'execute')
      and not has_function_privilege('authenticated', 'public.system_claim_media_jobs(integer)', 'execute')
      and not has_function_privilege('authenticated', 'public.system_complete_media_job(jsonb)', 'execute')
      and not has_function_privilege('authenticated', 'public.system_list_media_gc(integer)', 'execute')
      and not has_function_privilege('authenticated', 'public.system_complete_media_gc(jsonb)', 'execute')
      and not has_function_privilege('authenticated', 'public.admin_list_moderation_queue(text, text, boolean, integer, integer, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.admin_claim_moderation_item(bigint, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.admin_decide_media(uuid, text, text, text, uuid, text)', 'execute')
      and not has_function_privilege('authenticated', 'public.admin_decide_media_batch(jsonb, text, uuid, text)', 'execute')
      and not has_function_privilege('authenticated', 'public.admin_list_appeals(text, integer, integer, uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.admin_decide_appeal(bigint, text, text, text, uuid, boolean)', 'execute'),
  'P28-02: authenticated không execute public_*/system_*/admin_* của bước C');
select ok(has_function_privilege('service_role', 'public.admin_decide_media(uuid, text, text, text, uuid, text)', 'execute')
      and has_function_privilege('service_role', 'public.public_get_media(text, smallint, integer, integer)', 'execute')
      and has_function_privilege('service_role', 'public.system_claim_media_jobs(integer)', 'execute'),
  'service_role execute được admin/public/system của bước C');
select ok(not has_function_privilege('service_role', 'public.refresh_discovery_listing(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.discovery_blockers(uuid)', 'execute')
      and not has_function_privilege('authenticated', 'public.internal_approve_media(uuid, uuid, text, text, text)', 'execute')
      and not has_function_privilege('authenticated', 'public.internal_require_operator(uuid)', 'execute'),
  'hàm internal không role nào gọi được');

-- ---------------------------------------------------------------- authenticated: không đụng bảng kiểm duyệt / ghi trực tiếp
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000018a1","role":"authenticated"}', true);
select throws_ok($$select 1 from public.moderation_items$$, '42501', null, 'authenticated không select moderation_items');
select throws_ok($$select 1 from public.moderation_decisions$$, '42501', null, 'authenticated không select moderation_decisions');
select throws_ok($$select 1 from public.moderation_appeals$$, '42501', null, 'authenticated không select moderation_appeals');
select throws_ok($$select 1 from public.moderation_actions$$, '42501', null, 'authenticated không select moderation_actions');
select throws_ok($$select 1 from public.operators$$, '42501', null, 'authenticated không select operators');
select throws_ok($$update public.photographer_public set is_listed = true where owner_id = '00000000-0000-0000-0000-0000000018a1'$$,
  '42501', null, 'P28-08/P28-28: thợ không tự ghi is_listed');
select throws_ok($$update public.photographer_public set verified_at = now() where owner_id = '00000000-0000-0000-0000-0000000018a1'$$,
  '42501', null, 'P28-28: thợ không tự ghi verified_at');
select throws_ok($$update public.photographer_public set rating_sum = 5 where owner_id = '00000000-0000-0000-0000-0000000018a1'$$,
  '42501', null, 'P28-28: thợ không tự ghi rating_*');
select throws_ok($$update public.portfolio_media set status = 'approved'$$, '42501', null, 'P28-08: thợ không update portfolio_media');
select throws_ok($$insert into public.portfolio_media (owner_id, kind) values ('00000000-0000-0000-0000-0000000018a1', 'sample')$$,
  '42501', null, 'P28-08: thợ không insert portfolio_media trực tiếp');
select throws_ok($$insert into public.photographer_regions (owner_id, region_id) values ('00000000-0000-0000-0000-0000000018a1', 1)$$,
  '42501', null, 'thợ không ghi photographer_regions trực tiếp');
-- P28-07: chỉ đọc hàng của mình
select is((select count(*)::int from public.photographer_public), 1, 'P28-07: thợ chỉ thấy photographer_public của mình');
reset role;

-- ---------------------------------------------------------------- search_text (không dấu, chữ thường; đ → d)
update public.photographer_public set tagline = 'Chụp Cưới Đà Nẵng' where owner_id = '00000000-0000-0000-0000-0000000018a1';
select is((select search_text from public.photographer_public where owner_id = '00000000-0000-0000-0000-0000000018a1'),
  'nguyen duc anh chup cuoi da nang', 'search_text: tên + tagline không dấu, chữ thường');
insert into public.photographer_categories (owner_id, category_id)
  select '00000000-0000-0000-0000-0000000018a1', id from public.shoot_categories where active order by id limit 1;
select ok((select search_text like '%' || (select extensions.unaccent('extensions.unaccent'::regdictionary, lower(name)) from public.shoot_categories where active order by id limit 1) || '%'
             from public.photographer_public where owner_id = '00000000-0000-0000-0000-0000000018a1'),
  'search_text tự cập nhật khi đổi thể loại');
update public.profiles set display_name = 'Lê Văn Hưng' where id = '00000000-0000-0000-0000-0000000018a1';
select ok((select search_text like 'le van hung%' from public.photographer_public where owner_id = '00000000-0000-0000-0000-0000000018a1'),
  'search_text tự cập nhật khi đổi tên hiển thị');

-- ---------------------------------------------------------------- điều kiện hiện Khám phá (§2.6.1)
select lives_ok($$select public.refresh_discovery_listing('00000000-0000-0000-0000-0000000018a2')$$, 'refresh_discovery_listing chạy');
select is((select blocked_reasons from public.photographer_public where owner_id = '00000000-0000-0000-0000-0000000018a2'),
  array['COVER_APPROVED', 'SAMPLES_MIN', 'PACKAGE_ACTIVE', 'REGION_SET', 'CATEGORY_SET', 'BANK_SET', 'VERIFIED'],
  'thợ mới: blocked_reasons liệt kê đúng các mã còn thiếu');
select is((select is_listed from public.photographer_public where owner_id = '00000000-0000-0000-0000-0000000018a2'), false,
  'thiếu điều kiện ⇒ is_listed = false');
update public.profiles set status = 'suspended' where id = '00000000-0000-0000-0000-0000000018a2';
select ok('PROFILE_ACTIVE' = any (public.discovery_blockers('00000000-0000-0000-0000-0000000018a2')), 'hồ sơ suspended ⇒ PROFILE_ACTIVE thiếu');
update public.profiles set status = 'active' where id = '00000000-0000-0000-0000-0000000018a2';
insert into public.moderation_actions (level, kind, subject_type, subject_id, owner_id, reason_code, created_by)
values (2, 'discovery_hidden', 'profile', '00000000-0000-0000-0000-0000000018a2', '00000000-0000-0000-0000-0000000018a2', 'X', '00000000-0000-0000-0000-0000000018a2');
select ok('NOT_RESTRICTED' = any (public.discovery_blockers('00000000-0000-0000-0000-0000000018a2')), 'discovery_hidden đang hiệu lực ⇒ NOT_RESTRICTED thiếu');
select throws_ok($$update public.moderation_actions set reason_code = 'Y'$$, '42501', 'APPEND_ONLY', 'moderation_actions: chỉ active/revoked_* đổi được');
select lives_ok($$update public.moderation_actions set active = false, revoked_at = now(), revoked_by = created_by$$, 'moderation_actions: thu hồi được');
select throws_ok($$delete from public.moderation_actions$$, '42501', 'APPEND_ONLY', 'moderation_actions: không xoá');

-- ---------------------------------------------------------------- bucket
select is((select public from storage.buckets where id = 'portfolio-public'), true, 'portfolio-public là bucket công khai');
select is((select public from storage.buckets where id = 'portfolio-incoming'), false, 'portfolio-incoming là bucket riêng tư');
select is((select allowed_mime_types from storage.buckets where id = 'portfolio-public'), array['image/webp'], 'portfolio-public chỉ nhận WebP');
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects'
             and (policyname like 'pi\_%' or policyname like 'pp\_%') and cmd in ('UPDATE', 'DELETE')), 0,
  'P28-24: không policy update/delete cho authenticated trên bucket portfolio');

select * from finish();
rollback;
