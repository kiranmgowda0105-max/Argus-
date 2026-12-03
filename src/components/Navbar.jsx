import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';

export default function Navbar() {
  const { user, profile, isAdmin, signOut } = useAuth();
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 bg-indigo-700 px-4 text-white shadow">
      <Link to="/" className="text-xl font-bold tracking-wide">ARGUS</Link>
      <span className="hidden text-sm text-indigo-200 sm:inline">Safer routes in Bengaluru</span>
      {user && (
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden max-w-[10rem] truncate text-sm text-indigo-100 sm:inline">{profile?.name || user.email}</span>
          {isAdmin && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-amber-950">Admin</span>}
          <button type="button" onClick={signOut} className="h-10 rounded-lg px-3 text-sm font-medium hover:bg-indigo-600">
            Log out
          </button>
        </div>
      )}
    </header>
  );
}
