import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** false jika .env.local belum diisi — aplikasi menampilkan panduan setup, bukan error */
export const isSupabaseConfigured = Boolean(url && anonKey && url.startsWith('http'));

let client: SupabaseClient | null = null;

/** Supabase client untuk browser (singleton). Hanya panggil di effect / event handler. */
export function getBrowserClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) client = createBrowserClient(url as string, anonKey as string);
  return client;
}
