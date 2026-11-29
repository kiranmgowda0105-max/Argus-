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
- nearby police stations

It shows the **fastest and safest routes side by side** and explains why one is safer. It also supports the user during the trip and alerts trusted contacts if she doesn't confirm she arrived.

Around the route planner, the platform adds a **safe places map**, a **legal rights guide with helplines**, and a **directory of nearby support services**. All of them share the same map, login and database.

**One-line summary:** ARGUS scores each route using reports, time of day and police presence, explains the score, recommends the safest route, and alerts trusted contacts if the user does not arrive.

### Core user journey
1. The user logs in and enters a source and destination, plus an optional departure time.
2. The system fetches 2–3 alternative routes and scores each out of 100.
3. The user sees the fastest and safest routes on a map, with a **"Why this route?"** explanation and a **fastest ↔ safest slider**.
4. The user starts the trip with an ETA, and trusted contacts get a **tracking link**.
5. The user taps **"Reached safely"**. If she doesn't by the ETA, contacts are **alerted automatically**.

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
| **C. Trip monitoring and SOS** | Start trip with ETA; tracking link for contacts; "Reached safely"; missed check-in alert via Telegram; SOS with live location; one-tap call to 112 | **Must** |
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
| Routing | **OpenRouteService (ORS)** Directions API, profile `foot-walking` or `driving-car`, `alternative_routes` | Called **through `/api/routes`** so the key stays secret. ORS alternative routes have distance limits, so check the docs. |
| Spatial maths | **Turf.js** | pointToLineDistance, length, along (sampling) |
| Police and services data | **Overpass API** (OSM) | Query once per area and cache in the `osm_cache` table; refresh weekly |
| Auth | **Supabase Auth** (email + password) | |
| Database | **Supabase Postgres** with **Row Level Security** | |
| Photo storage | **Supabase Storage** bucket `report-photos` | Compress images client-side to ≤ 1 MB |
| Live tracking | **Supabase Realtime** (or polling every 15 s as a fallback) | |
| Backend | **Vercel serverless functions** (`api/` folder) | Trips, SOS, Telegram webhook, cron check, ORS proxy |
| Scheduler | **cron-job.org** calling `/api/cron/check-trips` every 2 minutes with a secret header | Also keeps the Supabase free project from pausing |
| Alerts | **Telegram Bot API** | Each contact must press **Start** on the bot once |
| Free fallback sharing | `wa.me` and `sms:` links | No paid SMS |
| Charts | **Chart.js** (react-chartjs-2) | Admin statistics |
| PWA | **vite-plugin-pwa** | Installable |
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
1. The user types the source and destination, and Nominatim returns coordinates.
2. The app calls `/api/routes`, which calls ORS and returns 2–3 alternative routes.
3. The app loads approved reports and cached police stations for the area from Supabase.
4. The scoring engine scores each route in the browser and builds the explanation list.
5. The map shows the routes, score cards, heatmap and "Why this route?" panel.

The backend uses the Supabase **service role key** (server-side only). The browser uses the **anon/publishable key** and is restricted by RLS.

---

## 6. Database (Supabase Postgres)

Use one SQL migration file: `supabase/migrations/001_init.sql`. Use `uuid` primary keys, `timestamptz` times and `double precision` for lat/lng.

