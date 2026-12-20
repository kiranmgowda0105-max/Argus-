import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { AuthCard, Field, SubmitButton } from '../components/AuthForm.jsx';

export default function Login() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const goTo = location.state?.from || '/';

  if (user) return <Navigate to={goTo} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error: err } = await signIn(email.trim(), password);
    setBusy(false);
    if (err) setError(err.message === 'Email not confirmed' ? 'Please confirm your email first (check your inbox).' : err.message);
    else navigate(goTo, { replace: true });
  }

  return (
    <AuthCard title="Log in">
      {location.state?.deleted && <p className="mb-4 rounded-xl bg-green-50 p-3 text-sm text-green-900">Your account was deleted. Thank you for using ARGUS.</p>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <SubmitButton busy={busy}>{busy ? 'Logging in…' : 'Log in'}</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm">
        New here? <Link to="/register" className="font-semibold text-indigo-700">Create an account</Link>
      </p>
      <Link to="/help" className="mt-4 flex h-12 items-center justify-center rounded-xl border border-red-700 font-semibold text-red-700">
        🆘 Helplines &amp; your rights (no login)
      </Link>
    </AuthCard>
  );
}
