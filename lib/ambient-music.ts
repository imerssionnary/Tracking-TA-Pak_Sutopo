/**
 * Musik latar sintetis (Lofi & Jazz) — dibangkitkan LANGSUNG di perangkat dengan Web Audio API.
 * Tidak ada berkas audio, tidak ada unduhan, tidak ada sumber eksternal, dan bukan cuplikan lagu orang lain:
 * hanya progresi akor umum (ii–V–I dst.), pola drum, dan melodi acak sederhana yang dihasilkan saat itu juga.
 *
 * Cara kerja: sebuah "sequencer" menjadwalkan nada sedikit ke depan (lookahead) memakai jam audio,
 * sehingga ketepatan ritme tidak bergantung pada timer JavaScript.
 */

export interface Sequencer {
  /** Jadwalkan semua langkah yang jatuh sebelum waktu audio `t` (detik) */
  scheduleUntil(t: number): void;
}
export type MusicBuilder = (c: BaseAudioContext, out: AudioNode, noise: AudioBuffer) => Sequencer;

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

function makeSequencer(
  c: BaseAudioContext,
  stepDur: number,
  stepsPerBar: number,
  swing: number,
  onStep: (step: number, bar: number, time: number) => void,
): Sequencer {
  let next = c.currentTime + 0.08;
  let index = 0;
  return {
    scheduleUntil(t) {
      while (next < t) {
        const step = index % stepsPerBar;
        const bar = Math.floor(index / stepsPerBar);
        // swing: langkah ganjil sedikit tertunda → rasa "santai"
        onStep(step, bar, next + (index % 2 === 1 ? swing * stepDur : 0));
        next += stepDur;
        index++;
      }
    },
  };
}

/** Reverb ruangan kecil (impulse response dari noise yang meluruh) */
function makeReverb(c: BaseAudioContext, seconds: number, decay: number): ConvolverNode {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  const cv = c.createConvolver();
  cv.buffer = buf;
  return cv;
}

interface NoteOpts {
  type?: OscillatorType;
  attack?: number;
  lp?: number;
  detune?: number;
  /** 0 = meluruh langsung; >0 = turun cepat ke level ini lalu bertahan (nada akor yang "menggantung") */
  sustain?: number;
}

/** Satu nada: osilator → lowpass → envelope (naik cepat, meluruh eksponensial) → tujuan */
function note(c: BaseAudioContext, dests: AudioNode[], freq: number, time: number, dur: number, vel: number, o: NoteOpts = {}) {
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.value = freq;
  osc.detune.value = o.detune ?? 0;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = o.lp ?? 2400;
  const g = c.createGain();
  const at = o.attack ?? 0.008;
  g.gain.setValueAtTime(0.0001, time);
  g.gain.linearRampToValueAtTime(Math.max(vel, 0.0002), time + at);
  if (o.sustain) {
    const level = Math.max(vel * o.sustain, 0.0002);
    g.gain.exponentialRampToValueAtTime(level, time + Math.min(dur * 0.3, 0.8)); // ketukan awal piano
    g.gain.exponentialRampToValueAtTime(level, time + dur * 0.78); // akor bertahan
  }
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  osc.connect(lp);
  lp.connect(g);
  dests.forEach((d) => g.connect(d));
  osc.start(time);
  osc.stop(time + dur + 0.05);
}

/** Piano elektrik hangat: sinus + sedikit harmonik + lapisan detune tipis */
function epiano(c: BaseAudioContext, dests: AudioNode[], midi: number, time: number, dur: number, vel: number, sustain = 0) {
  const f = mtof(midi);
  note(c, dests, f, time, dur, vel, { lp: 2200, sustain });
  note(c, dests, f * 2, time, dur * 0.55, vel * 0.22, { type: 'triangle', lp: 3000 });
  note(c, dests, f, time, dur * 0.9, vel * 0.5, { detune: rand(4, 8), lp: 1800, sustain });
}

function bassNote(c: BaseAudioContext, dest: AudioNode, midi: number, time: number, dur: number, vel: number, pluck = false) {
  const f = mtof(midi);
  note(c, [dest], f, time, dur, vel, { type: 'triangle', lp: pluck ? 520 : 380, attack: pluck ? 0.006 : 0.012 });
  note(c, [dest], f * 2, time, dur * 0.4, vel * (pluck ? 0.25 : 0.1), { lp: 900 });
}

function kick(c: BaseAudioContext, dest: AudioNode, time: number, vel: number) {
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(125, time);
  o.frequency.exponentialRampToValueAtTime(46, time + 0.14);
  const g = c.createGain();
  g.gain.setValueAtTime(vel, time);
  g.gain.exponentialRampToValueAtTime(0.001, time + 0.32);
  o.connect(g);
  g.connect(dest);
  o.start(time);
  o.stop(time + 0.36);
}

