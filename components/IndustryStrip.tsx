'use client';

import { useEffect, useRef, useState } from 'react';
import { INDUSTRY_ENTITIES, INDUSTRY_STRIP, SECTOR_LABEL } from '@/config/industry';

/**
 * Strip kaca "Inspirasi industri": pill nama perusahaan berjalan mulus dari kanan ke kiri tanpa putus.
 *  - Berhenti saat kursor di atasnya, saat ada fokus keyboard, atau saat disentuh (mudah dibaca).
 *  - Tiap item adalah pill yang membungkus pas ikon + nama (bukan memanjang ke samping).
 *  - Pengguna "reduced motion": animasi mati, pill ditata membungkus (tanpa duplikat).
 * Hanya teks + ikon generik, tanpa logo resmi.
 */
export default function IndustryStrip({ className = '' }: { className?: string }) {
  const [paused, setPaused] = useState(false);
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (touchTimer.current) clearTimeout(touchTimer.current);
    },
    [],
  );

  const pause = () => {
    if (touchTimer.current) clearTimeout(touchTimer.current);
    setPaused(true);
  };
  const resume = () => setPaused(false);

  const renderPills = (hidden: boolean) =>
    INDUSTRY_ENTITIES.map(({ id, name, sector, icon: Icon }) => (
      <li
        key={`${hidden ? 'dup-' : ''}${id}`}
        title={`${name} — ${SECTOR_LABEL[sector]}`}
        aria-hidden={hidden || undefined}
        tabIndex={hidden ? undefined : 0}
        className={`mr-2 flex w-fit shrink-0 items-center gap-1.5 rounded-full border bg-black/25 py-1 pl-1.5 pr-3 text-xs font-medium text-ink outline-none transition focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
          hidden ? 'motion-reduce:hidden' : ''
        }`}
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent-soft text-accent">
          <Icon size={12} strokeWidth={2.2} aria-hidden />
        </span>
        <span className="whitespace-nowrap">{name}</span>
      </li>
    ));

  return (
    <section
      aria-label={INDUSTRY_STRIP.label}
      className={`glass mx-auto w-full max-w-3xl rounded-2xl px-3 py-2.5 ${className}`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
        <h2 className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.25em] text-ink/80 sm:w-24 sm:text-left">
          {INDUSTRY_STRIP.label}
        </h2>

        <div
          className="min-w-0 flex-1 overflow-hidden motion-reduce:overflow-visible"
          style={{
            WebkitMaskImage: 'linear-gradient(to right, transparent, #000 18px, #000 calc(100% - 18px), transparent)',
            maskImage: 'linear-gradient(to right, transparent, #000 18px, #000 calc(100% - 18px), transparent)',
          }}
          onPointerEnter={(e) => e.pointerType === 'mouse' && pause()}
          onPointerLeave={(e) => e.pointerType === 'mouse' && resume()}
          onFocusCapture={pause}
          onBlurCapture={resume}
          onTouchStart={pause}
          onTouchEnd={() => {
            touchTimer.current = setTimeout(resume, 2500); // beri waktu membaca, lalu jalan lagi
          }}
          onTouchCancel={resume}
        >
          {/* dua salinan identik; track bergeser tepat -50% = satu salinan → loop mulus tanpa lompatan */}
          <ul
            className="animate-marquee flex w-max py-0.5 motion-reduce:w-auto motion-reduce:animate-none motion-reduce:flex-wrap"
            style={{
              animationDuration: `${INDUSTRY_STRIP.speedSeconds}s`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          >
            {renderPills(false)}
            {renderPills(true)}
          </ul>
        </div>
      </div>
      <p className="mt-1.5 text-[10px] leading-snug text-ink/60 sm:pl-[6.75rem]">{INDUSTRY_STRIP.disclaimer}</p>
    </section>
  );
}
