-- =====================================================================
-- ARGUS — Phase 5: Ride Mode (trips, trusted contacts, Telegram, SOS)
-- Run ONCE after 001_init.sql: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run (uses "if not exists" / "or replace" / "on conflict").
--
-- Security model for trips (changed from 001):
--   * The browser may only READ (and delete) its own trips.
--   * Every trip write goes through api/trip/* with the service role key, so a user can never
--     fake alert flags, check-in state or another user's trip from the browser.
-- =====================================================================

-- ---------------------------------------------------------------------
-- contacts: relation label (parent, guardian…)
-- ---------------------------------------------------------------------
alter table public.contacts
  add column if not exists relation text check (relation is null or char_length(relation) <= 30);

-- ---------------------------------------------------------------------
-- trips: ride details + monitoring state
-- ---------------------------------------------------------------------
alter table public.trips
  add column if not exists ride_type        text not null default 'other'
                                            check (ride_type in ('rapido', 'uber', 'ola', 'auto', 'taxi', 'walk', 'other')),
  add column if not exists vehicle_number   text check (vehicle_number is null or char_length(vehicle_number) <= 15),
  add column if not exists driver_name      text check (driver_name is null or char_length(driver_name) <= 60),
  add column if not exists plate_photo_path text,            -- path inside the private ride-photos bucket
  add column if not exists profile          text,            -- ORS profile the routes were planned with
  add column if not exists source_lat       double precision,
  add column if not exists source_lng       double precision,
  add column if not exists dest_lat         double precision,
  add column if not exists dest_lng         double precision,
  add column if not exists alt_geometries   jsonb not null default '[]'::jsonb,  -- the OTHER suggested routes
  add column if not exists safety_score     double precision,
  add column if not exists last_accuracy    double precision, -- metres, from the phone
  -- route deviation: consecutive pings > 300 m from ALL suggested routes
  add column if not exists off_route_count  integer not null default 0,
  -- long stop: where/when the phone stopped moving
  add column if not exists stop_lat         double precision,
  add column if not exists stop_lng         double precision,
  add column if not exists stop_since       timestamptz,
  -- "Are you OK?" check (deviation or long stop); alert contacts if not answered in 2 min
  add column if not exists check_reason     text check (check_reason is null or check_reason in ('deviation', 'stopped')),
  add column if not exists check_started_at timestamptz,
  add column if not exists check_alert_sent boolean not null default false,
  add column if not exists deviation_snooze_until timestamptz,
  add column if not exists sos_at           timestamptz,
  add column if not exists ended_at         timestamptz;

create index if not exists trips_check_idx on public.trips (check_started_at)
  where check_started_at is not null and check_alert_sent = false;
create index if not exists trips_started_idx on public.trips (started_at);

-- At most one ongoing ride per user.
create unique index if not exists trips_one_active_per_user on public.trips (user_id)
  where status in ('active', 'alerted');

-- ---------------------------------------------------------------------
-- Privileges: trips are written only by the api (service role)
-- ---------------------------------------------------------------------
revoke insert, update on public.trips from authenticated;
grant select, delete on public.trips to authenticated;
drop policy if exists "trips: insert own" on public.trips;
drop policy if exists "trips: update own" on public.trips;

revoke insert, update on public.contacts from authenticated;
grant insert (name, phone, relation), update (name, phone, relation) on public.contacts to authenticated;

-- ---------------------------------------------------------------------
-- Storage: number-plate photos. PRIVATE bucket: only the owner can upload/delete;
-- contacts see the photo through a short-lived signed URL made by the api.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ride-photos', 'ride-photos', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "ride photos: upload to own folder" on storage.objects;
create policy "ride photos: upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "ride photos: read own" on storage.objects;
create policy "ride photos: read own" on storage.objects
  for select to authenticated
  using (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "ride photos: delete own" on storage.objects;
create policy "ride photos: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'ride-photos' and (storage.foldername(name))[1] = auth.uid()::text);
