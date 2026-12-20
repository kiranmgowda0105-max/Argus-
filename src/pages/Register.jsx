import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { AuthCard, Field, SubmitButton } from '../components/AuthForm.jsx';

export default function Register() {
  const { user, signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checkEmail, setCheckEmail] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    if (password.length < 8) return setError('Use at least 8 characters for your password.');
    setBusy(true);
    setError('');
    const { data, error: err } = await signUp(name.trim(), email.trim(), password);
    setBusy(false);
    if (err) return setError(err.message);
    // With "Confirm email" on, Supabase returns no session until the link is clicked.
    if (!data.session) setCheckEmail(true);
  }

  if (checkEmail) {
    return (
      <AuthCard title="Check your email">
        <p className="text-slate-700">We sent a confirmation link to <b>{email}</b>. Open it, then log in.</p>
        <Link to="/login" className="mt-5 flex h-12 items-center justify-center rounded-xl bg-indigo-700 font-semibold text-white">Go to log in</Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Create account">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Name" autoComplete="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password (8+ characters)" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <SubmitButton busy={busy}>{busy ? 'Creating account…' : 'Create account'}</SubmitButton>
      </form>
      <p className="mt-4 text-xs text-slate-500">
        ARGUS uses your location only during an active trip or when you drop a pin on the map.
      </p>
      <p className="mt-4 text-center text-sm">
        Already have an account? <Link to="/login" className="font-semibold text-indigo-700">Log in</Link>
      </p>
      <p className="mt-2 text-center text-xs text-slate-500">
        By creating an account you agree to how we handle data in our <Link to="/privacy" className="underline">privacy note</Link>.
      </p>
    </AuthCard>
  );
}
