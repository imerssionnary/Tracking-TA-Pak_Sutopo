'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useApp } from '@/context/AppContext';
import { friendlyAuthError, safeNextPath } from '@/lib/auth-messages';
import { getBrowserClient, getGoogleEnabled } from '@/lib/supabase/client';

export type AuthAudience = 'student' | 'lecturer' | 'any';
type Mode = 'login' | 'register';

/** Menyimpan pintu masuk terakhir (hanya petunjuk tampilan di layar sambutan — TIDAK memengaruhi role) */
export const LAST_AUDIENCE_KEY = 'ta-last-audience-v1';
/** Email terakhir yang berhasil masuk di perangkat ini (hanya email; tidak pernah menyimpan password) */
export const LAST_EMAIL_KEY = 'ta-last-email-v1';

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.4-.4-3.9z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.9z" />
    </svg>
  );
}

/**
 * Meminta password manager browser (Chrome/Edge/Brave) menawarkan penyimpanan kredensial lewat Credential
 * Management API. Berguna untuk SPA: deteksi otomatis browser kadang tidak mengenali login yang tidak berpindah
 * halaman. Password hanya diserahkan ke password manager browser (sama seperti menekan "Simpan"); aplikasi
 * tidak menyimpannya di mana pun.
 */
function offerToSaveCredential(email: string, password: string) {
  try {
    const w = window as unknown as {
      PasswordCredential?: new (data: { id: string; password: string; name?: string }) => Credential;
    };
    if (!w.PasswordCredential || !navigator.credentials?.store) return;
    void navigator.credentials.store(new w.PasswordCredential({ id: email, password, name: email })).catch(() => undefined);
  } catch {
    /* tidak didukung / diblokir: abaikan */
  }
}

function rememberAudience(audience: AuthAudience) {
  if (audience === 'any') return;
  try {
    window.localStorage.setItem(LAST_AUDIENCE_KEY, audience);
  } catch {
    /* penyimpanan diblokir: abaikan */
  }
}

/**
 * Form masuk / daftar. `audience` membatasi siapa yang cocok memakai form ini:
 *  - student  : Mahasiswa & Coordinator (boleh daftar mandiri)
 *  - lecturer : Dosen & Coordinator (tanpa daftar mandiri; akun dosen diatur Coordinator)
 *  - any      : tanpa pembatasan (halaman /login)
 *
 * Role TIDAK pernah ditentukan di sini: setelah masuk, role dibaca dari tabel profiles di database,
 * dan pencocokan pintu hanya dipakai untuk memberi pesan yang jelas.
 */
