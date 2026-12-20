// End-to-end check of "Delete my account" (Phase 7) against the running dev server.
//
//   npm run dev             (in another terminal)
//   npm run check:account   [base URL, default http://localhost:5173]
//
// Creates a temporary user with a report + photo, a contact, a place, a place rating and a route
// rating, calls POST /api/account/delete as that user, and checks that everything personal is gone
// while the report and place stay as anonymous community data. Cleans up what is left.

import { createClient } from '@supabase/supabase-js';

const BASE = process.argv[2] || 'http://localhost:5173';
const URL = process.env.SUPABASE_URL;
const ANON = process.env.VITE_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL || !ANON || !SERVICE) {
  console.error('SUPABASE_URL, VITE_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY must be set in .env');
  process.exit(1);
}
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL, SERVICE, opts);
const stamp = Date.now();
const PASSWORD = `Chk-${stamp}-${Math.random().toString(36).slice(2)}`;
const leftovers = { users: [], reports: [], places: [] };
let passed = 0, failed = 0;

function check(name, ok, detail = '') {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  → ${detail}` : ''}`);
}

async function makeUser(label) {
  const email = `argus-account-${label}-${stamp}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { name: `Account ${label}` } });
  if (error) throw new Error(`createUser ${label}: ${error.message}`);
  leftovers.users.push(data.user.id);
  const db = createClient(URL, ANON, opts);
  const { data: s, error: e2 } = await db.auth.signInWithPassword({ email, password: PASSWORD });
  if (e2) throw new Error(`signIn ${label}: ${e2.message}`);
  return { id: data.user.id, db, token: s.session.access_token };
}

async function callDelete(token, body) {
  const res = await fetch(`${BASE}/api/account/delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
}

async function run() {
  try {
    await fetch(BASE);
  } catch {
    throw new Error(`Dev server not reachable at ${BASE}. Start it with npm run dev.`);
  }

  const U = await makeUser('u');
  const O = await makeUser('other');

  // Data the user owns
  const photoPath = `${U.id}/check-${stamp}.jpg`;
  const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  const { error: upErr } = await U.db.storage.from('report-photos').upload(photoPath, jpeg, { contentType: 'image/jpeg' });
  if (upErr) throw new Error(`upload: ${upErr.message}`);
  const photoUrl = U.db.storage.from('report-photos').getPublicUrl(photoPath).data.publicUrl;
  const { data: rep } = await U.db.from('reports').insert({ lat: 12.97, lng: 77.6, category: 'lighting', comment: 'account check', photo_url: photoUrl }).select('id').single();
  leftovers.reports.push(rep.id);
  await U.db.from('contacts').insert({ name: 'Check contact', relation: 'Friend' });
  const { data: place } = await U.db.from('places').insert({ name: 'Account check place', type: 'cafe', lat: 12.97, lng: 77.6 }).select('id').single();
  leftovers.places.push(place.id);
  // A place by someone else, approved, that U rates
  const { data: otherPlace } = await O.db.from('places').insert({ name: 'Other place', type: 'atm', lat: 12.971, lng: 77.601 }).select('id').single();
  leftovers.places.push(otherPlace.id);
  await admin.from('places').update({ status: 'approved' }).eq('id', otherPlace.id);
  const { error: prErr } = await U.db.from('place_ratings').insert({ place_id: otherPlace.id, score: 4 });
  check('Setup: user rated a place', !prErr, prErr?.message);
  const { data: rr, error: rrErr } = await admin.from('route_ratings').insert({ user_id: U.id, rating: 4, tags: [], geometry: [[77.6, 12.97], [77.61, 12.98]] }).select('id').single();
  check('Setup: user has a route rating', !rrErr, rrErr?.message);

  // Guard rails
  check('Without a login the endpoint refuses (401)', (await callDelete(null, { confirm: 'DELETE' })).status === 401);
  check('Without typing DELETE it refuses (400)', (await callDelete(U.token, { confirm: 'delete' })).status === 400);
  const { data: trip } = await admin.from('trips').insert({ user_id: U.id, eta: new Date(Date.now() + 3600e3).toISOString(), status: 'active' }).select('id').single();
  check('During an ongoing ride it refuses (409)', (await callDelete(U.token, { confirm: 'DELETE' })).status === 409);
  await admin.from('trips').update({ status: 'reached' }).eq('id', trip.id);

  // Delete
  const res = await callDelete(U.token, { confirm: 'DELETE' });
  check('Delete succeeds (200) and reports the deleted photo', res.status === 200 && res.body.photosDeleted >= 1, JSON.stringify(res));

  const { data: authUser } = await admin.auth.admin.getUserById(U.id);
  check('The login is gone', !authUser?.user);
  const count = async (table, col = 'user_id') => (await admin.from(table).select('*', { count: 'exact', head: true }).eq(col, U.id)).count;
  check('Profile deleted', (await count('profiles', 'id')) === 0);
  check('Trips deleted', (await count('trips')) === 0);
  check('Contacts deleted', (await count('contacts')) === 0);
  check('Place ratings deleted (and the average updated)', (await count('place_ratings')) === 0);
  const { data: op } = await admin.from('places').select('rating_count').eq('id', otherPlace.id).single();
  check('Rated place now has 0 ratings', op?.rating_count === 0, JSON.stringify(op));
  check('Route ratings deleted', !(await admin.from('route_ratings').select('id').eq('id', rr?.id)).data?.length);
  const { data: files } = await admin.storage.from('report-photos').list(U.id);
  check('Photos deleted from storage', !files?.filter((f) => f.id).length, JSON.stringify(files));
  const { data: repAfter } = await admin.from('reports').select('created_by, photo_url').eq('id', rep.id).single();
  check('Report kept, anonymous, without photo', repAfter && repAfter.created_by === null && repAfter.photo_url === null, JSON.stringify(repAfter));
  const { data: placeAfter } = await admin.from('places').select('created_by').eq('id', place.id).single();
  check('Place kept, anonymous', placeAfter && placeAfter.created_by === null, JSON.stringify(placeAfter));
  check('The old session no longer works', (await callDelete(U.token, { confirm: 'DELETE' })).status === 401);
}

async function cleanup() {
  if (leftovers.reports.length) await admin.from('reports').delete().in('id', leftovers.reports);
  if (leftovers.places.length) await admin.from('places').delete().in('id', leftovers.places);
  for (const id of leftovers.users) await admin.auth.admin.deleteUser(id).catch(() => {});
}

try {
  await run();
} catch (err) {
  failed++;
  console.error('✗ Check aborted:', err.message);
} finally {
  await cleanup();
  console.log(`\n${passed} passed, ${failed} failed. Temporary data was deleted.`);
  process.exit(failed ? 1 : 0);
}
