'use client';

import { useEffect, useRef, useState } from 'react';

/** Kantong acak: setiap kalimat tampil sekali per putaran, dan kalimat pertama putaran baru ≠ terakhir putaran lama */
function makeBag(n: number, avoid: number): number[] {
  const bag = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  if (n > 1 && bag[0] === avoid) [bag[0], bag[n - 1]] = [bag[n - 1], bag[0]];
  return bag;
}

/**
 * Kalimat motivasi berganti halus (fade + sedikit melayang vertikal).
 * Semua kalimat dirender BERTUMPUK di sel grid yang sama; hanya satu yang terlihat. Dengan begitu tinggi
 * area otomatis = tinggi kalimat terpanjang pada lebar layar saat ini (tidak ada lompatan tata letak,
 * di HP maupun desktop). Pengguna "reduced motion": tidak berputar, kalimat tetap.
 */
export default function RotatingQuote({
  quotes,
  intervalMs,
  className = '',
}: {
  quotes: readonly string[];
  intervalMs: number;
  className?: string;
}) {
  const n = quotes.length;
  const bag = useRef<number[]>([]);
  const [state, setState] = useState<{ current: number; prev: number | null }>(() => {
    const first = makeBag(n, -1);
    return { current: first.shift() ?? 0, prev: null };
  });
  const currentRef = useRef(state.current);
  currentRef.current = state.current;

  useEffect(() => {
    if (n < 2 || intervalMs <= 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    // sisa putaran pertama: semua kalimat selain yang sedang tampil, urutan acak → tiap kalimat tampil sekali per putaran
    bag.current = makeBag(n, currentRef.current).filter((i) => i !== currentRef.current);

    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(
        () => {
          if (document.visibilityState === 'visible') {
            if (bag.current.length === 0) bag.current = makeBag(n, currentRef.current);
            const next = bag.current.shift() as number;
            setState({ current: next, prev: currentRef.current });
          }
          schedule();
        },
        intervalMs + (Math.random() * 1000 - 500), // ±0,5 detik
      );
    };
    schedule();
    return () => clearTimeout(timer);
  }, [n, intervalMs]);

  return (
    <div className={`grid ${className}`}>
      {quotes.map((q, i) => {
        const active = i === state.current;
        const leaving = i === state.prev;
        return (
          <p
            key={q}
            aria-hidden={!active}
            className={`font-quote col-start-1 row-start-1 text-balance italic transition-all duration-[900ms] ease-out motion-reduce:transition-none ${
              active
                ? 'translate-y-0 opacity-100'
                : leaving
                  ? '-translate-y-2.5 opacity-0'
                  : 'translate-y-2.5 opacity-0'
            }`}
          >
            {q}
          </p>
        );
      })}
    </div>
  );
}
