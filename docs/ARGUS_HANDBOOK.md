# ARGUS — Modified Project Handbook (Solo Build Edition)

> **A safety-aware route planner and women's support platform for Bengaluru.**
> This file replaces `Suraksha_Project_Handbook.pdf` as the single source of truth for this project.
> Project name: **ARGUS** (GitHub repo: `Argus-`). (Earlier working title was "Suraksha", dropped because Bengaluru City Police already has an app with that name.)

---

## 0. Instructions for Claude Code (read this first)

You are helping **one developer (Kiran)** build this whole project, as quickly as possible (target: a working demo in one day).

When you read this file for the first time:

1. Read the **whole file** before doing anything.
2. Create or update `CLAUDE.md` with a short summary of this file: stack, folder layout, rules and scoring constants. Point back to `docs/ARGUS_HANDBOOK.md` for details.
3. Give Kiran the **list of phases and tasks from section 12** in order, with a one-line explanation of each. **Do not build everything at once.**
4. Build **one phase at a time**, only when Kiran asks ("start phase 1", "next phase", and so on).
5. At the end of every phase:
   - run the app and any tests
   - tell Kiran exactly **what to test by hand** and **anything he must do himself** (accounts, keys, SQL to run, settings)
   - explain in simple words **what was built and how it works**, because Kiran must understand the project to answer his guide's questions
   - commit and push to GitHub (`origin main`) when Kiran confirms it works
6. Keep these rules at all times:
   - **Never** put secrets in code or commit `.env`. Only `.env.example` (variable names, no values) is committed.
   - Mobile-first UI with large tap targets.
   - Keep it simple. No extra frameworks beyond the stack in section 4.
   - Label seeded data clearly as **"Sample data"**.
   - Always show the safety disclaimers (section 11).
   - If a free-tier limit or an external API behaves differently from what this file says, tell Kiran and propose the simplest fix.

---

## 1. Project overview

Navigation apps such as Google Maps optimise for **time and distance**. ARGUS scores 2–3 alternative routes for **safety**, using:
- crowdsourced reports
- time of day
- the street environment from OpenStreetMap: nearby police stations, open shops and places (at night only those open or 24 h), main roads and street lighting
- post-trip ratings from other users on the same roads

It shows the **fastest and safest routes side by side** and explains why one is safer. It also supports the user during the trip and alerts trusted contacts if she doesn't confirm she arrived.

Around the route planner, the platform adds a **safe places map**, a **legal rights guide with helplines**, and a **directory of nearby support services**. All of them share the same map, login and database.

**One-line summary:** ARGUS scores each route using reports, time of day, the street environment (police, open places, main roads, lighting) and other users' trip ratings, explains the score, recommends the safest route, and alerts trusted contacts if the user does not arrive.

### Core user journey
1. The user logs in and enters a source and destination, plus an optional departure time.
2. The system fetches 2–3 alternative routes and scores each out of 100.
3. The user sees the fastest and safest routes on a map, with a **"Why this route?"** explanation and a **fastest ↔ safest slider**.
4. The user starts **Ride Mode** (ride type, vehicle number, ETA). Trusted contacts get the ride details and a **live tracking link** on Telegram, and the driver can be shown the safe route (or it opens in Google Maps).
5. During the ride, ARGUS asks **"Are you OK?"** if the ride leaves every suggested route or stops for a long time, and alerts contacts if there is no answer.
6. The user taps **"Reached safely"** and rates the route. If she doesn't by the ETA, contacts are **alerted automatically**.

---

## 2. Problem, related work and what makes us different

**Problem:** Women travelling at night face poor lighting, isolated stretches, harassment and non-working CCTV. Fastest-route apps ignore these factors, and SOS apps help only after danger has begun.

| Existing solution | What it does | Gap we address |
|---|---|---|
| Google Maps | Fastest or shortest route | No safety factors in routing |
| My Safetipin | Crowdsourced safety scores, safest route, tracking | Score is a black box; far more data than we can match |
| Bengaluru City Police "Suraksha" app and KSP app | SOS, video upload, police control room | Reactive (after an incident); no route planning |
| 112 India app | Panic call, SHOUT alert to volunteers | Emergency channel, not journey planning |
| Other student projects | Top-3 routes scored by police and hospitals | No moderation, no time-of-day factor, no validation |

**What makes ARGUS stand out.** We don't claim a new idea. We claim a more transparent, better-validated method:
1. **Explainable score:** the "Why this route?" panel lists every factor.
2. **User-controlled trade-off:** the slider shows the extra distance and time each choice costs.
3. **Time-aware scoring:** the same route scores differently at 6 pm and 11 pm.
4. **Moderated reports:** admin approval, user confirmations and freshness decay.
5. **Measured validation:** real Bengaluru routes tested day and night, plus an ablation test.
6. **Broader platform:** safe places, rights guide and support directory, on a free stack.

**Where we're weaker:** Safetipin and the police apps have far more data and users. We win on method and evidence, not on data volume.

---

## 3. Modules and features

| Module | Features | Priority |
|---|---|---|
| **A. Route planner** (core) | Search source and destination; 2–3 alternative routes; safety score /100; fastest vs safest comparison; heatmap of unsafe areas; "Why this route?" panel; fastest↔safest slider; departure-time selector | **Must** |
| **B. Reports and moderation** | Drop a pin with category, comment and optional photo; users confirm reports; admin approves or rejects; reports lose weight with age | **Must** |
| **C. Ride Mode (trip monitoring and SOS)** | Trusted contacts linked via Telegram; start a ride with ride type, vehicle number, driver, plate photo and ETA; live tracking link; "show driver" screen and Google Maps hand-off of the safe route; route-deviation and long-stop "Are you OK?" checks; missed-ETA alert; SOS with live location; one-tap call to 112; post-ride route rating | **Must** |
| **D. Safe places map** | Add and rate places (PG, hostel, café, bus stop, ATM); filter by type; average safety rating; admin approval | Should |
| **E. Rights guide and helplines** | FIR, Zero FIR, workplace harassment (POSH), cyber harassment; helpline directory; "what to do if…" flows | Should |
| **F. Support services directory** | Nearby police stations, hospitals, clinics, counsellors, NGOs (OpenStreetMap) on a map and in a list | Should |
| **G. Admin panel** | Report and place queues; statistics with Chart.js; CSV export | **Must** |
| **H. PWA** | Installable, mobile-first, English (Kannada is a stretch goal) | Should |

**If time is short, drop in this order:** Kannada → support directory (F) → safe places (D). **Never drop A, B, C or G.**

---

## 4. Tech stack (modified for a solo build, all free tier)

**Change from the original handbook:** **Supabase** replaces Firebase Auth, Firestore, Firebase Storage and Cloudinary. Firebase Storage now needs the paid Blaze plan, while Supabase includes auth, a Postgres database, file storage and realtime updates in one free project.

