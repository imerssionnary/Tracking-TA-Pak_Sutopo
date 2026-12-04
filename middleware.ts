import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

// Hanya /login. Halaman lain tidak menunggu pengecekan sesi di server (lebih cepat);
// sesi dipulihkan oleh klien dan data dilindungi RLS.
export const config = {
  matcher: ['/login'],
};