| Table | Columns | Notes |
|---|---|---|
| `profiles` | id (= auth.users.id), name, email, role (`user` \| `admin`, default `user`), language (default `en`), created_at | Created by a trigger on signup; admin role set manually |
| `contacts` | id, user_id, name, phone (optional), telegram_chat_id, link_code (unique), linked_at, created_at | link_code is used once to connect Telegram |
| `reports` | id, lat, lng, category (`harassment` \| `isolated` \| `lighting` \| `cctv`), severity (number), comment, photo_url, created_by, created_at, status (`pending` \| `approved` \| `rejected`), confirm_count (default 0), is_sample (bool) | Only **approved** reports are used for scoring |
| `report_confirmations` | report_id, user_id, created_at; **primary key (report_id, user_id)** | Users can't confirm their own report or confirm twice; a trigger updates confirm_count |
| `places` | id, name, type (`pg` \| `hostel` \| `cafe` \| `busstop` \| `atm` \| `other`), lat, lng, avg_safety, rating_count, created_by, status, created_at | Admin approves new places |
| `place_ratings` | id, place_id, user_id, score (1–5), tags (text[]), comment, created_at; **unique (place_id, user_id)** | A trigger updates avg_safety and rating_count |
| `osm_cache` | area_key, type (`police` \| `hospital` \| `clinic` \| `ngo`), items (jsonb `[{name, lat, lng}]`), fetched_at; **primary key (area_key, type)** | Cache of Overpass results |
| `trips` | id, user_id, source_name, dest_name, route_geometry (jsonb, simplified), started_at, eta, status (`active` \| `reached` \| `alerted` \| `cancelled`), last_lat, last_lng, last_ts, share_token (long random, unique), alert_sent (bool, default false) | Delete after 7 days |
| `score_logs` | id, route_id, factors (jsonb), score, created_at | Optional; for validation |

**Storage:** bucket `report-photos`. Any logged-in user can upload; photos are public to read only once the report is approved (or simply public, with admin moderation).

**Row Level Security (must be enabled on every table):**
- Logged-in users can **insert** reports, confirmations, places and ratings for themselves.
- Users can **read** only `approved` reports and places, plus their own pending ones.
- Only **admins** (`profiles.role = 'admin'`) can change `status` or read all pending items.
- Users can read and write only **their own** trips and contacts.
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
| Report distance | 50 m from the route line | Counts only if within this distance |
| Risk scale `k` | 10 | Risk per km → points out of 100 |
| Police bonus | up to +15 | `15 × share of route within 500 m of a police station` |
| Sampling step | 100 m | For police coverage |
| Final score | `clamp(100 − riskPoints + policeBonus, 0, 100)` | Higher is safer |
| Score bands | green 70–100, amber 40–69, red < 40 | |

### 7.2 Algorithm
1. Build a Turf `lineString` from the route's `[lng, lat]` points.
2. Compute `lengthKm`.
3. For each **approved** report: `d = pointToLineDistance` (km). Include it if `d ≤ 0.05`.
4. `reportRisk = severity × freshness × timeMult × confirmationBoost`. Save `{id, category, ageDays, confirmCount, risk}` for the explanation.
5. `riskPoints = min(100, k × totalRisk / lengthKm)`.
6. Sample a point every 100 m. `coverage` = share of samples within 0.5 km of any police station. `policeBonus = 15 × coverage`.
7. `score = clamp(100 − riskPoints + policeBonus, 0, 100)`.
8. Return `{ score, lengthKm, durationMin, riskPoints, policeBonus, coverage, factors[] }`.

### 7.3 Pseudocode
```
function scoreRoute(route, reports, stations, when):
    line     = turf.lineString(route.coordinates)
    lengthKm = turf.length(line)
    factors  = []; total = 0
    for r in reports where r.status == "approved":
        d = turf.pointToLineDistance(point(r.lng, r.lat), line)   // km
        if d <= 0.05:
            risk = r.severity * 0.5 ** (ageDays(r) / 30)
                   * timeMult(when) * (1 + 0.1 * min(r.confirm_count, 5))
            total += risk
            factors.push({ id: r.id, category: r.category, risk })
    riskPoints = min(100, K * total / lengthKm)
    coverage   = share of points every 100 m within 0.5 km of a station
    bonus      = 15 * coverage
    score      = clamp(100 - riskPoints + bonus, 0, 100)
    return { score, lengthKm, factors, bonus, riskPoints }
```

### 7.4 Worked example (illustrative only, don't quote in the demo)
Night departure (×1.6):

