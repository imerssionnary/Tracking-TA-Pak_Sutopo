import type { PointerEvent } from 'react';

/**
 * Efek pointer ringan untuk kartu ber-kelas `.spot` / `.tilt` (lihat globals.css).
 * Hanya menulis variabel CSS pada elemen itu sendiri: tanpa state React, tanpa re-render.
 * Sentuhan/pena diabaikan sehingga ringan di HP; CSS menonaktifkan tilt untuk reduced-motion.
 */

/** Sorotan (spotlight) mengikuti kursor */
export function spotMove(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--mx', `${e.clientX - r.left}px`);
  el.style.setProperty('--my', `${e.clientY - r.top}px`);
}

/** Sorotan + kemiringan 3D halus (maks ±3,5°) */
export function tiltMove(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== 'mouse') return;
  const el = e.currentTarget;
  const r = el.getBoundingClientRect();
  const x = e.clientX - r.left;
  const y = e.clientY - r.top;
  el.style.setProperty('--mx', `${x}px`);
  el.style.setProperty('--my', `${y}px`);
  el.style.setProperty('--ry', `${((x / r.width - 0.5) * 7).toFixed(2)}deg`);
  el.style.setProperty('--rx', `${((0.5 - y / r.height) * 5).toFixed(2)}deg`);
}

export function tiltReset(e: PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  el.style.setProperty('--rx', '0deg');
  el.style.setProperty('--ry', '0deg');
}