/** Pukulan noise pendek (snare, hi-hat, ride, kriuk vinil) */
function hit(
  c: BaseAudioContext,
  dest: AudioNode,
  noise: AudioBuffer,
  time: number,
  dur: number,
  vel: number,
  type: BiquadFilterType,
  freq: number,
  q = 0.8,
) {
  const s = c.createBufferSource();
  s.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vel, time);
  g.gain.exponentialRampToValueAtTime(0.0005, time + dur);
  s.connect(f);
  f.connect(g);
  g.connect(dest);
  s.start(time, Math.random() * Math.max(0.1, noise.duration - dur - 0.2));
  s.stop(time + dur + 0.03);
}

// ----------------------------------------------------------------------------------------------
// LOFI — ±74 BPM, swing santai, piano hangat, kick/snare lembut, derak vinil, gema
// ----------------------------------------------------------------------------------------------
const LOFI_PROG = [
  { root: 38, notes: [50, 53, 57, 60, 64] }, // Dm9
  { root: 43, notes: [53, 59, 64, 69] }, // G13
  { root: 48, notes: [52, 55, 59, 62] }, // Cmaj9
  { root: 45, notes: [55, 59, 60, 64] }, // Am9
];
const PENTA = [60, 62, 64, 67, 69, 72, 74, 76, 79]; // C mayor pentatonik

export const lofi: MusicBuilder = (c, out, noise) => {
  const beat = 60 / 74;
  const step = beat / 4;

  const tone = c.createBiquadFilter(); // sedikit "redam" ala kaset
  tone.type = 'lowpass';
  tone.frequency.value = 3600;
  tone.Q.value = 0.4;
  tone.connect(out);

  const bus = c.createGain();
  bus.gain.value = 0.65; // setara tingkat kenyaringan preset lain
  bus.connect(tone);

  const rev = makeReverb(c, 1.8, 3.2);
  const wet = c.createGain();
  wet.gain.value = 0.28;
  rev.connect(wet);
  wet.connect(tone);
  const send = c.createGain();
  send.gain.value = 0.55;
  send.connect(rev);

  const crackle = c.createGain(); // derak vinil dilewatkan terpisah (tanpa lowpass) agar tetap renyah tapi pelan
  crackle.gain.value = 0.65;
  crackle.connect(out);

  let melodyIdx = 4;

  return makeSequencer(c, step, 16, 0.22, (s, bar, t) => {
    const chord = LOFI_PROG[bar % LOFI_PROG.length];
    const j = () => rand(-0.006, 0.006);

    if (s === 0) {
      chord.notes.forEach((m, i) => epiano(c, [bus, send], m, t + i * 0.02 + j(), beat * 3.7, rand(0.1, 0.12), 0.42));
      bassNote(c, bus, chord.root, t, beat * 2.4, 0.2);
    }
    if (s === 10) {
      chord.notes.slice(-2).forEach((m, i) => epiano(c, [bus, send], m, t + i * 0.015, beat * 1.1, 0.055));
    }
    if (s === 8 && bar % 2 === 1) bassNote(c, bus, chord.root + 7, t, beat * 1.2, 0.13);

    // drum: kick, snare (rim lembut), hi-hat
    if (s === 0 || (s === 9 && Math.random() < 0.65) || (s === 14 && Math.random() < 0.2)) kick(c, bus, t + j(), s === 0 ? 0.42 : 0.26);
    if (s === 4 || s === 12) {
      hit(c, bus, noise, t + j(), 0.16, 0.09, 'bandpass', 1900, 0.9);
      hit(c, bus, noise, t + j(), 0.05, 0.035, 'highpass', 5200, 0.6);
    }
    if (s % 2 === 0 && Math.random() > 0.1) hit(c, bus, noise, t + j(), 0.035, s % 4 === 0 ? 0.045 : 0.026, 'highpass', 7600, 0.7);

    // kriuk vinil
    if (Math.random() < 0.3) hit(c, crackle, noise, t + rand(0, step), 0.006, rand(0.008, 0.03), 'highpass', 2600, 0.7);

    // melodi pentatonik jarang-jarang
    if ((s === 2 || s === 6 || s === 10 || s === 14) && Math.random() < 0.15) {
      melodyIdx = Math.min(PENTA.length - 1, Math.max(0, melodyIdx + pick([-2, -1, 1, 2])));
      epiano(c, [bus, send], PENTA[melodyIdx], t + j(), beat * 1.1, 0.06);
    }
  });
};

