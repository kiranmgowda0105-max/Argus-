// POST /api/contacts/test — send a test Telegram message to one of the user's linked contacts.
// Body: { contactId }
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { requireUser } from '../_lib/auth.js';
import { sendMessage, esc, isGone } from '../_lib/telegram.js';
import { firstName } from '../_lib/alerts.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const user = await requireUser(req, res);
  if (!user) return;
  const db = supabaseAdmin();
  const id = req.body?.contactId;
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ error: 'Contact not found.' });
  const { data: c } = await db.from('contacts').select('id, name, telegram_chat_id').eq('id', id).eq('user_id', user.id).maybeSingle();
  if (!c) return res.status(404).json({ error: 'Contact not found.' });
  if (!c.telegram_chat_id) return res.status(400).json({ error: `${c.name} hasn't linked Telegram yet.` });

  const name = await firstName(db, user.id);
  try {
    await sendMessage(
      c.telegram_chat_id,
      `👋 <b>Test message from ARGUS</b>\nHi ${esc(c.name)}, this is a test from ${esc(name)}. You are set up as a trusted contact: ride updates and alerts will arrive in this chat.`
    );
  } catch (err) {
    if (isGone(err)) {
      await db.from('contacts').update({ telegram_chat_id: null, linked_at: null }).eq('id', c.id);
      return res.status(410).json({ error: `${c.name} has blocked or left the ARGUS bot, so the contact is now unlinked. Send the link again.` });
    }
    return res.status(502).json({ error: `Telegram error: ${err.message}` });
  }
  return res.status(200).json({ ok: true });
}
