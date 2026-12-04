// Trusted contacts: add parents / guardians, send them a Telegram link, see who is linked, test it.
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { TRIP } from '../lib/config.js';
import {
  BOT_USERNAME,
  RELATIONS,
  listContacts,
  addContact,
  deleteContact,
  isLinked,
  telegramLink,
  inviteText,
  whatsappLink,
  smsLink,
  sendTestMessage,
} from '../lib/contacts.js';

function ContactCard({ contact, myName, onChanged }) {
  const [msg, setMsg] = useState(null); // { ok, text }
  const [busy, setBusy] = useState(false);
  const linked = isLinked(contact);
  const text = inviteText(contact, myName);

  async function copy() {
    try {
      await navigator.clipboard.writeText(telegramLink(contact));
      setMsg({ ok: true, text: 'Link copied. Send it to them in any chat app.' });
    } catch {
      setMsg({ ok: false, text: telegramLink(contact) });
    }
  }

  async function share() {
    try {
      await navigator.share({ title: 'ARGUS trusted contact', text });
    } catch {
      /* cancelled */
    }
  }

  async function test() {
    setBusy(true);
    try {
      await sendTestMessage(contact.id);
      setMsg({ ok: true, text: `Test message sent. Ask ${contact.name} if it arrived in Telegram.` });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm(`Remove ${contact.name}? They will stop getting your ride messages.`)) return;
    try {
      await deleteContact(contact.id);
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    }
  }

  return (
    <li className="rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{contact.name}</p>
          <p className="text-sm text-slate-600">{[contact.relation, contact.phone].filter(Boolean).join(' · ') || ' '}</p>
        </div>
        {linked ? (
          <span className="shrink-0 rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">✓ Linked</span>
        ) : (
          <span className="shrink-0 rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">Not linked yet</span>
        )}
      </div>

      {linked ? (
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={test} disabled={busy} className="h-12 flex-1 rounded-xl bg-indigo-700 font-semibold text-white disabled:opacity-60">
            {busy ? 'Sending…' : 'Send test message'}
          </button>
          <button type="button" onClick={remove} className="h-12 rounded-xl border border-slate-300 px-4 text-sm font-medium text-red-700">
            Remove
          </button>
        </div>
      ) : (
        <>
          <p className="mt-2 text-sm text-slate-700">
            Send {contact.name} this link. They open it, press <b>Start</b> in Telegram, and this card turns green.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <a href={whatsappLink(contact, text)} target="_blank" rel="noreferrer" className="flex h-12 items-center justify-center rounded-xl bg-green-600 font-semibold text-white">
              WhatsApp
            </a>
            <button type="button" onClick={copy} className="h-12 rounded-xl border border-slate-300 font-semibold">
              Copy link
            </button>
            {contact.phone && (
              <a href={smsLink(contact, text)} className="flex h-12 items-center justify-center rounded-xl border border-slate-300 font-semibold">
                SMS
              </a>
            )}
            {typeof navigator !== 'undefined' && navigator.share && (
              <button type="button" onClick={share} className="h-12 rounded-xl border border-slate-300 font-semibold">
                Share…
              </button>
            )}
            <button type="button" onClick={remove} className="h-12 rounded-xl border border-slate-300 text-sm font-medium text-red-700">
              Remove
            </button>
          </div>
        </>
      )}
      {msg && <p className={`mt-2 break-all rounded-lg p-2 text-sm ${msg.ok ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-800'}`}>{msg.text}</p>}
    </li>
  );
}

function AddContactForm({ onAdded }) {
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('Mother');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return setError('Enter a name.');
    setBusy(true);
    setError('');
    try {
      await addContact({ name, relation, phone });
      setName('');
      setPhone('');
      onAdded();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="font-semibold">Add a trusted contact</h2>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Name, e.g. Amma" className="h-12 w-full rounded-xl border border-slate-300 px-4" />
      <div className="grid grid-cols-2 gap-2">
        <select value={relation} onChange={(e) => setRelation(e.target.value)} className="h-12 rounded-xl border border-slate-300 bg-white px-3" aria-label="Relation">
          {RELATIONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={20} placeholder="Phone (optional)" className="h-12 rounded-xl border border-slate-300 px-3" />
      </div>
      <p className="text-xs text-slate-500">The phone number is only used for your WhatsApp/SMS share button. Alerts are sent through Telegram.</p>
      {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-800">{error}</p>}
      <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-indigo-700 font-semibold text-white disabled:opacity-60">
        {busy ? 'Adding…' : 'Add contact'}
      </button>
    </form>
  );
}

export default function Contacts() {
  const { profile } = useAuth();
  const [contacts, setContacts] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    listContacts().then(setContacts).catch((err) => setError(err.message));
  }, []);
  useEffect(load, [load]);

  // While someone hasn't linked yet, check every 5 s so the card turns green by itself.
  const waiting = contacts?.some((c) => !isLinked(c));
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(() => document.visibilityState === 'visible' && load(), 5000);
    return () => clearInterval(id);
  }, [waiting, load]);

  const linkedCount = contacts?.filter(isLinked).length ?? 0;

  return (
    <div className="mx-auto h-full max-w-lg space-y-4 overflow-y-auto p-4">
      <div>
        <h1 className="text-2xl font-bold">Trusted contacts</h1>
        <p className="text-slate-700">
          Parents or guardians who get your ride details, live location link, arrival message and alerts on <b>Telegram</b> (free).
        </p>
      </div>
      {!BOT_USERNAME && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">VITE_TELEGRAM_BOT_USERNAME is not set in .env, so links can't be made.</p>}
      {error && <p className="rounded-xl bg-red-50 p-3 text-red-800">{error}</p>}
      {contacts === null && !error && <p className="text-slate-500">Loading…</p>}

      {contacts?.length > 0 && (
        <>
          <p className={`rounded-xl p-3 text-sm ${linkedCount ? 'bg-green-50 text-green-900' : 'bg-amber-50 text-amber-900'}`}>
            {linkedCount
              ? `${linkedCount} of ${contacts.length} contact${contacts.length > 1 ? 's' : ''} will get alerts.`
              : 'Nobody is linked yet, so nobody would get your alerts. Send them the link.'}
          </p>
          <ul className="space-y-3">
            {contacts.map((c) => (
              <ContactCard key={c.id} contact={c} myName={profile?.name} onChanged={load} />
            ))}
          </ul>
        </>
      )}

      {contacts && contacts.length < TRIP.maxContacts && <AddContactForm onAdded={load} />}
      {contacts && contacts.length >= TRIP.maxContacts && <p className="text-sm text-slate-600">You can add up to {TRIP.maxContacts} contacts.</p>}

      {linkedCount > 0 && (
        <Link to="/" className="flex h-12 items-center justify-center rounded-xl border-2 border-indigo-700 font-semibold text-indigo-800">
          Plan a route and start a ride →
        </Link>
      )}
      <p className="pb-4 text-xs text-slate-500">
        Contacts can stop all messages at any time by sending /stop to the bot or blocking it. ARGUS never messages the police.
      </p>
    </div>
  );
}
