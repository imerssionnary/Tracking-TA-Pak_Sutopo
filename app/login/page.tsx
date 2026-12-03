'use client';

import { Suspense, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BookOpenCheck, Loader2 } from 'lucide-react';
import SetupNotice from '@/components/SetupNotice';
import { getBrowserClient, isSupabaseConfigured } from '@/lib/supabase/client';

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

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [nim, setNim] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get('error') ? 'Login gagal atau tautan sudah kedaluwarsa. Coba lagi.' : '');
  const [info, setInfo] = useState('');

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
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) {
          setError(err.message === 'Invalid login credentials' ? 'Email atau password salah.' : err.message);
          return;
        }
        router.replace('/');
        router.refresh();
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
          router.replace('/');
          router.refresh();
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
    <div className="card w-full max-w-md p-6 shadow-2xl">
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-app">
          <BookOpenCheck size={22} />
        </span>
        <div>
          <h1 className="text-lg font-semibold leading-tight">Tracking Bimbingan TA</h1>
          <p className="text-sm text-muted">Bimbingan Pak Sutopo</p>
        </div>
      </div>

      <div role="tablist" className="mb-4 grid grid-cols-2 rounded-lg border bg-app p-0.5">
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

      <div className="my-4 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-[var(--border)]" /> atau <span className="h-px flex-1 bg-[var(--border)]" />
      </div>

      <button type="button" onClick={google} className="btn btn-secondary w-full">
        <GoogleIcon /> Lanjutkan dengan Google
      </button>

      <p className="mt-4 text-center text-sm">
        <Link href="/" className="text-accent hover:underline">
          ← Lihat etalase publik tanpa login
        </Link>
      </p>
      <p className="mt-2 text-center text-xs text-muted">
        Akun baru langsung aktif sebagai Mahasiswa. Role Dosen Pembimbing diatur oleh Coordinator.
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      {isSupabaseConfigured ? (
        <Suspense fallback={null}>
          <LoginForm />
        </Suspense>
      ) : (
        <SetupNotice />
      )}
    </main>
  );
}