| Area | Tool | Notes |
|---|---|---|
| Frontend | **React + Vite**, **Tailwind CSS**, **react-router** | Mobile-first |
| Maps | **Leaflet** + **react-leaflet**, OpenStreetMap tiles, **Leaflet.heat** | Free, no billing |
| Geocoding | **Nominatim** (OSM) | About 1 request per second max; search **on submit only**; send an identifying header or email param; cache results in memory |
| Routing | **OpenRouteService (ORS)** Directions API, profile `foot-walking` or `driving-car`, `alternative_routes` | Called **through `/api/routes`** so the key stays secret. Base URL is now `https://api.heigit.org/openrouteservice/v2/` (the old `api.openrouteservice.org` was shut down on 24 Nov 2026; same key). Alternatives only work up to ~100 km. |
| 3D view | **MapLibre GL** + **OpenFreeMap** tiles (free, no key) | Opened with "3D view" on the planner map: turn, tilt, and follow the chosen route from start to destination. Loaded only when opened. The live ride screen also has a 3D map with a 2D/3D switch; the normal Leaflet map stays underneath as the fallback. |
| Traffic times (driving) | **TomTom Routing API** `calculateRoute` with `supportingPoints` | ORS finds the routes; TomTom only times the same shapes (`api/_lib/traffic.js`, 3 s timeout, length within 10%). A route TomTom cannot follow gets an estimate from the other routes ("Estimated traffic"); if none can be timed, the ORS times stay. No key = no traffic. Never changes safety scores. |
| Spatial maths | **Turf.js** + a small grid index (`src/lib/spatial.js`) | Turf for route length and report distance; the grid index for fast checks against thousands of OSM places and road segments |
| Police, services and street environment | **Overpass API** (OSM) | Fetched per 0.05° map tile (~5.5 km) through **`/api/osm`** and cached in `osm_cache`; refreshed weekly. Overpass is often overloaded: the API tries 3 public servers, the app retries missing tiles with backoff (5 s, 15 s, 45 s, 2 min) without blocking route search, and `npm run osm:prefetch` warms the cache for the demo area. |
| Auth | **Supabase Auth** (email + password) | |
| Database | **Supabase Postgres** with **Row Level Security** | |
| Photo storage | **Supabase Storage** bucket `report-photos` | Compress images client-side to ≤ 1 MB |
| Live tracking | **Supabase Realtime** (or polling every 15 s as a fallback) | |
| Backend | **Vercel serverless functions** (`api/` folder) | Trips, SOS, Telegram webhook, cron check, ORS proxy |
| Scheduler | **cron-job.org** calling `/api/cron/check-trips` every 2 minutes with a secret header | Also keeps the Supabase free project from pausing |
| Alerts | **Telegram Bot API** | Each contact must press **Start** on the bot once |
| Free fallback sharing | `wa.me` and `sms:` links | No paid SMS |
| Charts | **Chart.js** (react-chartjs-2) | Admin statistics |
| PWA | **vite-plugin-pwa** | Installable (manifest "ARGUS", theme `#4338ca`, icons 64/192/512 + maskable from `public/icon.svg`). Service worker only in production builds. Precaches only the app's own files; **no runtime caching**, so `/api/*` and Supabase calls always go to the network. `registerType: 'prompt'` + "New version available — Refresh" bar (`autoUpdate` would reload the page by itself and could interrupt an active ride). |
| Tests | **Vitest** | Scoring engine unit tests |
| Hosting | **Vercel** (frontend + api) | Connected to the GitHub repo |
| Version control | Git + GitHub (`kiranmgowda0105-max/Argus-`) | Commit after every phase |

---

## 5. System architecture

```
+------------------------------------------------------------------+
| BROWSER (React PWA)                                              |
| Map UI | Route planner | Reports | Places | Guide | Admin        |
| Scoring engine (JS + Turf.js) runs here                          |
+------+----------------+------------------+------------------------+
       |                |                  |
       v                v                  v
   Nominatim      /api/routes  --->  OpenRouteService
   (search)       (ORS proxy)
       |
       v
+------------------------------+      +-----------------------------------+
| SUPABASE                     |<---->| VERCEL SERVERLESS (api/)          |
| Auth, Postgres (RLS),        |      | routes, trip/start, trip/ping,    |
| Storage, Realtime            |      | trip/reached, trip/track, sos,    |
+------------------------------+      | cron/check-trips, telegram/webhook|
                                      +----------------+------------------+
                                                       |
                 cron-job.org (every 2 min) -----------+----> Telegram Bot API
                                                            (alerts contacts)
```

**Request flow for one route search:**
1. The user sets the source and destination: by typing (searched in our own index of ~50,000 OpenStreetMap places, `public/places-index.json`, which forgives spelling and understands "school Basaveshwaranagar" or "NPS"; roads and anything missing go to Nominatim; the map opens at the match, or shows all equal matches to tap), with **My location** (best GPS fix within 4 s of the first one, else a rough network position; if worse than 60 m the map opens to correct it), or with **Pick on map** (full-screen map, pin fixed in the centre). Routes use the exact pin; Nominatim reverse geocoding only supplies the address label.
2. The app calls `/api/routes`, which calls ORS and returns 2–3 alternative routes.
3. The app loads approved reports and anonymous route ratings for the area from Supabase, and OpenStreetMap data (police, open places, main roads, lighting) for the map tiles around the routes from `/api/osm` (cached). OSM data may arrive later; scores update when it does.
4. The scoring engine scores each route in the browser and builds the explanation list.
5. The map shows the routes, score cards, heatmap and "Why this route?" panel.

The backend uses the Supabase **service role key** (server-side only). The browser uses the **anon/publishable key** and is restricted by RLS.

---

## 6. Database (Supabase Postgres)

SQL migrations: `supabase/migrations/001_init.sql` (Phase 3) and `002_ride_mode.sql` (Phase 5: trip columns, contacts.relation, trip write lock, `ride-photos` bucket). Run each once, in order, in the SQL editor. Use `uuid` primary keys, `timestamptz` times and `double precision` for lat/lng.

| Table | Columns | Notes |
|---|---|---|
| `profiles` | id (= auth.users.id), name, email, role (`user` \| `admin`, default `user`), language (default `en`), created_at | Created by a trigger on signup; admin role set manually |
| `contacts` | id, user_id, name, relation, phone (optional), telegram_chat_id, link_code (unique), linked_at, created_at | link_code connects one Telegram account; telegram_chat_id is written only by the webhook (server) |
| `reports` | id, lat, lng, category (`harassment` \| `isolated` \| `lighting` \| `cctv`), severity (number), comment, photo_url, created_by, created_at, status (`pending` \| `approved` \| `rejected`), confirm_count (default 0), is_sample (bool) | Only **approved** reports are used for scoring |
| `report_confirmations` | report_id, user_id, created_at; **primary key (report_id, user_id)** | Users can't confirm their own report or confirm twice; a trigger updates confirm_count |
| `report_fixes` | report_id, user_id, created_at; **primary key (report_id, user_id)** | "Is this fixed?" answers. A trigger sets `fix_count`, `fixed_at` and `fixed_with` on reports (`004_report_fixes.sql`); admins reopen with `reopen_report()` |
| `places` | id, name, type (`pg` \| `hostel` \| `cafe` \| `busstop` \| `atm` \| `other`), lat, lng, avg_safety, rating_count, created_by, status, is_sample (bool), created_at | Admin approves new places |
| `place_ratings` | id, place_id, user_id, score (1–5), tags (text[]), comment, created_at; **unique (place_id, user_id)** | A trigger updates avg_safety and rating_count |
| `osm_cache` | area_key (map tile `latIndex:lngIndex`), type (`police` \| `hospital` \| `clinic` \| `ngo` \| `activity` \| `road`), items (jsonb), fetched_at; **primary key (area_key, type)** | Cache of Overpass results. police/hospital/clinic/ngo: `[{id, name, lat, lng}]`; activity: `[{id, lat, lng, oh?}]` (oh = opening_hours); road: `[{id, main, lit?, c: [[lng, lat]…]}]` (main roads + roads tagged lit=yes). Written only by the service role. |
| `trips` | id, user_id, source_name, dest_name, source/dest lat/lng, profile, route_geometry (chosen route, simplified), alt_geometries (the other suggested routes), safety_score, started_at, eta, status (`active` \| `reached` \| `alerted` \| `cancelled`), ride_type (`rapido` \| `uber` \| `ola` \| `auto` \| `taxi` \| `walk` \| `other`), vehicle_number, driver_name, plate_photo_path, last_lat, last_lng, last_ts, last_accuracy, share_token (64 hex chars, unique), alert_sent, off_route_count, stop_lat/lng/since, check_reason (`deviation` \| `stopped`), check_started_at, check_alert_sent, deviation_snooze_until, sos_at, ended_at | Added by `002_ride_mode.sql`. **Written only by the api (service role)**; the browser can only read/delete its own trips. One ongoing ride per user (unique index). Deleted after 7 days by the cron job. |
| `route_ratings` | id, user_id, trip_id (nullable, one rating per trip), rating (1–5), tags (text[]: `well_lit`, `poorly_lit`, `crowded`, `deserted`, `police_visible`, `felt_safe`, `felt_unsafe`), comment (private), geometry (jsonb `[[lng, lat]…]`), min/max lat/lng (computed by trigger), is_sample, created_at | Post-trip route reviews (form in Phase 5). The app trims ~300 m off each end of the geometry so home/destination are never stored. Other users only see anonymous rows (no user, trip or comment) through `route_ratings_in_bbox()`. |
| `score_logs` | id, route_id, factors (jsonb), score, created_at | Optional; for validation |

