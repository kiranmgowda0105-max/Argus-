// Dev helper: score saved demo routes with the sample reports + sample route ratings, day vs night.
// (No OpenStreetMap data here, so only the daylight lighting bonus applies.)
// Usage: node scripts/scoreDemo.js <demoroutes.json>
// The JSON maps a trip name to [{ d: metres, t: seconds, c: [[lng, lat]...] }] (raw ORS output).
import fs from 'node:fs';
import { scoreRoute, recommend, prepareContext } from '../src/lib/scoring.js';
import { SAMPLE_REPORTS, SAMPLE_ROUTE_RATINGS } from './sampleData.js';

const data = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const now = new Date();
const ago = (d) => new Date(now.getTime() - d * 86400000).toISOString();
const at = (h) => { const d = new Date(now); d.setHours(h, 0, 0, 0); return d; };
const ctx = prepareContext({
  reports: SAMPLE_REPORTS.map((r, i) => ({ ...r, id: `s${i}`, confirm_count: r.confirms, created_at: ago(r.daysAgo), status: 'approved', is_sample: true })),
  ratings: SAMPLE_ROUTE_RATINGS.map((r, i) => ({ ...r, id: `rt${i}`, created_at: ago(r.daysAgo), is_sample: true })),
});

for (const [trip, raw] of Object.entries(data)) {
  console.log(`\n${trip}`);
  for (const [label, when] of [['day 12:00', at(12)], ['night 23:00', at(23)]]) {
    const scored = raw.map((r, i) => {
      const route = { id: `r${i + 1}`, coordinates: r.c, durationMin: r.t / 60, distanceKm: r.d / 1000 };
      return { ...route, safety: scoreRoute(route, ctx, { when, now }) };
    });
    const rec = recommend(scored, 0.5);
    const cells = scored.map((r) => `${r.id} ${r.distanceKm.toFixed(1)}km/${r.durationMin.toFixed(0)}min ${r.safety.score.toFixed(1)} (${r.safety.reportCount} rep, data ${r.safety.confidence.level}, rating ${r.safety.ratingAdj >= 0 ? '+' : ''}${r.safety.ratingAdj.toFixed(1)})`);
    console.log(`  ${label}: ${cells.join(' | ')}  -> ${rec.recommendedId}`);
  }
}
