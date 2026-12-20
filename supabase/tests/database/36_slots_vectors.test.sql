-- P28-33: vector chéo slots (docs/28 §4.4). Cùng bộ vector với vitest packages/shared/src/slots-vectors.test.ts
-- (computeSlots). Khối giữa hai dấu VECTORS được vitest so sánh với slots-vectors.json — sửa JSON thì sinh lại khối này.
-- BR-02, BR-03, BR-04, BR-07, BR-81.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

create function pg_temp.u(n integer) returns uuid language sql immutable as $$
  select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid
$$;

-- Thợ đủ điều kiện hiện (như 33_discovery_listing), min_duration_min = 60 (gói duy nhất 60 phút).
insert into auth.users (id, email, aud, role, created_at) values (pg_temp.u(360001), 'o360001@t36.local', 'authenticated', 'authenticated', now() - interval '90 days');
insert into public.profiles (id, slug, display_name, bio, terms_version, accepted_terms_at, bank_bin, bank_account_no, bank_account_name)
values (pg_temp.u(360001), 'photographer-t36', 'Thợ vector', 'Giới thiệu', '2026-12', now(), '970436', '01234560001', 'NGUYEN VAN A');
insert into public.photographer_regions (owner_id, region_id, is_primary) values (pg_temp.u(360001), 1::smallint, true);
insert into public.photographer_categories (owner_id, category_id) values (pg_temp.u(360001), 1::smallint);
insert into public.packages (owner_id, name, price_vnd, duration_min, deposit_percent, category_id, photo_count, location_count, delivery_days)
  values (pg_temp.u(360001), 'Gói chính', 1000000, 60, 30, 1::smallint, 20, 1, 7);
insert into public.portfolio_media (owner_id, kind, category_id, status, width, height, blurhash)
  select pg_temp.u(360001), 'sample', 1::smallint, 'approved', 1600, 1200, 'LEHV6nWB2yk8pyo0adR*.7kCMdnj' from generate_series(1, 8);
update public.photographer_public
   set cover_media_id = (select id from public.portfolio_media where owner_id = pg_temp.u(360001) order by id limit 1),
       verified_at = now(), discovery_enabled = true, tagline = 'Chụp đẹp'
 where owner_id = pg_temp.u(360001);
insert into public.availability_rules (owner_id, weekday, start_time, end_time) values (pg_temp.u(360001), 1, '08:00', '18:00');
select public.refresh_discovery_listing(pg_temp.u(360001));
insert into public.clients (id, owner_id, name, phone) values (pg_temp.u(360201), pg_temp.u(360001), 'KH', '+84903600001');

