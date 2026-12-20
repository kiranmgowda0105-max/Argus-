-- =====================================================================
-- ARGUS — Phase 6: safe places rating rules
-- Run ONCE after 002_ride_mode.sql: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run (drops and re-creates only the objects below).
--
-- Closes gaps in the place_ratings rules from 001_init.sql:
--   * ratings only on APPROVED places, and not on a place you added yourself
--     (so pending / rejected / self-added places can't get a skewed average);
--   * rating tags limited to a known list (max 6);
--   * a user reads only their OWN ratings (others see just the average and count stored on places).
-- =====================================================================

-- Allowed tags (keep in sync with PLACE_TAGS in src/lib/places.js).
alter table public.place_ratings drop constraint if exists place_ratings_tags_check;
alter table public.place_ratings add constraint place_ratings_tags_check check (
  cardinality(tags) <= 6
  and tags <@ array['well_lit', 'crowded', 'staff_helpful', 'cctv', 'women_staff', 'clean',
                    'poorly_lit', 'deserted', 'felt_unsafe', 'harassment_seen']::text[]
);

-- Is this place open for rating by the current user? security definer so the check works
-- even though the policy runs as the user (who can always see approved places anyway).
create or replace function public.can_rate_place(pid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.places p
     where p.id = pid
       and p.status = 'approved'
       and p.created_by is distinct from auth.uid()
  );
$$;
revoke all on function public.can_rate_place(uuid) from public, anon;
grant execute on function public.can_rate_place(uuid) to authenticated;

drop policy if exists "place ratings: read" on public.place_ratings;
drop policy if exists "place ratings: read own" on public.place_ratings;
create policy "place ratings: read own" on public.place_ratings
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "place ratings: insert own" on public.place_ratings;
create policy "place ratings: insert own" on public.place_ratings
  for insert to authenticated with check (user_id = auth.uid() and public.can_rate_place(place_id));

drop policy if exists "place ratings: update own" on public.place_ratings;
create policy "place ratings: update own" on public.place_ratings
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.can_rate_place(place_id));

-- place_id can never be changed on an existing rating (insert grant already covers it; update grant
-- in 001 is (score, tags, comment) only). Delete-own policy from 001 stays as it is.
