'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Check, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { AMBIENT_GROUP_LABEL } from '@/config/ambient';
import {
  ambientOptions,
  getAmbientServerState,
  getAmbientState,
  setAmbientPreset,
  setAmbientVolume,
  subscribeAmbient,
  toggleAmbient,
} from '@/lib/ambient';

/**
 * Kontrol suara alam: tombol Play/Mute + panel volume & pilihan suara.
 *  - variant "bar"    : di bar kontrol latar (halaman publik & login), panel membuka ke atas
 *  - variant "navbar" : di navbar aplikasi (setelah login), panel membuka ke bawah
 * Disembunyikan sepenuhnya bila browser tidak mendukung Web Audio.
 */
export default function AmbientControl({ variant }: { variant: 'bar' | 'navbar' }) {
  const a = useSyncExternalStore(subscribeAmbient, getAmbientState, getAmbientServerState);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!a.supported) return null;

  const options = ambientOptions();
  const groups = (['alam', 'musik'] as const)
    .map((group) => ({ group, items: options.filter((o) => o.group === group) }))
    .filter((g) => g.items.length > 0);

  const isBar = variant === 'bar';
  const btn = isBar
    ? 'flex h-9 w-9 items-center justify-center rounded-full text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white'
    : 'btn btn-secondary h-10 w-10 !p-0';

  const panel = isBar
    ? 'fixed inset-x-4 bottom-[calc(8.25rem+env(safe-area-inset-bottom))] z-40 sm:absolute sm:inset-x-auto sm:bottom-full sm:right-0 sm:mb-3 sm:w-72'
    : 'fixed inset-x-3 top-[4.25rem] z-50 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-72';

  return (
    <div ref={ref} className={`relative ${isBar ? 'pointer-events-auto' : ''}`}>
      <div className={isBar ? 'bg-pill flex items-center gap-0.5 rounded-full p-1' : 'flex items-center gap-1'}>
        <button
          type="button"
          onClick={() => void toggleAmbient()}
          aria-pressed={a.playing}
          aria-label={a.playing ? 'Matikan suara alam' : 'Putar suara alam'}
          title={a.playing ? 'Matikan suara alam' : 'Putar suara alam'}
          className={btn}
        >
          {a.playing ? <Volume2 size={isBar ? 16 : 18} /> : <VolumeX size={isBar ? 16 : 18} />}
        </button>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Pengaturan suara alam"
          title="Volume & pilihan suara"
          className={btn}
        >
          <SlidersHorizontal size={isBar ? 15 : 17} />
        </button>
      </div>

      {open && (
        <div role="dialog" aria-label="Pengaturan suara alam" className={`${panel} glass-strong max-h-[70dvh] overflow-y-auto rounded-2xl p-4 text-ink shadow-2xl`}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Suara &amp; Musik</h2>
            <button
              type="button"
              onClick={() => void toggleAmbient()}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                a.playing ? 'border-transparent bg-accent text-app' : 'hover:bg-surface2'
              }`}
            >
              {a.playing ? 'Matikan' : 'Putar'}
            </button>
          </div>

          <label className="mb-1 flex items-center justify-between text-xs text-muted" htmlFor={`ambient-vol-${variant}`}>
            <span>Volume</span>
            <span>{Math.round(a.volume * 100)}%</span>
          </label>
          <input
            id={`ambient-vol-${variant}`}
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(a.volume * 100)}
            onChange={(e) => setAmbientVolume(Number(e.target.value) / 100)}
            className="mb-4 w-full accent-[var(--accent)]"
          />

          <div role="radiogroup" aria-label="Pilihan suara">
            {groups.map(({ group, items }) => (
              <div key={group} className="mb-1">
                <p className="px-1 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {AMBIENT_GROUP_LABEL[group]}
                </p>
                <div className="space-y-1">
                  {items.map((o) => {
                    const selected = a.preset === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => void setAmbientPreset(o.id)}
                        className={`flex w-full items-start gap-2 rounded-lg border px-3 py-2 text-left transition ${
                          selected ? 'border-[var(--accent)] bg-accent-soft' : 'border-transparent hover:bg-surface2'
                        }`}
                      >
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center text-accent">
                          {selected && <Check size={14} />}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">{o.label}</span>
                          <span className="block text-xs text-muted">{o.description}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <p className="mt-3 text-[11px] leading-snug text-muted">
            Seluruh suara & musik dibuat langsung di perangkat Anda (tanpa unduhan atau tautan luar). Tidak pernah
            berbunyi sebelum Anda menyalakannya, dan tetap menyala saat Anda berpindah halaman.
          </p>
        </div>
      )}
    </div>
  );
}
