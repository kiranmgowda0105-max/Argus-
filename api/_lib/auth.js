// Checks the "Authorization: Bearer <Supabase access token>" header sent by the app.
// Returns the user, or sends a 401 and returns null.
import { supabaseAdmin } from './supabaseAdmin.js';

export async function requireUser(req, res) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    res.status(401).json({ error: 'Please log in.' });
    return null;
  }
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data?.user) {
    res.status(401).json({ error: 'Your session has expired. Please log in again.' });
    return null;
  }
  return data.user;
}
