'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, GraduationCap, Presentation, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { OBSERVE_OPTIONS, WELCOME, type GateRole } from '@/config/site';
import { useApp } from '@/context/AppContext';
import AuthForm, { LAST_AUDIENCE_KEY } from './AuthForm';
import GuestHome from './GuestHome';
import IndustryStrip from './IndustryStrip';
import RotatingQuote from './RotatingQuote';
import InstallButton from './InstallButton';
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

function Welcome({ onPick, last }: { onPick: (role: GateRole) => void; last: GateRole | null }) {
  return (
    <main className="safe-x welcome-pad relative z-10 flex min-h-dvh flex-col items-center justify-center text-center">
      <h1>
        <span
          className="font-script block text-[4rem] leading-none sm:text-[7rem] [@media(max-height:560px)]:!text-[3rem]"
          style={{ textShadow: '0 4px 22px rgba(0,0,0,0.6), 0 1px 2px rgba(0,0,0,0.65)' }}
        >
          {WELCOME.scriptWord}
        </span>
      </h1>

      {/* Kalimat motivasi berganti halus; tinggi area terkunci oleh kalimat terpanjang → kartu di bawah tidak bergeser */}
      <div
        className="mt-4 w-full max-w-xl px-2 text-lg leading-snug text-ink sm:mt-5 sm:max-w-2xl sm:text-[1.65rem] sm:leading-snug [@media(max-height:560px)]:mt-2 [@media(max-height:560px)]:!text-base"
        style={{ textShadow: '0 1px 12px rgba(0,0,0,0.85), 0 0 2px rgba(0,0,0,0.6)' }}
      >
        <RotatingQuote quotes={WELCOME.quotes} intervalMs={WELCOME.quoteIntervalMs} />
      </div>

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
                  <span className="block text-lg font-semibold">
                    {opt.label}
                    {last === opt.id && (
                      <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 align-middle text-[10px] font-medium uppercase tracking-wide text-accent">
                        Terakhir dipakai
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-sm text-muted">{opt.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <IndustryStrip className="mt-8 [@media(max-height:560px)]:mt-5" />
      <InstallButton className="mt-4 !px-4 !py-2 text-xs" />
    </main>
  );
}

/** Pintu masuk publik: welcome screen → (Guest: etalase) atau (Student/Lecturer: modal login) */
export default function PublicGate() {
  const [stage, setStage] = useState<Stage>('welcome');
  const [ready, setReady] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [authRole, setAuthRole] = useState<'student' | 'lecturer' | null>(null);
  const [lastRole, setLastRole] = useState<GateRole | null>(null);
  const { sessionNotice, clearSessionNotice } = useApp();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // Guest yang sudah memilih etalase tetap di etalase saat me-refresh (selama tab ini terbuka)
    if (sessionStorage.getItem(STAGE_KEY) === 'guest') setStage('guest');
    // Pintu masuk yang terakhir dipakai (hanya penanda tampilan; role tetap dari database)
    try {
      const last = localStorage.getItem(LAST_AUDIENCE_KEY);
      if (last === 'student' || last === 'lecturer') setLastRole(last);
    } catch {
      /* penyimpanan diblokir: abaikan */
    }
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
      {sessionNotice && (
        <div
          role="status"
          className="glass-strong animate-slide-up fixed inset-x-3 top-3 z-50 mx-auto flex max-w-md items-start gap-3 rounded-xl px-4 py-3 text-sm shadow-2xl"
          style={{ top: 'max(0.75rem, env(safe-area-inset-top))' }}
        >
          <span className="flex-1">{sessionNotice}</span>
          <button type="button" onClick={clearSessionNotice} aria-label="Tutup pemberitahuan" className="shrink-0 text-muted hover:text-ink">
            <X size={16} />
          </button>
        </div>
      )}
      {ready && (
        <div key={stage} className={leaving ? 'animate-fade-out' : 'animate-fade-in'}>
          {stage === 'welcome' ? <Welcome onPick={pick} last={lastRole} /> : <GuestHome onBack={() => go('welcome')} />}
        </div>
      )}
      {authRole && <AuthModal role={authRole} onClose={() => setAuthRole(null)} />}
    </>
  );
}
