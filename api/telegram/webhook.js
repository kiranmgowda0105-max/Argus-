// POST /api/telegram/webhook — Telegram calls this for every message sent to the bot.
//   /start <link_code>  → link this Telegram chat to the matching trusted contact
//   /stop               → unlink this chat from every ARGUS user (stop all messages)
// Only Telegram knows the secret header (set by `npm run telegram:webhook`). No user login here.
import crypto from 'node:crypto';
import { supabaseAdmin } from '../_lib/supabaseAdmin.js';
import { sendMessage, webhookSecret, esc } from '../_lib/telegram.js';
import { firstName } from '../_lib/alerts.js';

function validSecret(header) {
  const expected = Buffer.from(webhookSecret());
  const got = Buffer.from(String(header || ''));
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

const reply = (chatId, html) => sendMessage(chatId, html).catch((err) => console.error('Telegram reply failed:', err.message));

export async function handleUpdate(update) {
  const msg = update?.message;
  const chatId = msg?.chat?.id;
  const text = (msg?.text || '').trim();
  if (!chatId || msg.chat.type !== 'private') return; // only one-to-one chats
  const db = supabaseAdmin();

  const [cmd, arg] = text.split(/\s+/);
  if (cmd === '/start' || cmd?.startsWith('/start@')) {
    if (!arg) {
      return reply(chatId, '👋 This is the <b>ARGUS</b> safety bot.\nTo become someone\'s trusted contact, open the link they sent you from the ARGUS app.');
    }
    if (!/^[a-zA-Z0-9]{8,64}$/.test(arg)) return reply(chatId, '❌ This link is not valid. Ask for a new link from the ARGUS app.');
    const { data: contact } = await db.from('contacts').select('id, user_id, name, telegram_chat_id').eq('link_code', arg).maybeSingle();
    if (!contact) return reply(chatId, '❌ This link is not valid any more (the contact may have been removed). Ask for a new link.');
    if (contact.telegram_chat_id && String(contact.telegram_chat_id) !== String(chatId)) {
      return reply(chatId, '❌ This link has already been used by another Telegram account. Ask for a new link.');
    }
    const { error } = await db.from('contacts').update({ telegram_chat_id: chatId, linked_at: new Date().toISOString() }).eq('id', contact.id);
    if (error) return reply(chatId, 'Something went wrong. Please try the link again in a minute.');
    const owner = await firstName(db, contact.user_id);
    return reply(
      chatId,
      `✅ <b>You are now ${esc(owner)}'s trusted contact on ARGUS.</b>\nYou'll get a message here when a ride starts (with a live tracking link), when ${esc(owner)} arrives, and an alert if something seems wrong.\n\nSend /stop at any time to stop all messages.`
    );
  }
  if (cmd === '/stop') {
    const { data } = await db.from('contacts').update({ telegram_chat_id: null, linked_at: null }).eq('telegram_chat_id', chatId).select('id');
    return reply(chatId, data?.length ? '🛑 Done. You will not get any more ARGUS messages. You can be linked again with a new link.' : 'You are not linked to anyone on ARGUS.');
  }
  return reply(chatId, 'ARGUS only sends ride updates and alerts here. Send /stop to stop them.');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!validSecret(req.headers['x-telegram-bot-api-secret-token'])) return res.status(401).json({ error: 'Unauthorized' });
  try {
    await handleUpdate(req.body);
  } catch (err) {
    console.error('Webhook error:', err);
  }
  // Always 200, otherwise Telegram keeps retrying the same update.
  return res.status(200).json({ ok: true });
}
