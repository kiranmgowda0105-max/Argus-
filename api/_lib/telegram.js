// Telegram Bot API helpers (server only). https://core.telegram.org/bots/api
import crypto from 'node:crypto';

function token() {
  const t = process.env.TELEGRAM_BOT_TOKEN;
  if (!t) throw new Error('TELEGRAM_BOT_TOKEN is not set on the server');
  return t;
}

// Secret Telegram sends back in the X-Telegram-Bot-Api-Secret-Token header, so only Telegram can
// call our webhook. Derived from the bot token: no extra environment variable to manage.
export function webhookSecret() {
  return crypto.createHash('sha256').update(`argus-webhook:${token()}`).digest('hex');
}

export async function telegram(method, body) {
  const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) {
    const err = new Error(data.description || `Telegram ${method} failed (${res.status})`);
    err.code = data.error_code ?? res.status;
    throw err;
  }
  return data.result;
}

// Escape text for parse_mode HTML.
export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function sendMessage(chatId, html, extra = {}) {
  return telegram('sendMessage', {
    chat_id: chatId,
    text: html,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
    ...extra,
  });
}

// Times in messages are always Bengaluru time, whatever the server's time zone.
export function istTime(iso) {
  return new Date(iso).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true });
}

// 403 = the contact blocked the bot or deleted the chat; 400 "chat not found" = never started it.
export const isGone = (err) => err.code === 403 || /chat not found/i.test(err.message);
