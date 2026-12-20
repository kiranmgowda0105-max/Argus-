// POST /api/account/delete — permanently delete the logged-in user's account (Phase 7).
// Body: { confirm: "DELETE" }
//
// Only the server (service role) can delete a login, so this can't be done from the browser.
// Order:
//   1. refuse while a ride is ongoing (contacts would lose their tracking link mid-ride) and for the
//      last remaining admin;
//   2. delete the user's photos from Storage (report photos + number-plate photos) and clear
//      photo_url on their reports;
//   3. delete the auth user. The database then removes profile, trips, contacts, confirmations,
//      route ratings and place ratings (ON DELETE CASCADE). Reports and places stay as anonymous
//      community data (created_by → null, ON DELETE SET NULL).
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { requireUser } from '../_lib/auth.js';

const BUCKETS = ['report-photos', 'ride-photos'];

// All file paths inside <bucket>/<userId>/ (Storage lists one folder level, 100 per page).
async function listUserFiles(db, bucket, userId) {
  const paths = [];
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await db.storage.from(bucket).list(userId, { limit: 100, offset });
    if (error) throw new Error(`Listing ${bucket}: ${error.message}`);
    for (const f of data ?? []) if (f.id) paths.push(`${userId}/${f.name}`); // folders have no id
    if (!data || data.length < 100) break;
  }
  return paths;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const user = await requireUser(req, res);
  if (!user) return;
  if (req.body?.confirm !== 'DELETE') return res.status(400).json({ error: 'Type DELETE to confirm.' });

  const db = supabaseAdmin();

  const { data: ongoing } = await db.from('trips').select('id').eq('user_id', user.id).in('status', ['active', 'alerted']).limit(1);
  if (ongoing?.length) return res.status(409).json({ error: 'End your ride first, then delete your account.' });

  const { data: me } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle();
  if (me?.role === 'admin') {
    const { count } = await db.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin');
    if ((count ?? 0) <= 1) return res.status(409).json({ error: 'You are the only admin. Make someone else admin first.' });
  }

  try {
    let photos = 0;
    for (const bucket of BUCKETS) {
      const paths = await listUserFiles(db, bucket, user.id);
      for (let i = 0; i < paths.length; i += 100) {
        const { error } = await db.storage.from(bucket).remove(paths.slice(i, i + 100));
        if (error) throw new Error(`Deleting ${bucket} files: ${error.message}`);
      }
      photos += paths.length;
    }
    const { error: upErr } = await db.from('reports').update({ photo_url: null }).eq('created_by', user.id);
    if (upErr) throw new Error(`Clearing report photos: ${upErr.message}`);

    const { error: delErr } = await db.auth.admin.deleteUser(user.id);
    if (delErr) throw new Error(`Deleting the login: ${delErr.message}`);

    return res.status(200).json({ ok: true, photosDeleted: photos });
  } catch (err) {
    console.error('[account/delete]', err.message);
    return res.status(500).json({ error: `Could not delete the account: ${err.message}. Your login was not deleted; please try again.` });
  }
}
