import { Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import BottomNav from './components/BottomNav.jsx';
import UpdatePrompt from './components/UpdatePrompt.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Report from './pages/Report.jsx';
import ReportDetail from './pages/ReportDetail.jsx';
import Admin from './pages/Admin.jsx';
import Contacts from './pages/Contacts.jsx';
import Ride from './pages/Ride.jsx';
import RideStart from './pages/RideStart.jsx';
import Trip from './pages/Trip.jsx';
import Track from './pages/Track.jsx';
import { AuthProvider, useAuth } from './hooks/useAuth.jsx';
import { supabaseConfigured } from './lib/supabase.js';

function NotFound() {
  return (
    <div className="p-6 text-center">
      <p className="mb-4 text-lg">Page not found.</p>
      <Link to="/" className="inline-block rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white">Go home</Link>
    </div>
  );
}

// Pages that need a logged-in user. Others are sent to /login and brought back afterwards.
function Protected({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="p-6 text-slate-500">Loading…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

// Admin pages. (The database enforces this too: RLS lets only admins see or moderate pending items.)
function AdminOnly({ children }) {
  const { isAdmin, profileLoading } = useAuth();
  if (profileLoading) return <p className="p-6 text-slate-500">Loading…</p>;
  if (!isAdmin) return <p className="p-6 text-slate-700">This page is for moderators only.</p>;
  return children;
}

function ConfigMissing() {
  return (
    <div className="mx-auto max-w-md p-6">
      <h1 className="mb-2 text-xl font-bold">Setup needed</h1>
      <p className="text-slate-700">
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
            <Route path="/admin" element={<Protected><AdminOnly><Admin /></AdminOnly></Protected>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
        <BottomNav />
        <UpdatePrompt />
      </div>
    </AuthProvider>
  );
}
