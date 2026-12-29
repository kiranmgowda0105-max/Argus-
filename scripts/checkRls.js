// Security check (handbook 13.4): proves Row Level Security, column grants, triggers and storage rules
// behave as designed, against the real Supabase project.
//
//   npm run check:rls
//
// Creates three temporary users (reporter A, user B, admin C), runs every check as those users
// with the browser (publishable/anon) key, then deletes the users and everything they created.

import { createClient } from '@supabase/supabase-js';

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
const created = { users: [], reports: [], places: [], files: [], rideFiles: [] };
let passed = 0, failed = 0;

function check(name, ok, detail = '') {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? '✓' : '✗'} ${name}${!ok && detail ? `  → ${detail}` : ''}`);
}

async function makeUser(label) {
  const email = `argus-check-${label}-${stamp}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { name: `Check ${label}` } });
  if (error) throw new Error(`createUser ${label}: ${error.message}`);
  created.users.push(data.user.id);
  const client = createClient(URL, ANON, opts);
  const { error: e2 } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (e2) throw new Error(`signIn ${label}: ${e2.message}`);
  return { id: data.user.id, db: client };
}

async function run() {
  const A = await makeUser('a');
  const B = await makeUser('b');
  const C = await makeUser('c');
  await admin.from('profiles').update({ role: 'admin' }).eq('id', C.id);
  const anon = createClient(URL, ANON, opts);

  // Profiles
  const { data: profA } = await A.db.from('profiles').select('role, name').eq('id', A.id).single();
  check('Sign-up trigger created a profile with role "user"', profA?.role === 'user' && profA?.name === 'Check a');
  const { error: roleErr } = await A.db.from('profiles').update({ role: 'admin' }).eq('id', A.id);
  check('A user cannot make themselves admin', Boolean(roleErr), 'update of role succeeded');
  const { data: otherProf } = await B.db.from('profiles').select('id').eq('id', A.id);
  check("A user cannot read someone else's profile", otherProf?.length === 0);

  // Reports: insert
  const { error: statusErr } = await A.db.from('reports').insert({ lat: 12.97, lng: 77.6, category: 'cctv', status: 'approved' });
  check('A user cannot insert a report as already approved', Boolean(statusErr), 'insert with status was accepted');
  const { data: rep, error: insErr } = await A.db.from('reports').insert({ lat: 12.97, lng: 77.6, category: 'harassment', comment: 'rls check' }).select('*').single();
  if (rep) created.reports.push(rep.id);
  check('A user can submit a report', !insErr && Boolean(rep), insErr?.message);
  check('New report is forced to pending, not sample, 0 confirmations, owned by the user, severity 5',
    rep?.status === 'pending' && rep?.is_sample === false && rep?.confirm_count === 0 && rep?.created_by === A.id && rep?.severity === 5,
    JSON.stringify(rep));

  // Reports: visibility while pending
  const { data: bSees } = await B.db.from('reports').select('id').eq('id', rep.id);
  check("Other users cannot see a pending report", bSees?.length === 0);
  const { data: anonSees, error: anonErr } = await anon.from('reports').select('id').limit(1);
  check('Logged-out visitors cannot read any reports', Boolean(anonErr) || anonSees?.length === 0);
  const { data: aSees } = await A.db.from('reports').select('id').eq('id', rep.id);
  check('The reporter can see their own pending report', aSees?.length === 1);
  const { data: cSees } = await C.db.from('reports').select('id').eq('id', rep.id);
  check('An admin can see the pending report', cSees?.length === 1);

  // Moderation rights
  const { data: aUpd } = await A.db.from('reports').update({ status: 'approved' }).eq('id', rep.id).select('id');
  check('The reporter cannot approve their own report', !aUpd?.length);
  const { data: bUpd } = await B.db.from('reports').update({ status: 'approved' }).eq('id', rep.id).select('id');
  check('A normal user cannot approve reports', !bUpd?.length);
  const { error: cntErr } = await C.db.from('reports').update({ confirm_count: 50 }).eq('id', rep.id);
  check('Even an admin cannot edit confirm_count directly', Boolean(cntErr));
  const { error: bConfPending } = await B.db.from('report_confirmations').insert({ report_id: rep.id });
  check('A pending report cannot be confirmed', Boolean(bConfPending));

  // Approve → visible, confirmations
  const { data: cUpd } = await C.db.from('reports').update({ status: 'approved' }).eq('id', rep.id).select('id, status');
  check('An admin can approve a report', cUpd?.[0]?.status === 'approved');
  const { data: bSees2 } = await B.db.from('reports').select('id').eq('id', rep.id);
  check('Once approved, other users can see it', bSees2?.length === 1);
  const { error: ownConf } = await A.db.from('report_confirmations').insert({ report_id: rep.id });
  check('The reporter cannot confirm their own report', Boolean(ownConf));
  const { error: bConf } = await B.db.from('report_confirmations').insert({ report_id: rep.id });
  check('Another user can confirm an approved report', !bConf, bConf?.message);
  const { error: bConf2 } = await B.db.from('report_confirmations').insert({ report_id: rep.id });
  check('The same user cannot confirm twice', bConf2?.code === '23505', bConf2?.message);
  const { data: afterConf } = await B.db.from('reports').select('confirm_count').eq('id', rep.id).single();
  check('confirm_count was updated by the trigger to 1', afterConf?.confirm_count === 1, JSON.stringify(afterConf));

  // Reject → hidden again
  await C.db.from('reports').update({ status: 'rejected' }).eq('id', rep.id);
  const { data: bSees3 } = await B.db.from('reports').select('id').eq('id', rep.id);
  check('A rejected report is hidden from other users', bSees3?.length === 0);
  const { data: bApproved } = await B.db.from('reports').select('id').eq('status', 'approved').eq('id', rep.id);
  check('A rejected report never appears in the approved list (heatmap/scoring query)', bApproved?.length === 0);

  // "Is this fixed?" (004_report_fixes.sql)
  const spot = { lat: 12.7123, lng: 77.3123, category: 'lighting' }; // edge of the area, away from real reports
  const add = async (who, extra = {}) => {
    const { data, error } = await who.db.from('reports').insert({ ...spot, ...extra }).select('id').single();
    if (error) throw new Error(`report for fix check: ${error.message}`);
    created.reports.push(data.id);
    return data.id;
  };
  const [light, twin, harass] = [await add(A), await add(B, { lat: spot.lat + 0.0002 }), await add(A, { category: 'harassment' })];
  const fix = (who, id) => who.db.from('report_fixes').insert({ report_id: id }).then((r) => r.error);
  const isFixed = async (id) => Boolean((await admin.from('reports').select('fixed_at').eq('id', id).single()).data?.fixed_at);
  check('A pending report cannot be marked fixed', Boolean(await fix(B, light)));
  await C.db.from('reports').update({ status: 'approved' }).in('id', [light, twin, harass]);
  check('Harassment cannot be marked fixed', Boolean(await fix(B, harass)));
  const e1 = await fix(B, light);
  check('One other user saying "fixed" is accepted but not enough', !e1 && !(await isFixed(light)), e1?.message);
  check('The same user cannot say "fixed" twice', (await fix(B, light))?.code === '23505');
  const { error: directFix } = await C.db.from('reports').update({ fixed_at: new Date().toISOString() }).eq('id', twin);
  check('Nobody can set fixed_at directly', Boolean(directFix));
  const { data: seesFix } = await A.db.from('report_fixes').select('user_id').eq('report_id', light);
  check("Users cannot see who else said \"fixed\"", seesFix?.length === 0);
  const { data: anonFix, error: anonFixErr } = await anon.from('report_fixes').select('report_id').limit(1);
  check('Logged-out visitors cannot read fix answers', Boolean(anonFixErr) || anonFix?.length === 0);
  await fix(A, light);
  check('A second person makes it fixed', await isFixed(light));
  check('Another report of the same problem 22 m away closes with it', await isFixed(twin));
  const { error: bReopen } = await B.db.rpc('reopen_report', { rid: light });
  check('A normal user cannot reopen a fixed report', Boolean(bReopen) && (await isFixed(light)));
  const { error: cReopen } = await C.db.rpc('reopen_report', { rid: twin });
  check('An admin can reopen it, together with its twin', !cReopen && !(await isFixed(light)) && !(await isFixed(twin)), cReopen?.message);
  await fix(A, light);
  check('The reporter alone can mark their own report fixed, but not close the twin', (await isFixed(light)) && !(await isFixed(twin)));
  await A.db.from('report_fixes').delete().eq('report_id', light);
  check('Taking the answer back reopens it', !(await isFixed(light)));
  await fix(C, light);
  check('An admin alone can mark it fixed', (await isFixed(light)) && (await isFixed(twin)));

  // Trips
  const eta = new Date(Date.now() + 3600e3).toISOString();
  const { error: directTrip } = await A.db.from('trips').insert({ source_name: 'x', dest_name: 'y', eta });
  check('A user cannot create a trip directly from the browser (only via /api/trip/start)', Boolean(directTrip));
  // The api creates trips with the service role, like this:
  const { data: trip, error: tripErr } = await admin.from('trips').insert({ user_id: A.id, source_name: 'x', dest_name: 'y', eta, ride_type: 'auto' }).select('id, share_token').single();
  check('The server can create a trip with a 64-character tracking token', !tripErr && trip?.share_token?.length === 64, tripErr?.message);
  const { data: ownTrip } = await A.db.from('trips').select('id, ride_type').eq('id', trip?.id);
  check('A user can read their own trip', ownTrip?.length === 1);
  const { error: fakeAlert } = await A.db.from('trips').update({ alert_sent: true, status: 'reached' }).eq('id', trip?.id);
  check('A user cannot change trip status or alert flags from the browser', Boolean(fakeAlert));
  const { error: secondTrip } = await admin.from('trips').insert({ user_id: A.id, source_name: 'x', dest_name: 'z', eta });
  check('Only one ongoing ride per user', secondTrip?.code === '23505', secondTrip?.message);
  const { data: bTrips } = await B.db.from('trips').select('id').eq('id', trip?.id);
  check("A user cannot read someone else's trip", bTrips?.length === 0);
  const { data: cTrips } = await C.db.from('trips').select('id').eq('id', trip?.id);
  check("Not even an admin can read someone else's trip from the browser", cTrips?.length === 0);

  // Route ratings
  const geometry = [[77.6, 12.97], [77.601, 12.971], [77.602, 12.972]];
  const { error: rrErr } = await A.db.from('route_ratings').insert({ trip_id: trip?.id, rating: 4, tags: ['well_lit'], comment: 'private note', geometry });
  check('A user can rate their own trip', !rrErr, rrErr?.message);
  const { error: rrOther } = await B.db.from('route_ratings').insert({ trip_id: trip?.id, rating: 1, geometry });
  check("A user cannot rate someone else's trip", Boolean(rrOther));
  const { error: rrTag } = await A.db.from('route_ratings').insert({ rating: 3, tags: ['made_up_tag'], geometry });
  check('Unknown rating tags are refused', Boolean(rrTag));
  const { data: bRatings } = await B.db.from('route_ratings').select('id').eq('user_id', A.id);
  check("A user cannot read someone else's ratings table rows", bRatings?.length === 0);
  const { data: anonRatings } = await B.db.rpc('route_ratings_in_bbox', { p_min_lat: 12.96, p_min_lng: 77.59, p_max_lat: 12.98, p_max_lng: 77.61 });
  const mine = anonRatings?.find((r) => r.rating === 4 && r.tags?.includes('well_lit') && !r.is_sample);
  check('Other users get the rating anonymously (no user, trip or comment)', mine && !('user_id' in mine) && !('trip_id' in mine) && !('comment' in mine), JSON.stringify(mine));
  const { error: anonRpc } = await anon.rpc('route_ratings_in_bbox', { p_min_lat: 12.96, p_min_lng: 77.59, p_max_lat: 12.98, p_max_lng: 77.61 });
  check('Logged-out visitors cannot call route_ratings_in_bbox', Boolean(anonRpc));

  // Trusted contacts
  const { data: contact, error: cErr } = await A.db.from('contacts').insert({ name: 'Amma', relation: 'Mother' }).select('id, link_code').single();
  check('A user can add a trusted contact (link code generated)', !cErr && contact?.link_code?.length >= 16, cErr?.message);
  const { error: chatErr } = await A.db.from('contacts').update({ telegram_chat_id: 12345 }).eq('id', contact?.id);
  check('A user cannot fake a Telegram link (telegram_chat_id is server-only)', Boolean(chatErr));
  const { data: bContacts } = await B.db.from('contacts').select('id').eq('id', contact?.id);
  check("A user cannot read someone else's contacts", bContacts?.length === 0);

  // Safe places + place ratings (Phase 6, rules tightened in 003_places.sql)
  const { error: plStatusErr } = await A.db.from('places').insert({ name: 'Check café', type: 'cafe', lat: 12.97, lng: 77.6, status: 'approved' });
  check('A user cannot add a place as already approved', Boolean(plStatusErr), 'insert with status was accepted');
  const { data: place, error: plErr } = await A.db.from('places').insert({ name: 'Check café', type: 'cafe', lat: 12.97, lng: 77.6 }).select('*').single();
  if (place) created.places.push(place.id);
  check('A user can add a place', !plErr && Boolean(place), plErr?.message);
  check('New place is forced to pending, not sample, unrated, owned by the user',
    place?.status === 'pending' && place?.is_sample === false && place?.rating_count === 0 && place?.avg_safety === null && place?.created_by === A.id,
    JSON.stringify(place));
  const { data: bPl } = await B.db.from('places').select('id').eq('id', place?.id);
  check("Other users cannot see a pending place", bPl?.length === 0);
  const { error: rPending } = await B.db.from('place_ratings').insert({ place_id: place?.id, score: 5 });
  check('A pending place cannot be rated', Boolean(rPending));
  const { data: aPlUpd } = await A.db.from('places').update({ status: 'approved' }).eq('id', place?.id).select('id');
  check('A user cannot approve their own place', !aPlUpd?.length);
  const { data: cPlUpd } = await C.db.from('places').update({ status: 'approved' }).eq('id', place?.id).select('status');
  check('An admin can approve a place', cPlUpd?.[0]?.status === 'approved');
  const { data: bPl2 } = await B.db.from('places').select('id').eq('id', place?.id);
  check('Once approved, other users can see the place', bPl2?.length === 1);
  const { error: rOwn } = await A.db.from('place_ratings').insert({ place_id: place?.id, score: 5 });
  check('A user cannot rate a place they added', Boolean(rOwn));
  const { error: rTag } = await B.db.from('place_ratings').insert({ place_id: place?.id, score: 4, tags: ['made_up_tag'] });
  check('Unknown place-rating tags are refused', Boolean(rTag));
  const { data: rB, error: rBErr } = await B.db.from('place_ratings').insert({ place_id: place?.id, score: 4, tags: ['well_lit'] }).select('id').single();
  check('Another user can rate an approved place', !rBErr && Boolean(rB), rBErr?.message);
  const { error: rTwice } = await B.db.from('place_ratings').insert({ place_id: place?.id, score: 1 });
  check('The same user cannot rate a place twice', rTwice?.code === '23505', rTwice?.message);
  const { data: avgRow } = await B.db.from('places').select('avg_safety, rating_count').eq('id', place?.id).single();
  check('Average and count were updated by the trigger (4.0, 1)', avgRow?.avg_safety === 4 && avgRow?.rating_count === 1, JSON.stringify(avgRow));
  const { error: avgErr } = await B.db.from('places').update({ avg_safety: 5 }).eq('id', place?.id);
  check('A user cannot edit a place average directly', Boolean(avgErr));
  const { data: aReadsB } = await A.db.from('place_ratings').select('id').eq('id', rB?.id);
  check("A user cannot read someone else's place rating", aReadsB?.length === 0);
  const { data: aUpdB } = await A.db.from('place_ratings').update({ score: 1 }).eq('id', rB?.id).select('id');
  check("A user cannot change someone else's place rating", !aUpdB?.length);
  await C.db.from('places').update({ status: 'rejected' }).eq('id', place?.id);
  const { data: bPl3 } = await B.db.from('places').select('id').eq('id', place?.id);
  check('A rejected place is hidden from other users', bPl3?.length === 0);
  const { data: bUpdRej } = await B.db.from('place_ratings').update({ score: 5 }).eq('id', rB?.id).select('id');
  check('A rating cannot be changed once the place is rejected', !bUpdRej?.length);
  const { data: anonPl, error: anonPlErr } = await anon.from('places').select('id').limit(1);
  check('Logged-out visitors cannot read places', Boolean(anonPlErr) || anonPl?.length === 0);

  // Sample-data cleanup function is admin-only
  const { error: delErr } = await B.db.rpc('delete_sample_data');
  check('A normal user cannot delete sample data', Boolean(delErr));

  // Storage
  const jpeg = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' });
  const ownPath = `${A.id}/check-${stamp}.jpg`;
  const { error: upOwn } = await A.db.storage.from('report-photos').upload(ownPath, jpeg, { contentType: 'image/jpeg' });
  if (!upOwn) created.files.push(ownPath);
  check('A user can upload a photo to their own folder', !upOwn, upOwn?.message);
  const otherPath = `${B.id}/check-${stamp}.jpg`;
  const { error: upOther } = await A.db.storage.from('report-photos').upload(otherPath, jpeg, { contentType: 'image/jpeg' });
  if (!upOther) created.files.push(otherPath);
  check("A user cannot upload into someone else's folder", Boolean(upOther));
  const { error: upType } = await A.db.storage.from('report-photos').upload(`${A.id}/x-${stamp}.txt`, new Blob(['hi'], { type: 'text/plain' }), { contentType: 'text/plain' });
  check('Non-image files are refused', Boolean(upType));

  // Number-plate photos: private bucket
  const ridePath = `${A.id}/plate-${stamp}.jpg`;
  const { error: rideUp } = await A.db.storage.from('ride-photos').upload(ridePath, jpeg, { contentType: 'image/jpeg' });
  if (!rideUp) created.rideFiles.push(ridePath);
  check('A user can upload a number-plate photo to their own folder', !rideUp, rideUp?.message);
  const { error: rideOther } = await A.db.storage.from('ride-photos').upload(`${B.id}/plate-${stamp}.jpg`, jpeg, { contentType: 'image/jpeg' });
  if (!rideOther) created.rideFiles.push(`${B.id}/plate-${stamp}.jpg`);
  check("A user cannot upload into someone else's ride-photos folder", Boolean(rideOther));
  const { data: bPhoto } = await B.db.storage.from('ride-photos').download(ridePath);
  check("Other users cannot download someone's number-plate photo", !bPhoto);
  const { data: anonPhoto } = await anon.storage.from('ride-photos').download(ridePath);
  check('Logged-out visitors cannot download number-plate photos', !anonPhoto);
}

async function cleanup() {
  if (created.files.length) await admin.storage.from('report-photos').remove(created.files);
  if (created.rideFiles.length) await admin.storage.from('ride-photos').remove(created.rideFiles);
  if (created.reports.length) await admin.from('reports').delete().in('id', created.reports);
  if (created.places.length) await admin.from('places').delete().in('id', created.places); // created_by is set null on user delete, so remove explicitly
  for (const id of created.users) await admin.auth.admin.deleteUser(id); // cascades profiles, trips, contacts, ratings, confirmations
}

try {
  await run();
} catch (err) {
  failed++;
  console.error('✗ Check aborted:', err.message);
} finally {
  await cleanup();
  console.log(`\n${passed} passed, ${failed} failed. Temporary users and their data were deleted.`);
  process.exit(failed ? 1 : 0);
}
