import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LifeBuoy, Lock, LogOut, Trash2, Users } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { supabase, apiFetch } from '../lib/supabase.js';
import { Button, Field, List, ListRow, Notice, Page, inputClass } from '../components/ui.jsx';

// Profile (Phase 7): your name, links to privacy and contacts, log out, delete account.
export default function Profile() {
  const { user, profile, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [saved, setSaved] = useState('');
  const [showDelete, setShowDelete] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (profile) setName(profile.name ?? '');
  }, [profile]);

  async function saveName(e) {
    e.preventDefault();
    const clean = name.trim().slice(0, 60);
    if (!clean) return setError('Your name can’t be empty.');
    setBusy(true);
    setError('');
    setSaved('');
    const { error: err } = await supabase.from('profiles').update({ name: clean }).eq('id', user.id);
    setBusy(false);
    if (err) setError(err.message);
    else setSaved('Name saved. It is used in alerts to your contacts.');
  }

  async function deleteAccount(e) {
    e.preventDefault();
    if (confirmText !== 'DELETE') return setError('Type DELETE in capital letters to confirm.');
    setBusy(true);
    setError('');
    try {
      await apiFetch('/api/account/delete', { confirm: 'DELETE' });
      await signOut().catch(() => {}); // the session is already invalid; clear it locally
      navigate('/login', { replace: true, state: { deleted: true } });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const initial = (profile?.name || user.email || '?').trim().charAt(0).toUpperCase();

  return (
    <Page>
      <div className="flex items-center gap-4">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-ink text-2xl font-bold text-white" aria-hidden="true">
          {initial}
        </span>
        <div className="min-w-0">
          <h1 className="display truncate text-[2rem] leading-tight">{profile?.name || 'Profile'}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-ink/60">
            <span className="truncate">{user.email}</span>
            {isAdmin && <span className="rounded-md bg-brand-100 px-1.5 py-px text-xs font-semibold text-brand-800">Admin</span>}
          </p>
        </div>
      </div>

      <form onSubmit={saveName} className="space-y-3 -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4">
        <Field label="Your name" hint="Shown to your trusted contacts in ride alerts.">
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={inputClass} />
        </Field>
        <Button type="submit" disabled={busy} block>
          Save name
        </Button>
        {saved && <Notice tone="success">{saved}</Notice>}
      </form>

      <List>
        <ListRow to="/contacts" icon={Users} title="Trusted contacts" />
        <ListRow to="/privacy" icon={Lock} title="Privacy: what we store" />
        <ListRow to="/help" icon={LifeBuoy} title="Help, helplines and rights" />
      </List>

      <Button variant="secondary" block onClick={signOut} icon={LogOut}>
        Log out
      </Button>

      {error && <Notice tone="error">{error}</Notice>}

      <section className="space-y-3 border-t border-line pt-5">
        {!showDelete ? (
          <Button variant="quiet" block onClick={() => setShowDelete(true)} icon={Trash2} className="text-risk hover:bg-risk-soft">
            Delete my account
          </Button>
        ) : (
          <form onSubmit={deleteAccount} className="space-y-3 -mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x p-4 ring-2 ring-risk/40">
            <p className="font-bold text-risk">Delete your account permanently?</p>
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-snug text-ink/80">
              <li>
                Removed: your login, profile, trips, trusted contacts, ratings and <b>all your photos</b>.
              </li>
              <li>Kept without your name: reports and places you added (others rely on them for safety).</li>
              <li>
                <b>This cannot be undone.</b> End any ongoing ride first.
              </li>
            </ul>
            <Field label="Type DELETE to confirm">
              <input
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                autoCapitalize="characters"
                autoComplete="off"
                className={`${inputClass} focus:border-risk focus:ring-risk/20`}
              />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={() => (setShowDelete(false), setConfirmText(''))}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={busy || confirmText !== 'DELETE'}
                className="bg-risk text-white hover:bg-[#93190f] disabled:bg-risk/40"
                variant="quiet"
              >
                {busy ? 'Deleting…' : 'Delete forever'}
              </Button>
            </div>
          </form>
        )}
      </section>
    </Page>
  );
}
