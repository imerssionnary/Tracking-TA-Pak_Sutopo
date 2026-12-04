'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { BACKGROUNDS } from '@/config/backgrounds';
import { BACKGROUND_INTERVAL_MS } from '@/config/site';

function preload(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = src;
  });
}

/**
 * Latar berganti (crossfade) bergaya tab baru browser.
 * - Mulai dari latar acak setiap kali halaman dibuka.
 * - Gambar dimuat SETELAH render awal (tidak memblokir tampilan), gambar berikutnya di-preload.
 * - Overlay gelap berbasis warna tema menjaga kontras teks.
 */
export default function RotatingBackground() {
  const total = BACKGROUNDS.length;
  // dua lapisan untuk crossfade: lapisan aktif opacity 1, yang lain 0
  const [slots, setSlots] = useState<[number | null, number | null]>([null, null]);
  const [active, setActive] = useState<0 | 1>(0);
  const state = useRef({ active: 0 as 0 | 1, index: -1, busy: false });

  const show = useCallback(
    async (index: number) => {
      if (total === 0 || state.current.busy) return;
      state.current.busy = true;
      await preload(BACKGROUNDS[index].src);
      const next = state.current.active === 0 ? 1 : 0;
      setSlots((prev) => {
        const copy: [number | null, number | null] = [prev[0], prev[1]];
        copy[next] = index;
        return copy;
      });
      // satu frame agar browser sempat memasang gambar sebelum fade dimulai
      requestAnimationFrame(() => {
        state.current.active = next;
        state.current.index = index;
        state.current.busy = false;
        setActive(next);
      });
    },
    [total],
  );

  const next = useCallback(() => {
    if (total < 2) return;
    show((state.current.index + 1) % total);
  }, [show, total]);

  // Pilih latar acak setelah render pertama; lalu putar otomatis
  useEffect(() => {
    if (total === 0) return;
    show(Math.floor(Math.random() * total));

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (BACKGROUND_INTERVAL_MS <= 0 || reduceMotion || total < 2) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') next();
    }, BACKGROUND_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [show, next, total]);

  const current = slots[active] !== null ? BACKGROUNDS[slots[active] as number] : null;

  return (
    <>
      <div aria-hidden className="fixed inset-0 z-0 overflow-hidden bg-app">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="absolute inset-0 bg-cover bg-center transition-opacity duration-[1600ms] ease-in-out motion-reduce:transition-none"
            style={{
              opacity: active === i && slots[i] !== null ? 1 : 0,
              backgroundImage: slots[i] !== null ? `url(${BACKGROUNDS[slots[i] as number].src})` : undefined,
            }}
          />
        ))}
        {/* Overlay gelap + gradasi agar teks tetap kontras */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to bottom, color-mix(in srgb, var(--bg) 62%, transparent) 0%, color-mix(in srgb, var(--bg) 48%, transparent) 40%, color-mix(in srgb, var(--bg) 82%, transparent) 100%)',
          }}
        />
      </div>

      {current && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between gap-3 px-3 pb-2 text-[11px] text-ink/70 sm:px-5">
          <p className="min-w-0 truncate rounded-md bg-black/30 px-2 py-1 backdrop-blur-sm">
            <span className="font-medium text-ink/90">{current.title}</span>
            {' · '}
            {current.credit.url ? (
              <a
                href={current.credit.url}
                target="_blank"
                rel="noopener noreferrer"
                className="pointer-events-auto underline decoration-dotted"
              >
                {current.credit.text}
              </a>
            ) : (
              current.credit.text
            )}
          </p>
          {total > 1 && (
            <button
              type="button"
              onClick={next}
              aria-label="Ganti latar belakang"
              title="Ganti latar belakang"
              className="pointer-events-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/35 text-ink/90 backdrop-blur-sm transition hover:bg-black/55"
            >
              <RefreshCw size={14} />
            </button>
          )}
        </div>
      )}
    </>
  );
}