**Database functions:** `is_admin()`; `route_ratings_in_bbox(min_lat, min_lng, max_lat, max_lng)` (anonymous ratings for scoring); `delete_sample_data()` (deletes every `is_sample` report, route rating and place; admin or SQL editor only). Triggers fill in trusted values for rows inserted by app users (owner, severity from category, `status = pending`, `is_sample = false`), so the browser can never approve its own report or inflate severity.

**Sample data:** `npm run seed` inserts 40 approved sample reports and 6 sample route ratings placed on real streets used by six demo routes (`scripts/sampleData.js`). Remove all of it with `npm run seed:clear` or `select public.delete_sample_data();`.

**Storage:** bucket `report-photos`. Any logged-in user can upload; photos are public to read only once the report is approved (or simply public, with admin moderation). Bucket `ride-photos` (number plates) is **private**: users upload to their own folder; contacts see the photo only through a short-lived signed URL made by the api.

**Row Level Security (must be enabled on every table):**
- Logged-in users can **insert** reports, confirmations, places and ratings for themselves.
- Users can **read** only `approved` reports and places, plus their own pending ones.
- Only **admins** (`profiles.role = 'admin'`) can change `status` or read all pending items.
- Users can read and write only **their own** contacts and route ratings, and only **read** their own trips (trip changes go through `/api/trip/*`).
- Column-level grants stop users from changing fields such as `role`, `status`, `confirm_count` or `telegram_chat_id`.
- The public tracking page **never** reads `trips` directly. It goes through `/api/trip/track?token=…`, which uses the service role key.

**Static content (no database):**
- `src/data/helplines.json`: name, number, purpose, hours. Starting list, **to be verified against official sources before publishing**: 112 (national emergency), 100 (police), 181 (women helpline), 1091 (women in distress), 1930 (cybercrime).
- `src/data/rights/*.md`: one file each for FIR, Zero FIR, POSH (workplace harassment) and cyber harassment. Every page links to official sources and shows a "not legal advice" note. **Criminal law changed in 2024 (BNS, BNSS, BSA replaced IPC, CrPC, Evidence Act), so use current section names.**

---

## 7. Safety scoring engine

A **weighted spatial risk model, not machine learning**. Every number can be explained. The weights are design assumptions tuned by testing, not validated against official crime data.

### 7.1 Constants (all in `src/lib/config.js`)

| Item | Value | Meaning |
|---|---|---|
| Severity | harassment 5, isolated 3, lighting 3, cctv 2 | Base weight of a report |
| Freshness | `0.5 ^ (ageInDays / 30)` | Loses half its weight every 30 days |
| Time of day | night (21:00–05:00) ×1.6; evening (17:00–21:00) ×1.3; otherwise ×1.0 | Uses the planned departure time, or the current time |
| Confirmation boost | `1 + 0.1 × min(confirmCount, 5)` | At most +50% |
| Dark hours | 18:30–06:00 | "Poor lighting" reports count only in the dark; a broken streetlight is no problem at noon |
| Same problem | 50 m | Lighting, CCTV or isolated reports of the same category this close are **one** problem: the newest counts, the others act as confirmations. Harassment reports are never merged, because each may be a separate incident |
| Fixed reports | — | Reports marked fixed no longer count. 2 users must say so, or the reporter, or an admin. Not for harassment. Admins can reopen (`004_report_fixes.sql`) |
| Report distance | 50 m from the route line | Counts only if within this distance |
| Risk scale `k` | 2 | `100 × (1 − e^(−k × totalRisk / 100))`. Route length plays no part, so a longer route can't make the same danger look smaller; each further problem adds a bit less, so bad routes can still be compared |
| Data confidence | Low / Medium / High | How much is known, shown beside the score and never changing it. Covered = share of the route with a report within 250 m or a rating on the same road, from the last 90 days. High: ≥ 60%, ≥ 5 items, all street data loaded. Medium: ≥ 25%, ≥ 2 items |
| Base score | 60 | Where a route with no reports and no known safety features starts |
| Police bonus | up to +10 | `10 × share of route within 500 m of a police station` |
| Activity bonus | up to +10 | `10 × share of route within 100 m of a shop, eatery, ATM, fuel pump, hospital or station`. **At night only places known to be open at the departure time (or 24/7) count**; by day/evening, places not known to be closed count. Uses the OSM `opening_hours` tag (`src/lib/openingHours.js`). |
| Main-road bonus | up to +10 | In daylight: full +10 for **every** road, so a small road is as good as a main road unless people report a problem on it. In the dark: `10 × share of route within 30 m of a trunk, primary or secondary road` |
| Lighting bonus | up to +10 | In daylight (06:00–18:30): full +10. In the dark: `10 × average over the samples`: 1 if a street light (city light map) or a `lit=yes` road is within 30 m; 0 if the spot is inside the mapped zone (lights within 250 m on ≥ 3 of 4 sides) or tagged `lit=no`; otherwise the estimate 0.7 (`ASSUMED_LIT`) for every road, big or small. The estimate is measured: in the mapped zone 70% of main roads and 80% of residential streets have a light within 30 m |
| Street light data | RR Nagar zone | BBMP 2024 light map via OpenCity (public domain), imported with `npm run lights:import` into `public/streetlights/`. Poles listed without a light are left out. It shows where lights were installed, not whether they work, so "Poor lighting" reports still matter |
| Route-rating adjustment | −15 to +15 | From post-trip ratings on overlapping roads (within 25 m). Each rating's weight = overlap share × freshness. Average pulled towards 3★ by 1 "virtual" neutral rating. `adj = 15 × (avg − 3) / 2`. |
| Route around problems | ≤ 20 spots | When the routes pass problems with risk ≥ 1, one more route is requested that keeps out of a 120 m square around each (OpenRouteService `avoid_polygons`). Shown only if it scores ≥ 3 more and takes ≤ 1.5× the fastest time |
| Sampling step | 100 m | For all environment and rating coverage |
| Final score | `clamp(60 + police + activity + mainRoad + lighting + ratingAdj − riskPoints, 0, 100)` | Higher is safer |
| Score bands | green 70–100, amber 40–69, red < 40 | A green score with **Low** data confidence is shown grey as "Not enough data": nothing is known against the route, which is not the same as safe. Risky and Caution are always shown |

**Why a base of 60 and not 100?** With the original formula (`100 − risk + bonus`, capped at 100), every route without reports already scores 100, so bonuses only show when there are reports, and a dark, empty side street with no reports looks as safe as a busy lit main road. Starting at 60 and adding up to +40 for the environment means a route with no data is "Caution" (amber) at night, and the score reflects what is actually known about the street. `BASE_SCORE` is one constant in `config.js`.

