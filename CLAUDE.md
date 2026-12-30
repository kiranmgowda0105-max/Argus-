# CLAUDE.md — ARGUS (repo: Argus-)

Safety-aware route planner + women's support platform for Bengaluru. Solo build by Kiran, target: working demo fast.
**Full spec: `docs/ARGUS_HANDBOOK.md`**. Read it for details before each phase.

## How to work
- Build **one phase at a time** (handbook section 12), only when Kiran asks ("start phase N", "next phase").
- End of every phase: run the app + tests → tell Kiran what to test by hand and what he must do himself (accounts, keys, SQL, settings) → explain in simple words what was built and how it works → commit and push to `origin main` **only after Kiran confirms it works**. Never force push.
- If a free-tier limit or external API behaves differently from the handbook, tell Kiran and propose the simplest fix.

## Rules
- **Never** put secrets in code or commit `.env`. Only `.env.example` (names, no values) is committed.
- Mobile-first UI, large tap targets, one main action per screen.
- No frameworks beyond the stack below.
- Seeded data has `is_sample = true` and a visible **"Sample data"** badge.
- Always show disclaimers: "Score is an estimate based on community reports and may be incomplete."; rights/support pages carry "not professional/legal advice" + official source links.
- Never message the police automatically; offer one-tap Call 112. SOS and Call 112 always visible on the active trip screen.
- Location only during an active trip or when dropping a pin. Trips deleted after 7 days.
- Legal content uses 2024 law names (BNS, BNSS, BSA — not IPC/CrPC/Evidence Act).

## Stack (all free tier)
React + Vite, Tailwind, react-router · Leaflet + react-leaflet + Leaflet.heat, OSM tiles · Nominatim geocoding (on submit only, ≤1 req/s, identifying header, in-memory cache) · OpenRouteService directions via `/api/routes` proxy (`alternative_routes`) · Turf.js · Overpass (cached in `osm_cache`, weekly refresh) · Supabase (Auth email+password, Postgres + RLS on every table, Storage bucket `report-photos`, Realtime or 15 s polling) · Vercel serverless `api/` · cron-job.org → `/api/cron/check-trips` every 2 min with `CRON_SECRET` header · Telegram Bot API alerts · `wa.me`/`sms:` share links · Chart.js (react-chartjs-2) · vite-plugin-pwa · Vitest · lucide-react icons · Atkinson Hyperlegible Next (body) + Archivo variable width (headings `.display`, big numbers `.signage`) fonts (@fontsource-variable, self-hosted).

Browser uses the Supabase anon key (RLS-restricted); `api/` uses the service role key. Public tracking page goes only through `/api/trip/track?token=…`. All endpoints except `track` and `telegram/webhook` verify the user's Supabase access token.

## Folder layout
```
api/            routes.js, osm.js, trip/[action].js (start|ping|ok|extend|reached|cancel|track), sos.js,
                contacts/test.js, cron/check-trips.js, telegram/webhook.js, account/delete.js,
                _lib/{supabaseAdmin,telegram,auth,overpass,tripActions,alerts,traffic}.js   (8 functions; Vercel Hobby max 12)
docs/           ARGUS_HANDBOOK.md, validation.md
public/         manifest icons
scripts/        seedReports.js, sampleData.js, fetchOsm.js, checkRls.js, checkRide.js, telegramWebhook.js, telegramPoll.js, cronLocal.js
supabase/migrations/001_init.sql, 002_ride_mode.sql, 003_places.sql, 004_report_fixes.sql, 005_alert_queue.sql
src/components/ MapView, RouteCard, WhyPanel, SafetySlider, ReportForm, RideMap, EmergencyBar, AreYouOk, DriverScreen, RatingForm, Navbar…
src/pages/      Login, Register, Home, Report, ReportDetail, Ride, RideStart, Trip, Track, Contacts,
                Places, Rights, Support, Admin, AdminStats, Profile
src/lib/        supabase.js, ors.js, nominatim.js, overpass.js, scoring.js, config.js, geo.js, tripMonitor.js, trips.js, contacts.js, sosSms.js
src/data/       helplines.json, whatToDo.json, rights/*.md (fir, zero-fir, posh, cyber-harassment)
src/hooks/      useAuth.jsx, useScoringData.js, useRideSensors.js…
tests/          scoring.test.js, openingHours.test.js, tripMonitor.test.js, helpContent.test.js, sosSms.test.js
```