create temp table vec_doc (j jsonb);
-- VECTORS-BEGIN
insert into vec_doc values ($vec${
 "version": 1,
 "timeZone": "Asia/Ho_Chi_Minh",
 "durationMin": 60,
 "note": "Vector chéo P28-33: cùng bộ dùng ở pgTAP supabase/tests/database/36_slots_vectors.test.sql (system_refresh_availability -> availability_days) và vitest slots-vectors.test.ts (computeSlots). dayOffset = số ngày tính từ hôm nay theo múi giờ thợ; rule.dayOffset = thứ trong tuần của (hôm nay + dayOffset), lặp hằng tuần. maxBlockMin chỉ kiểm ở pgTAP.",
 "vectors": [
  {
   "name": "free-week",
   "bufferMin": 0,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [],
   "bookings": [],
   "expected": {
    "1": {
     "first": "08:00",
     "maxBlockMin": 600
    },
    "2": {
     "first": "08:00",
     "maxBlockMin": 600
    },
    "3": {
     "first": "08:00",
     "maxBlockMin": 600
    }
   }
  },
  {
   "name": "single-weekday",
   "bufferMin": 0,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 2,
     "start": "09:00",
     "end": "12:00"
    }
   ],
   "timeOff": [],
   "bookings": [],
   "expected": {
    "1": null,
    "2": {
     "first": "09:00",
     "maxBlockMin": 180
    },
    "3": null,
    "9": {
     "first": "09:00",
     "maxBlockMin": 180
    }
   }
  },
  {
   "name": "busy-mid-with-buffer",
   "bufferMin": 30,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [],
   "bookings": [
    {
     "dayOffset": 1,
     "start": "10:00",
     "end": "11:00",
     "state": "live"
    }
   ],
   "expected": {
    "1": {
     "first": "08:00",
     "maxBlockMin": 390
    },
    "2": {
     "first": "08:00",
     "maxBlockMin": 600
    }
   }
  },
  {
   "name": "busy-morning-buffer",
   "bufferMin": 30,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [],
   "bookings": [
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "10:00",
     "state": "live"
    }
   ],
   "expected": {
    "1": {
     "first": "10:30",
     "maxBlockMin": 450
    }
   }
  },
  {
   "name": "busy-fills-day",
   "bufferMin": 0,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [],
   "bookings": [
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00",
     "state": "live"
    }
   ],
   "expected": {
    "1": null,
    "2": {
     "first": "08:00",
     "maxBlockMin": 600
    }
   }
  },
  {
   "name": "gap-too-short",
   "bufferMin": 0,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [],
   "bookings": [
    {
     "dayOffset": 1,
     "start": "08:30",
     "end": "18:00",
     "state": "live"
    }
   ],
   "expected": {
    "1": null
   }
  },
  {
   "name": "time-off-morning",
   "bufferMin": 0,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [
    {
     "fromOffset": 2,
     "from": "00:00",
     "toOffset": 2,
     "to": "13:00"
    }
   ],
   "bookings": [],
   "expected": {
    "2": {
     "first": "13:00",
     "maxBlockMin": 300
    },
    "3": {
     "first": "08:00",
     "maxBlockMin": 600
    }
   }
  },
  {
   "name": "time-off-whole-day",
   "bufferMin": 0,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [
    {
     "fromOffset": 3,
     "from": "00:00",
     "toOffset": 4,
     "to": "00:00"
    }
   ],
   "bookings": [],
   "expected": {
    "3": null,
    "4": {
     "first": "08:00",
     "maxBlockMin": 600
    }
   }
  },
  {
   "name": "expired-hold-is-free",
   "bufferMin": 0,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [],
   "bookings": [
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "09:00",
     "state": "expiredHold"
    }
   ],
   "expected": {
    "1": {
     "first": "08:00",
     "maxBlockMin": 600
    }
   }
  },
  {
   "name": "expired-approval-is-free",
   "bufferMin": 0,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [],
   "bookings": [
    {
     "dayOffset": 1,
     "start": "10:00",
     "end": "12:00",
     "state": "expiredApproval"
    }
   ],
   "expected": {
    "1": {
     "first": "08:00",
     "maxBlockMin": 600
    }
   }
  },
  {
   "name": "live-approval-is-busy",
   "bufferMin": 0,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [],
   "bookings": [
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "10:00",
     "state": "livePending"
    }
   ],
   "expected": {
    "1": {
     "first": "10:00",
     "maxBlockMin": 480
    }
   }
  },
  {
   "name": "min-notice-72h",
   "bufferMin": 0,
   "minNoticeHours": 72,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "18:00"
    }
   ],
   "timeOff": [],
   "bookings": [],
   "expected": {
    "1": null,
    "2": null,
    "4": {
     "first": "08:00",
     "maxBlockMin": 600
    }
   }
  },
  {
   "name": "two-windows",
   "bufferMin": 0,
   "minNoticeHours": 0,
   "rules": [
    {
     "dayOffset": 0,
     "start": "08:00",
     "end": "12:00"
    },
    {
     "dayOffset": 1,
     "start": "08:00",
     "end": "12:00"
    },
    {
     "dayOffset": 2,
     "start": "08:00",
     "end": "12:00"
    },
    {
     "dayOffset": 3,
     "start": "08:00",
     "end": "12:00"
    },
    {
     "dayOffset": 4,
     "start": "08:00",
     "end": "12:00"
    },
    {
     "dayOffset": 5,
     "start": "08:00",
     "end": "12:00"
    },
    {
     "dayOffset": 6,
     "start": "08:00",
     "end": "12:00"
    },
    {
     "dayOffset": 0,
     "start": "14:00",
     "end": "18:00"
    },
    {
     "dayOffset": 1,
     "start": "14:00",
     "end": "18:00"
    },
    {
     "dayOffset": 2,
     "start": "14:00",
     "end": "18:00"
    },
    {
     "dayOffset": 3,
     "start": "14:00",
     "end": "18:00"
    },
    {
     "dayOffset": 4,
     "start": "14:00",
     "end": "18:00"
    },
    {
     "dayOffset": 5,
     "start": "14:00",
     "end": "18:00"
    },
    {
     "dayOffset": 6,
     "start": "14:00",
     "end": "18:00"
    }
   ],
   "timeOff": [],
   "bookings": [
    {
     "dayOffset": 1,
     "start": "09:00",
     "end": "10:00",
     "state": "live"
    }
   ],
   "expected": {
    "1": {
     "first": "08:00",
     "maxBlockMin": 240
    },
    "2": {
     "first": "08:00",
     "maxBlockMin": 240
    }
   }
  }
 ]
}$vec$::jsonb);
-- VECTORS-END

