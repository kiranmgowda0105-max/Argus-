// Every scoring constant lives here (handbook section 7.1).
// These are design assumptions tuned by testing, not values validated against crime data.
//
// score = clamp(BASE_SCORE + police + activity + mainRoad + lighting + ratings − riskPoints, 0, 100)

// --- Starting point ------------------------------------------------------
// A route with no reports and no known safety features starts here. The four environment
// bonuses (max 10 each) can lift a route to 100; reports pull it down.
export const BASE_SCORE = 60;

// --- Community reports (risk) ---------------------------------------------
// Base weight of a report, by category. Keep in sync with reports_before_insert() in 001_init.sql.
export const SEVERITY = {
  harassment: 5,
  isolated: 3,
  lighting: 3,
  cctv: 2,
};

export const CATEGORY_LABELS = {
  harassment: 'Harassment',
  isolated: 'Isolated stretch',
  lighting: 'Poor lighting',
  cctv: 'No working CCTV',
};

export const CATEGORY_HELP = {
  harassment: 'Catcalling, following, groping or threats',
  isolated: 'Empty stretch, no people or shops around',
  lighting: 'Dark street or broken streetlights',
  cctv: 'No cameras, or cameras not working',
};

// Map marker colours per category (not green/amber/red, which are kept for score bands).
export const CATEGORY_COLORS = { harassment: '#be123c', isolated: '#9333ea', lighting: '#ca8a04', cctv: '#475569' };

// A report loses half its weight every HALF_LIFE_DAYS: weight = 0.5 ^ (ageDays / HALF_LIFE_DAYS)
export const HALF_LIFE_DAYS = 30;

// Time of day multiplier, based on the planned departure time (or now), in local (Bengaluru) time.
export const TIME_BANDS = {
  night: { label: 'Night', from: 21, to: 5, mult: 1.6 }, // 21:00–05:00
  evening: { label: 'Evening', from: 17, to: 21, mult: 1.3 }, // 17:00–21:00
  day: { label: 'Day', mult: 1.0 },
};

// Hours when streets are dark in Bengaluru (sunset is about 17:50–18:50, sunrise 05:55–06:45).
// A "Poor lighting" report counts only then, and daylight gives the full lighting bonus outside them.
export const DARK = { from: 18.5, to: 6 }; // 18:30–06:00

// Confirmation boost: 1 + CONFIRM_STEP × min(confirmCount, CONFIRM_CAP)  → at most +50%
export const CONFIRM_STEP = 0.1;
export const CONFIRM_CAP = 5;

// A report counts only if it is within this distance of the route line.
export const REPORT_RADIUS_KM = 0.05; // 50 m

// Several reports of the same street problem within this distance are ONE problem: the newest one counts
// and the others act as confirmations. Harassment is left out: each report may be a separate incident.
export const SAME_PROBLEM_KM = 0.05; // 50 m
export const MERGE_CATEGORIES = ['lighting', 'cctv', 'isolated'];

// "Already reported here. Confirm it?" is offered only for reports newer than this. An older one has lost
// half its weight, so a new report is more useful than one more confirmation.
export const DUPLICATE_MAX_DAYS = 30;

// "Is this fixed?" (street problems only, i.e. MERGE_CATEGORIES): this many people must say so. The reporter
// or an admin is enough alone. Keep in sync with update_report_fix() in 004_report_fixes.sql.
export const FIX_VOTES = 2;

// Risky parts of a route on the map: the route within radiusKm of a problem that counts against it.
// Level by the summed risk of the problems there (severity × freshness × time × confirmations).
export const STRETCH = {
  radiusKm: 0.1,
  minRisk: 0.5, // fainter (old) problems are not coloured
  highRisk: 4,
  colors: { some: '#e08a00', high: '#d11a2a' },
};

// Risk → points: 100 × (1 − e^(−RISK_SCALE_K × totalRisk / 100)).
// Route length plays no part, so a longer route never makes the same danger look smaller. Each further
// problem adds a bit less, so the points stay below 100 and bad routes can still be compared.
// 2 keeps a typical 5 km route close to the scores of the earlier per-km formula.
export const RISK_SCALE_K = 2;
export const MAX_RISK_POINTS = 100;