## Scoring constants (`src/lib/config.js`) — weighted spatial risk model, not ML
| Item | Value |
|---|---|
| Severity | harassment 5, isolated 3, lighting 3, cctv 2 |
| Freshness | `0.5 ^ (ageDays / 30)` |
| Time multiplier | night 21:00–05:00 ×1.6; evening 17:00–21:00 ×1.3; else ×1.0 (departure time or now) |
| Confirmation boost | `1 + 0.1 × min(confirmCount, 5)` (max +50%) |
| Dark hours (`DARK`) | 18:30–06:00: lighting reports count only then; lighting bonus is full outside them |
| Same problem | lighting/cctv/isolated reports ≤ 50 m apart = one problem (newest leads, others = confirmations); harassment never merged |
| Already reported here (`DUPLICATE_MAX_DAYS`) | report form offers "Confirm it" for the same category ≤ 50 m, ≤ 30 days old; never for harassment |
| Fixed (`FIX_VOTES`, `004_report_fixes.sql`) | 2 users, or the reporter, or an admin → `fixed_at` set: off the map and out of scores; not for harassment; admins can reopen; same-problem reports close with it (not when only the reporter said so) |
| Risky stretches (`STRETCH`) | selected route ≤ 100 m from a counted problem is orange (summed risk ≥ 0.5) or red (≥ 4) on the map; display only |
| Report distance | ≤ 50 m (0.05 km) from route line |
| Risk scale k | 2 → `riskPoints = 100 × (1 − e^(−k × totalRisk / 100))`; route length plays no part |
| Data confidence (shown, never changes the score) | share of route with a report ≤ 250 m or overlapping rating from the last 90 days: high ≥ 60% and ≥ 5 items and all street data loaded; medium ≥ 25% and ≥ 2 items; else low |
| Base score | 60 |
| Environment bonuses (OSM) | each `10 × share of 100 m samples`: police ≤ 500 m · activity ≤ 100 m (night: only open/24 h places, via `opening_hours`) · main road (trunk/primary/secondary) ≤ 30 m · lit road ≤ 30 m. **Daylight (06:00–18:30): full 10 for both on every road, so small roads = main roads.** Dark (`lightingAt`): street light ≤ 30 m or `lit=yes` = 1; inside the light map's zone without one, or `lit=no` = 0; unknown = 0.7 for any road (`ASSUMED_LIT`, measured) |
| Route around problems (`AVOID`) | if the routes pass problems with risk ≥ 1, `/api/routes` with `avoid` asks ORS for one more route (`avoid_polygons`, 120 m squares, not within 120 m of start/end); shown only if ≥ 3 points better and ≤ 1.5× the fastest time |
| Verdict (`compareWithFastest`, RouteVerdict.jsx) | one plain sentence comparing the recommendation with the fastest route |
| Route ratings | overlap (≤ 25 m) × freshness weighted, shrunk to 3★ with prior 1; `adj = 15 × (avg − 3) / 2` (±15) |
| Score | `clamp(60 + police + activity + mainRoad + lighting + ratingAdj − riskPoints, 0, 100)` |
| Bands | green 70–100, amber 40–69, red < 40. Shown with `displayBand`: green + Low data confidence → grey "Not enough data" |
| Risky route warning (`RISK_WARNING`) | selected route red → warning + "Switch to route N" if another scores ≥ 5 more (first choice: ≤ 5 min or ≤ 20% extra time); never changes the recommendation |
| Slider | `blended = (1−s)·timeScore + s·safetyScore`, `timeScore = 100 × fastestDuration / routeDuration` |

Only **approved** reports count. Edge cases: one ORS route → retry with detour via-point, else "no alternative route found"; no reports → "Not enough community data here"; route < 300 m → check start/end only; OSM not loaded → score without env bonuses (daylight still applies) + notice.

