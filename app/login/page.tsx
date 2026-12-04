'use client';

import { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BookOpenCheck } from 'lucide-react';
import AuthForm from '@/components/AuthForm';
import RotatingBackground from '@/components/RotatingBackground';
import SetupNotice from '@/components/SetupNotice';
import { SITE } from '@/config/site';
import { useApp } from '@/context/AppContext';
import { callbackErrorMessage, safeNextPath } from '@/lib/auth-messages';
import { isSupabaseConfigured } from '@/lib/supabase/client';

function LoginCard() {
  const params = useSearchParams();
  const router = useRouter();
  const { status } = useApp();
  const initialError = callbackErrorMessage(params.get('error'));
  const next = safeNextPath(params.get('next'));

  // Sudah punya sesi (mis. membuka /login dari riwayat/PWA): langsung ke dashboard, tanpa form berulang
  useEffect(() => {
    if (status === 'ready' || status === 'pending' || status === 'noprofile') router.replace(next);
  }, [status, next, router]);

  return (
    <div className="glass-strong animate-slide-up w-full max-w-md rounded-2xl p-6 shadow-2xl">
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-app">
          <BookOpenCheck size={22} />
        </span>
        <div className="min-w-0">
          <h1 className="text-lg font-semibold leading-tight">{SITE.appName}</h1>
          <p className="text-sm text-muted">{SITE.lecturerFullName}</p>
        </div>
      </div>

      <AuthForm audience="any" initialError={initialError} next={next} />

      <p className="mt-4 text-center text-sm">
        <Link href="/" className="text-accent hover:underline">
          ← Kembali ke halaman utama
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <>
      <RotatingBackground />
      <main className="relative z-10 flex min-h-dvh items-center justify-center p-4">
        {isSupabaseConfigured ? (
          <Suspense fallback={null}>
            <LoginCard />
          </Suspense>
        ) : (
          <SetupNotice />
        )}
      </main>
    </>
  );
}
