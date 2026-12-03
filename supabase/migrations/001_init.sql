-- =====================================================================
-- ARGUS — initial database schema (handbook section 6)
-- Run ONCE on a fresh Supabase project: Dashboard → SQL Editor → New query → paste → Run.
--
-- Security model
--   * Row Level Security (RLS) is ON for every table.
--   * The browser uses the anon/publishable key → acts as role "authenticated" after login.
--   * api/ functions and scripts use the service role key → bypass RLS (server only).
--   * Column-level GRANTs stop users from setting fields they shouldn't (role, status, counts…).
--   * Triggers fill in trusted values (owner, severity, status) for rows inserted by users.
-- =====================================================================

-- ---------------------------------------------------------------------
-- profiles: one row per user, created automatically on sign-up
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null default '' check (char_length(name) <= 80),
  email       text,
  role        text not null default 'user' check (role in ('user', 'admin')),
  language    text not null default 'en' check (language in ('en', 'kn')),
  created_at  timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, new.email, left(coalesce(new.raw_user_meta_data ->> 'name', ''), 80));
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- True when the logged-in user is an admin. SECURITY DEFINER so policies can call it without recursion.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ---------------------------------------------------------------------
-- contacts: trusted contacts who get Telegram alerts (Phase 5)
-- ---------------------------------------------------------------------
create table public.contacts (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 80),
  phone             text check (phone is null or char_length(phone) <= 20),
  telegram_chat_id  bigint,
  link_code         text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 16),
  linked_at         timestamptz,
  created_at        timestamptz not null default now()
);
create index contacts_user_idx on public.contacts (user_id);

-- ---------------------------------------------------------------------
-- reports: crowdsourced unsafe-spot reports
-- ---------------------------------------------------------------------
create table public.reports (
  id             uuid primary key default gen_random_uuid(),
  lat            double precision not null check (lat between -90 and 90),
  lng            double precision not null check (lng between -180 and 180),
  category       text not null check (category in ('harassment', 'isolated', 'lighting', 'cctv')),
  severity       double precision not null default 0,
  comment        text check (comment is null or char_length(comment) <= 500),
  photo_url      text,
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  status         text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  confirm_count  integer not null default 0,
  is_sample      boolean not null default false
);
create index reports_status_lat_lng_idx on public.reports (status, lat, lng);
create index reports_created_by_idx on public.reports (created_by);

-- Severity always comes from the category (same values as SEVERITY in src/lib/config.js).
-- Rows inserted by app users are forced to: owner = them, pending, 0 confirmations, not sample.
-- Rows inserted by the service role / SQL editor (auth.uid() is null), e.g. the seed script, keep their values.
create or replace function public.reports_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.severity := case new.category
    when 'harassment' then 5 when 'isolated' then 3 when 'lighting' then 3 when 'cctv' then 2 end;
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.status := 'pending';
    new.confirm_count := 0;
    new.is_sample := false;
    new.created_at := now();
  end if;
  return new;
end $$;

create trigger reports_before_insert
  before insert on public.reports
  for each row execute function public.reports_before_insert();

-- ---------------------------------------------------------------------
-- report_confirmations: "I saw this too" — one per user per report
-- ---------------------------------------------------------------------
create table public.report_confirmations (
  report_id   uuid not null references public.reports (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (report_id, user_id)
);

create or replace function public.update_confirm_count()
returns trigger language plpgsql security definer set search_path = '' as $$
declare rid uuid := coalesce(new.report_id, old.report_id);
begin
  update public.reports
     set confirm_count = (select count(*) from public.report_confirmations where report_id = rid)
   where id = rid;
  return null;
end $$;

create trigger report_confirmations_count
  after insert or delete on public.report_confirmations
  for each row execute function public.update_confirm_count();

-- ---------------------------------------------------------------------
-- places + place_ratings: safe places map (Phase 6)
-- ---------------------------------------------------------------------
create table public.places (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 120),
  type          text not null check (type in ('pg', 'hostel', 'cafe', 'busstop', 'atm', 'other')),
  lat           double precision not null check (lat between -90 and 90),
  lng           double precision not null check (lng between -180 and 180),
  avg_safety    double precision,
  rating_count  integer not null default 0,
  created_by    uuid references auth.users (id) on delete set null,
  status        text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  is_sample     boolean not null default false,
  created_at    timestamptz not null default now()
);
create index places_status_idx on public.places (status, lat, lng);

