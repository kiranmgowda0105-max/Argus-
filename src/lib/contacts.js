// Trusted contacts (parents / guardians) who get Telegram messages during a ride.
// RLS: users only ever see and change their own contacts. telegram_chat_id is set only by the
// bot webhook on the server, never by the browser.
import { supabase, apiFetch } from './supabase.js';
import { saveSosContacts } from './sosSms.js';

export const BOT_USERNAME = (import.meta.env.VITE_TELEGRAM_BOT_USERNAME || '').replace(/^@/, '');
export const RELATIONS = ['Mother', 'Father', 'Guardian', 'Sibling', 'Partner', 'Friend', 'Other'];

const COLUMNS = 'id, name, relation, phone, link_code, telegram_chat_id, linked_at, created_at';

export async function listContacts() {
  const { data, error } = await supabase.from('contacts').select(COLUMNS).order('created_at');
  if (error) throw new Error(`Could not load contacts: ${error.message}`);
  // Keep names + numbers on this phone for the SMS backup, which must work without internet.
  const { data: auth } = await supabase.auth.getSession();
  saveSosContacts(auth.session?.user?.id, data);
  return data;
}

export async function addContact({ name, relation, phone }) {
  const { data, error } = await supabase
    .from('contacts')
    .insert({ name: name.trim(), relation: relation || null, phone: phone?.replace(/[^\d+]/g, '') || null })
    .select(COLUMNS)
    .single();
  if (error) throw new Error(`Could not add the contact: ${error.message}`);
  return data;
}

export async function setContactPhone(id, phone) {
  const { error } = await supabase.from('contacts').update({ phone: phone.replace(/[^\d+]/g, '') || null }).eq('id', id);
  if (error) throw new Error(`Could not save the number: ${error.message}`);
}

export async function deleteContact(id) {
  const { error } = await supabase.from('contacts').delete().eq('id', id);
  if (error) throw new Error(`Could not remove the contact: ${error.message}`);
}

export const isLinked = (c) => c.telegram_chat_id != null;

// The contact opens this and presses Start; Telegram then sends "/start <code>" to our webhook.
export const telegramLink = (c) => `https://t.me/${BOT_USERNAME}?start=${c.link_code}`;

export function inviteText(c, myName) {
  return (
    `Hi ${c.name}, I use ARGUS for safer rides in Bengaluru. Please add yourself as my trusted contact: ` +
    `open this link and press START in Telegram. You'll get my ride details, a live tracking link, and an alert if something seems wrong.\n` +
    `${telegramLink(c)}${myName ? `\n— ${myName}` : ''}`
  );
}

// WhatsApp: to the contact's number if we have one (Indian numbers without a country code get +91).
export function whatsappLink(c, text) {
  let phone = (c.phone || '').replace(/\D/g, '');
  if (phone.length === 10) phone = `91${phone}`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
export const smsLink = (c, text) => `sms:${c.phone || ''}?body=${encodeURIComponent(text)}`;

export const sendTestMessage = (contactId) => apiFetch('/api/contacts/test', { contactId });
