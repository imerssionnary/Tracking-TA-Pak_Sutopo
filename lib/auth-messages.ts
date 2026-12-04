/**
 * Pesan error autentikasi yang ramah pengguna (bahasa Indonesia) + penanganan alamat tujuan setelah login.
 */

/** Terjemahkan error dari Supabase Auth menjadi kalimat yang jelas dan dapat ditindaklanjuti */
export function friendlyAuthError(message: string | undefined | null, status?: number): string {
  const m = (message ?? '').toLowerCase();

  if (m.includes('invalid login credentials')) return 'Email atau password salah. Periksa kembali lalu coba lagi.';
  if (m.includes('email not confirmed')) return 'Email belum dikonfirmasi. Buka kotak masuk Anda dan klik tautan konfirmasi, lalu coba lagi.';
  if (m.includes('user already registered') || m.includes('already been registered'))
    return 'Email ini sudah terdaftar. Silakan pilih tab Masuk.';
  if (m.includes('password should be at least') || m.includes('weak password')) return 'Password terlalu pendek atau lemah. Gunakan minimal 6 karakter.';
  if (m.includes('unable to validate email') || m.includes('invalid format') || m.includes('invalid email')) return 'Format email tidak valid.';
  if (m.includes('provider is not enabled') || m.includes('unsupported provider'))
    return 'Login Google belum diaktifkan di server. Gunakan email dan password, atau hubungi Coordinator.';
  if (m.includes('rate limit') || m.includes('too many') || status === 429)
    return 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.';
  if (m.includes('failed to fetch') || m.includes('network') || m.includes('load failed'))
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.';
  if (m.includes('signups not allowed') || m.includes('signup is disabled')) return 'Pendaftaran akun baru sedang dinonaktifkan. Hubungi Coordinator.';
  return 'Gagal masuk. Silakan coba lagi sebentar lagi.';
}

/** Kode `?error=` dari /auth/callback → pesan untuk pengguna */
export function callbackErrorMessage(code: string | null): string {
  switch (code) {
    case 'cancelled':
      return 'Login Google dibatalkan. Anda bisa mencobanya lagi kapan saja.';
    case 'expired':
      return 'Tautan masuk sudah kedaluwarsa atau sudah dipakai. Silakan masuk lagi.';
    case 'provider':
      return 'Google tidak dapat menyelesaikan login. Coba lagi, atau masuk dengan email dan password.';
    case 'auth':
      return 'Login gagal diselesaikan. Silakan coba lagi.';
    default:
      return '';
  }
}

/**
 * Tujuan setelah login (`next`): hanya path internal yang diawali satu "/" — mencegah open-redirect
 * (mis. //evil.com, https://evil.com, /\evil.com).
 */
export function safeNextPath(next: string | null | undefined, fallback = '/'): string {
  if (!next) return fallback;
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001f]/.test(next)) return fallback;
  return next;
}