create function pg_temp.at_local(p_day integer, p_time text) returns timestamptz language sql stable as $$
  select (((now() at time zone 'Asia/Ho_Chi_Minh')::date + p_day)::timestamp + p_time::time) at time zone 'Asia/Ho_Chi_Minh'
$$;

-- Dựng dữ liệu của một vector, refresh, trả {offset: null | {first, maxBlockMin}} cho các offset trong expected.
create function pg_temp.run_vec(v jsonb) returns jsonb language plpgsql as $$
declare
  r jsonb;
  b jsonb;
  t jsonb;
  k text;
  o uuid := pg_temp.u(360001);
  res jsonb := '{}';
  d record;
begin
  delete from public.bookings where owner_id = o;
  delete from public.time_off where owner_id = o;
  delete from public.availability_rules where owner_id = o;
  update public.profiles set buffer_min = (v ->> 'bufferMin')::smallint, min_notice_hours = (v ->> 'minNoticeHours')::smallint where id = o;
  for r in select * from jsonb_array_elements(v -> 'rules') loop
    insert into public.availability_rules (owner_id, weekday, start_time, end_time)
    values (o, extract(dow from (now() at time zone 'Asia/Ho_Chi_Minh')::date + (r ->> 'dayOffset')::int)::int,
            (r ->> 'start')::time, (r ->> 'end')::time);
  end loop;
  for t in select * from jsonb_array_elements(v -> 'timeOff') loop
    insert into public.time_off (owner_id, starts_at, ends_at)
    values (o, pg_temp.at_local((t ->> 'fromOffset')::int, t ->> 'from'), pg_temp.at_local((t ->> 'toOffset')::int, t ->> 'to'));
  end loop;
  for b in select * from jsonb_array_elements(v -> 'bookings') loop
    insert into public.bookings (owner_id, client_id, client_name, client_phone, package_name, total_vnd, deposit_vnd, starts_at, ends_at,
                                 status, source, hold_expires_at, approval_expires_at, privacy_ack_at, privacy_version)
    values (o, pg_temp.u(360201), 'KH', '+84903600001', 'Gói', 1000000, 300000,
            pg_temp.at_local((b ->> 'dayOffset')::int, b ->> 'start'), pg_temp.at_local((b ->> 'dayOffset')::int, b ->> 'end'),
            case b ->> 'state' when 'live' then 'confirmed' when 'expiredHold' then 'awaiting_deposit' else 'pending_confirmation' end,
            case b ->> 'state' when 'live' then 'manual' else 'public' end,
            case b ->> 'state' when 'expiredHold' then now() - interval '1 minute' end,
            case b ->> 'state' when 'expiredApproval' then now() - interval '1 minute' when 'livePending' then now() + interval '40 hours' end,
            now(), 'v1');
  end loop;
  perform public.system_refresh_availability(o);
  for k in select jsonb_object_keys(v -> 'expected') loop
    select to_char(a.first_free_at at time zone 'Asia/Ho_Chi_Minh', 'HH24:MI') as f, a.max_free_block_min as m into d
      from public.availability_days a
     where a.owner_id = o and a.day = (now() at time zone 'Asia/Ho_Chi_Minh')::date + k::int;
    res := res || jsonb_build_object(k, case when d.f is null then 'null'::jsonb
                                              else jsonb_build_object('first', d.f, 'maxBlockMin', d.m) end);
  end loop;
  return res;
end $$;

select is(pg_temp.run_vec(v.value), v.value -> 'expected', 'P28-33 vector: ' || (v.value ->> 'name'))
  from vec_doc, jsonb_array_elements(vec_doc.j -> 'vectors') with ordinality v(value, ord) order by v.ord;

select * from finish();
rollback;
