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
React + Vite, Tailwind, react-router · Leaflet + react-leaflet + Leaflet.heat, OSM tiles · Nominatim geocoding (on submit only, ≤1 req/s, identifying header, in-memory cache) · OpenRouteService directions via `/api/routes` proxy (`alternative_routes`) · Turf.js · Overpass (cached in `osm_cache`, weekly refresh) · Supabase (Auth email+password, Postgres + RLS on every table, Storage bucket `report-photos`, Realtime or 15 s polling) · Vercel serverless `api/` · cron-job.org → `/api/cron/check-trips` every 2 min with `CRON_SECRET` header · Telegram Bot API alerts · `wa.me`/`sms:` share links · Chart.js (react-chartjs-2) · vite-plugin-pwa · Vitest.

Browser uses the Supabase anon key (RLS-restricted); `api/` uses the service role key. Public tracking page goes only through `/api/trip/track?token=…`. All endpoints except `track` and `telegram/webhook` verify the user's Supabase access token.

## Folder layout
```
api/            routes.js, trip/{start,ping,reached,cancel,track}.js, sos.js,
                cron/check-trips.js, telegram/webhook.js, _lib/{supabaseAdmin,telegram,auth}.js
docs/           ARGUS_HANDBOOK.md, validation.md
public/         manifest icons
scripts/        seedReports.js (40 sample reports, 5 Bengaluru areas)
supabase/migrations/001_init.sql
src/components/ MapView, RouteCard, WhyPanel, SafetySlider, ReportForm, PlaceCard, ContactList, SOSButton, Navbar…
src/pages/      Login, Register, Home, RouteResults, Report, ReportDetail, Trip, Track, Contacts,
                Places, Rights, Support, Admin, AdminStats, Profile
src/lib/        supabase.js, ors.js, nominatim.js, overpass.js, scoring.js, config.js, geo.js
src/data/       helplines.json, rights/*.md
src/hooks/      useAuth.js, useReports.js…
tests/          scoring.test.js
```

## Scoring constants (`src/lib/config.js`) — weighted spatial risk model, not ML
| Item | Value |
|---|---|
| Severity | harassment 5, isolated 3, lighting 3, cctv 2 |
| Freshness | `0.5 ^ (ageDays / 30)` |
| Time multiplier | night 21:00–05:00 ×1.6; evening 17:00–21:00 ×1.3; else ×1.0 (departure time or now) |
| Confirmation boost | `1 + 0.1 × min(confirmCount, 5)` (max +50%) |
| Report distance | ≤ 50 m (0.05 km) from route line |
| Risk scale k | 10 → `riskPoints = min(100, k × totalRisk / lengthKm)` |
| Police bonus | `15 × coverage`, coverage = share of 100 m samples within 500 m of a station |
| Score | `clamp(100 − riskPoints + policeBonus, 0, 100)` |
| Bands | green 70–100, amber 40–69, red < 40 |
| Slider | `blended = (1−s)·timeScore + s·safetyScore`, `timeScore = 100 × fastestDuration / routeDuration` |

Only **approved** reports count. Edge cases: one ORS route → retry with detour via-point, else "no alternative route found"; no reports → "Not enough community data here"; route < 300 m → check start/end only.

## Env vars (names only)
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TELEGRAM_BOT_USERNAME`, `SUPABASE_URL`, `APP_BASE_URL` (not secret) · `SUPABASE_SERVICE_ROLE_KEY`, `ORS_API_KEY`, `TELEGRAM_BOT_TOKEN`, `CRON_SECRET` (secret, api only).

## Commands
- `npm run dev` — app at http://localhost:5173. A small plugin in `vite.config.js` also runs the `api/*.js` handlers locally (reads server vars from `.env`), so no Vercel CLI is needed in dev. Files under `api/_lib/` are never exposed as routes.
- `npm run build` — production build to `dist/`.
- `npm test` — Vitest scoring tests (`tests/scoring.test.js`).
- `node scripts/scoreDemo.js <routes.json>` — dev helper: scores saved ORS routes day vs night.
- ORS base URL is now `https://api.heigit.org/openrouteservice/v2/...` (old `api.openrouteservice.org` returns 410 since 2026-11-24; same key works).
- Extra optional env var `VITE_NOMINATIM_EMAIL` (contact email for the Nominatim usage policy).

## Progress
- Phase 1 (setup, map, search, routes): done, pushed.
- Phase 2 (scoring engine, Why panel, slider, departure time): built. Uses TEMPORARY `src/data/sampleReports.js` and `src/data/policeStations.json` (empty: Overpass was down) — replace with Supabase + `osm_cache` in Phase 3.