// ----------------------------------------------------------------------------------------------
// JAZZ — ±104 BPM, rasa triplet (swing), walking bass, ride, piano comping 7th/9th, melodi lembut
// ----------------------------------------------------------------------------------------------
const JAZZ_PROG = [
  { root: 38, iv: [0, 3, 7, 10], notes: [53, 57, 60, 64] }, // Dm7
  { root: 43, iv: [0, 4, 7, 10], notes: [53, 59, 62, 64] }, // G7
  { root: 48, iv: [0, 4, 7, 11], notes: [52, 55, 59, 62] }, // Cmaj7
  { root: 45, iv: [0, 3, 7, 10], notes: [55, 59, 60, 64] }, // Am7
  { root: 38, iv: [0, 3, 7, 10], notes: [53, 57, 60, 64] }, // Dm7
  { root: 43, iv: [0, 4, 7, 10], notes: [53, 59, 62, 64] }, // G7
  { root: 48, iv: [0, 4, 7, 11], notes: [52, 55, 59, 62] }, // Cmaj7
  { root: 43, iv: [0, 4, 7, 10], notes: [53, 59, 62, 64] }, // G7 (turnaround)
];
const SCALE = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79]; // C mayor

const foldBass = (m: number) => {
  while (m > 52) m -= 12;
  while (m < 34) m += 12;
  return m;
};

export const jazz: MusicBuilder = (c, out, noise) => {
  const beat = 60 / 104;
  const step = beat / 3; // 12 langkah triplet per bar 4/4

  const tone = c.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 5200;
  tone.connect(out);

  const bus = c.createGain();
  bus.gain.value = 1;
  bus.connect(tone);

  const rev = makeReverb(c, 1.4, 3);
  const wet = c.createGain();
  wet.gain.value = 0.22;
  rev.connect(wet);
  wet.connect(tone);
  const send = c.createGain();
  send.gain.value = 0.5;
  send.connect(rev);

  let melodyIdx = 5;

  return makeSequencer(c, step, 12, 0, (s, bar, t) => {
    const chord = JAZZ_PROG[bar % JAZZ_PROG.length];
    const nextChord = JAZZ_PROG[(bar + 1) % JAZZ_PROG.length];
    const j = () => rand(-0.008, 0.008);

    // ride "ding, ding-a, ding, ding-a" pada triplet: 0, 3, 5(skip), 6, 9, 11(skip)
    if (s === 0 || s === 3 || s === 6 || s === 9) hit(c, bus, noise, t + j(), 0.28, s === 0 || s === 6 ? 0.05 : 0.04, 'highpass', 6200, 0.6);
    if (s === 5 || s === 11) hit(c, bus, noise, t + j(), 0.16, 0.026, 'highpass', 6200, 0.6);
    // hi-hat kaki di beat 2 & 4, sapuan snare tipis
    if (s === 3 || s === 9) hit(c, bus, noise, t, 0.045, 0.04, 'bandpass', 4300, 1.2);
    if ((s === 2 || s === 8) && Math.random() < 0.3) hit(c, bus, noise, t + j(), 0.07, 0.02, 'bandpass', 2600, 0.9);
    // kick sangat lembut ("feathering") di tiap beat
    if (s % 3 === 0) kick(c, bus, t, 0.07);

    // walking bass: akar → nada akor → pendekatan kromatik ke akar berikutnya
    if (s % 3 === 0) {
      const beatIdx = s / 3;
      const tones = chord.iv.map((i) => chord.root + i);
      let midi: number;
      if (beatIdx === 0) midi = chord.root;
      else if (beatIdx === 1) midi = pick([tones[1], tones[2]]);
      else if (beatIdx === 2) midi = pick([tones[2], tones[3], tones[1]]);
      else midi = nextChord.root + pick([-1, 1]);
      bassNote(c, bus, foldBass(midi), t + j() * 0.5, beat * 0.95, 0.24, true);
    }

    // piano comping gaya Charleston + sesekali di "and" beat 3
    const comp = (s === 0 && Math.random() < 0.6) || (s === 5 && Math.random() < 0.55) || (s === 8 && Math.random() < 0.25);
    if (comp) {
      chord.notes.forEach((m, i) => epiano(c, [bus, send], m, t + i * 0.012 + j(), beat * (s === 0 ? 1.4 : 0.85), rand(0.06, 0.08)));
    }

    // melodi tenang, bergerak berurutan di tangga nada C
    if ((s === 0 || s === 2 || s === 5 || s === 8 || s === 10) && Math.random() < 0.2) {
      melodyIdx = Math.min(SCALE.length - 1, Math.max(0, melodyIdx + pick([-2, -1, -1, 1, 1, 2])));
      epiano(c, [bus, send], SCALE[melodyIdx], t + j(), beat * 0.9, 0.055);
    }
  });
};

export const MUSIC_BUILDERS: Record<string, MusicBuilder> = { lofi, jazz };
