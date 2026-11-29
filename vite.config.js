import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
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
        const file = path.resolve('.' + url.pathname + '.js');
        res.status = (code) => { res.statusCode = code; return res; };
        res.json = (obj) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(obj)); };
        if (!file.startsWith(apiDir + path.sep) || file.includes(`${path.sep}_lib${path.sep}`) || !fs.existsSync(file)) {
          return res.status(404).json({ error: 'Not found' });
        }
        try {
          let raw = '';
          for await (const chunk of req) raw += chunk;
          req.body = raw ? JSON.parse(raw) : {};
          req.query = Object.fromEntries(url.searchParams);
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

export default defineConfig(({ mode }) => {
  // Make server-only variables from .env available to api/ handlers in dev.
  const env = loadEnv(mode, process.cwd(), '');
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v;
  return { plugins: [react(), tailwindcss(), apiDevServer()] };
});