// --- Route around reported problems ----------------------------------------
// When the suggested routes pass problems, one more route is requested that keeps clear of them.
export const AVOID = {
  minRisk: 1, // problems weaker than this are not worth a detour
  halfSizeKm: 0.06, // blocked square around each problem: 120 m wide
  endsKm: 0.12, // never block the start or the destination itself
  maxSpots: 20,
  minGain: 3, // shown only if it scores this much better than every other route that is as fast…
  maxTime: 1.5, // …and takes at most this many times as long as the fastest one
};

// --- Data confidence -------------------------------------------------------
// How much is known about a route, separate from how safe it looks. Covered = share of the route with a
// report within 250 m, or a trip rating on the same road, from the last 90 days.
export const CONFIDENCE = {
  radiusKm: 0.25,
  maxAgeDays: 90,
  high: { coverage: 0.6, items: 5 },
  medium: { coverage: 0.25, items: 2 },
};
export const CONFIDENCE_LABELS = { low: 'Low', medium: 'Medium', high: 'High' };

// --- Environment bonuses from OpenStreetMap -------------------------------
// Each bonus = max × share of the route's 100 m sample points that meet the condition.
export const ENV = {
  police: { max: 10, radiusKm: 0.5 }, // within 500 m of a police station
  activity: { max: 10, radiusKm: 0.1 }, // within 100 m of a shop/eatery/station (at night: only open or 24 h ones)
  mainRoad: { max: 10, radiusKm: 0.03 }, // within 30 m of a trunk/primary/secondary road (by day: full bonus for every road)
  lighting: { max: 10, radiusKm: 0.03 }, // within 30 m of a street light or a lit road (by day: full bonus, daylight)
};
// In daylight every route gets the full main-road and lighting bonus: a small road is as good as a main road
// unless people report a problem on it. After dark, main roads and lit roads get their bonus.
// Where neither the city's street light map nor OpenStreetMap says anything, a road counts as this much of a lit
// road, whatever its size. Measured in the mapped zone (Nagarbhavi area, Dec 2026): a light within 30 m on 70% of
// main roads and 80% of residential streets, so there is no reason to assume main roads are better lit.
export const ASSUMED_LIT = 0.7;
// A spot without a light counts as really dark only inside the mapped zone: lights within this distance in at
// least 3 of the 4 directions. At the edge of the map, "no light" only means "no data".
export const LIGHT_MAP = { radiusKm: 0.25, minSides: 3 };

export const SAMPLE_STEP_KM = 0.1; // sample a point every 100 m
export const SHORT_ROUTE_KM = 0.3; // under 300 m: check only start and end points

// --- Post-trip route ratings (collected in Phase 5) -----------------------
// Each rating counts with weight = overlap share × freshness. The weighted average is pulled towards a
// neutral 3 stars by RATING.prior "virtual ratings", so one review can't swing a score much.
// adjustment = RATING.max × (average − 3) / 2   → between −15 and +15
// Larger than any single street bonus: what people say about a road counts more than its type.
export const RATING = { max: 15, radiusKm: 0.025, prior: 1, neutral: 3 };

export const RATING_TAGS = {
  well_lit: 'Well lit',
  poorly_lit: 'Poorly lit',
  crowded: 'Busy / people around',
  deserted: 'Deserted',
  police_visible: 'Police visible',
  felt_safe: 'Felt safe',
  felt_unsafe: 'Felt unsafe',
};

// --- OpenStreetMap cache ---------------------------------------------------
export const OSM_TILE_DEG = 0.05; // tiles of about 5.5 km
export const OSM_CACHE_DAYS = 7; // refresh weekly

// --- Display ----------------------------------------------------------------
export const BANDS = [
  { id: 'green', min: 70, label: 'Safer', hex: '#1f7a4d', onDark: '#6fdca6', bg: 'bg-safe', text: 'text-safe', soft: 'bg-safe-soft' },
  { id: 'amber', min: 40, label: 'Caution', hex: '#a15f00', onDark: '#f5b851', bg: 'bg-caution', text: 'text-caution', soft: 'bg-caution-soft' },
  { id: 'red', min: 0, label: 'Risky', hex: '#b42318', onDark: '#ff9585', bg: 'bg-risk', text: 'text-risk', soft: 'bg-risk-soft' },
];

