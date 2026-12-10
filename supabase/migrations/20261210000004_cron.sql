-- Lịch chạy job hệ thống (docs/03-data-model.md "Job định kỳ"). Giờ cron tính theo UTC.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule('shotbook-expire-holds', '* * * * *', $$select public.system_expire_holds()$$);
select cron.schedule('shotbook-hold-expiring', '*/5 * * * *', $$select public.system_enqueue_hold_expiring()$$);
-- 11:00 UTC = 18:00 giờ Việt Nam
select cron.schedule('shotbook-tomorrow-reminder', '0 11 * * *', $$select public.system_enqueue_tomorrow_reminders()$$);
select cron.schedule('shotbook-pending-reminder', '0 * * * *', $$select public.system_enqueue_pending_reminders()$$);
select cron.schedule('shotbook-purge', '15 * * * *', $$select public.system_purge()$$);
select cron.schedule('shotbook-anonymize', '30 19 * * *', $$select public.system_anonymize()$$);
select cron.schedule('shotbook-hard-delete', '45 19 * * *', $$select public.system_hard_delete()$$);
select cron.schedule('shotbook-downgrade-plans', '0 20 * * *', $$select public.system_downgrade_plans()$$);
