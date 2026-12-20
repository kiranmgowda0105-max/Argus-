import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { AuthCard, Field, SubmitButton } from '../components/AuthForm.jsx';
import { ButtonLink, Notice } from '../components/ui.jsx';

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
        <p className="leading-relaxed text-ink/80">We sent a confirmation link to <b>{email}</b>. Open it, then log in.</p>
        <ButtonLink to="/login" block className="mt-5">Go to log in</ButtonLink>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Create your account" intro="It takes less than a minute">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Name" autoComplete="name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password (8+ characters)" type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <Notice tone="error">{error}</Notice>}
        <SubmitButton busy={busy}>{busy ? 'Creating account…' : 'Create account'}</SubmitButton>
      </form>
      <p className="mt-4 text-xs leading-relaxed text-ink/60">
        ARGUS uses your location only during a ride you start, or once when you drop a pin. By creating an account you agree to our{' '}
        <Link to="/privacy" className="font-semibold text-brand-700 underline">privacy note</Link>.
      </p>
      <p className="mt-5 text-center text-sm text-ink/70">
        Already have an account? <Link to="/login" className="font-semibold text-brand-700 underline-offset-2 hover:underline">Log in</Link>
      </p>
    </AuthCard>
  );
}
