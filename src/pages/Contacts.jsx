// Trusted contacts: add parents / guardians, send them a Telegram link, see who is linked, test it.
import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, MessageCircle, MessageSquare, Route, Send, Share2, Trash2, UserPlus } from 'lucide-react';
import { Button, ButtonLink, Fine, Notice, Page, PageHeader, Spinner, inputClass } from '../components/ui.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { TRIP } from '../lib/config.js';
import {
  BOT_USERNAME,
  RELATIONS,
  listContacts,
  addContact,
  deleteContact,
  setContactPhone,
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

  async function addPhone() {
    const phone = window.prompt(`Phone number for ${contact.name}`, '');
    if (!phone?.trim()) return;
    if (phone.replace(/\D/g, '').length < 10) return setMsg({ ok: false, text: 'Enter a full phone number (at least 10 digits).' });
    try {
      await setContactPhone(contact.id, phone);
      setMsg(null);
      onChanged();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    }
  }

  const initial = contact.name.trim().charAt(0).toUpperCase();
  return (
    <li className="p-4">
      <div className="flex items-center gap-3">
        <span
          className={`flex size-11 shrink-0 items-center justify-center rounded-full text-lg font-bold ${linked ? 'bg-safe text-white' : 'border border-ink/20 text-ink/60'}`}
          aria-hidden="true"
        >
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold leading-tight">{contact.name}</p>
          <p className="truncate text-sm text-ink/60">{[contact.relation, contact.phone].filter(Boolean).join(', ') || '\u00a0'}</p>
        </div>
        {linked ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-safe-soft px-2 py-1 text-xs font-semibold text-safe">
            <Check aria-hidden="true" className="size-3.5" strokeWidth={3} /> Linked
          </span>
        ) : (
          <span className="shrink-0 rounded-md bg-caution-soft px-2 py-1 text-xs font-semibold text-[#5c3700]">Not linked yet</span>
        )}
      </div>

      {linked ? (
        <div className="mt-3 flex gap-2">
          <Button onClick={test} disabled={busy} className="flex-1" icon={Send}>
            {busy ? 'Sending…' : 'Send test message'}
          </Button>
          <Button variant="danger" onClick={remove} aria-label={`Remove ${contact.name}`} icon={Trash2} />
        </div>
      ) : (
        <>
          <p className="mt-3 text-sm leading-relaxed text-ink/70">
            Send {contact.name} this link. They open it, press <b className="text-ink">Start</b> in Telegram, and this contact turns green.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <ButtonLink href={whatsappLink(contact, text)} external variant="safe" icon={MessageCircle}>
              WhatsApp
            </ButtonLink>
            <Button variant="secondary" onClick={copy} icon={Copy}>
              Copy link
            </Button>
            {contact.phone && (
              <ButtonLink href={smsLink(contact, text)} variant="secondary" icon={MessageSquare}>
                SMS
              </ButtonLink>
            )}
            {typeof navigator !== 'undefined' && navigator.share && (
              <Button variant="secondary" onClick={share} icon={Share2}>
                Share
              </Button>
            )}
            <Button variant="danger" onClick={remove} icon={Trash2}>
              Remove
            </Button>
          </div>
        </>
      )}
      {!contact.phone && (
        <Button variant="secondary" block onClick={addPhone} icon={MessageSquare} className="mt-2">
          Add phone for SMS backup
        </Button>
      )}
      {msg && (
        <Notice tone={msg.ok ? 'success' : 'error'} className="mt-3 break-all">
          {msg.text}
        </Notice>
      )}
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
    <form onSubmit={submit} className="space-y-3 -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4">
      <h2 className="flex items-center gap-2 font-bold">
        <UserPlus aria-hidden="true" className="size-5 text-brand-700" />
        Add a trusted contact
      </h2>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} aria-label="Name" placeholder="Name, e.g. Amma" className={inputClass} />
      <div className="grid grid-cols-2 gap-2">
        <select value={relation} onChange={(e) => setRelation(e.target.value)} className={inputClass} aria-label="Relation">
          {RELATIONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={20} aria-label="Phone (for SMS backup)" placeholder="Phone (for SMS)" className={inputClass} />
      </div>
      <Fine>Alerts are sent through Telegram. If SOS can't use the internet, ARGUS offers a ready-written SMS to this number, so add it if you can.</Fine>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" disabled={busy} block>
        {busy ? 'Adding…' : 'Add contact'}
      </Button>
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
    <Page>
      <PageHeader
        title="Trusted contacts"
        back="/help"
        backLabel="Help"
        intro="Parents or guardians who get your ride details, live location link, arrival message and alerts on Telegram (free)."
      />
      {!BOT_USERNAME && <Notice tone="error">VITE_TELEGRAM_BOT_USERNAME is not set in .env, so links can't be made.</Notice>}
      {error && <Notice tone="error">{error}</Notice>}
      {contacts === null && !error && <Spinner />}

      {contacts?.length > 0 && (
        <section className="space-y-2">
          <Notice tone={linkedCount ? 'success' : 'warn'}>
            {linkedCount
              ? `${linkedCount} of ${contacts.length} contact${contacts.length > 1 ? 's' : ''} will get alerts.`
              : 'Nobody is linked yet, so nobody would get your alerts. Send them the link.'}
          </Notice>
          <ul className="divide-y divide-line -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x">
            {contacts.map((c) => (
              <ContactCard key={c.id} contact={c} myName={profile?.name} onChanged={load} />
            ))}
          </ul>
        </section>
      )}

      {contacts && contacts.length < TRIP.maxContacts && <AddContactForm onAdded={load} />}
      {contacts && contacts.length >= TRIP.maxContacts && <Fine className="px-1">You can add up to {TRIP.maxContacts} contacts.</Fine>}

      {linkedCount > 0 && (
        <ButtonLink to="/" variant="secondary" block icon={Route}>
          Plan a route and start a ride
        </ButtonLink>
      )}
      <Fine className="px-1">Contacts can stop all messages at any time by sending /stop to the bot or blocking it. ARGUS never messages the police.</Fine>
    </Page>
  );
}
