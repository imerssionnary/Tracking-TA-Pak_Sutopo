import { AMBIENT, LOCAL_TRACKS, SYNTH_PRESETS, type AmbientPresetInfo } from '@/config/ambient';
import { MUSIC_BUILDERS } from './ambient-music';
import { BUILDERS, makePinkNoise } from './ambient-presets';

/**
 * Mesin suara ambient (singleton di sisi klien).
 *  - AudioContext dibuat HANYA saat pengguna menyalakan suara (patuh kebijakan autoplay).
 *  - Semua operasi dibungkus try/catch: bila audio diblokir/tidak didukung, aplikasi tetap normal tanpa error konsol.
 *  - Preferensi (volume, preset, "ingin menyala") disimpan di localStorage; suara tetap TIDAK mulai sendiri
 *    setelah halaman dimuat — baru berbunyi setelah interaksi pengguna.
 */

export interface AmbientState {
  supported: boolean;
  playing: boolean;
  volume: number; // 0–1 (posisi slider)
  preset: string;
}

interface Prefs {
  wants: boolean;
  volume: number;
  preset: string;
}

interface Layer {
  gain: GainNode;
  nodes: AudioScheduledSourceNode[];
  /** menghentikan penjadwal musik (bila preset berupa musik) */
  cleanup?: () => void;
}

const listeners = new Set<() => void>();
const SERVER_STATE: AmbientState = { supported: false, playing: false, volume: AMBIENT.defaultVolume, preset: AMBIENT.defaultPreset };
let state: AmbientState = SERVER_STATE;
let prefs: Prefs = { wants: false, volume: AMBIENT.defaultVolume, preset: AMBIENT.defaultPreset };

let initialised = false;
let starting = false;
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let layer: Layer | null = null;
let audioEl: HTMLAudioElement | null = null;

const emit = () => listeners.forEach((l) => l());
const set = (patch: Partial<AmbientState>) => {
  state = { ...state, ...patch };
  emit();
};

export const subscribeAmbient = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
export const getAmbientState = () => state;
export const getAmbientServerState = () => SERVER_STATE;

/** Daftar pilihan suara: preset sintetis + track lokal (jika ada) */
export const ambientOptions = (): AmbientPresetInfo[] => [
  ...SYNTH_PRESETS,
  ...LOCAL_TRACKS.map(({ id, label, description }) => ({ id: `track:${id}`, label, description, group: 'musik' as const })),
];

/** Hanya path lokal yang diizinkan — tautan eksternal (http/https, //, data:) ditolak */
export const isLocalAudioPath = (src: string) => /^\/(?!\/)[\w./%-]+$/.test(src) && !src.includes('..');

const clamp01 = (n: number) => Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0));
const gainFor = (v: number) => v * v * AMBIENT.maxGain; // kurva kuadrat: slider bawah terasa halus

function loadPrefs(): Prefs {
  try {
    const raw = window.localStorage.getItem(AMBIENT.storageKey);
    if (!raw) return prefs;
    const p = JSON.parse(raw) as Partial<Prefs>;
    const ids = ambientOptions().map((o) => o.id);
    return {
      wants: p.wants === true,
      volume: clamp01(typeof p.volume === 'number' ? p.volume : AMBIENT.defaultVolume),
      preset: typeof p.preset === 'string' && ids.includes(p.preset) ? p.preset : AMBIENT.defaultPreset,
    };
  } catch {
    return prefs;
  }
}

function savePrefs() {
  try {
    window.localStorage.setItem(AMBIENT.storageKey, JSON.stringify(prefs));
  } catch {
    /* penyimpanan diblokir: abaikan */
  }
}

function audioCtor(): typeof AudioContext | null {
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

function ensureContext(): boolean {
  if (ctx && master && noise) return true;
  const Ctor = audioCtor();
  if (!Ctor) return false;
  try {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); // pengaman: meredam lonjakan agar tidak pernah memekakkan
    comp.threshold.value = -26;
    comp.knee.value = 24;
    comp.ratio.value = 4;
    comp.attack.value = 0.01;
    comp.release.value = 0.3;
    master.connect(comp);
    comp.connect(ctx.destination);
    noise = makePinkNoise(ctx, 8);
    return true;
  } catch {
    ctx = null;
    master = null;
    noise = null;
    return false;
  }
}

function applyMaster() {
  if (ctx && master) master.gain.setTargetAtTime(state.playing ? gainFor(state.volume) : 0, ctx.currentTime, 0.18);
  if (audioEl) audioEl.volume = clamp01(gainFor(state.volume) / AMBIENT.maxGain);
}

function disposeLayer(l: Layer | null, fade: boolean) {
  if (!l || !ctx) return;
  const c = ctx;
  l.cleanup?.(); // hentikan penjadwalan nada baru; nada yang sudah terjadwal ikut memudar bersama layer
  const done = () => {
    l.nodes.forEach((n) => {
      try {
        n.stop();
      } catch {
        /* sudah berhenti */
      }
    });
    try {
      l.gain.disconnect();
    } catch {
      /* sudah terputus */
    }
  };
  if (!fade) return done();
  try {
    l.gain.gain.cancelScheduledValues(c.currentTime);
    l.gain.gain.setValueAtTime(l.gain.gain.value, c.currentTime);
    l.gain.gain.linearRampToValueAtTime(0, c.currentTime + AMBIENT.fadeSeconds);
  } catch {
    /* abaikan */
  }
  setTimeout(done, AMBIENT.fadeSeconds * 1000 + 250);
}

