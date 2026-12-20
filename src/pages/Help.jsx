import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.jsx';
import { Call112, Disclaimer, HelpPage } from '../components/HelpParts.jsx';

const ITEMS = [
  { to: '/help/helplines', icon: '☎️', title: 'Helplines', text: 'Women, cyber crime, ambulance, legal aid: tap to call' },
  { to: '/help/what-to-do', icon: '🧭', title: 'What to do if…', text: 'Short steps: being followed, unsafe ride, online abuse' },
  { to: '/help/rights', icon: '⚖️', title: 'Your rights', text: 'FIR, Zero FIR, harassment at work, online harassment' },
  { to: '/support', icon: '🏥', title: 'Support near you', text: 'Police stations, hospitals, clinics and NGOs on a map', login: true },
  { to: '/places', icon: '⭐', title: 'Safe places', text: 'PGs, hostels, cafés, bus stops rated by other women', login: true },
  { to: '/contacts', icon: '👪', title: 'Trusted contacts', text: 'People who get your Ride Mode alerts', login: true },
];

// Help hub. Open without logging in (helplines and rights must work in an emergency);
// the map-based parts need an account.
export default function Help() {
  const { user } = useAuth();
  return (
    <HelpPage>
      <h1 className="text-2xl font-bold">Help</h1>
      <Call112 />
      <ul className="space-y-2">
        {ITEMS.filter((it) => user || !it.login).map((it) => (
          <li key={it.to}>
            <Link to={it.to} className="flex min-h-16 items-center gap-3 rounded-xl bg-white p-3 shadow-sm">
              <span className="text-2xl" aria-hidden="true">{it.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{it.title}</span>
                <span className="block text-sm text-slate-600">{it.text}</span>
              </span>
              <span className="text-slate-400" aria-hidden="true">›</span>
            </Link>
          </li>
        ))}
      </ul>
      {!user && (
        <p className="text-sm text-slate-600">
          <Link to="/login" className="font-semibold text-indigo-700 underline">Log in</Link> for safe routes, Ride Mode, nearby support and safe places.
        </p>
      )}
      <Disclaimer />
    </HelpPage>
  );
}
