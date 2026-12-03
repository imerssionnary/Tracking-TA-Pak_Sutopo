import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

/** Tujuan redirect Google OAuth & link konfirmasi email: menukar `code` menjadi sesi */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(`${origin}/`);
    } catch {
      // jatuh ke redirect error di bawah
    }
  }
  return NextResponse.redirect(`${origin}/login?error=auth`);
}
