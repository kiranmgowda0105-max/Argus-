-- =====================================================================
-- ARGUS: alerts are retried until they are delivered
-- Run ONCE after 004_report_fixes.sql: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run. Only adds a table: nothing existing is deleted or changed.
--
-- Every important message (missed arrival, unanswered "Are you OK?", SOS, and "all OK" after them) is
-- saved here per contact BEFORE it is sent, and removed once Telegram accepts it. Anything left over is
-- sent again by the cron job (api/_lib/alerts.js) for up to 1 hour, then deleted.
-- Only the server (service role) can use this table: it holds locations.
-- =====================================================================

create table if not exists public.alert_queue (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  contact_id   uuid not null references public.contacts (id) on delete cascade,
  trip_id      uuid references public.trips (id) on delete cascade, -- null: SOS without a ride
  kind         text not null check (kind in ('eta', 'check', 'sos', 'update')),
  html         text not null,
  lat          double precision,
  lng          double precision,
  attempts     integer not null default 0,
  created_at   timestamptz not null default now(),
  next_try_at  timestamptz not null default now() + interval '90 seconds' -- after the first, direct attempt
);
create index if not exists alert_queue_next_idx on public.alert_queue (next_try_at);

revoke all on public.alert_queue from anon, authenticated;
grant all on public.alert_queue to service_role;
alter table public.alert_queue enable row level security; -- no policies: browsers can't read or write it

notify pgrst, 'reload schema';
