// Every scoring constant lives here (handbook section 7.1).
// These are design assumptions tuned by testing, not values validated against crime data.

// Base weight of a report, by category.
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

// A report loses half its weight every HALF_LIFE_DAYS: weight = 0.5 ^ (ageDays / HALF_LIFE_DAYS)
export const HALF_LIFE_DAYS = 30;

// Time of day multiplier, based on the planned departure time (or now).
// Hours are in the user's local time (Bengaluru).
export const TIME_BANDS = {
  night: { label: 'Night', from: 21, to: 5, mult: 1.6 }, // 21:00–05:00
  evening: { label: 'Evening', from: 17, to: 21, mult: 1.3 }, // 17:00–21:00
  day: { label: 'Day', mult: 1.0 },
};

// Confirmation boost: 1 + CONFIRM_STEP × min(confirmCount, CONFIRM_CAP)  → at most +50%
export const CONFIRM_STEP = 0.1;
export const CONFIRM_CAP = 5;

// A report counts only if it is within this distance of the route line.
export const REPORT_RADIUS_KM = 0.05; // 50 m

// Risk scale k: converts risk per km into points out of 100.
export const RISK_SCALE_K = 10;
export const MAX_RISK_POINTS = 100;

// Police bonus: up to POLICE_MAX_BONUS × share of the route within POLICE_RADIUS_KM of a station.
export const POLICE_MAX_BONUS = 15;
export const POLICE_RADIUS_KM = 0.5; // 500 m
export const SAMPLE_STEP_KM = 0.1; // sample a point every 100 m
export const SHORT_ROUTE_KM = 0.3; // under 300 m: check only start and end points

// Score bands (higher is safer).
export const BANDS = [
  { id: 'green', min: 70, label: 'Safer', bg: 'bg-green-600', text: 'text-green-700', soft: 'bg-green-50' },
  { id: 'amber', min: 40, label: 'Caution', bg: 'bg-amber-500', text: 'text-amber-700', soft: 'bg-amber-50' },
  { id: 'red', min: 0, label: 'Risky', bg: 'bg-red-600', text: 'text-red-700', soft: 'bg-red-50' },
];

// Fastest ↔ safest slider starting position (0 = fastest only, 1 = safest only).
export const DEFAULT_SAFETY_WEIGHT = 0.5;

export const SCORE_DISCLAIMER = 'Score is an estimate based on community reports and may be incomplete.';
