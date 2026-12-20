// Seed or remove the demo sample data (handbook Phase 3).
//
//   npm run seed         → deletes old sample data, then inserts 40 approved sample reports
//                          6 sample route ratings and 8 sample safe places (all is_sample = true)
//   npm run seed:clear   → deletes ALL sample data (reports, route ratings, places) and nothing else
//
// Uses SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env (server-side key: never ship it to the browser).
// The same cleanup can be run in the Supabase SQL editor:  select public.delete_sample_data();

import { createClient } from '@supabase/supabase-js';
import { SAMPLE_REPORTS, SAMPLE_ROUTE_RATINGS, SAMPLE_PLACES } from './sampleData.js';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env');
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const DAY_MS = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY_MS).toISOString();

async function clear() {
  const { data, error } = await db.rpc('delete_sample_data');
  if (error) throw new Error(`delete_sample_data failed: ${error.message}. Did you run supabase/migrations/001_init.sql?`);
  console.log(`Deleted sample data: ${data.reports} reports, ${data.route_ratings} route ratings, ${data.places} places.`);
}

async function seed() {
  await clear();
  const reports = SAMPLE_REPORTS.map((r) => ({
    lat: r.lat,
    lng: r.lng,
    category: r.category,
    comment: r.comment,
    status: 'approved',
    confirm_count: r.confirms,
    is_sample: true,
    created_at: ago(r.daysAgo),
  }));
  const { error: e1 } = await db.from('reports').insert(reports);
  if (e1) throw new Error(`Inserting reports failed: ${e1.message}`);

  const ratings = SAMPLE_ROUTE_RATINGS.map((r) => ({
    rating: r.rating,
    tags: r.tags,
    geometry: r.geometry,
    is_sample: true,
    created_at: ago(r.daysAgo),
  }));
  const { error: e2 } = await db.from('route_ratings').insert(ratings);
  if (e2) throw new Error(`Inserting route ratings failed: ${e2.message}`);

  const places = SAMPLE_PLACES.map((p) => ({ ...p, status: 'approved', is_sample: true }));
  const { error: e3 } = await db.from('places').insert(places);
  if (e3) throw new Error(`Inserting places failed: ${e3.message}`);

  const byArea = SAMPLE_REPORTS.reduce((m, r) => ((m[r.area] = (m[r.area] || 0) + 1), m), {});
  console.log(`Inserted ${reports.length} approved sample reports`, byArea);
  console.log(`Inserted ${ratings.length} sample route ratings and ${places.length} sample places.`);
}

const run = process.argv.includes('--clear') ? clear : seed;
run().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
