'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, GraduationCap, Presentation, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { OBSERVE_OPTIONS, SITE, WELCOME, type GateRole } from '@/config/site';
import AuthForm from './AuthForm';
import GuestHome from './GuestHome';
import RotatingBackground from './RotatingBackground';

type Stage = 'welcome' | 'guest';

const STAGE_KEY = 'ta-gate-stage-v1';
const ROLE_ICON: Record<GateRole, LucideIcon> = {
  guest: Eye,
  student: GraduationCap,
  lecturer: Presentation,
};

function AuthModal({ role, onClose }: { role: 'student' | 'lecturer'; onClose: () => void }) {
  const opt = OBSERVE_OPTIONS.find((o) => o.id === role);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="animate-fade-in fixed inset-0 z-40 flex items-end justify-center bg-black/55 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={`Masuk sebagai ${opt?.label}`}
    >
      <div className="glass-strong animate-slide-up max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-2xl p-5 shadow-2xl sm:rounded-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-muted">{WELCOME.observeLabel}</p>
            <h2 className="text-xl font-semibold">{opt?.label}</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Tutup" className="btn btn-secondary h-9 w-9 !p-0">
            <X size={16} />
          </button>
        </div>
        <AuthForm audience={role} />
      </div>
    </div>
  );
}

function Welcome({ onPick }: { onPick: (role: GateRole) => void }) {
  return (
    <main
      className="safe-x relative z-10 flex min-h-dvh flex-col items-center justify-center text-center"
      // jarak atas/bawah mengikuti area aman HP; bawah lebih lega agar tidak tertutup kontrol latar
      style={{
        paddingTop: 'max(2.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(4.5rem, calc(env(safe-area-inset-bottom) + 3.5rem))',
      }}
    >
      <h1>
        <span
          className="font-script block text-[4rem] leading-none sm:text-[7rem] [@media(max-height:560px)]:!text-[3rem]"
          style={{ textShadow: '0 4px 22px rgba(0,0,0,0.6), 0 1px 2px rgba(0,0,0,0.65)' }}
        >
          {WELCOME.scriptWord}
        </span>
        <span
          className="mt-3 block text-base font-light tracking-wide text-ink sm:text-2xl [@media(max-height:560px)]:!text-base"
          style={{ textShadow: '0 1px 10px rgba(0,0,0,0.7)' }}
        >
          {WELCOME.restText}
        </span>
      </h1>
      <p className="mt-4 max-w-xl text-sm text-ink/80" style={{ textShadow: '0 1px 8px rgba(0,0,0,0.7)' }}>
        {SITE.showcaseTitle} · {SITE.lecturerFullName}
      </p>

      <section aria-labelledby="observe-label" className="mt-8 w-full max-w-3xl sm:mt-10 [@media(max-height:560px)]:mt-5">
        <h2
          id="observe-label"
          className="mb-3 text-xs font-medium uppercase tracking-[0.3em] text-ink/90"
          style={{ textShadow: '0 1px 8px rgba(0,0,0,0.7)' }}
        >
          {WELCOME.observeLabel}
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {OBSERVE_OPTIONS.map((opt, i) => {
            const Icon = ROLE_ICON[opt.id];
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onPick(opt.id)}
                style={{ animationDelay: `${120 + i * 90}ms` }}
                className="glass animate-slide-up group flex flex-row items-center gap-4 rounded-2xl p-4 text-left opacity-0 transition hover:-translate-y-0.5 hover:border-[var(--accent)] sm:flex-col sm:gap-3 sm:py-6 sm:text-center [animation-fill-mode:forwards]"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent transition group-hover:bg-accent group-hover:text-app">
                  <Icon size={22} />
                </span>
                <span>
                  <span className="block text-lg font-semibold">{opt.label}</span>
                  <span className="mt-0.5 block text-sm text-muted">{opt.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}

/** Pintu masuk publik: welcome screen → (Guest: etalase) atau (Student/Lecturer: modal login) */
export default function PublicGate() {
  const [stage, setStage] = useState<Stage>('welcome');
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [authRole, setAuthRole] = useState<'student' | 'lecturer' | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Guest yang sudah memilih etalase tetap di etalase saat me-refresh (selama tab ini terbuka)
    if (sessionStorage.getItem(STAGE_KEY) === 'guest') setStage('guest');
    setReady(true);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const go = useCallback((next: Stage) => {
    setLeaving(true);
    timer.current = setTimeout(() => {
      setStage(next);
      sessionStorage.setItem(STAGE_KEY, next);
      setLeaving(false);
      window.scrollTo({ top: 0 });
    }, 220);
  }, []);

  const pick = (role: GateRole) => {
    if (role === 'guest') go('guest');
    else setAuthRole(role);
  };

  return (
    <>
      <RotatingBackground />
      {ready && (
        <div key={stage} className={leaving ? 'animate-fade-out' : 'animate-fade-in'}>
          {stage === 'welcome' ? <Welcome onPick={pick} /> : <GuestHome onBack={() => go('welcome')} />}
        </div>
      )}
      {authRole && <AuthModal role={authRole} onClose={() => setAuthRole(null)} />}
    </>
  );
}
