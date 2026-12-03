// Supabase client with the SERVICE ROLE key: bypasses Row Level Security.
// Server only (api/ and scripts/). Never import this from src/.
import { createClient } from '@supabase/supabase-js';

let client;

export function supabaseAdmin() {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set on the server');
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}