Ride Mode (`TRIP` in config.js, logic in `src/lib/tripMonitor.js`, evaluated server-side on each ping): ping every 20 s (10 s after SOS) · deviation = > 300 m from ALL suggested routes for 2 pings (fixes > 150 m accuracy ignored; 5 min snooze after "I'm OK") · long stop = within 75 m for > 5 min and > 300 m from destination · "Are you OK?" unanswered 2 min → alert once (ping or cron) · missed ETA → cron alerts once (conditional update) · trips written only by the api (service role); one ongoing ride per user · rating geometry trimmed 300 m each end · Google Maps link = destination + 3 waypoints farthest from other routes · tracking page hides location after the ride ends.

Alerts must arrive: `notifyContacts` with a `kind` saves each message per contact in `alert_queue` (005, service role only) before sending and deletes it when delivered; cron `retryAlerts` resends leftovers for 60 min (`TRIP.alertRetryMin`), skipping ones no longer true (`stillNeeded`).

Street lights: BBMP 2024 map, RR Nagar zone only (`public/streetlights/<tile>.json`, loaded per tile by `src/lib/streetlights.js`, not precached). `npm run lights:import -- <all zone .kml files>` rebuilds them; Kiran downloads the KMLs by hand (OpenCity blocks bots).

Simulation (`/demo`, public, "Simulation" button in the top bar): 10 steps on one saved ride (Vijayanagar to Ullal). `src/data/demoRide.json` holds real routes + street data and made-up reports/ratings (`is_sample`), built by `npm run demo:build` (ORS + `osm_cache`); `src/lib/demoRide.js` scores them with the real engine at a fixed time. It must never call `/api`, send a message or open `tel:`, so it does not use the real EmergencyBar/AreYouOk. Tests: `tests/demoRide.test.js`.

Traffic (driving only): `/api/routes` sends each ORS route's shape to TomTom (`api/_lib/traffic.js`) and uses the times (3 s, length ±10%; a mismatch is tried once more with `reconstructionMode=update`); a route TomTom cannot follow gets the slowdown of the timed ones, `estimated: true`, label "Estimated traffic"; none timed = ORS times, `trafficUsed: false`. Each route has `baseMin` + `delayMin`. `src/lib/traffic.js` stops traffic and plain times being mixed with the "around" route; the chosen route is remembered by shape (`shapeKey`). Tests: `tests/traffic.test.js`.

Live ride in 3D (`LiveRideMap.jsx` on the trip screen): Leaflet always stays underneath, `RideMap3D.jsx` covers it once loaded, follows the person, and is removed on any failure (no WebGL, blocked, lost context, 20 s), so SOS never depends on it. 2D/3D switch saved in `argus.ride3d`.

3D view (`src/components/Route3D.jsx`, shared parts `map3d.js`, camera maths in `src/lib/routeCamera.js`): "3D view" button on the planner map, MapLibre GL + OpenFreeMap `liberty` style (no key), loaded on demand and not precached. Leaflet stays the map everywhere else. Tests: `tests/routeCamera.test.js`.

OSM data: 0.05° tiles (`src/lib/tiles.js`) → `/api/osm` → `osm_cache` (types police/hospital/clinic/ngo/activity/road), weekly refresh. Overpass is unreliable: 3 servers, client backoff 5 s/15 s/45 s/2 min, `npm run osm:prefetch` to warm.

