-- =====================================================================
-- ARGUS: "Is this fixed?" on reports
-- Run ONCE after 003_places.sql: Dashboard → SQL Editor → New query → paste → Run.
-- Safe to re-run. Only adds things: nothing existing is deleted or changed.
--
-- A lighting, CCTV or isolated-stretch report counts as fixed when
--   * 2 different users say so (FIX_VOTES in src/lib/config.js), or
--   * the person who reported it says so, or
--   * an admin says so.
-- A fixed report leaves the map and the route scores. Admins can reopen it.
-- Harassment is an incident, not something that gets repaired, so it can't be marked fixed.
-- =====================================================================

alter table public.reports add column if not exists fix_count integer not null default 0;
alter table public.reports add column if not exists fixed_at timestamptz;
-- Set when this report was closed together with another report of the same problem.
alter table public.reports add column if not exists fixed_with uuid references public.reports (id) on delete set null;
-- Users can't write these columns: 001_init.sql lets them update only "status" (admins, by policy).

create table if not exists public.report_fixes (
  report_id   uuid not null references public.reports (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (report_id, user_id)
);

create or replace function public.update_report_fix()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  rid      uuid := coalesce(new.report_id, old.report_id);
  rep      public.reports;
  votes    integer;
  by_owner boolean;
  by_admin boolean;
begin
  select * into rep from public.reports where id = rid for update;
  if not found then return null; end if; -- the report itself is being deleted

  select count(*), coalesce(bool_or(f.user_id = rep.created_by), false), coalesce(bool_or(p.role = 'admin'), false)
    into votes, by_owner, by_admin
    from public.report_fixes f left join public.profiles p on p.id = f.user_id
   where f.report_id = rid;

  if votes >= 2 or by_owner or by_admin then
    update public.reports set fix_count = votes, fixed_at = coalesce(fixed_at, now()) where id = rid;
    -- Other reports of the same problem (same category within 50 m, like SAME_PROBLEM_KM) close with it.
    -- Not when only the reporter said so: one person must not close other people's reports.
    if rep.fixed_at is null and (votes >= 2 or by_admin) then
      update public.reports o set fixed_at = now(), fixed_with = rid
       where o.id <> rid and o.category = rep.category and o.status = 'approved' and o.fixed_at is null
         and sqrt(power((o.lat - rep.lat) * 111.195, 2)
                + power((o.lng - rep.lng) * 111.195 * cos(radians(rep.lat)), 2)) <= 0.05;
    end if;
  elsif auth.uid() is not null then -- a user took their answer back
    update public.reports set fix_count = votes, fixed_at = null where id = rid;
    update public.reports set fixed_at = null, fixed_with = null where fixed_with = rid;
  else -- a voter's account was deleted: keep the result
    update public.reports set fix_count = votes where id = rid;
  end if;
  return null;
end $$;

drop trigger if exists report_fixes_update on public.report_fixes;
create trigger report_fixes_update
  after insert or delete on public.report_fixes
  for each row execute function public.update_report_fix();

-- Admin: "this is not fixed after all". Clears the answers and reopens everything closed together.
create or replace function public.reopen_report(rid uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare root uuid;
begin
  if not public.is_admin() then raise exception 'Only admins can reopen reports'; end if;
  select coalesce(fixed_with, id) into root from public.reports where id = rid;
  delete from public.report_fixes where report_id in (root, rid);
  update public.reports set fixed_at = null, fixed_with = null, fix_count = 0
   where id in (root, rid) or fixed_with = root;
end $$;
revoke all on function public.reopen_report(uuid) from public, anon;
grant execute on function public.reopen_report(uuid) to authenticated;

-- Privileges and Row Level Security: like report_confirmations
revoke all on public.report_fixes from anon, authenticated;
grant all on public.report_fixes to service_role;
grant select, delete on public.report_fixes to authenticated;
grant insert (report_id) on public.report_fixes to authenticated;
alter table public.report_fixes enable row level security;

drop policy if exists "fixes: read own" on public.report_fixes;
create policy "fixes: read own" on public.report_fixes
  for select to authenticated using (user_id = auth.uid());
drop policy if exists "fixes: insert own on open street problems" on public.report_fixes;
create policy "fixes: insert own on open street problems" on public.report_fixes
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (select 1 from public.reports r
                 where r.id = report_id and r.status = 'approved'
                   and r.category <> 'harassment' and r.fixed_at is null));
drop policy if exists "fixes: delete own" on public.report_fixes;
create policy "fixes: delete own" on public.report_fixes
  for delete to authenticated using (user_id = auth.uid());

notify pgrst, 'reload schema';