// Shown instead of the green band when data confidence is Low: a good score there only means that nothing
// is known against the route, not that it is safe. Risky / Caution are kept, because they warn.
export const UNKNOWN_BAND = { id: 'unknown', label: 'Not enough data', hex: '#4a5560', onDark: '#c9d1d8', bg: 'bg-mist', text: 'text-ink/70', soft: 'bg-mist' };

// Fastest ↔ safest slider starting position (0 = fastest only, 1 = safest only).
export const DEFAULT_SAFETY_WEIGHT = 0.5;

// Warning on a red route. Another route is "safer" if it scores at least minGain more. One that adds only a
// little time (up to maxExtraMin, or maxExtraShare of the trip on longer trips) is offered first.
export const RISK_WARNING = { minGain: 5, maxExtraMin: 5, maxExtraShare: 0.2 };

export const SCORE_DISCLAIMER = 'Score is an estimate based on community reports and may be incomplete.';

// --- Ride Mode: trips, monitoring and alerts (Phase 5, handbook section 8) ---
export const RIDE_TYPES = [
  { id: 'rapido', label: 'Rapido', icon: '🏍️', vehicle: true },
  { id: 'uber', label: 'Uber', icon: '🚗', vehicle: true },
  { id: 'ola', label: 'Ola', icon: '🚕', vehicle: true },
  { id: 'auto', label: 'Auto', icon: '🛺', vehicle: true },
  { id: 'taxi', label: 'Taxi', icon: '🚖', vehicle: true },
  { id: 'walk', label: 'Walking', icon: '🚶‍♀️', vehicle: false },
  { id: 'other', label: 'Other', icon: '🚌', vehicle: false },
];

export const TRIP = {
  pingSec: 20, // location ping while the trip screen is open (15–30 s)
  sosPingSec: 10, // faster pings after SOS
  deviationKm: 0.3, // "off route" = more than 300 m from ALL suggested routes…
  deviationPings: 2, // …for this many pings in a row
  deviationSnoozeMin: 5, // after "I'm OK" for a deviation, don't ask again for 5 min
  stopMin: 5, // stopped this long…
  stopRadiusKm: 0.075, // …within 75 m (GPS jitter)…
  nearDestKm: 0.3, // …and more than 300 m from the destination → "Are you OK?"
  alertRetryMin: 60, // an alert Telegram did not accept is sent again for this long
  checkTimeoutSec: 120, // no answer to "Are you OK?" in 2 min → alert contacts
  maxAccuracyM: 150, // ignore GPS fixes worse than this for deviation/stop checks
  trimKm: 0.3, // post-ride rating: drop ~300 m at each end so home/destination aren't stored
  keepDays: 7, // trips are deleted after 7 days
  minEtaMin: 2,
  maxEtaMin: 12 * 60,
  maxContacts: 5,
};

// Admin statistics (Phase 7): a report counts for the nearest of these areas within
// AREA_RADIUS_KM, otherwise "Other". Centres are approximate.
export const AREA_RADIUS_KM = 3;
export const AREAS = [
  { name: 'Majestic', lat: 12.9767, lng: 77.5713 },
  { name: 'MG Road', lat: 12.9756, lng: 77.6066 },
  { name: 'Indiranagar', lat: 12.9719, lng: 77.6412 },
  { name: 'Koramangala', lat: 12.9352, lng: 77.6245 },
  { name: 'Jayanagar', lat: 12.9299, lng: 77.5826 },
  { name: 'BTM Layout', lat: 12.9166, lng: 77.6101 },
  { name: 'HSR Layout', lat: 12.9121, lng: 77.6446 },
  { name: 'Electronic City', lat: 12.8452, lng: 77.6602 },
  { name: 'Whitefield', lat: 12.9698, lng: 77.7500 },
  { name: 'Marathahalli', lat: 12.9591, lng: 77.6974 },
  { name: 'Hebbal', lat: 13.0358, lng: 77.5970 },
  { name: 'Yelahanka', lat: 13.1007, lng: 77.5963 },
  { name: 'Malleshwaram', lat: 13.0035, lng: 77.5709 },
  { name: 'Rajajinagar', lat: 12.9901, lng: 77.5525 },
  { name: 'Banashankari', lat: 12.9255, lng: 77.5468 },
  { name: 'JP Nagar', lat: 12.9063, lng: 77.5857 },
];
