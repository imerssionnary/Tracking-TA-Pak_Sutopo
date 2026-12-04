'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { getBrowserClient } from '@/lib/supabase/client';

export type AuthAudience = 'student' | 'lecturer' | 'any';
type Mode = 'login' | 'register';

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
 * Form masuk / daftar. `audience` membatasi siapa yang cocok memakai form ini:
 *  - student  : Mahasiswa & Coordinator (boleh daftar mandiri)
 *  - lecturer : Dosen & Coordinator (tanpa daftar mandiri; akun dosen diatur Coordinator)
 *  - any      : tanpa pembatasan (halaman /login)
 */
export default function AuthForm({
  audience = 'any',
  initialError = '',
}: {
  audience?: AuthAudience;
  initialError?: string;
}) {
  const router = useRouter();
  const canRegister = audience !== 'lecturer';
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [nim, setNim] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [info, setInfo] = useState('');

  const finish = () => {
    router.replace('/');
    router.refresh();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const supabase = getBrowserClient();
    if (!supabase) return;
    setError('');
    setInfo('');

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
          setError(err.message === 'Invalid login credentials' ? 'Email atau password salah.' : err.message);
          return;
        }

        // Pastikan akun cocok dengan pintu yang dipilih di welcome screen
        if (audience !== 'any' && data.user) {
          const { data: profile } = await supabase.from('profiles').select('role').eq('id', data.user.id).maybeSingle();
          const role = (profile as { role?: string } | null)?.role;
          if (audience === 'lecturer' && role === 'student') {
            await supabase.auth.signOut();
            setError('Akun ini terdaftar sebagai Mahasiswa. Kembali dan pilih opsi Student.');
            return;
          }
          if (audience === 'student' && role === 'lecturer') {
            await supabase.auth.signOut();
            setError('Akun ini terdaftar sebagai Dosen. Kembali dan pilih opsi Lecturer.');
            return;
          }
        }
        finish();
      } else {
        const { data, error: err } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim(), nim_or_nip: nim.trim() },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });
        if (err) {
          setError(err.message);
          return;
        }
        if (data.session) {
          finish();
        } else {
          setInfo('Pendaftaran berhasil. Cek email Anda untuk konfirmasi, lalu login.');
          setMode('login');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    const supabase = getBrowserClient();
    if (!supabase) return;
    setError('');
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (err) setError(err.message);
  };

  return (
    <div>
      {/* SSO satu klik: Google lewat Supabase Auth. Peran tetap ditentukan database (bukan oleh Google/klien). */}
      <button
        type="button"
        onClick={google}
        className="btn mb-1 w-full border border-white/20 !bg-white py-2.5 !text-slate-800 hover:!brightness-95"
      >
        <GoogleIcon /> Masuk dengan Google
      </button>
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
                required
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-muted">NIM / NIP (opsional)</span>
              <input className="input" value={nim} onChange={(e) => setNim(e.target.value)} />
            </label>
          </>
        )}
        <label className="block text-sm">
          <span className="mb-1 block text-muted">Email</span>
          <input
            type="email"
            className="input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-muted">Password</span>
          <input
            type="password"
            className="input"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            minLength={6}
            required
          />
        </label>

        {error && (
          <p role="alert" className="rounded-lg border border-red-400/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            {error}
          </p>
        )}
        {info && (
          <p className="rounded-lg border border-green-400/30 bg-green-500/10 px-3 py-2 text-sm text-green-300">
            {info}
          </p>
        )}

        <button type="submit" disabled={busy} className="btn btn-primary w-full">
          {busy && <Loader2 size={16} className="animate-spin" />}
          {mode === 'login' ? 'Masuk' : 'Daftar'}
        </button>
      </form>

      {audience === 'lecturer' ? (
        <p className="mt-3 text-center text-xs text-muted">
          Akun Dosen Pembimbing diatur oleh Coordinator. Login Google dengan email yang sudah didaftarkan akan
          langsung mendapat peran dosen; selain itu masuk sebagai Mahasiswa.
        </p>
      ) : (
        <p className="mt-3 text-center text-xs text-muted">
          Akun baru langsung aktif sebagai Mahasiswa. Peran lain tidak diberikan otomatis — hanya Coordinator yang
          dapat mengubahnya.
        </p>
      )}
    </div>
  );
}