### 7.2 Algorithm
1. Build a Turf `lineString` from the route's `[lng, lat]` points.
2. Compute `lengthKm`.
3. Merge duplicate **approved** reports of the same street problem. For each problem: `d = pointToLineDistance` (km). Include it if `d ≤ 0.05`.
4. `reportRisk = severity × freshness × timeMult × confirmationBoost` (0 for lighting in daylight). Save `{id, category, ageDays, confirmCount, risk}` for the explanation.
5. `riskPoints = 100 × (1 − e^(−k × totalRisk / 100))`.
6. Sample a point every 100 m (routes under 300 m: only start and end). For each sample check: police station within 500 m; a counted place within 100 m (night: open/24 h only); main road within 30 m; street light or lit road within 30 m (see Lighting bonus). Each bonus = `10 × share of samples` (lighting and main road = 10 in daylight).
7. Ratings: for each route rating, overlap = share of samples within 25 m of its line; weight = overlap × freshness; `avg = (Σ w·stars + 3) / (Σ w + 1)`; `ratingAdj = 15 × (avg − 3) / 2`.
8. `score = clamp(60 + bonuses + ratingAdj − riskPoints, 0, 100)`.
9. Return `{ score, lengthKm, durationMin, riskPoints, bonus{police, activity, mainRoad, lighting}, coverage{…}, ratingAdj, confidence{level, coverage, items, sampleItems}, factors[] }`.

### 7.3 Pseudocode
```
function scoreRoute(route, ctx, when):            // ctx = reports, OSM data, ratings (indexed once)
    line     = turf.lineString(route.coordinates)
    lengthKm = turf.length(line)
    total = 0
    for r in ctx.problems (approved reports, duplicates merged):
        if r.category == 'lighting' and not isDark(when): continue
        if turf.pointToLineDistance(point(r.lng, r.lat), line) <= 0.05:
            total += r.severity * 0.5 ** (ageDays(r) / 30)
                     * timeMult(when) * (1 + 0.1 * min(r.confirm_count, 5))
    riskPoints = 100 * (1 - exp(-K * total / 100))
    samples    = points every 100 m along the route
    police     = 10 * share(samples within 500 m of a police station)
    activity   = 10 * share(samples within 100 m of a place counted at `when`)
    mainRoad   = not isDark(when) ? 10 : 10 * share(samples within 30 m of a main road)
    lighting   = not isDark(when) ? 10 : 10 * average(lightingAt(sample))   // 1 lit, 0 dark, 0.7 unknown
    ratingAdj  = 15 * (shrunkWeightedAvgStars - 3) / 2   // 0 if no overlapping ratings
    score      = clamp(60 + police + activity + mainRoad + lighting + ratingAdj - riskPoints, 0, 100)
```

### 7.4 Worked example (illustrative only, don't quote in the demo)
*Risk part only; route A is checked by a unit test.*
Night departure (×1.6):

| | Route A (4.2 km, 12 min) | Route B (4.9 km, 14 min) |
|---|---|---|
| Reports | Isolated (10 d, 2 conf) 4.57; Harassment (5 d, 3 conf) 9.27; Lighting (20 d, 1 conf) 3.33 | Lighting (15 d, 2 conf) 4.07; CCTV (25 d, 0 conf) 1.80 |
| Total risk | 17.16 | 5.87 |
| riskPoints | 29.0 | 11.1 |
| Police coverage / bonus | 10% / +1.0 | 70% / +7.0 |
| **Score (base 60, no other bonuses)** | **≈ 32** | **≈ 56** |

The app recommends B: 0.7 km and about 2 minutes longer, but far safer.

### 7.5 "Why this route?" panel (main demo feature)
For each route, show the score, then "Starts at 60" and one line per factor. For example:
- "−9.3 points: harassment report 5 days ago, confirmed by 3 users, night-time"
- "+1.0 points: 10% of the route is within 500 m of a police station"
- "+4.0 points: 40% passes places open at this hour (or 24 h)"
- "+7.0 points: 70% is on main roads"
- "+6.0 points: 60% is on lit roads" (by day: "Daylight: the whole route counts as lit")
- "+2.1 points: 3 trip ratings on shared roads (avg 4.3★)"

The point value of a report = its share of riskPoints (`riskPoints × risk / totalRisk`). The panel also explains the data confidence, including how much of it is sample data.

### 7.6 Fastest ↔ safest slider
`blended = (1 − s) × timeScore + s × safetyScore`, where `s ∈ [0, 1]` and `timeScore = 100 × fastestDuration / routeDuration`. Recommend the route with the highest blended value, and show its extra km and minutes compared with the fastest route.

**Verdict:** one sentence above the routes compares the recommendation with the fastest route: it is fine, nobody has checked it, another route avoids N reported problems for M more minutes, or another route looks better because of its streets (`compareWithFastest` in `scoring.js`).

**Risky route warning:** if the selected route is red (< 40), a warning appears above "Start Ride Mode". If another route scores at least 5 points more, it shows that route's score and extra time with a "Switch" button. Routes adding up to 5 minutes (or 20% of the trip) are offered first. If none is clearly safer, it suggests going with someone or at another time. It never blocks the user or changes the recommendation (`riskWarning` in `scoring.js`).

**Risky stretches on the map:** parts of the selected route within 100 m of a problem that counts against it are orange (some risk) or red (higher risk), using the same risk values and departure time as the score (`riskStretches` in `scoring.js`).

**Already reported here:** when the pin and category match a report within 50 m from the last 30 days, the report form offers to confirm that one instead. Older reports aren't offered, because a fresh report is worth more. Harassment is never matched: each report may be a separate incident.

### 7.7 Edge cases
- **ORS returns only one route:** add a small detour via-point and request again. If there's still only one, show it and say "no alternative route found".
- **No reports nearby:** the score comes only from the base and the environment bonuses. Show "Not enough community data here".
- **OpenStreetMap data not loaded yet / Overpass down:** score without police, activity and main-road bonuses (daylight lighting still applies), show a notice, and keep retrying in the background. All routes in a search are affected equally, so the comparison stays fair.
- **Route under 300 m:** skip sampling and check only the start and end points.
- **Sample data:** label it clearly in the UI.

---

## 8. Ride Mode: trip monitoring, SOS and alerts

Ride Mode is for cabs (Rapido, Uber, Ola, auto, taxi), walking or anything else. All thresholds are in `TRIP` in `src/lib/config.js`; the monitoring logic is pure code in `src/lib/tripMonitor.js` (unit-tested in `tests/tripMonitor.test.js`) and runs **on the server** on every ping.

### 8.1 Trip lifecycle
| Status | Starts when | What happens |
|---|---|---|
| `active` | The user taps **Start ride** (ride type, vehicle number, optional driver name and number-plate photo, ETA) | Linked contacts get a Telegram message with the ride details, ETA, route score, plate photo and the **live tracking link**. The trip screen sends a location ping every 20 s (10 s after SOS) while it is open. |
| `reached` | The user taps **Reached safely** | Contacts get an "arrived" message; tracking stops; the user is asked to rate the route |
| `alerted` | The ETA has passed with no confirmation (found by cron) | One Telegram alert with the ride details and last known location goes to all linked contacts. The user can still tap "Reached safely" or "I'm OK, +15 min" (contacts are told). |
| `cancelled` | The user taps **End ride** | Tracking stops; contacts are told |

### 8.2 Safety checks during the ride
| Check | Rule | Then |
|---|---|---|
| **Route deviation** | 2 pings in a row more than **300 m from ALL suggested routes** (the chosen one and the alternatives, because the driver may reasonably take another suggested road). GPS fixes worse than 150 m are ignored. | Full-screen **"Are you OK?"** (sound + vibration) with a 2-minute countdown. "I'm OK" → no new deviation prompt for 5 min. |
| **Long stop** | Phone stays within 75 m for **more than 5 minutes** and is more than 300 m from the destination | Same "Are you OK?" prompt. "I'm OK" → the 5-minute timer restarts. |
| **No answer in 2 minutes** | Checked on the next ping, and by the cron job if the phone went quiet | One alert to all contacts (with the last location). If she later taps "I'm OK", contacts are told. |
| **Missed ETA** | Cron finds active trips past their ETA with `alert_sent = false` | One alert to all contacts (status `alerted`). A conditional database update guarantees it is raised **exactly once**, even if two cron runs overlap. |
| **Telegram fails** | The message stays in `alert_queue` | Every important message is saved per contact before sending and deleted once Telegram accepts it. The cron job sends leftovers again every 2 minutes for up to 1 hour, marked "Delayed message", unless it is no longer true (e.g. she has arrived). A contact could in rare cases get a message twice; that is better than not at all. |
| **SOS** | The user taps SOS (3-second countdown with Cancel, or "Send now"), or "I need help" on the "Are you OK?" screen | Immediately sends the location (Telegram message + map pin) and tracking link to all contacts. A second press within 15 s isn't sent twice. **SMS backup:** if sending fails, takes over 4 s, or not every contact is reached, one button per contact opens the phone's SMS app with a ready message (map link, time of the location, tracking link). Numbers are kept on the phone (`src/lib/sosSms.js`) and removed on logout. |

