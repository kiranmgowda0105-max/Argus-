// TEMPORARY sample reports for Phase 2. Replaced by approved reports from Supabase in Phase 3.
// These are NOT real incidents. Each one is placed on a real street used by a demo route,
// so the demo trips below produce clearly different scores:
//   Koramangala → MG Road (drive, and walk), Jayanagar → Majestic (walk), Indiranagar → Whitefield (drive).
// Ages are relative to today so freshness decay stays realistic.

const DAY_MS = 24 * 60 * 60 * 1000;

const RAW = [
  // Koramangala → MG Road, drive: route 1 (fastest) gets the worked-example style reports
  { lat: 12.95629, lng: 77.61184, category: 'harassment', daysAgo: 5, confirms: 3 },
  { lat: 12.96165, lng: 77.61251, category: 'isolated', daysAgo: 10, confirms: 2 },
  { lat: 12.96863, lng: 77.60592, category: 'lighting', daysAgo: 20, confirms: 1 },
  // ... the longer alternatives get milder ones
  { lat: 12.97308, lng: 77.61644, category: 'lighting', daysAgo: 15, confirms: 2 },
  { lat: 12.97535, lng: 77.61756, category: 'cctv', daysAgo: 25, confirms: 0 },

  // Koramangala → MG Road, walk
  { lat: 12.95208, lng: 77.61664, category: 'harassment', daysAgo: 12, confirms: 1 },
  { lat: 12.96659, lng: 77.61374, category: 'isolated', daysAgo: 3, confirms: 0 },

  // Jayanagar → Majestic, walk
  { lat: 12.95174, lng: 77.57382, category: 'harassment', daysAgo: 8, confirms: 2 },
  { lat: 12.96271, lng: 77.57056, category: 'lighting', daysAgo: 4, confirms: 0 },
  { lat: 12.96542, lng: 77.57844, category: 'isolated', daysAgo: 18, confirms: 1 },

  // Indiranagar → Whitefield, drive
  { lat: 12.95455, lng: 77.68174, category: 'harassment', daysAgo: 2, confirms: 4 },
  { lat: 12.96279, lng: 77.66441, category: 'isolated', daysAgo: 6, confirms: 1 },
  { lat: 12.95592, lng: 77.72481, category: 'cctv', daysAgo: 40, confirms: 0 },
];

export function getSampleReports(now = new Date()) {
  return RAW.map((r, i) => ({
    id: `sample-${i + 1}`,
    lat: r.lat,
    lng: r.lng,
    category: r.category,
    confirm_count: r.confirms,
    created_at: new Date(now.getTime() - r.daysAgo * DAY_MS).toISOString(),
    status: 'approved',
    is_sample: true,
  }));
}
