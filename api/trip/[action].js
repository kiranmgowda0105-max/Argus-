// /api/trip/start | ping | ok | extend | reached | cancel | track
// One serverless function for every trip action (Vercel Hobby allows at most 12 functions).
// The code for each action is in api/_lib/tripActions.js.
import { actions } from '../_lib/tripActions.js';

export default async function handler(req, res) {
  const action = actions[req.query?.action];
  if (!action) return res.status(404).json({ error: 'Unknown trip action' });
  try {
    return await action(req, res);
  } catch (err) {
    console.error(`trip/${req.query.action}:`, err);
    if (!res.headersSent) res.status(500).json({ error: err.message || 'Server error' });
  }
}
