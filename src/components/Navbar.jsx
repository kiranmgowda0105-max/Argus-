import { Link } from 'react-router-dom';

export default function Navbar() {
  return (
    <header className="flex h-14 shrink-0 items-center bg-indigo-700 px-4 text-white shadow">
      <Link to="/" className="text-xl font-bold tracking-wide">ARGUS</Link>
      <span className="ml-3 hidden text-sm text-indigo-200 sm:inline">Safer routes in Bengaluru</span>
    </header>
  );
}