**Driver hand-off:** "Show driver" opens a full-screen map of the chosen route with the destination in large text. "Open in Google Maps" opens a Google Maps directions link to the destination through **up to 3 waypoints on the chosen route** (Google allows only 3 on phones); the waypoints are the points of the route farthest from the other suggested routes, so Google is forced onto our road. Opening Google Maps on the same phone pauses ARGUS tracking, and the app says so. **"Send route to driver"** shares only this Google Maps route link (WhatsApp or copy), never the tracking link, user name or live location. On the trip screen the two kinds of sharing are separate, labelled cards: **"For the driver: navigation only, does not show your live location"** (big map, Open in Google Maps, Send route to driver) and **"For your trusted contacts"** (copy tracking link, share on WhatsApp).

**Post-ride rating:** after "Reached safely", 1–5 stars + tags + private comment are saved to `route_ratings` with the chosen route minus **300 m at each end** (privacy); one rating per trip.

### 8.3 Serverless endpoints (`api/`)
Vercel's free Hobby plan allows **12 functions**, so all trip actions share one function, `api/trip/[action].js` (code in `api/_lib/tripActions.js`). 7 functions in total.

| Endpoint | Purpose |
|---|---|
| `POST /api/routes` | Proxy to ORS (hides the key); returns alternative routes |
| `POST /api/osm` | OpenStreetMap data for up to 4 map tiles from `osm_cache`; fetches missing or week-old tiles from Overpass within a 45 s budget, else returns them as `unavailable`/`stale` |
| `POST /api/trip/start` | Validate, simplify the routes, create the trip, message contacts the tracking link (and plate photo). 409 if a ride is already in progress. |
| `POST /api/trip/ping` | Save location; run the deviation / long-stop checks; escalate an unanswered check |
| `POST /api/trip/ok` | "I'm OK": close the check (tell contacts if they were already alerted) |
| `POST /api/trip/extend` | Add 5–120 min to the ETA (after a missed-ETA alert: back to `active`, contacts told) |
| `POST /api/trip/reached` | Mark reached, send the arrival message |
| `POST /api/trip/cancel` | End the ride, tell contacts |
| `GET /api/trip/track?token=…` | Public read-only data: name (first name only), ride details, route, last location, check/SOS state. After the ride ends: status only, **no location**. |
| `POST /api/sos` | Immediately send the location and tracking link to all contacts (with or without a trip) |
| `POST /api/contacts/test` | Send a test Telegram message to one linked contact |
| `GET /api/cron/check-trips` | Requires `x-cron-secret: <CRON_SECRET>` (or `Authorization: Bearer`); missed-ETA alerts, unanswered-check alerts, resends undelivered alerts, deletes trips (and plate photos) older than 7 days |
| `POST /api/telegram/webhook` | Requires Telegram's secret header; `/start <linkCode>` links the contact, `/stop` unlinks |

Every endpoint except `track`, `telegram/webhook` and `cron` checks the user's Supabase access token.

