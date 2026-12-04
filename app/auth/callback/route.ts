import { NextResponse } from 'next/server';
import { safeNextPath } from '@/lib/auth-messages';
import { createClient } from '@/lib/supabase/server';

/**
 * Tujuan redirect Google OAuth & link konfirmasi email: menukar `code` menjadi sesi (cookie), lalu
 * mengarahkan ke `next` (path internal yang divalidasi). Kegagalan diarahkan ke /login dengan kode
 * singkat (?error=cancelled|expired|provider|auth) yang diterjemahkan menjadi pesan ramah di halaman login.
 * Peran pengguna TIDAK ditentukan di sini — selalu dari tabel profiles di database.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const next = safeNextPath(searchParams.get('next'));
  const fail = (code: string) => NextResponse.redirect(`${origin}/login?error=${code}`);

  // Penyedia (Google) mengembalikan error, mis. pengguna menekan "Batal"
  const providerError = searchParams.get('error');
  if (providerError) {
    const errorCode = searchParams.get('error_code') ?? '';
    if (providerError === 'access_denied') return fail('cancelled');
    return fail(errorCode.includes('expired') ? 'expired' : 'provider');
  }

  const code = searchParams.get('code');
  if (!code) return fail('auth');

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
    const msg = error.message.toLowerCase();
    return fail(msg.includes('expired') || msg.includes('flow state') || msg.includes('code verifier') ? 'expired' : 'auth');
  } catch {
    return fail('auth');
  }
}