function mountSynth(id: string) {
  const ambientBuild = BUILDERS[id];
  const musicBuild = MUSIC_BUILDERS[id];
  if (!ctx || !master || !noise || (!ambientBuild && !musicBuild)) return;
  const c = ctx;
  const g = c.createGain();
  g.gain.setValueAtTime(0, c.currentTime);
  g.gain.linearRampToValueAtTime(1, c.currentTime + AMBIENT.fadeSeconds); // fade-in lembut
  g.connect(master);
  const nodes: AudioScheduledSourceNode[] = [];
  let cleanup: (() => void) | undefined;

  if (ambientBuild) {
    ambientBuild(c, g, noise, nodes);
  } else {
    // musik: sequencer menjadwalkan nada ±0,35 dtk ke depan memakai jam audio
    const seq = musicBuild(c, g, noise);
    const tick = () => seq.scheduleUntil(c.currentTime + 0.35);
    tick();
    const timer = setInterval(tick, 80);
    cleanup = () => clearInterval(timer);
  }

  const old = layer;
  layer = { gain: g, nodes, cleanup };
  disposeLayer(old, true);
}

function stopTrack() {
  if (audioEl) {
    audioEl.pause();
    audioEl = null;
  }
}

async function playTrack(id: string) {
  const track = LOCAL_TRACKS.find((t) => `track:${t.id}` === id);
  if (!track || !isLocalAudioPath(track.src)) throw new Error('track tidak valid');
  stopTrack();
  audioEl = new Audio(track.src);
  audioEl.loop = true;
  audioEl.volume = clamp01(gainFor(state.volume) / AMBIENT.maxGain);
  await audioEl.play();
}

/** Nyalakan suara — HARUS dipanggil dari interaksi pengguna (klik/ketuk/tombol) */
export async function startAmbient(): Promise<void> {
  if (!state.supported || starting) return;
  starting = true;
  try {
    if (state.preset.startsWith('track:')) {
      disposeLayer(layer, false);
      layer = null;
      await playTrack(state.preset);
    } else {
      stopTrack();
      if (!ensureContext() || !ctx) {
        set({ supported: false });
        return;
      }
      if (ctx.state === 'suspended') await ctx.resume();
      if (!layer) mountSynth(state.preset);
    }
    state = { ...state, playing: true };
    applyMaster();
    prefs.wants = true;
    savePrefs();
    emit();
  } catch {
    // diblokir browser / berkas tidak ada: tetap senyap tanpa error
    set({ playing: false });
  } finally {
    starting = false;
  }
}

/** Matikan suara (fade-out lalu context ditangguhkan agar hemat baterai) */
export function stopAmbient(): void {
  prefs.wants = false;
  savePrefs();
  set({ playing: false });
  applyMaster();
  stopTrack();
  setTimeout(() => {
    if (state.playing) return;
    disposeLayer(layer, false);
    layer = null;
    ctx?.suspend().catch(() => undefined);
  }, 900);
}

export const toggleAmbient = () => (state.playing ? (stopAmbient(), Promise.resolve()) : startAmbient());

export function setAmbientVolume(v: number) {
  const volume = clamp01(v);
  prefs.volume = volume;
  savePrefs();
  set({ volume });
  applyMaster();
}

export async function setAmbientPreset(id: string) {
  if (!ambientOptions().some((o) => o.id === id) || id === state.preset) return;
  prefs.preset = id;
  savePrefs();
  set({ preset: id });
  if (!state.playing) return;
  try {
    if (id.startsWith('track:')) {
      disposeLayer(layer, true);
      layer = null;
      await playTrack(id);
    } else {
      stopTrack();
      mountSynth(id);
    }
    applyMaster();
  } catch {
    set({ playing: false });
  }
}

/**
 * Dipanggil sekali saat aplikasi dimuat. Tidak membunyikan apa pun.
 * Bila pengguna SEBELUMNYA menyalakan suara, interaksi pertama (ketuk/klik/tekan tombol) melanjutkan suara.
 */
export function initAmbient() {
  if (typeof window === 'undefined' || initialised) return;
  initialised = true;

  prefs = loadPrefs();
  state = { supported: audioCtor() !== null, playing: false, volume: prefs.volume, preset: prefs.preset };
  emit();
  if (!state.supported) return;

  if (prefs.wants) {
    const resume = () => {
      window.removeEventListener('pointerdown', resume, true);
      window.removeEventListener('keydown', resume, true);
      void startAmbient();
    };
    window.addEventListener('pointerdown', resume, true);
    window.addEventListener('keydown', resume, true);
  }

  // hemat baterai: tangguhkan saat tab tersembunyi, lanjutkan saat terlihat (hanya jika sedang menyala)
  document.addEventListener('visibilitychange', () => {
    if (!state.playing) return;
    if (document.visibilityState === 'hidden') {
      ctx?.suspend().catch(() => undefined);
      audioEl?.pause();
    } else {
      ctx?.resume().catch(() => undefined);
      audioEl?.play().catch(() => undefined);
    }
  });
}
