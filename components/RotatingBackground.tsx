'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pause, Play, RefreshCw } from 'lucide-react';
import {
  BACKGROUNDS,
  DEFAULT_FOCUS,
  DEFAULT_FOCUS_PORTRAIT,
  type BackgroundItem,
  type Focus,
} from '@/config/backgrounds';
import { BACKGROUND_INTERVAL_MS, BACKGROUND_PAN_STEP } from '@/config/site';
import AmbientControl from './AmbientControl';

/** Layar dianggap "portrait" (HP / desktop-view di HP) bila lebar ÷ tinggi < 4:5 */
const PORTRAIT_MAX_RATIO = 0.8;

function preload(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => resolve();
    img.src = src;
  });
}

function useViewport() {
  const [vp, setVp] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const update = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return vp;
}

/** Pilih varian gambar (landscape/portrait) + fokus + rasio sesuai bentuk layar */
function resolve(item: BackgroundItem, portrait: boolean) {
  const usePortrait = portrait && Boolean(item.srcPortrait);
  return {
    src: usePortrait ? (item.srcPortrait as string) : item.src,
    ratio: usePortrait ? (item.ratioPortrait ?? 9 / 16) : (item.ratio ?? 16 / 9),
    focus: usePortrait ? (item.focusPortrait ?? DEFAULT_FOCUS_PORTRAIT) : (item.focus ?? DEFAULT_FOCUS),
  };
}

const clamp = (n: number) => Math.min(100, Math.max(0, n));

/**
 * Latar berganti (crossfade) bergaya tab baru browser.
 * - <img object-fit: cover> + titik fokus per aset & varian portrait khusus layar tinggi → tidak terpotong parah.
 * - Gerak halus (drift) memakai transform GPU dengan skala ekstra, jadi tepinya tidak pernah terbuka.
 * - Kontrol kecil: geser sudut pandang, jeda/putar, ganti latar. Lapisan latar tidak menangkap klik.
 */