| | Route A (4.2 km, 12 min) | Route B (4.9 km, 14 min) |
|---|---|---|
| Reports | Isolated (10 d, 2 conf) 4.57; Harassment (5 d, 3 conf) 9.27; Lighting (20 d, 1 conf) 3.33 | Lighting (15 d, 2 conf) 4.07; CCTV (25 d, 0 conf) 1.80 |
| Total risk / per km | 17.16 / 4.09 | 5.87 / 1.20 |
| riskPoints | 40.9 | 12.0 |
| Police coverage / bonus | 10% / +1.5 | 70% / +10.5 |
| **Score** | **≈ 61** | **≈ 98.5** |

The app recommends B: 0.7 km and about 2 minutes longer, but far safer.

### 7.5 "Why this route?" panel (main demo feature)
For each route, show the score, then one line per factor. For example:
- "−9.3 points: harassment report 5 days ago, confirmed by 3 users, night-time"
- "+1.5 points: 10% of the route is near a police station"

The point value of a report = its share of riskPoints (`k × risk / lengthKm`, scaled down if riskPoints was capped at 100).

### 7.6 Fastest ↔ safest slider
`blended = (1 − s) × timeScore + s × safetyScore`, where `s ∈ [0, 1]` and `timeScore = 100 × fastestDuration / routeDuration`. Recommend the route with the highest blended value, and show its extra km and minutes compared with the fastest route.

### 7.7 Edge cases
- **ORS returns only one route:** add a small detour via-point and request again. If there's still only one, show it and say "no alternative route found".
- **No reports nearby:** the score comes only from the police bonus. Show "Not enough community data here".
- **Route under 300 m:** skip sampling and check only the start and end points.
- **Sample data:** label it clearly in the UI.

---

## 8. Trip monitoring, SOS and alerts

### 8.1 Trip lifecycle
| Status | Starts when | What happens |
|---|---|---|
| `active` | The user taps Start Trip and picks an ETA | Contacts get the tracking link; the app sends location pings every 30 s while the page is open |
| `reached` | The user taps "Reached safely" | Contacts get an "arrived" message; tracking stops |
| `alerted` | The ETA has passed with no confirmation (found by cron) | A Telegram alert with the last known location goes to all linked contacts, **once** |
| `cancelled` | The user cancels | Tracking stops; optional message to contacts |

### 8.2 Serverless endpoints (`api/`)
| Endpoint | Purpose |
|---|---|
| `POST /api/routes` | Proxy to ORS (hides the key); returns alternative routes |
| `POST /api/trip/start` | Create the trip, generate share_token, send the tracking link to contacts |
| `POST /api/trip/ping` | Save the last location and timestamp |
| `POST /api/trip/reached` | Mark the trip reached and send the arrival message |
| `POST /api/trip/cancel` | Cancel the trip |
| `GET /api/trip/track?token=…` | Public read-only data: route, last location, status |
| `POST /api/sos` | Immediately send a live location link (Google Maps / OSM link) to all contacts |
| `GET /api/cron/check-trips` | Requires the `CRON_SECRET` header; finds active trips past their ETA where `alert_sent = false`, alerts contacts, sets `alert_sent = true` and status `alerted` |
| `POST /api/telegram/webhook` | Receives `/start <linkCode>` and stores the chat id on the matching contact |

Every endpoint except `track` and `telegram/webhook` checks the user's Supabase access token.

### 8.3 Linking a contact to Telegram
1. The user adds a contact, and the app generates a `link_code` and the link `https://t.me/<BotUsername>?start=<link_code>`.
2. The user sends the link to the contact (copy, WhatsApp or SMS share buttons).
3. The contact opens it and presses **Start**. Telegram calls the webhook, and the webhook stores `telegram_chat_id`.
4. The app shows the contact as **Linked**. Add a "Send test message" button.

### 8.4 Honest limits (state these in the report and demo)
- A web page **cannot track location or trigger SOS when the phone is locked**. The missed check-in alert covers part of this gap.
- Telegram alerts reach only contacts who started the bot.
- Automatic SMS needs a paid service (future scope). The free `wa.me` and `sms:` share links are a manual option.
- **Never message the police automatically.** Provide a one-tap call to 112 and show the nearest police station.