export default function AuthForm({
  audience = 'any',
  initialError = '',
  next = '/',
}: {
  audience?: AuthAudience;
  initialError?: string;
  /** tujuan setelah masuk (path internal; divalidasi) */
  next?: string;
}) {
  const router = useRouter();
  const { openRegistration } = useApp();
  const target = safeNextPath(next);
  const canRegister = audience !== 'lecturer';
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [nim, setNim] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [prefilled, setPrefilled] = useState(false);
  const [error, setError] = useState(initialError);
  const [info, setInfo] = useState('');
  const idBase = useId();
  const passwordRef = useRef<HTMLInputElement>(null);

  // Isi otomatis email terakhir yang berhasil masuk (HANYA email, bukan password) lalu fokus ke password
  useEffect(() => {
    try {
      const last = window.localStorage.getItem(LAST_EMAIL_KEY);
      if (last) {
        setEmail((cur) => cur || last);
        setPrefilled(true);
        setTimeout(() => passwordRef.current?.focus(), 50);
      }
    } catch {
      /* penyimpanan diblokir: abaikan */
    }
  }, []);

  // Status login Google (null = belum diketahui). Dicek sejak form tampil agar klik terasa instan & jelas.
  const [googleEnabled, setGoogleEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    void getGoogleEnabled().then((v) => active && setGoogleEnabled(v));
    return () => {
      active = false;
    };
  }, []);

  // Pengguna menekan "Kembali" dari halaman Google → halaman dipulihkan dari cache dengan tombol masih "memproses"
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setGoogleBusy(false);
    };
    window.addEventListener('pageshow', onShow);
    return () => window.removeEventListener('pageshow', onShow);
  }, []);

  const forgetEmail = () => {
    try {
      window.localStorage.removeItem(LAST_EMAIL_KEY);
    } catch {
      /* abaikan */
    }
    setEmail('');
    setPrefilled(false);
  };

  const finish = (savePassword = false) => {
    if (savePassword) offerToSaveCredential(email.trim(), password);
    rememberAudience(audience);
    try {
      window.localStorage.setItem(LAST_EMAIL_KEY, email.trim());
    } catch {
      /* abaikan */
    }
    router.replace(target);
    router.refresh();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = getBrowserClient();
    if (!supabase) return;
    setError('');
    setInfo('');
    setShowPassword(false); // kembalikan ke tipe "password" sebelum kirim agar browser mengenali kolomnya

    if (password.length < 6) {
      setError('Password minimal 6 karakter.');
      return;
    }
    if (mode === 'register' && !fullName.trim()) {
      setError('Nama lengkap wajib diisi.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        const { data, error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) {
          setError(friendlyAuthError(err.message, err.status));
          return;
        }

        // Pastikan akun cocok dengan pintu yang dipilih (hanya untuk pesan yang jelas; role dibaca dari database)
        if (audience !== 'any' && data.user) {
          const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
          const role = (profile as { role?: string } | null)?.role;
          if (audience === 'lecturer' && role === 'student') {
            await supabase.auth.signOut();
            setError('Akun ini terdaftar sebagai Mahasiswa. Tutup jendela ini lalu pilih opsi Student.');
            return;
          }
          if (audience === 'student' && role === 'lecturer') {
            await supabase.auth.signOut();
            setError('Akun ini terdaftar sebagai Dosen. Tutup jendela ini lalu pilih opsi Lecturer.');
            return;
          }
        }
        finish(true); // login email+password berhasil → tawarkan simpan sandi di browser
      } else {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim(), nim_or_nip: nim.trim() },
            emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}`,
          },
        });
        if (err) {
          setError(friendlyAuthError(err.message, err.status));
          return;
        }
        if (data.session) {
          finish(true);
        } else {
          setInfo('Pendaftaran berhasil. Cek email Anda untuk konfirmasi, lalu masuk.');
          setMode('login');
        }
      }
    } catch {
      setError(friendlyAuthError('failed to fetch'));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const supabase = getBrowserClient();
    if (!supabase || googleBusy) return;
    setError('');
    setInfo('');
    setGoogleBusy(true);
    try {
      if ((await getGoogleEnabled()) === false) {
        setError(friendlyAuthError('provider is not enabled'));
        setGoogleBusy(false);
        return;
      }
      const { error: err } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(target)}` },
      });
      if (err) {
        setError(friendlyAuthError(err.message, err.status));
        setGoogleBusy(false);
        return;
      }
      rememberAudience(audience);
      // sukses: browser dialihkan ke Google — tombol tetap "memproses" sampai halaman berganti
    } catch {
      setError(friendlyAuthError('failed to fetch'));
      setGoogleBusy(false);
    }
  };

  const disabled = busy || googleBusy;
  const googleOff = googleEnabled === false;

  return (
    <div>
      {/* SSO satu klik: Google lewat Supabase Auth. Peran tetap ditentukan database (bukan oleh Google/klien). */}
      <button
        type="button"
        onClick={google}
        disabled={disabled || googleOff}
        aria-busy={googleBusy}
        aria-describedby={googleOff ? 'google-off-hint' : undefined}
        className="btn mb-1 w-full border border-white/20 !bg-white py-2.5 !text-slate-800 hover:!brightness-95"
      >
        {googleBusy ? <Loader2 size={18} className="animate-spin" /> : <GoogleIcon />}
        {googleBusy ? 'Mengalihkan ke Google…' : 'Masuk dengan Google'}
      </button>
      {googleOff && (
        <p id="google-off-hint" className="mb-1 text-center text-xs text-yellow-200">
          Login Google belum diaktifkan di server. Gunakan email dan password di bawah.
        </p>
      )}
      <div className="my-4 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-[var(--border)]" /> atau dengan email <span className="h-px flex-1 bg-[var(--border)]" />
      </div>

      {canRegister && (
        <div role="tablist" className="mb-4 grid grid-cols-2 rounded-lg border bg-app/70 p-0.5">
          {(['login', 'register'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setError('');
                setInfo('');
              }}
              className={`rounded-md py-1.5 text-sm font-medium transition ${
                mode === m ? 'bg-accent text-app' : 'text-muted hover:text-ink'
              }`}
            >
              {m === 'login' ? 'Masuk' : 'Daftar'}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="space-y-3">
        {mode === 'register' && (
          <>
            <label className="block text-sm">
              <span className="mb-1 block text-muted">Nama lengkap</span>
              <input
                className="input"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoComplete="name"
                maxLength={100}
                required
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-muted">NRP / NIP (opsional)</span>
              <input className="input" value={nim} onChange={(e) => setNim(e.target.value)} maxLength={30} />
            </label>
          </>
        )}
        {/* Atribut name/id + autocomplete standar agar password manager browser dapat mengisi & menyimpan kredensial */}
        <label className="block text-sm" htmlFor={`${idBase}-email`}>
          <span className="mb-1 block text-muted">Email</span>
          <input
            id={`${idBase}-email`}
            name="email"
            type="email"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete={mode === 'login' ? 'username' : 'email'}
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
        </label>
        <label className="block text-sm" htmlFor={`${idBase}-password`}>
          <span className="mb-1 block text-muted">Password</span>
          <span className="relative block">
            <input
              id={`${idBase}-password`}
              name="password"
              ref={passwordRef}
              type={showPassword ? 'text' : 'password'}
              className="input !pr-11"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={6}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-muted hover:text-ink"
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </span>
        </label>

        {prefilled && mode === 'login' && (
          <p className="-mt-1 text-xs text-muted">
            Email terakhir terisi otomatis (hanya email, bukan password).{' '}
            <button type="button" onClick={forgetEmail} className="text-accent underline-offset-2 hover:underline">
              Bukan Anda? Hapus
            </button>
          </p>
        )}

        {error && (
          <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}
        {info && (
          <p role="status" className="rounded-lg border border-green-400/30 bg-green-500/10 px-3 py-2 text-sm text-green-300">
            {info}
          </p>
        )}

        <button type="submit" disabled={disabled} className="btn btn-primary w-full">
          {busy && <Loader2 size={16} className="animate-spin" />}
          {busy ? (mode === 'login' ? 'Memeriksa akun…' : 'Membuat akun…') : mode === 'login' ? 'Masuk' : 'Daftar'}
        </button>
      </form>

      {audience === 'lecturer' ? (
        <p className="mt-3 text-center text-xs text-muted">
          Akun Dosen Pembimbing diatur oleh Coordinator. Login Google dengan email yang sudah didaftarkan akan
          langsung mendapat peran dosen; selain itu masuk sebagai Mahasiswa.
        </p>
      ) : openRegistration ? (
        <p className="mt-3 text-center text-xs text-muted">
          Akun baru langsung aktif sebagai Mahasiswa. Peran lain tidak diberikan otomatis — hanya Coordinator yang
          dapat mengubahnya.
        </p>
      ) : (
        <p className="mt-3 text-center text-xs text-muted">
          Akun baru perlu disetujui Coordinator sebelum dapat melihat data (email yang sudah didaftarkan Coordinator
          langsung aktif). Peran dosen/coordinator tidak pernah diberikan otomatis.
        </p>
      )}
    </div>
  );
}