export default function RotatingBackground() {
  const total = BACKGROUNDS.length;
  const vp = useViewport();
  const portrait = vp.w > 0 && vp.h > 0 && vp.w / vp.h < PORTRAIT_MAX_RATIO;
  const portraitRef = useRef(portrait);
  portraitRef.current = portrait;

  const [slots, setSlots] = useState<[number | null, number | null]>([null, null]);
  const [active, setActive] = useState<0 | 1>(0);
  const [pos, setPos] = useState<[Focus, Focus]>([DEFAULT_FOCUS, DEFAULT_FOCUS]);
  const [paused, setPaused] = useState(false);
  const live = useRef({ active: 0 as 0 | 1, index: -1, busy: false });

  const show = useCallback(
    async (index: number) => {
      if (total === 0 || live.current.busy) return;
      live.current.busy = true;
      await preload(resolve(BACKGROUNDS[index], portraitRef.current).src);
      // hitung ulang setelah preload: bentuk layar bisa berubah selama gambar dimuat
      const r = resolve(BACKGROUNDS[index], portraitRef.current);
      const next = live.current.active === 0 ? 1 : 0;
      setSlots((prev) => {
        const copy: [number | null, number | null] = [prev[0], prev[1]];
        copy[next] = index;
        return copy;
      });
      setPos((prev) => {
        const copy: [Focus, Focus] = [prev[0], prev[1]];
        copy[next] = r.focus;
        return copy;
      });
      // satu frame agar gambar terpasang sebelum fade dimulai
      requestAnimationFrame(() => {
        live.current.active = next;
        live.current.index = index;
        live.current.busy = false;
        setActive(next);
      });
    },
    [total],
  );

  const next = useCallback(() => {
    if (total < 2) return;
    show((live.current.index + 1) % total);
  }, [show, total]);

  // Latar acak setelah render pertama & setelah ukuran layar diketahui (agar varian portrait/landscape tepat)
  const measured = vp.w > 0;
  const started = useRef(false);
  useEffect(() => {
    if (total === 0 || !measured || started.current) return;
    started.current = true;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPaused(true);
    show(Math.floor(Math.random() * total));
  }, [show, total, measured]);

  // Putar otomatis (berhenti saat dijeda / tab tersembunyi)
  useEffect(() => {
    if (BACKGROUND_INTERVAL_MS <= 0 || paused || total < 2) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') next();
    }, BACKGROUND_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [paused, next, total]);

  // Layar berputar / berganti bentuk → kembalikan fokus ke default varian yang baru
  const portraitKey = portrait ? 'p' : 'l';
  useEffect(() => {
    setPos((prev) => {
      const out: [Focus, Focus] = [prev[0], prev[1]];
      ([0, 1] as const).forEach((i) => {
        const idx = slots[i];
        if (idx !== null) out[i] = resolve(BACKGROUNDS[idx], portraitRef.current).focus;
      });
      return out;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portraitKey]);

  const currentIdx = slots[active];
  const current = currentIdx !== null ? BACKGROUNDS[currentIdx] : null;
  const currentRes = current ? resolve(current, portrait) : null;

  // Arah geser yang tersedia: gambar lebih lebar dari layar → geser horizontal; lebih tinggi → vertikal
  let axis: 'x' | 'y' | null = null;
  if (currentRes && vp.w > 0 && vp.h > 0) {
    const vr = vp.w / vp.h;
    if (vr < currentRes.ratio * 0.97) axis = 'x';
    else if (vr > currentRes.ratio * 1.03) axis = 'y';
  }
  const cur = pos[active];
  const value = axis ? cur[axis] : 50;

  const pan = (dir: -1 | 1) => {
    if (!axis) return;
    setPos((prev) => {
      const copy: [Focus, Focus] = [prev[0], prev[1]];
      copy[active] = { ...prev[active], [axis as 'x' | 'y']: clamp(prev[active][axis as 'x' | 'y'] + dir * BACKGROUND_PAN_STEP) };
      return copy;
    });
  };

  // Tombol 36px (target sentuh nyaman di HP), transparan di dalam pil kontras
  const btn =
    'flex h-9 w-9 items-center justify-center rounded-full text-white transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-35 disabled:hover:bg-transparent';

  return (
    <>
      {/* Lapisan latar: tidak menangkap klik, tinggi 100lvh agar tidak "melompat" saat address bar HP bergeser */}
      <div aria-hidden className="bg-layer z-0 overflow-hidden bg-app">
        <div
          className="absolute inset-0 animate-bg-drift will-change-transform motion-reduce:animate-none"
          style={{ animationPlayState: paused ? 'paused' : 'running' }}
        >
          {([0, 1] as const).map((i) => {
            const idx = slots[i];
            if (idx === null) return null;
            const r = resolve(BACKGROUNDS[idx], portrait);
            return (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={i}
                src={r.src}
                alt=""
                draggable={false}
                decoding="async"
                className="absolute inset-0 h-full w-full select-none object-cover"
                style={{
                  opacity: active === i ? 1 : 0,
                  objectPosition: `${pos[i].x}% ${pos[i].y}%`,
                  transition: 'opacity 1600ms ease-in-out, object-position 700ms ease',
                }}
              />
            );
          })}
        </div>
        {/* Overlay gelap + gradasi agar teks tetap kontras di semua latar */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(to bottom, color-mix(in srgb, var(--bg) 64%, transparent) 0%, color-mix(in srgb, var(--bg) 50%, transparent) 42%, color-mix(in srgb, var(--bg) 84%, transparent) 100%)',
          }}
        />
      </div>

      {current && (
        <div className="bg-controls pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-end gap-2 text-xs sm:flex-row sm:items-end sm:justify-between sm:gap-3">
          {/* Judul tema + kredit. Di HP berada di atas kontrol (satu baris penuh); kredit "orisinal" disembunyikan, kredit foto eksternal selalu tampil. */}
          <p className="bg-pill min-w-0 max-w-full self-start truncate rounded-full px-3.5 py-2 leading-none">
            <span className="font-medium">{current.title}</span>
            <span className={current.credit.url ? '' : 'hidden sm:inline'}>
              {' · '}
              {current.credit.url ? (
                <a
                  href={current.credit.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pointer-events-auto underline decoration-dotted underline-offset-2"
                >
                  {current.credit.text}
                </a>
              ) : (
                <span className="text-white/80">{current.credit.text}</span>
              )}
            </span>
          </p>

          <div className="pointer-events-none flex shrink-0 items-center gap-2">
          <AmbientControl variant="bar" />
          <div className="bg-pill pointer-events-auto flex shrink-0 items-center gap-0.5 rounded-full p-1">
            {axis && (
              <>
                <button
                  type="button"
                  onClick={() => pan(-1)}
                  disabled={value <= 0}
                  aria-label={axis === 'x' ? 'Geser latar ke kiri' : 'Geser latar ke atas'}
                  title={axis === 'x' ? 'Lihat sisi kiri latar' : 'Lihat bagian atas latar'}
                  className={btn}
                >
                  {axis === 'x' ? <ChevronLeft size={16} /> : <ChevronUp size={16} />}
                </button>
                <button
                  type="button"
                  onClick={() => pan(1)}
                  disabled={value >= 100}
                  aria-label={axis === 'x' ? 'Geser latar ke kanan' : 'Geser latar ke bawah'}
                  title={axis === 'x' ? 'Lihat sisi kanan latar' : 'Lihat bagian bawah latar'}
                  className={btn}
                >
                  {axis === 'x' ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-pressed={paused}
              aria-label={paused ? 'Putar animasi latar' : 'Jeda animasi latar'}
              title={paused ? 'Putar animasi latar' : 'Jeda animasi latar'}
              className={btn}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
            </button>
            {total > 1 && (
              <button
                type="button"
                onClick={next}
                aria-label="Ganti latar belakang"
                title="Ganti latar belakang"
                className={btn}
              >
                <RefreshCw size={14} />
              </button>
            )}
          </div>
          </div>
        </div>
      )}
    </>
  );
}
