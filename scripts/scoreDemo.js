// Dev helper: score saved demo routes with the sample reports, day vs night.
// Usage: node scripts/scoreDemo.js <demoroutes.json>
// The JSON maps a trip name to [{ d: metres, t: seconds, c: [[lng, lat]...] }] (raw ORS output).
import fs from 'node:fs';
import { scoreRoute, recommend } from '../src/lib/scoring.js';
import { getSampleReports } from '../src/data/sampleReports.js';

const data = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const now = new Date();
const at = (h) => { const d = new Date(now); d.setHours(h, 0, 0, 0); return d; };
const reports = getSampleReports(now);

for (const [trip, raw] of Object.entries(data)) {
  console.log(`\n${trip}`);
  for (const [label, when] of [['day 12:00', at(12)], ['night 23:00', at(23)]]) {
    const scored = raw.map((r, i) => {
      const route = { id: `r${i + 1}`, coordinates: r.c, durationMin: r.t / 60, distanceKm: r.d / 1000 };
      return { ...route, safety: scoreRoute(route, reports, [], { when, now }) };
    });
    const rec = recommend(scored, 0.5);
    const cells = scored.map((r) => `${r.id} ${r.distanceKm.toFixed(1)}km/${r.durationMin.toFixed(0)}min score ${r.safety.score.toFixed(1)} (${r.safety.reportCount} rep)`);
    console.log(`  ${label}: ${cells.join(' | ')}  -> recommended ${rec.recommendedId}`);
  }
}