### 8.4 Linking a contact to Telegram
1. The user adds a contact (name, relation, optional phone). The database generates a `link_code`; the app shows `https://t.me/<BotUsername>?start=<link_code>`.
2. The user sends the link (WhatsApp, SMS, copy, or the phone's share sheet).
3. The contact opens it and presses **Start**. Telegram calls the webhook, which checks the secret header and stores `telegram_chat_id`. A link already used by another Telegram account is refused.
4. The contacts page refreshes every 5 s and shows the contact as **Linked**; "Send test message" checks it end to end. If a contact blocks the bot, the next message fails and the contact is marked unlinked.

The webhook secret is derived from the bot token (`sha256`), so there is no extra environment variable. `npm run telegram:webhook -- <APP_URL>` registers it. For local testing without deploying, `npm run telegram:poll` fetches bot messages and feeds them to the same webhook code, and `npm run cron:local` calls the cron endpoint every minute.

### 8.5 Honest limits (state these in the report and demo)
- A web page **cannot track location or trigger SOS when the phone is locked or the app is in the background**. The trip screen says "Keep ARGUS open during the ride" and keeps the screen awake (Screen Wake Lock API). The missed-ETA alert and the cron check of unanswered prompts cover part of the gap; the tracking page warns when the location is more than 2 minutes old.
- Opening Google Maps on the same phone pauses tracking (the app warns).
- Long stops can be normal (traffic, signals); the check only asks, it alerts only if there is no answer.
- Telegram alerts reach only contacts who pressed Start. Automatic SMS needs a paid service (future scope); the SOS SMS backup works without internet, but the user must press Send in the SMS app and have the ride screen open.
- Phone GPS needs HTTPS: on a phone, Ride Mode only works on the deployed site (or `localhost` on a laptop).
- **Never message the police automatically.** Provide a one-tap call to 112.

---

## 9. Screens

| Screen | Content | Module |
|---|---|---|
| Login / Register | Email + password | H |
| Home / Plan route | Source, destination, departure time, search, map | A |
| Route results | Routes on the map, score cards, Why panel, slider, Start Trip | A |
| Report unsafe spot | Map pin, category, comment, optional photo | B |
| Report detail | Photo, comment, Confirm button, status, sample badge | B |
| Start Ride (`/ride/new`) | Route choice, ride type, vehicle number, driver, plate photo, ETA, contact status, "Keep ARGUS open" | C |
| Active trip (`/trip/:id`) | Live map, ETA countdown, Reached Safely, Show driver, Open in Google Maps, share link, +15 min, End ride, "Are you OK?" overlay, **SOS** and **Call 112** fixed at the bottom | C |
| Ride Mode home (`/ride`) | Steps, recent rides; jumps to the ongoing ride | C |
| Trusted contacts (`/contacts`) | Add contact, WhatsApp/SMS/copy link, Linked status, test message | C |
| Tracking page (public, `/track/:token`) | Route, live location, ride details, plate photo, alerts, Call 112, no login | C |
| Safe places map | Filters, markers, detail, add place, rate | D |
| Rights guide | Topic list, short pages, helpline cards, "what to do if…" | E |
| Support directory | Nearby police, hospitals, clinics, NGOs on a map and in a list | F |
| Admin: queues | Pending reports and places, approve or reject | G |
| Admin: statistics | Charts by category, area and week; CSV export | G |
| Profile / Settings | Privacy note, delete account, language | H |

**Design rules:**
- Mobile first, with one main action per screen.
- Use the green, amber and red score bands consistently.
- SOS and Call 112 are always visible on the active trip screen.
- Show a "Sample data" badge on seeded items.

---

## 10. Folder structure

```
argon/  (repo: Argus-)
  api/
    routes.js
    osm.js                 OpenStreetMap tiles from osm_cache (fetches from Overpass if missing)
    trip/[action].js       start | ping | ok | extend | reached | cancel | track (one function)
    sos.js
    contacts/test.js
    cron/check-trips.js
    telegram/webhook.js
    _lib/supabaseAdmin.js  _lib/telegram.js  _lib/auth.js  _lib/overpass.js
    _lib/tripActions.js  _lib/alerts.js   (trip actions, Telegram message texts)
  docs/
    ARGUS_HANDBOOK.md      (this file)
    validation.md          (results of section 13)
  public/                  icon.svg (logo) + generated PWA icons (npm run icons, config in pwa-assets.config.js)
  scripts/seedReports.js   seed / clear sample data (npm run seed, npm run seed:clear)
  scripts/sampleData.js    40 sample reports + 6 route ratings on demo-route streets
  scripts/fetchOsm.js      warm the OSM cache for the demo area (npm run osm:prefetch)
  scripts/scoreDemo.js     dev helper: day/night scores for saved routes
  scripts/checkRls.js      security checks against the real database (npm run check:rls)
  scripts/checkRide.js     end-to-end Ride Mode check against the dev server (npm run check:ride)
  scripts/telegramWebhook.js  register the bot webhook (npm run telegram:webhook -- <APP_URL>)
  scripts/telegramPoll.js  local dev: receive bot messages without a webhook (npm run telegram:poll)
  scripts/cronLocal.js     local dev: call the cron endpoint every minute (npm run cron:local)
  supabase/migrations/001_init.sql  002_ride_mode.sql
  src/
    components/  MapView, RouteCard, WhyPanel, SafetySlider, DepartureTime, AuthForm,
                 ReportForm, RideMap, EmergencyBar (SOS + 112), AreYouOk, DriverScreen,
                 RatingForm, RideSimulator (dev only), UpdatePrompt (PWA), PlaceCard, Navbar ...
    pages/       Login, Register, Home, Report, ReportDetail, Ride, RideStart, Trip, Track,
                 Contacts, Places, Rights, Support, Admin, AdminStats, Profile
    lib/         supabase.js, ors.js, nominatim.js, overpass.js (client for /api/osm),
                 scoring.js, config.js, geo.js, tiles.js, spatial.js, openingHours.js,
                 tripMonitor.js (deviation/stop checks, trim, Google Maps link), trips.js, contacts.js
    data/        helplines.json, rights/*.md
    hooks/       useAuth.jsx, useScoringData.js, useRideSensors.js (GPS, wake lock) ...
  tests/scoring.test.js  tests/openingHours.test.js  tests/tripMonitor.test.js
  .env.example
  .gitignore     (.env, node_modules, dist, .vercel)
  CLAUDE.md
```

### Environment variables (names only; values go in `.env` locally and in Vercel settings)
| Variable | Used by | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL` | browser | no |
| `VITE_SUPABASE_ANON_KEY` | browser | no (protected by RLS) |
| `SUPABASE_URL` | api | no |
| `SUPABASE_SERVICE_ROLE_KEY` | api only | **YES** |
| `ORS_API_KEY` | api only | **YES** |
| `TELEGRAM_BOT_TOKEN` | api only | **YES** |
| `VITE_TELEGRAM_BOT_USERNAME` | browser | no |
| `VITE_NOMINATIM_EMAIL` | browser (optional contact email for the Nominatim usage policy) | no |
| `CRON_SECRET` | api only | **YES** |
| `APP_BASE_URL` | api (for tracking links; e.g. `https://argus.vercel.app`; if empty, the request's own address is used, which is `localhost` in dev) | no |

---

## 11. Privacy, safety and ethics
- Collect location only during an active trip or when the user drops a pin. Show a short privacy note. The tracking page stops showing the location as soon as the ride ends.
- Delete trip data after 7 days, and let users delete their account.
- Contacts must agree; they can stop messages by blocking the bot.
- Moderate reports and photos before they appear. No names, phone numbers or faces in reports.
- Never present the score as a guarantee. Show: **"Score is an estimate based on community reports and may be incomplete."**
- Rights and support pages link to official sources and carry a **"not professional/legal advice"** note.
- The demo uses only clearly labelled sample data.

---

## 12. BUILD PLAN — phases and tasks (execute one by one)

Each phase ends with: **run → test by hand → explain → commit and push**.

**Order changed (Kiran's decision):** the PWA part of Phase 7 and the deployment (Phase 8) were done right after Phase 5, before Phase 6, so Ride Mode can be tested on a real phone. Order now: 1 → 5, PWA + 8, 6, rest of 7, 9.

### Phase 0: Prerequisites (Kiran does these by hand)
- [ ] Node.js LTS installed (`node -v`); Git installed (`git --version`)
- [ ] **Supabase** project created (region: Mumbai). Save the Project URL, anon key and service_role key.
- [ ] **OpenRouteService** account and API key
- [ ] **Telegram bot** created with @BotFather. Save the token and the bot username.
- [ ] **Vercel** account (sign in with GitHub)
- [ ] **cron-job.org** account
- [ ] This file saved at `docs/ARGUS_HANDBOOK.md`

### Phase 1: Project setup, map, search, routes (Module A, part 1)
- [ ] Vite + React + Tailwind + react-router + react-leaflet project in the repo root
- [ ] Folder structure (section 10), `.gitignore`, `.env.example`, `CLAUDE.md`
- [ ] Map centred on Bengaluru
- [ ] Source and destination search with Nominatim (on submit, with a result picker)
- [ ] `/api/routes` ORS proxy returning 2–3 alternatives (with the via-point fallback)
- [ ] Routes drawn in different colours, with distance and time shown
- **Test:** search two Bengaluru places and see 2–3 routes.

### Phase 2: Scoring engine (Module A, part 2, the core)
- [ ] `src/lib/config.js` with every constant from 7.1
- [ ] `src/lib/scoring.js` implementing 7.2 and the edge cases in 7.7
- [ ] `tests/scoring.test.js` covering section 13.1; all tests pass
- [ ] Score cards with colour bands; fastest and safest labels
- [ ] "Why this route?" panel (7.5)
- [ ] Fastest ↔ safest slider (7.6) showing extra km and minutes
- [ ] Departure-time selector feeding the time multiplier
- [ ] Temporary hardcoded sample reports, until Phase 3
- **Test:** night scores are lower than day scores; the Why panel lists the factors; the slider changes the recommendation.

### Phase 3: Supabase, auth, sample data, street environment
- [x] `supabase/migrations/001_init.sql`: all tables (incl. `route_ratings`), triggers, column grants and RLS from section 6, plus the storage bucket and `delete_sample_data()`
- [ ] Kiran runs the SQL in the Supabase SQL editor
- [x] Supabase client; Register, Login and Logout; protected routes; profile created on signup
- [ ] Kiran sets his `profiles.role` to `admin`
- [x] `scripts/seedReports.js` + `scripts/sampleData.js`: 40 approved sample reports (`is_sample = true`) on real streets used by six demo routes across Koramangala, Indiranagar, Majestic, Whitefield and Jayanagar, plus 6 sample route ratings; `npm run seed:clear` removes all sample data
- [x] Overpass fetch per map tile (police, hospitals, clinics, NGOs, open places, main roads, lit roads) via `/api/osm`, cached in `osm_cache`, with retry/backoff that never blocks route search; `npm run osm:prefetch`
- [x] Scoring uses the real reports, OSM environment bonuses (police max +10, activity, main roads, lighting) and route ratings
- **Test:** log in, search, and see scores computed from the seeded data, with environment and rating lines in the Why panel.

### Phase 4: Reports, moderation, heatmap (Modules B + G, part 1)
- [x] Report form: tap the map (or "Use my current location") to drop a pin, category, comment, optional photo (compressed to ≤ 1 MB in the browser, EXIF/GPS stripped, uploaded to the user's own folder in Supabase Storage)
- [x] Report detail page with a Confirm button (not own report, approved only, once only); admins can approve/reject here too
- [x] Admin queue (`/admin`): pending reports oldest first, approve or reject; "Recent decisions" tab to undo; pending count on the nav tab
- [x] Heatmap layer (Leaflet.heat 1.0) from approved reports only, intensity = severity × freshness × confirmations; on/off toggle
- [x] "Sample data" badges on report pins, detail page and admin cards; bottom tab bar (Plan route / Report / Admin)
- [x] `npm run check:rls`: 35 automated security checks against the real database (temporary users, cleaned up afterwards)
- **Test:** submit a report as a user, approve it as admin, and see it on the heatmap and in scores. A rejected report never appears.

### Phase 5: Ride Mode: trips, contacts, Telegram, SOS (Module C)
- [x] `supabase/migrations/002_ride_mode.sql`: ride columns and monitoring state on `trips`, `contacts.relation`, trips writable only by the api, one ongoing ride per user, private `ride-photos` bucket
- [ ] Kiran runs `002_ride_mode.sql` in the Supabase SQL editor
- [x] Contacts page: add contact (name, relation, phone), Telegram deep link with WhatsApp/SMS/copy/share, Linked status (auto-refresh), "Send test message", remove
- [x] `/api/telegram/webhook` (`/start <code>`, `/stop`, secret header) + `npm run telegram:webhook` / `npm run telegram:poll`
- [x] "Start Ride Mode" on the planner → Start Ride form: route, ride type (Rapido/Uber/Ola/auto/taxi/walk/other), vehicle number, driver name, number-plate photo, ETA picker → `/api/trip/start` → Telegram message with ride details + live tracking link
- [x] Active trip screen: live map, ETA countdown, Reached Safely, Show driver (big map), Open in Google Maps (route waypoints), share link, +15 min, End ride, **SOS** and **Call 112** always visible, "Keep ARGUS open" notice + screen wake lock; location ping every 20 s
- [x] Route deviation (> 300 m from all routes, 2 pings) and long stop (> 5 min away from destination) → "Are you OK?" → alert contacts if no answer in 2 min
- [x] Public `/track/:token` page (polling every 15 s), no location after the ride ends
- [x] `/api/sos`; `/api/cron/check-trips` with `CRON_SECRET` (missed ETA once, unanswered checks once, delete trips > 7 days) + `npm run cron:local`
- [x] **Rate this route** after "Reached safely": stars + tags → `route_ratings` with ~300 m trimmed at each end; one rating per trip
- [x] `tests/tripMonitor.test.js` (18 tests); `npm run check:rls` now 46 checks; `npm run check:ride` end-to-end ride check
- **Needs the deployed site (Phase 8):** testing on a phone (GPS needs HTTPS), contacts opening the tracking link on their phones, the Telegram webhook (locally use `npm run telegram:poll`), cron-job.org (locally use `npm run cron:local`).
- **Test:** link yourself as a contact; start a 2-minute trip; do nothing; get **one** alert. SOS works. The tracking link opens without login.

### Phase 6: Rights guide, helplines, support directory, safe places (Modules E, F, D)
- [x] `helplines.json` and a Helplines page with tap-to-call
- [x] Rights pages (FIR, Zero FIR, POSH, cyber harassment) with official links, current 2024 law names and a disclaimer
- [x] "What to do if…" short step flows (for example: being followed, online harassment)
- [x] Support directory: police, hospitals, clinics and NGOs from the Overpass cache, on a map and in a list
- [x] Safe places: add a place, rate it 1–5 (one rating per user), filter by type, admin approval
- **Kiran:** verify every number and legal statement against official sources.

### Phase 7: Admin statistics, PWA, polish (Modules G, H)
- [x] Admin statistics with Chart.js: reports by category, by area and by week
- [x] CSV export of reports
- [x] Places approval queue in the admin panel
- [x] PWA: manifest, icons, installable (vite-plugin-pwa), update prompt (done early, with Phase 8)
- [x] Privacy note, score disclaimer, delete account, automatic deletion of trips older than 7 days (in the cron job)
- [x] Mobile layout check on every page
- [ ] (Stretch) Kannada language switch

### Phase 8: Deploy (done before Phase 6)
- [x] `vercel.json`: Vite framework, `dist` output, 7 functions (osm and cron get 60 s), security + cache headers (`/api` no-store, `sw.js` always revalidated, `/assets` immutable), SPA rewrite that leaves `/api/` alone
- [x] PWA (from Phase 7) and `npm run telegram:webhook -- <URL> [--print]`
- [ ] Kiran: steps A–F below
- [ ] Finish the Phase 5 tests on the live site (checklist G)

**A. Import the repo in Vercel**
1. vercel.com → **Add New… → Project** → import `kiranmgowda0105-max/Argus-` (allow Vercel access to the repo if asked).
2. Project name: e.g. `argus-bengaluru` → the address becomes `https://argus-bengaluru.vercel.app`. Framework, build command and output folder come from `vercel.json` (Vite, `npm run build`, `dist`).
3. **Environment Variables** (all environments). Values are the same as in the local `.env`; you can paste the whole `.env` into the first Key field and Vercel splits it (then delete the empty `APP_BASE_URL` row).

| Name | Where the value comes from |
|---|---|
| `VITE_SUPABASE_URL` | Supabase → Project Settings → Data API → Project URL |
| `SUPABASE_URL` | the same Project URL |
| `VITE_SUPABASE_ANON_KEY` | Supabase → Project Settings → API Keys → **Publishable** key (`sb_publishable_…`) |
| `SUPABASE_SERVICE_ROLE_KEY` | same page → **Secret** key (`sb_secret_…`) — secret |
| `ORS_API_KEY` | openrouteservice / HeiGIT account dashboard → API key — secret |
| `TOMTOM_API_KEY` | developer.tomtom.com dashboard → API key — secret (optional: traffic in driving times) |
| `TELEGRAM_BOT_TOKEN` | Telegram @BotFather → /mybots → your bot → API Token — secret |
| `VITE_TELEGRAM_BOT_USERNAME` | bot username without `@` |
| `CRON_SECRET` | the long random string in `.env` (also used by cron-job.org) — secret |
| `VITE_NOMINATIM_EMAIL` | optional: contact email for Nominatim |
| `APP_BASE_URL` | **after the first deploy** (step B) |

4. **Deploy.** `VITE_*` values are built into the page, so any change to them needs a redeploy.

**B. APP_BASE_URL** — Project → Settings → Domains: copy the production address (`https://argus-bengaluru.vercel.app`, not the long per-deployment address, which Vercel protects with a login). Settings → Environment Variables → add `APP_BASE_URL` = that address, no trailing slash. Deployments → latest → ⋯ → **Redeploy**. Tracking links and alert messages use it.

**C. Supabase Auth URLs** — Supabase → Authentication → URL Configuration: **Site URL** = `https://argus-bengaluru.vercel.app`; **Redirect URLs**: add `https://argus-bengaluru.vercel.app/**` (keep `http://localhost:5173/**` for development). Confirmation emails then open the live site.

**D. Telegram webhook** — stop `npm run telegram:poll` if it is running, then on the laptop: `npm run telegram:webhook -- https://argus-bengaluru.vercel.app` (prints `✓ @<bot> now sends messages to …/api/telegram/webhook`). To do it in a browser instead: `npm run telegram:webhook -- https://argus-bengaluru.vercel.app --print` prints the exact `https://api.telegram.org/bot<TOKEN>/setWebhook?url=…&secret_token=…` URL to open (it contains the token: don't share it). A URL **without** `secret_token` will not work, because the webhook refuses calls without Telegram's secret header. Check with `npm run telegram:webhook -- --info` (no `last_error_message`). While the webhook is set, `telegram:poll` can't be used.

**E. cron-job.org** — Create cronjob: URL `https://argus-bengaluru.vercel.app/api/cron/check-trips`; schedule **every 2 minutes** (crontab `*/2 * * * *`); Advanced → request method **GET**, header `x-cron-secret` = the `CRON_SECRET` value; notify on failure; save → **Test run** → expect status 200 and `{"etaAlerts":0,"checkAlerts":0,"deleted":0,"errors":[]}` (401 = wrong header). This also keeps the free Supabase project from pausing.

**F. Install on Android** — open the address in **Chrome** → log in → **Install app** (banner, or ⋮ menu → Install app / Add to home screen → Install). Open ARGUS from the home-screen icon (full screen, no address bar). On the first ride allow location ("While using the app"). Keep ARGUS open on screen during rides.

**G. Live test checklist**
1. Site opens over https; register → the confirmation email opens the live site; log in.
2. Route search shows 2–3 scored routes and street data loads (ORS + Overpass work from Vercel).
3. Submit a report with a photo, approve it as admin, see it on the heatmap.
4. Contacts → open the link on a phone → **Start** in Telegram → card turns **Linked** → test message arrives.
5. App installs on Android and opens full screen with the ARGUS icon.
6. On the phone, start a short **Walk** ride → Telegram message with ride details and tracking link; the link opens on another phone **without login** and the dot moves.
7. Stand still for 5+ minutes away from the destination → "Are you OK?"; don't answer → one alert after 2 minutes.
8. Start a 2-minute ride and do nothing → **exactly one** missed-ETA alert within about 4 minutes (cron-job.org history shows 200s).
9. SOS → message + map pin to contacts; Call 112 opens the dialler (don't call).
10. "Send route to driver" → link opens Google Maps with the route, no tracking link in it.
11. Reached safely → arrival message; rate the route; tracking page now shows "reached" and no location.
12. Airplane mode → the installed app still opens (data fails, Call 112 works).
13. After the next push, reopen the app → "New version available — Refresh".

### Phase 9: Testing, validation, demo
- [ ] Device tests: 2 phones, 2 browsers, mobile data and Wi-Fi
- [ ] Route validation (13.2) and ablation test (13.3), with results in `docs/validation.md`
- [ ] Demo script: the order of screens to show the guide
- [ ] Final README: what it is, the stack, how to run it, the live link, limitations

---

## 13. Testing and validation

### 13.1 Unit tests (Vitest)
- A report on the route is counted; a report 60 m away is not.
- Ages of 0, 30 and 60 days give weights 1, 0.5 and 0.25.
- Night gives higher risk than day for the same report.
- The score is always between 0 and 100; a route with every bonus reaches 100.
- A route with no reports and no environment data scores the base (60) at night, 80 by day (daylight).
- The confirmation boost is capped at +50%.
- Police within 500 m, main roads within 30 m, lit roads within 30 m are counted correctly; a main road 60 m away is not.
- At night only open/24 h places count as activity; places closed at the departure time never count.
- Good ratings on the same roads add points, bad ones subtract; non-overlapping ratings have no effect; overlap and age reduce the effect; the adjustment never exceeds ±15.
- The `opening_hours` reader handles 24/7, day ranges, `off`, split hours and hours past midnight (`tests/openingHours.test.js`).

### 13.2 Route validation
Use 5 real Bengaluru source and destination pairs, each run for a day and a night departure:

| Pair | Time | Fastest km/min/score | Safest km/min/score | Extra km | Extra min | Score gain |
|---|---|---|---|---|---|---|

**Finding to report:** how much extra distance and time buys how much safety, and whether the safest route changes between day and night.

### 13.3 Ablation test
| Variant | Change | Record |
|---|---|---|
| Full model | none | baseline scores and chosen route |
| No time multiplier | 1.0 always | does the day/night difference disappear? |
| No freshness decay | age factor 1 | do old reports distort the routes? |
| No police bonus | bonus 0 | how many recommendations change? |
| No environment bonuses | activity, main road, lighting = 0 | how much do street features change the choice? |
| No route ratings | adjustment 0 | effect of user reviews |
| No confirmations | boost 1 | effect on scores |

### 13.4 Functional tests
- A missed check-in alert arrives **exactly once**. Automated (with fast-forwarded time) by `npm run check:ride`: start, pings, deviation and long-stop prompts, 2-minute timeout, missed ETA once, SOS, reached, privacy of the tracking page, rating trim, 7-day deletion.
- Rejected reports never appear on the map or in scores.
- The tracking link works without login and shows the last location.
- RLS: a normal user cannot read other users' trips or approve reports. Automated by `npm run check:rls` (46 checks: profiles, reports, confirmations, moderation, trips (no browser writes, one ongoing ride), contacts (no fake Telegram link), route ratings, sample-data cleanup, report and number-plate photo storage).

---

## 14. Limitations and future scope

**Limitations (say these before the guide asks):**
- No reliable location tracking or SOS when the screen is locked or ARGUS is in the background (web limitation); the user must keep ARGUS open.
- The demo uses 40 labelled sample reports; real data needs real users over time.
- The weights are design assumptions tuned by testing, not validated against crime data.
- Police patrol schedules aren't public, so only station locations are used.
- Free-tier API rate limits (Nominatim, ORS, Overpass, Supabase).

**Future scope:**
- Capacitor native app for background location, shake-to-SOS, offline SMS and push notifications.
- Graph-based safest-path routing (Dijkstra or A* on the street network) instead of choosing among alternatives.
- PostGIS-based spatial queries on the server.
- ML risk prediction once enough verified data exists.
- Commute buddy matching, an anonymous support forum, and Kannada and Hindi.
- Partnerships with colleges or NGOs for verified data.

---

## 15. Questions the guide may ask

| Question | Short answer |
|---|---|
| Safe-route apps already exist. What's new? | A transparent, time-aware, moderated scoring model with measured validation on Bengaluru routes, plus a broader support platform on a free open-source stack. |
| Is this machine learning? | No. It's a weighted spatial risk model, which is explainable and defensible. ML is future scope. |
| How do you stop fake reports? | Admin approval, confirmations from other users and freshness decay. |
| What if nobody reports anything in an area? | The score then comes from the street itself: police nearby, open shops and places, main roads and lighting from OpenStreetMap. The app also shows "not enough community data". |
| How do you know if a street is lit or busy at night? | OpenStreetMap `lit` tags and road types (main roads are assumed lit unless tagged otherwise), and `opening_hours` of shops and eateries: at night only places open at that hour or 24/7 count. These are proxies, stated as assumptions. |
| Can one bad review ruin a route's score? | No. Ratings are weighted by how much of the route they overlap and by age, and the average is pulled towards neutral, so it takes several consistent ratings to reach the ±15 limit. |
| Why a PWA and not an Android app? | It fits the time and zero budget. Capacitor is the next phase for background location. |
| How accurate are the weights? | They're design assumptions tuned by testing; the ablation test shows how much each factor matters. |
| How does ARGUS know a cab went the wrong way? | Every 20 s the phone sends its location. If it is more than 300 m from **all** suggested routes for two pings in a row, the app asks "Are you OK?"; no answer in 2 minutes alerts the contacts. Two pings and the 300 m margin avoid false alarms from GPS jumps. |
| What if the phone is switched off or locked? | Pings stop, but the server's cron job still alerts contacts when the ETA passes or an "Are you OK?" goes unanswered, and the tracking page shows how old the last location is. |
| Why not alert the police automatically? | There's no public integration, and false alerts have consequences, so we offer a one-tap 112 call and the nearest station. |
| Is user data safe? | Location is collected only during trips, trips are deleted after 7 days, contacts consent, RLS protects every table, and secrets stay server-side. |
| Why Supabase instead of Firebase? | One free service for auth, a SQL database, file storage and realtime. Firebase Storage now needs a paid plan, and SQL makes admin statistics and CSV export simpler. |

## Simulation page

Simulation (`/demo`, public, "Simulation" button in the top bar): 10 steps on one saved ride (Vijayanagar to Ullal). `src/data/demoRide.json` holds real routes + street data and made-up reports/ratings (`is_sample`), built by `npm run demo:build` (ORS + `osm_cache`); `src/lib/demoRide.js` scores them with the real engine at a fixed time. It must never call `/api`, send a message or open `tel:`, so it does not use the real EmergencyBar/AreYouOk. Tests: `tests/demoRide.test.js`.
