import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { CirclePlay, LifeBuoy } from 'lucide-react';
import { AuthCard, Field, SubmitButton } from '../components/AuthForm.jsx';
import { ButtonLink, Notice } from '../components/ui.jsx';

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
    <AuthCard title="Welcome back" intro="Safer routes and Ride Mode in Bengaluru">
      {location.state?.deleted && <Notice tone="success" className="mb-4">Your account was deleted.</Notice>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <Notice tone="error">{error}</Notice>}
        <SubmitButton busy={busy}>{busy ? 'Logging in…' : 'Log in'}</SubmitButton>
      </form>
      <p className="mt-5 text-center text-sm text-ink/70">
        New to ARGUS? <Link to="/register" className="font-semibold text-brand-700 underline-offset-2 hover:underline">Create an account</Link>
      </p>
      <div className="mt-5 border-t border-line pt-5">
        <ButtonLink to="/demo" variant="secondary" block icon={CirclePlay} className="mb-2.5">
          See how ARGUS works
        </ButtonLink>
        <ButtonLink to="/help" variant="secondary" block icon={LifeBuoy}>
          Helplines and your rights
        </ButtonLink>
        <p className="mt-2 text-center text-xs text-ink/55">No login needed</p>
      </div>
    </AuthCard>
  );
}
