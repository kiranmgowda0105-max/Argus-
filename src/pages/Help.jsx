import { Link } from 'react-router-dom';
import { Compass, Phone, Scale, MapPinned, Star, Users } from 'lucide-react';
import { useAuth } from '../hooks/useAuth.jsx';
import { Call112, Disclaimer, HelpPage, PageTitle } from '../components/HelpParts.jsx';
import { List, ListRow, SectionTitle } from '../components/ui.jsx';

const NOW = [
  { to: '/help/helplines', icon: Phone, title: 'Helplines', text: 'Women, cyber crime, ambulance, legal aid. Tap to call.' },
  { to: '/help/what-to-do', icon: Compass, title: 'What to do if…', text: 'Short steps: being followed, unsafe ride, online abuse' },
  { to: '/help/rights', icon: Scale, title: 'Your rights', text: 'FIR, Zero FIR, harassment at work, online harassment' },
];
const NEARBY = [
  { to: '/support', icon: MapPinned, title: 'Support near you', text: 'Police stations, hospitals, clinics and NGOs on a map' },
  { to: '/places', icon: Star, title: 'Safe places', text: 'PGs, hostels, cafés and bus stops rated by other women' },
  { to: '/contacts', icon: Users, title: 'Trusted contacts', text: 'People who get your Ride Mode alerts' },
];

// Help hub. Open without logging in (helplines and rights must work in an emergency);
// the map-based parts need an account.
export default function Help() {
  const { user } = useAuth();
  return (
    <HelpPage>
      <PageTitle intro="If you are in danger right now, call 112.">Help</PageTitle>
      <Call112 />

      <List>
        {NOW.map((it) => (
          <ListRow key={it.to} to={it.to} icon={it.icon} title={it.title} subtitle={it.text} />
        ))}
      </List>

      {user ? (
        <section className="space-y-2">
          <SectionTitle>Around you</SectionTitle>
          <List>
            {NEARBY.map((it) => (
              <ListRow key={it.to} to={it.to} icon={it.icon} title={it.title} subtitle={it.text} />
            ))}
          </List>
        </section>
      ) : (
        <p className="px-1 text-sm text-ink/70">
          <Link to="/login" className="font-semibold text-brand-700 underline">
            Log in
          </Link>{' '}
          for safe routes, Ride Mode, nearby support and safe places.
        </p>
      )}
      <Disclaimer />
    </HelpPage>
  );
}
