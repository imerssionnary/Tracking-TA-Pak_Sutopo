import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Hanya dipakai untuk /login: pengguna yang SUDAH punya sesi tidak perlu melihat halaman login lagi,
 * jadi langsung diarahkan ke dashboard ("/"). Dashboard menampilkan tampilan sesuai role yang dibaca dari
 * database (tabel profiles) — middleware tidak pernah menentukan atau mengubah role.
 *
 * Halaman lain sengaja TIDAK melewati middleware (halaman dimuat lebih cepat): sesi dipulihkan & disegarkan
 * oleh Supabase client di browser, dan keamanan data tetap dijaga RLS di database.
 *
 * getClaims() memverifikasi tanda tangan JWT (lokal bila kunci asimetris, atau lewat server bila tidak) dan
 * menyegarkan token yang hampir kedaluwarsa. Tidak mempercayai isi cookie begitu saja.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return response; // belum dikonfigurasi: halaman panduan setup akan tampil

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  let signedIn = false;
  try {
    const { data } = await supabase.auth.getClaims();
    signedIn = Boolean(data?.claims?.sub);
  } catch {
    signedIn = false; // gangguan jaringan/Auth: biarkan halaman login tampil
  }

  if (signedIn) {
    const target = request.nextUrl.clone();
    target.pathname = '/';
    target.search = '';
    const redirect = NextResponse.redirect(target);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c)); // pertahankan cookie yang baru disegarkan
    return redirect;
  }

  return response;
}
