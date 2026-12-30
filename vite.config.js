import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'node:fs';
import path from 'node:path';

// In production, Vercel runs the files in api/ as serverless functions.
// In local dev, this small plugin runs the same files inside the Vite server,
// so `npm run dev` is enough (no Vercel account or CLI needed).
function apiDevServer() {
  const apiDir = path.resolve('api');
  return {
    name: 'argus-api-dev',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith('/api/')) return next();
        const url = new URL(req.url, 'http://localhost');
        let file = path.resolve('.' + url.pathname + '.js');
        const query = Object.fromEntries(url.searchParams);
        // Dynamic routes like api/trip/[action].js (same as Vercel): /api/trip/start → action = "start"
        if (!fs.existsSync(file) && fs.existsSync(path.dirname(file))) {
          const dyn = fs.readdirSync(path.dirname(file)).find((f) => /^\[\w+\]\.js$/.test(f));
          if (dyn) {
            query[dyn.slice(1, -4)] = path.basename(file, '.js');
            file = path.join(path.dirname(file), dyn);
          }
        }
        res.status = (code) => { res.statusCode = code; return res; };
        res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
        if (!file.startsWith(apiDir + path.sep) || file.includes(`${path.sep}_lib${path.sep}`) || !fs.existsSync(file)) {
          return res.status(404).json({ error: 'Not found' });
        }
        try {
          let raw = '';
          for await (const chunk of req) raw += chunk;
          req.body = raw ? JSON.parse(raw) : {};
          req.query = query;
          const mod = await server.ssrLoadModule(file);
          await mod.default(req, res);
        } catch (err) {
          console.error(err);
          if (!res.headersSent) res.status(500).json({ error: err.message || 'Server error' });
        }
      });
    },
  };
}

// Installable app (PWA). Service worker is built for production only (never in `npm run dev`).
// Caching: ONLY the app's own build files (JS, CSS, HTML, icons) are precached, so the app opens
// offline. There are no runtime caching rules, so /api/* and Supabase calls always go to the network
// and are never cached. Data bundled into the JS (e.g. src/data/helplines.json in Phase 6) is part
// of the precache, so helpline numbers will be available offline automatically.
// registerType 'prompt' (not 'autoUpdate'): 'autoUpdate' reloads the page by itself, which could
// interrupt an active ride. New versions still download in the background; UpdatePrompt.jsx shows
// "New version available — Refresh".
function pwa() {
  return VitePWA({
    registerType: 'prompt',
    injectRegister: false, // registered by src/components/UpdatePrompt.jsx
    devOptions: { enabled: false },
    manifest: {
      id: '/',
      name: 'ARGUS',
      short_name: 'ARGUS',
      description: 'Safer routes and Ride Mode for women in Bengaluru',
      lang: 'en-IN',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      theme_color: '#0a4a50',
      background_color: '#eef3f2',
      categories: ['navigation', 'travel', 'lifestyle'],
      icons: [
        { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
        { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,svg,png,ico,json,webmanifest}'],
      globIgnores: ['**/places-index.json', '**/streetlights/*.json', '**/Route3D-*', '**/RideMap3D-*', '**/map3d*', '**/maplibre*'], // big: downloaded only when needed
      navigateFallback: '/index.html',
      navigateFallbackDenylist: [/^\/api\//],
      cleanupOutdatedCaches: true,
      maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
    },
  });
}

export default defineConfig(({ mode }) => {
  // Make server-only variables from .env available to api/ handlers in dev.
  const env = loadEnv(mode, process.cwd(), '');
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v;
  return {
    plugins: [react(), tailwindcss(), apiDevServer(), pwa()],
    // The 3D map library gets its own file, so it can be left out of the precache (see globIgnores).
    build: { rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules/maplibre-gl') ? 'maplibre' : undefined) } } },
  };
});
