import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { supabase, apiFetch } from '../lib/supabase.js';
import { HelpPage } from '../components/HelpParts.jsx';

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

  return (
    <HelpPage>
      <h1 className="text-2xl font-bold">Profile</h1>

      <form onSubmit={saveName} className="space-y-3 rounded-xl bg-white p-4 shadow-sm">
        <p className="text-sm text-slate-600">
          {user.email}
          {isAdmin && <span className="ml-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-amber-950">Admin</span>}
        </p>
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Your name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="h-12 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-indigo-600 focus:outline-none" />
        </label>
        <button type="submit" disabled={busy} className="h-12 w-full rounded-xl bg-indigo-700 font-semibold text-white disabled:opacity-60">Save name</button>
        {saved && <p className="text-sm text-green-800">{saved}</p>}
      </form>

      <nav className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm">
        {[
          ['/contacts', '👪 Trusted contacts'],
          ['/privacy', '🔒 Privacy: what we store'],
          ['/help', '🆘 Help, helplines and rights'],
        ].map(([to, label]) => (
          <Link key={to} to={to} className="flex min-h-14 items-center justify-between px-4 font-medium">
            {label} <span className="text-slate-400" aria-hidden="true">›</span>
          </Link>
        ))}
      </nav>

      <button type="button" onClick={signOut} className="h-12 w-full rounded-xl border border-slate-300 bg-white font-semibold">Log out</button>

      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <section className="rounded-xl border border-red-200 bg-white p-4">
        {!showDelete ? (
          <button type="button" onClick={() => setShowDelete(true)} className="h-12 w-full rounded-xl font-semibold text-red-700">
            Delete my account
          </button>
        ) : (
          <form onSubmit={deleteAccount} className="space-y-3">
            <p className="font-semibold text-red-800">Delete your account permanently?</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-800">
              <li>Removed: your login, profile, trips, trusted contacts, ratings and <b>all your photos</b>.</li>
              <li>Kept without your name: reports and places you added (others rely on them for safety).</li>
              <li><b>This cannot be undone.</b> End any ongoing ride first.</li>
            </ul>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">Type DELETE to confirm</span>
              <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoCapitalize="characters" autoComplete="off" className="h-12 w-full rounded-xl border border-slate-300 px-3 text-base focus:border-red-600 focus:outline-none" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => (setShowDelete(false), setConfirmText(''))} className="h-12 rounded-xl border border-slate-300 font-medium">Cancel</button>
              <button type="submit" disabled={busy || confirmText !== 'DELETE'} className="h-12 rounded-xl bg-red-700 font-semibold text-white disabled:opacity-40">
                {busy ? 'Deleting…' : 'Delete forever'}
              </button>
            </div>
          </form>
        )}
      </section>
    </HelpPage>
  );
}
