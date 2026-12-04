import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** false jika .env.local belum diisi — aplikasi menampilkan panduan setup, bukan error */
export const isSupabaseConfigured = Boolean(url && anonKey && url.startsWith('http'));

let client: SupabaseClient | null = null;
let googleEnabledCache: Promise<boolean | null> | null = null;

/**
 * Apakah login Google sudah diaktifkan di proyek Supabase? Dibaca dari endpoint publik /auth/v1/settings
 * (hanya memakai kunci anon). Dipakai agar tombol Google bisa memberi status yang jelas SEBELUM mengalihkan
 * browser — tanpa ini, provider yang belum aktif membuat browser berpindah ke halaman JSON error.
 * Hasil `null` = tidak diketahui (jaringan gagal) → anggap bisa dicoba.
 */
export function getGoogleEnabled(): Promise<boolean | null> {
  if (!isSupabaseConfigured) return Promise.resolve(null);
  googleEnabledCache ??= fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey as string } })
    .then((r) => (r.ok ? (r.json() as Promise<{ external?: { google?: boolean } }>) : null))
    .then((j) => (typeof j?.external?.google === 'boolean' ? j.external.google : null))
    .catch(() => null);
  return googleEnabledCache;
}

/** Supabase client untuk browser (singleton). Hanya panggil di effect / event handler. */
export function getBrowserClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) client = createBrowserClient(url as string, anonKey as string);
  return client;
}
