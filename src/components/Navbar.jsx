import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';

export default function Navbar() {
  const { user, profile, isAdmin, signOut } = useAuth();
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 bg-indigo-700 px-4 text-white shadow">
      <Link to="/" className="flex h-10 items-center text-xl font-bold tracking-wide">ARGUS</Link>
      <span className="hidden text-sm text-indigo-200 sm:inline">Safer routes in Bengaluru</span>
      {user && (
        <div className="ml-auto flex items-center gap-2">
          <Link to="/profile" className="flex h-10 max-w-[10rem] items-center gap-1 truncate rounded-lg px-2 text-sm text-indigo-100 hover:bg-indigo-600" aria-label="Profile">
            <span aria-hidden="true">👤</span>
            <span className="hidden truncate sm:inline">{profile?.name || user.email}</span>
          </Link>
          {isAdmin && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-amber-950">Admin</span>}
          <button type="button" onClick={signOut} className="h-10 rounded-lg px-3 text-sm font-medium hover:bg-indigo-600">
            Log out
          </button>
        </div>
      )}
    </header>
  );
}