---

## 9. Screens

| Screen | Content | Module |
|---|---|---|
| Login / Register | Email + password | H |
| Home / Plan route | Source, destination, departure time, search, map | A |
| Route results | Routes on the map, score cards, Why panel, slider, Start Trip | A |
| Report unsafe spot | Map pin, category, comment, optional photo | B |
| Report detail | Photo, comment, Confirm button, status, sample badge | B |
| Active trip | ETA countdown, Reached Safely, **SOS**, **Call 112** (always visible) | C |
| Trusted contacts | Add contact, Telegram link status, test message | C |
| Tracking page (public) | Route and last location, no login | C |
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
    trip/start.js  trip/ping.js  trip/reached.js  trip/cancel.js  trip/track.js
    sos.js
    cron/check-trips.js
    telegram/webhook.js
    _lib/supabaseAdmin.js  _lib/telegram.js  _lib/auth.js
  docs/
    ARGUS_HANDBOOK.md      (this file)
    validation.md          (results of section 13)
  public/                  manifest icons
  scripts/seedReports.js   40 sample reports around 5 Bengaluru areas
  supabase/migrations/001_init.sql
  src/
    components/  MapView, RouteCard, WhyPanel, SafetySlider, ReportForm,
                 PlaceCard, ContactList, SOSButton, Navbar ...
    pages/       Login, Register, Home, RouteResults, Report, ReportDetail,
                 Trip, Track, Contacts, Places, Rights, Support, Admin,
                 AdminStats, Profile
    lib/         supabase.js, ors.js, nominatim.js, overpass.js,
                 scoring.js, config.js, geo.js
    data/        helplines.json, rights/*.md
    hooks/       useAuth.js, useReports.js ...
  tests/scoring.test.js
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
| `CRON_SECRET` | api only | **YES** |
| `APP_BASE_URL` | api (for tracking links) | no |

---

## 11. Privacy, safety and ethics
- Collect location only during an active trip or when the user drops a pin. Show a short privacy note.
- Delete trip data after 7 days, and let users delete their account.
- Contacts must agree; they can stop messages by blocking the bot.
- Moderate reports and photos before they appear. No names, phone numbers or faces in reports.
- Never present the score as a guarantee. Show: **"Score is an estimate based on community reports and may be incomplete."**
- Rights and support pages link to official sources and carry a **"not professional/legal advice"** note.
- The demo uses only clearly labelled sample data.

---

## 12. BUILD PLAN — phases and tasks (execute one by one)

Each phase ends with: **run → test by hand → explain → commit and push**.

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

### Phase 3: Supabase, auth and sample data
- [ ] `supabase/migrations/001_init.sql`: all tables, triggers and RLS from section 6, plus the storage bucket
- [ ] Kiran runs the SQL in the Supabase SQL editor
- [ ] Supabase client; Register, Login and Logout; protected routes; profile created on signup
- [ ] Kiran sets his `profiles.role` to `admin`
- [ ] `scripts/seedReports.js`: 40 approved sample reports (`is_sample = true`) around 5 Bengaluru areas (for example Koramangala, Indiranagar, Majestic, Whitefield, Jayanagar)
- [ ] Overpass police-station fetch with caching in `osm_cache`
- [ ] Scoring uses the real reports and police stations
- **Test:** log in, search, and see scores computed from the seeded data, with the police bonus in the Why panel.

### Phase 4: Reports, moderation, heatmap (Modules B + G, part 1)
- [ ] Report form: tap the map to drop a pin, category, comment, optional photo (compressed, Supabase Storage)
- [ ] Report detail page with a Confirm button (not own report, once only)
- [ ] Admin queue: approve or reject pending reports (admin only)
- [ ] Heatmap layer (Leaflet.heat) from approved reports only
- [ ] "Sample data" badges
- **Test:** submit a report as a user, approve it as admin, and see it on the heatmap and in scores. A rejected report never appears.

### Phase 5: Trips, contacts, Telegram, SOS (Module C)
- [ ] Contacts page with a link_code, Telegram deep link, WhatsApp/SMS share and a Linked status
- [ ] `/api/telegram/webhook`
- [ ] Start Trip (from route results) with an ETA picker → `/api/trip/start`
- [ ] Active trip screen: countdown, Reached Safely, Cancel, **SOS**, **Call 112**; location ping every 30 s
- [ ] Public `/track/:token` page (Realtime, or polling every 15 s)
- [ ] `/api/sos`
- [ ] `/api/cron/check-trips` with `CRON_SECRET`, alerting once
- [ ] "Send test message" button for contacts
- **Note:** Telegram needs a public URL, so the full test may happen after Phase 8.
- **Test:** link yourself as a contact; start a 2-minute trip; do nothing; get **one** alert. SOS works. The tracking link opens without login.

### Phase 6: Rights guide, helplines, support directory, safe places (Modules E, F, D)
- [ ] `helplines.json` and a Helplines page with tap-to-call
- [ ] Rights pages (FIR, Zero FIR, POSH, cyber harassment) with official links, current 2024 law names and a disclaimer
- [ ] "What to do if…" short step flows (for example: being followed, online harassment)
- [ ] Support directory: police, hospitals, clinics and NGOs from the Overpass cache, on a map and in a list
- [ ] Safe places: add a place, rate it 1–5 (one rating per user), filter by type, admin approval
- **Kiran:** verify every number and legal statement against official sources.

### Phase 7: Admin statistics, PWA, polish (Modules G, H)
- [ ] Admin statistics with Chart.js: reports by category, by area and by week
- [ ] CSV export of reports
- [ ] Places approval queue in the admin panel
- [ ] PWA: manifest, icons, installable (vite-plugin-pwa)
- [ ] Privacy note, score disclaimer, delete account, automatic deletion of trips older than 7 days (in the cron job)
- [ ] Mobile layout check on every page
- [ ] (Stretch) Kannada language switch

### Phase 8: Deploy
- [ ] Import the GitHub repo into Vercel; add every environment variable from section 10
- [ ] Add the Vercel URL in Supabase → Authentication → URL Configuration
- [ ] Set the Telegram webhook: `https://api.telegram.org/bot<TOKEN>/setWebhook?url=<APP_URL>/api/telegram/webhook`
- [ ] cron-job.org: call `<APP_URL>/api/cron/check-trips` every 2 minutes with the `CRON_SECRET` header
- [ ] Finish the Phase 5 tests on the live site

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
- The score is always between 0 and 100.
- A route with no reports and no police coverage scores 100.
- The confirmation boost is capped at +50%.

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
| No confirmations | boost 1 | effect on scores |

### 13.4 Functional tests
- A missed check-in alert arrives **exactly once**.
- Rejected reports never appear on the map or in scores.
- The tracking link works without login and shows the last location.
- RLS: a normal user cannot read other users' trips or approve reports.

---

## 14. Limitations and future scope

**Limitations (say these before the guide asks):**
- No reliable location tracking or SOS when the screen is locked (web limitation).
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
| What if nobody reports anything in an area? | The police bonus gives a baseline, and the app shows "not enough community data". |
| Why a PWA and not an Android app? | It fits the time and zero budget. Capacitor is the next phase for background location. |
| How accurate are the weights? | They're design assumptions tuned by testing; the ablation test shows how much each factor matters. |
| Why not alert the police automatically? | There's no public integration, and false alerts have consequences, so we offer a one-tap 112 call and the nearest station. |
| Is user data safe? | Location is collected only during trips, trips are deleted after 7 days, contacts consent, RLS protects every table, and secrets stay server-side. |
| Why Supabase instead of Firebase? | One free service for auth, a SQL database, file storage and realtime. Firebase Storage now needs a paid plan, and SQL makes admin statistics and CSV export simpler. |