## Env vars (names only)
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TELEGRAM_BOT_USERNAME`, `SUPABASE_URL`, `APP_BASE_URL` (not secret) · `SUPABASE_SERVICE_ROLE_KEY`, `ORS_API_KEY`, `TOMTOM_API_KEY` (optional), `TELEGRAM_BOT_TOKEN`, `CRON_SECRET` (secret, api only).

## Commands
- `npm run dev` — app at http://localhost:5173. A small plugin in `vite.config.js` also runs the `api/*.js` handlers locally (reads server vars from `.env`), so no Vercel CLI is needed in dev. Files under `api/_lib/` are never exposed as routes.
- `npm run build` — production build to `dist/` (+ `sw.js`, `manifest.webmanifest`).
- PWA: vite-plugin-pwa, `registerType: 'prompt'` (UpdatePrompt.jsx; autoUpdate would reload mid-ride), SW only in production, precache only own build files, no runtime caching (never cache `/api` or Supabase). Icons from `public/icon.svg` via `npm run icons`.
- `npm test` — Vitest (`tests/scoring.test.js`, `tests/openingHours.test.js`, `tests/tripMonitor.test.js`, `tests/helpContent.test.js`).
- `npm run seed` / `npm run seed:clear` — insert (after clearing) / delete all sample data (service role, reads `.env`). SQL alternative: `select public.delete_sample_data();`
- `npm run osm:prefetch` — warm `osm_cache` for the demo area with retry/backoff.
- `npm run check:account` — end-to-end delete-account check against the running dev server (17 checks, temporary users).
- `npm run check:ride` — end-to-end Ride Mode check against the running dev server (temporary user, fast-forwards time in the DB, cleans up).
- `npm run telegram:webhook -- <https URL>` (add `--print` to get the browser URL; or `-- --info` / `-- --delete`) — register the bot webhook with its secret header (secret = sha256 of the bot token). `npm run telegram:poll` — local dev: receive bot messages without a webhook. `npm run cron:local` — call the cron endpoint every minute.
- `npm run check:rls` — 79 security checks (RLS, grants, triggers, storage) with temporary users; cleans up after itself. Run after any SQL change.
- `node scripts/scoreDemo.js <routes.json>` — dev helper: scores saved ORS routes day vs night with the sample data.
- Supabase keys in `.env` are the new format (`sb_publishable_…` browser, `sb_secret_…` server); supabase-js accepts them under the existing variable names.
- ORS base URL is now `https://api.heigit.org/openrouteservice/v2/...` (old `api.openrouteservice.org` returns 410 since 2026-11-24; same key works).
- Extra optional env var `VITE_NOMINATIM_EMAIL` (contact email for the Nominatim usage policy).

## Progress
- Phase 1 (setup, map, search, routes): done, pushed.
- Phase 2 (scoring engine, Why panel, slider, departure time): done, pushed.
- Phase 3 (Supabase schema + RLS, auth, seed/clear sample data, OSM environment bonuses, route_ratings): done, pushed. SQL applied, seeded, Kiran is admin. Route-rating form is a Phase 5 task.
- Phase 4 (report form + photo, report detail + confirm, admin queue, heatmap, bottom nav, check:rls): done, pushed.
- Phase 5 (Ride Mode: contacts + Telegram, start ride, live tracking, deviation/stop checks, SOS, cron, rating): done, pushed. `002_ride_mode.sql` applied.
- Phase 6 (Help tab: helplines, rights, what-to-do, support directory, safe places + `003_places.sql`): done, pushed. 003 applied, sample places seeded, check:rls 65/65. Kiran still to verify every number/legal claim against official sources. Help pages are public (no login); Support/Places need login. Bottom nav: Plan route · Ride · Report · Help · Admin (Contacts moved under Help/Ride).
- Phase 7 rest (admin stats + CSV at /admin/stats, places queue tab, /privacy, /profile + delete account, lazy-loaded pages): done, pushed. No SQL changes. Mobile check: public pages verified at 375 px; logged-in pages checked by Kiran.
- UI redesign (before Phase 9): peacock-teal theme (tokens in `src/index.css` @theme: brand, ink, mist, line, signal = SOS/112 only, safe/caution/risk = score bands), shared parts in `src/components/ui.jsx` (Button, List/ListRow, Notice, Chip, Segmented, Page…), icon maps in `src/components/icons.js`, new app icon (shield + peacock eye). No logic or SQL changes.
- UI v2 "Wayfinding" (brief: `docs/ui-brief.md`): paper background, full-bleed white bands with hairlines instead of cards, 6 px radius, ink primary buttons/selection, notices as a left rule, signage numerals for scores/times/countdown/helplines/stats, route options as strip rows (selected = ink). No logic or SQL changes.
- **Order changed:** PWA (from Phase 7) + deploy (Phase 8) done before Phase 6. Code ready and pushed; Kiran does Vercel/Supabase/Telegram/cron-job.org steps A–F in handbook Phase 8, then live checklist G. Checklist G paused at G3 (G3–G13 still to test live). Next: Phase 9 (then optional Phase 10: free Android APK with Capacitor).