create or replace function public.places_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.status := 'pending';
    new.avg_safety := null;
    new.rating_count := 0;
    new.is_sample := false;
    new.created_at := now();
  end if;
  return new;
end $$;

create trigger places_before_insert
  before insert on public.places
  for each row execute function public.places_before_insert();

create table public.place_ratings (
  id          uuid primary key default gen_random_uuid(),
  place_id    uuid not null references public.places (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  score       integer not null check (score between 1 and 5),
  tags        text[] not null default '{}',
  comment     text check (comment is null or char_length(comment) <= 500),
  created_at  timestamptz not null default now(),
  unique (place_id, user_id)
);

create or replace function public.update_place_avg()
returns trigger language plpgsql security definer set search_path = '' as $$
declare pid uuid := coalesce(new.place_id, old.place_id);
begin
  update public.places p
     set avg_safety = s.avg, rating_count = s.n
    from (select avg(score)::double precision as avg, count(*)::int as n
            from public.place_ratings where place_id = pid) s
   where p.id = pid;
  return null;
end $$;

create trigger place_ratings_avg
  after insert or update or delete on public.place_ratings
  for each row execute function public.update_place_avg();

-- ---------------------------------------------------------------------
-- osm_cache: OpenStreetMap (Overpass) results per map tile, refreshed weekly
--   area_key = tile "latIndex:lngIndex" (0.05° tiles, see src/lib/tiles.js)
--   type     = police | hospital | clinic | ngo | activity | road
-- Written only by api/osm.js / scripts (service role).
-- ---------------------------------------------------------------------
create table public.osm_cache (
  area_key    text not null,
  type        text not null check (type in ('police', 'hospital', 'clinic', 'ngo', 'activity', 'road')),
  items       jsonb not null default '[]'::jsonb,
  fetched_at  timestamptz not null default now(),
  primary key (area_key, type)
);

-- ---------------------------------------------------------------------
-- trips: active journeys with check-in (Phase 5). Deleted after 7 days.
-- ---------------------------------------------------------------------
create table public.trips (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_name     text,
  dest_name       text,
  route_geometry  jsonb,
  started_at      timestamptz not null default now(),
  eta             timestamptz not null,
  status          text not null default 'active' check (status in ('active', 'reached', 'alerted', 'cancelled')),
  last_lat        double precision,
  last_lng        double precision,
  last_ts         timestamptz,
  share_token     text not null unique
                  default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  alert_sent      boolean not null default false
);
create index trips_user_idx on public.trips (user_id);
create index trips_active_eta_idx on public.trips (status, eta) where status = 'active';

-- ---------------------------------------------------------------------
-- route_ratings: post-trip reviews of the route taken (form arrives in Phase 5)
-- Used by scoring: ratings on roads that overlap a candidate route add a bonus/penalty.
-- geometry: [[lng, lat], ...] of the rated route, with ~300 m trimmed off each end by the app
-- so a user's exact start (home) and end points are never stored.
-- Other users never read this table directly: they get anonymous rows via route_ratings_in_bbox().
-- ---------------------------------------------------------------------
create table public.route_ratings (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid default auth.uid() references auth.users (id) on delete cascade,
  trip_id     uuid references public.trips (id) on delete set null,
  rating      integer not null check (rating between 1 and 5),
  tags        text[] not null default '{}'
              check (tags <@ array['well_lit', 'poorly_lit', 'crowded', 'deserted',
                                   'police_visible', 'felt_safe', 'felt_unsafe']::text[]),
  comment     text check (comment is null or char_length(comment) <= 500),
  geometry    jsonb not null check (jsonb_typeof(geometry) = 'array'
                                    and jsonb_array_length(geometry) between 2 and 2000),
  min_lat     double precision,
  min_lng     double precision,
  max_lat     double precision,
  max_lng     double precision,
  is_sample   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index route_ratings_bbox_idx on public.route_ratings (min_lat, max_lat, min_lng, max_lng);
create index route_ratings_user_idx on public.route_ratings (user_id);
create unique index route_ratings_one_per_trip on public.route_ratings (trip_id) where trip_id is not null;

create or replace function public.route_ratings_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Bounding box is always computed here, never trusted from the client.
  select min((p ->> 1)::double precision), min((p ->> 0)::double precision),
         max((p ->> 1)::double precision), max((p ->> 0)::double precision)
    into new.min_lat, new.min_lng, new.max_lat, new.max_lng
    from jsonb_array_elements(new.geometry) as p;
  if auth.uid() is not null then
    new.user_id := auth.uid();
    new.is_sample := false;
    new.created_at := now();
  end if;
  return new;
end $$;

create trigger route_ratings_before_insert
  before insert on public.route_ratings
  for each row execute function public.route_ratings_before_insert();

-- Anonymous ratings overlapping a bounding box (no user_id, no trip_id, no comment).
create or replace function public.route_ratings_in_bbox(
  p_min_lat double precision, p_min_lng double precision,
  p_max_lat double precision, p_max_lng double precision)
returns table (id uuid, rating integer, tags text[], geometry jsonb, created_at timestamptz, is_sample boolean)
language sql stable security definer set search_path = '' as $$
  select r.id, r.rating, r.tags, r.geometry, r.created_at, r.is_sample
    from public.route_ratings r
   where r.max_lat >= p_min_lat and r.min_lat <= p_max_lat
     and r.max_lng >= p_min_lng and r.min_lng <= p_max_lng
   order by r.created_at desc
   limit 500;
$$;

-- ---------------------------------------------------------------------
-- score_logs: optional, for validation (Phase 9)
-- ---------------------------------------------------------------------
create table public.score_logs (
  id          uuid primary key default gen_random_uuid(),
  route_id    text,
  factors     jsonb,
  score       double precision,
  created_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- delete_sample_data(): removes every seeded row (reports, route ratings, places).
-- Run from the SQL editor:  select public.delete_sample_data();
-- or with:                  npm run seed:clear
-- ---------------------------------------------------------------------
create or replace function public.delete_sample_data()
returns json language plpgsql security definer set search_path = '' as $$
declare n_reports int; n_ratings int; n_places int;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Only admins can delete sample data';
  end if;
  delete from public.reports where is_sample;        get diagnostics n_reports = row_count;
  delete from public.route_ratings where is_sample;  get diagnostics n_ratings = row_count;
  delete from public.places where is_sample;         get diagnostics n_places = row_count;
  return json_build_object('reports', n_reports, 'route_ratings', n_ratings, 'places', n_places);
end $$;

-- =====================================================================
-- Privileges: start from nothing, then grant exactly what the app needs.
-- (RLS policies below decide WHICH rows; these grants decide WHICH columns.)
-- =====================================================================
grant usage on schema public to anon, authenticated, service_role;
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;

grant select                                   on public.profiles to authenticated;
grant update (name, language)                  on public.profiles to authenticated;

grant select, delete                           on public.contacts to authenticated;
grant insert (name, phone), update (name, phone) on public.contacts to authenticated;

grant select, delete                           on public.reports to authenticated;
grant insert (lat, lng, category, comment, photo_url) on public.reports to authenticated;
grant update (status)                          on public.reports to authenticated;

grant select, delete                           on public.report_confirmations to authenticated;
grant insert (report_id)                       on public.report_confirmations to authenticated;

grant select, delete                           on public.places to authenticated;
grant insert (name, type, lat, lng)            on public.places to authenticated;
grant update (status)                          on public.places to authenticated;

grant select, delete                           on public.place_ratings to authenticated;
grant insert (place_id, score, tags, comment)  on public.place_ratings to authenticated;
grant update (score, tags, comment)            on public.place_ratings to authenticated;

grant select                                   on public.osm_cache to authenticated;

grant select, delete                           on public.trips to authenticated;
grant insert (source_name, dest_name, route_geometry, eta) on public.trips to authenticated;
grant update (status, last_lat, last_lng, last_ts) on public.trips to authenticated;

grant select, delete                           on public.route_ratings to authenticated;
grant insert (trip_id, rating, tags, comment, geometry) on public.route_ratings to authenticated;

grant select                                   on public.score_logs to authenticated;

revoke execute on function public.route_ratings_in_bbox(double precision, double precision, double precision, double precision) from public, anon;
grant  execute on function public.route_ratings_in_bbox(double precision, double precision, double precision, double precision) to authenticated, service_role;
revoke execute on function public.delete_sample_data() from public, anon;
grant  execute on function public.delete_sample_data() to authenticated, service_role;

-- =====================================================================
-- Row Level Security policies
-- =====================================================================
alter table public.profiles             enable row level security;
alter table public.contacts             enable row level security;
alter table public.reports              enable row level security;
alter table public.report_confirmations enable row level security;
alter table public.places               enable row level security;
alter table public.place_ratings        enable row level security;
alter table public.osm_cache            enable row level security;
alter table public.trips                enable row level security;
alter table public.route_ratings        enable row level security;
alter table public.score_logs           enable row level security;

-- profiles: see and edit only yourself; admins see everyone. (role can't be changed: no column grant)
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- contacts: only your own
create policy "contacts: read own" on public.contacts
  for select to authenticated using (user_id = auth.uid());
create policy "contacts: insert own" on public.contacts
  for insert to authenticated with check (user_id = auth.uid());
create policy "contacts: update own" on public.contacts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "contacts: delete own" on public.contacts
  for delete to authenticated using (user_id = auth.uid());

-- reports: everyone logged in sees approved ones + their own; admins see all and moderate
create policy "reports: read approved, own, or admin" on public.reports
  for select to authenticated using (status = 'approved' or created_by = auth.uid() or public.is_admin());
create policy "reports: logged-in users insert" on public.reports
  for insert to authenticated with check (auth.uid() is not null);
create policy "reports: admins update" on public.reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "reports: admins delete" on public.reports
  for delete to authenticated using (public.is_admin());

-- report_confirmations: confirm approved reports that aren't yours, once
create policy "confirmations: read own" on public.report_confirmations
  for select to authenticated using (user_id = auth.uid());
create policy "confirmations: insert own, not own report" on public.report_confirmations
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (select 1 from public.reports r
                 where r.id = report_id and r.status = 'approved'
                   and r.created_by is distinct from auth.uid()));
create policy "confirmations: delete own" on public.report_confirmations
  for delete to authenticated using (user_id = auth.uid());

-- places: like reports
create policy "places: read approved, own, or admin" on public.places
  for select to authenticated using (status = 'approved' or created_by = auth.uid() or public.is_admin());
create policy "places: logged-in users insert" on public.places
  for insert to authenticated with check (auth.uid() is not null);
create policy "places: admins update" on public.places
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "places: admins delete" on public.places
  for delete to authenticated using (public.is_admin());

-- place_ratings: read all, write your own
create policy "place ratings: read" on public.place_ratings
  for select to authenticated using (true);
create policy "place ratings: insert own" on public.place_ratings
  for insert to authenticated with check (user_id = auth.uid());
create policy "place ratings: update own" on public.place_ratings
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "place ratings: delete own" on public.place_ratings
  for delete to authenticated using (user_id = auth.uid());

-- osm_cache: read-only for logged-in users (written by the service role)
create policy "osm cache: read" on public.osm_cache
  for select to authenticated using (true);

-- trips: only your own (the public tracking page goes through /api/trip/track, never this table)
create policy "trips: read own" on public.trips
  for select to authenticated using (user_id = auth.uid());
create policy "trips: insert own" on public.trips
  for insert to authenticated with check (user_id = auth.uid());
create policy "trips: update own" on public.trips
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "trips: delete own" on public.trips
  for delete to authenticated using (user_id = auth.uid());

-- route_ratings: your own rows (others only via route_ratings_in_bbox); trip must be yours
create policy "route ratings: read own or admin" on public.route_ratings
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "route ratings: insert own" on public.route_ratings
  for insert to authenticated with check (
    user_id = auth.uid()
    and (trip_id is null or exists (select 1 from public.trips t where t.id = trip_id and t.user_id = auth.uid())));
create policy "route ratings: delete own" on public.route_ratings
  for delete to authenticated using (user_id = auth.uid());

-- score_logs: admins only
create policy "score logs: admins read" on public.score_logs
  for select to authenticated using (public.is_admin());

-- =====================================================================
-- Storage: report photos (compressed to ≤ 1 MB in the browser)
-- Public bucket: a photo URL is only shown in the app once its report is approved.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-photos', 'report-photos', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "report photos: upload to own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'report-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "report photos: admins delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'report-photos' and public.is_admin());
