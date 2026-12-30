import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import BottomNav from './components/BottomNav.jsx';
import UpdatePrompt from './components/UpdatePrompt.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Help from './pages/Help.jsx';
import Helplines from './pages/Helplines.jsx';
import { AuthProvider, useAuth } from './hooks/useAuth.jsx';
import { supabaseConfigured } from './lib/supabase.js';
import { Compass, Lock } from 'lucide-react';
import { ButtonLink, Empty, Page, Spinner } from './components/ui.jsx';

// Pages load only when first opened (smaller first download on mobile data). Login, Register and
// the Help/Helplines pages stay in the main file so they open instantly, even on a bad connection.
// If a new version was deployed while the app was open, an old page file may be gone: reload once.
function lazyPage(load) {
  return lazy(() =>
    load()
      .then((mod) => {
        sessionStorage.removeItem('argus-chunk-reload');
        return mod;
      })
      .catch((err) => {
      if (!sessionStorage.getItem('argus-chunk-reload')) {
        sessionStorage.setItem('argus-chunk-reload', '1');
        window.location.reload();
        return new Promise(() => {});
      }
      throw err;
    })
  );
}
const Home = lazyPage(() => import('./pages/Home.jsx'));
const Report = lazyPage(() => import('./pages/Report.jsx'));
const ReportDetail = lazyPage(() => import('./pages/ReportDetail.jsx'));
const Admin = lazyPage(() => import('./pages/Admin.jsx'));
const Contacts = lazyPage(() => import('./pages/Contacts.jsx'));
const Ride = lazyPage(() => import('./pages/Ride.jsx'));
const RideStart = lazyPage(() => import('./pages/RideStart.jsx'));
const Trip = lazyPage(() => import('./pages/Trip.jsx'));
const Track = lazyPage(() => import('./pages/Track.jsx'));
const Rights = lazyPage(() => import('./pages/Rights.jsx'));
const WhatToDo = lazyPage(() => import('./pages/WhatToDo.jsx'));
const Support = lazyPage(() => import('./pages/Support.jsx'));
const Places = lazyPage(() => import('./pages/Places.jsx'));
const PlaceDetail = lazyPage(() => import('./pages/PlaceDetail.jsx'));
const AdminStats = lazyPage(() => import('./pages/AdminStats.jsx'));
const Profile = lazyPage(() => import('./pages/Profile.jsx'));
const Privacy = lazyPage(() => import('./pages/Privacy.jsx'));
const Simulation = lazyPage(() => import('./pages/Simulation.jsx'));

function NotFound() {
  return (
    <Page>
      <Empty icon={Compass} title="Page not found" action={<ButtonLink to="/" className="mt-2">Go to route planner</ButtonLink>}>
        The link may be old or mistyped.
      </Empty>
    </Page>
  );
}

// Pages that need a logged-in user. Others are sent to /login and brought back afterwards.
function Protected({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Page><Spinner /></Page>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

// Admin pages. (The database enforces this too: RLS lets only admins see or moderate pending items.)
function AdminOnly({ children }) {
  const { isAdmin, profileLoading } = useAuth();
  if (profileLoading) return <Page><Spinner /></Page>;
  if (!isAdmin) return <Page><Empty icon={Lock} title="For moderators only" /></Page>;
  return children;
}

function ConfigMissing() {
  return (
    <div className="mx-auto max-w-md p-6">
      <h1 className="mb-2 text-xl font-bold">Setup needed</h1>
      <p className="text-ink/75">
        <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> are missing. Add them to <code>.env</code> and restart <code>npm run dev</code>.
      </p>
    </div>
  );
}

export default function App() {
  if (!supabaseConfigured) return <ConfigMissing />;
  return (
    <AuthProvider>
      <div className="flex h-full flex-col">
        <Navbar />
        <main className="min-h-0 flex-1">
          <Suspense fallback={<Page><Spinner /></Page>}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/" element={<Protected><Home /></Protected>} />
            <Route path="/report" element={<Protected><Report /></Protected>} />
            <Route path="/reports/:id" element={<Protected><ReportDetail /></Protected>} />
            <Route path="/contacts" element={<Protected><Contacts /></Protected>} />
            <Route path="/ride" element={<Protected><Ride /></Protected>} />
            <Route path="/ride/new" element={<Protected><RideStart /></Protected>} />
            <Route path="/trip/:id" element={<Protected><Trip /></Protected>} />
            <Route path="/track/:token" element={<Track />} />
            <Route path="/demo" element={<Simulation />} />
            {/* Help pages work without logging in: helplines and rights must be reachable in an emergency. */}
            <Route path="/help" element={<Help />} />
            <Route path="/help/helplines" element={<Helplines />} />
            <Route path="/help/rights" element={<Rights />} />
            <Route path="/help/rights/:topic" element={<Rights />} />
            <Route path="/help/what-to-do" element={<WhatToDo />} />
            <Route path="/help/what-to-do/:id" element={<WhatToDo />} />
            <Route path="/support" element={<Protected><Support /></Protected>} />
            <Route path="/places" element={<Protected><Places /></Protected>} />
            <Route path="/places/:id" element={<Protected><PlaceDetail /></Protected>} />
            <Route path="/admin" element={<Protected><AdminOnly><Admin /></AdminOnly></Protected>} />
            <Route path="/admin/stats" element={<Protected><AdminOnly><AdminStats /></AdminOnly></Protected>} />
            <Route path="/profile" element={<Protected><Profile /></Protected>} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </main>
        <BottomNav />
        <UpdatePrompt />
      </div>
    </AuthProvider>
  );
}
