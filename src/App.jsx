import { Routes, Route, Link } from 'react-router-dom';
import Navbar from './components/Navbar.jsx';
import Home from './pages/Home.jsx';

function NotFound() {
  return (
    <div className="p-6 text-center">
      <p className="mb-4 text-lg">Page not found.</p>
      <Link to="/" className="inline-block rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white">Go home</Link>
    </div>
  );
}

export default function App() {
  return (
    <div className="flex h-full flex-col">
      <Navbar />
      <main className="min-h-0 flex-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  );
}
