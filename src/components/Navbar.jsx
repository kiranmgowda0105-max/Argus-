import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import Logo from './Logo.jsx';

// Paper-coloured top bar with a hairline: the mark on the left, your profile on the right. Log out lives in Profile.
export default function Navbar() {
  const { user, profile, isAdmin } = useAuth();
  const initial = (profile?.name || user?.email || '?').trim().charAt(0).toUpperCase();
  return (
    <header className="shrink-0 border-b border-line bg-mist" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
      <div className="flex h-14 items-center gap-3 px-4">
        <Link to="/" className="flex min-h-11 items-center" aria-label="ARGUS home">
          <Logo />
        </Link>
        <span className="hidden text-sm text-ink/55 md:inline">Safer routes in Bengaluru</span>
        {user && (
          <Link to="/profile" aria-label="Your profile" className="ml-auto flex min-h-11 items-center gap-2.5 rounded-md py-1 pl-2 pr-1 hover:bg-line/50">
            {isAdmin && <span className="text-xs font-semibold text-ink/55">Admin</span>}
            <span className="hidden max-w-[12rem] truncate text-sm font-semibold md:inline">{profile?.name || user.email}</span>
            <span className="flex size-9 items-center justify-center rounded-full bg-ink text-sm font-bold text-white">{initial}</span>
          </Link>
        )}
      </div>
    </header>
  );
}
