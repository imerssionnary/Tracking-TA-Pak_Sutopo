/**
 * Pembangun suara alam sintetis (Web Audio API). Murni fungsi graf audio — tidak menyentuh DOM —
 * sehingga bisa diuji dengan OfflineAudioContext.
 *
 * Bahan dasar: pink noise (energi menurun ke frekuensi tinggi, lebih "hangat" daripada white noise)
 * → filter → penguat, dengan LFO sangat lambat (0,04–0,2 Hz) yang menggerakkan frekuensi filter dan
 * penguatan agar terdengar seperti tiupan angin / ombak, bukan desis konstan. Tidak ada nada tinggi
 * yang melengking: bagian atas spektrum difilter dan dibuat sangat pelan.
 */

type Nodes = AudioScheduledSourceNode[];

/** Pink noise (Paul Kellet) dengan ujung yang di-crossfade agar pengulangan tidak berbunyi "klik" */
export function makePinkNoise(c: BaseAudioContext, seconds = 8): AudioBuffer {
  const rate = c.sampleRate;
  const len = Math.floor(rate * seconds);
  const fade = Math.floor(rate * 0.6);
  const buf = c.createBuffer(2, len, rate);

  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(len + fade);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      raw[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    const out = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) out[i] = raw[i];
    // crossfade daya-sama: ekor menyatu mulus dengan kepala
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      out[i] = raw[i] * Math.sin((t * Math.PI) / 2) + raw[len + i] * Math.cos((t * Math.PI) / 2);
    }
  }
  return buf;
}

function loopSource(c: BaseAudioContext, buf: AudioBuffer, nodes: Nodes): AudioBufferSourceNode {
  const s = c.createBufferSource();
  s.buffer = buf;
  s.loop = true;
  s.start(0, Math.random() * (buf.duration - 1)); // titik mulai acak: dua lapisan tidak saling serupa
  nodes.push(s);
  return s;
}

function filter(c: BaseAudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

function amp(c: BaseAudioContext, value: number): GainNode {
  const g = c.createGain();
  g.gain.value = value;
  return g;
}

/** LFO sinus: menambahkan ±depth pada parameter target dengan laju `freq` Hz */
function lfo(c: BaseAudioContext, freq: number, depth: number, target: AudioParam, nodes: Nodes, phaseDelay = 0) {
  const o = c.createOscillator();
  o.type = 'sine';
  o.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = depth;
  o.connect(g);
  g.connect(target);
  o.start(c.currentTime + phaseDelay);
  nodes.push(o);
}

type Builder = (c: BaseAudioContext, out: AudioNode, noise: AudioBuffer, nodes: Nodes) => void;

/** Hembusan angin lembut ala pegunungan */
const angin: Builder = (c, out, noise, nodes) => {
  const hp = filter(c, 'highpass', 140);
  const bp = filter(c, 'bandpass', 520, 0.7);
  const a = amp(c, 0.55);
  loopSource(c, noise, nodes).connect(hp);
  hp.connect(bp);
  bp.connect(a);
  a.connect(out);
  lfo(c, 0.07, 230, bp.frequency, nodes); // warna angin bergerak naik-turun
  lfo(c, 0.11, 0.2, a.gain, nodes); // embusan
  lfo(c, 0.043, 0.1, a.gain, nodes, 1.3); // embusan yang lebih lambat

  // lapisan udara tipis di atas (sangat pelan, difilter agar tidak mendesis tajam)
  const hp2 = filter(c, 'highpass', 1800);
  const lp2 = filter(c, 'lowpass', 4200);
  const a2 = amp(c, 0.045);
  loopSource(c, noise, nodes).connect(hp2);
  hp2.connect(lp2);
  lp2.connect(a2);
  a2.connect(out);
  lfo(c, 0.05, 0.03, a2.gain, nodes, 0.7);
};

/** Deburan ombak: swell lambat + buih tipis di puncaknya */
const pantai: Builder = (c, out, noise, nodes) => {
  const lp = filter(c, 'lowpass', 420, 0.5);
  const a = amp(c, 0.33);
  loopSource(c, noise, nodes).connect(lp);
  lp.connect(a);
  a.connect(out);
  lfo(c, 0.085, 150, lp.frequency, nodes);
  lfo(c, 0.085, 0.26, a.gain, nodes); // swell: datang lalu surut
  lfo(c, 0.19, 0.05, a.gain, nodes, 0.4);

  const hp = filter(c, 'highpass', 1500);
  const lp2 = filter(c, 'lowpass', 3600);
  const foam = amp(c, 0.018);
  loopSource(c, noise, nodes).connect(hp);
  hp.connect(lp2);
  lp2.connect(foam);
  foam.connect(out);
  lfo(c, 0.085, 0.02, foam.gain, nodes, 0.9); // buih menyusul puncak ombak
};

/** Angin di area turbin: tiupan + denyut halus perlintasan bilah */
const turbin: Builder = (c, out, noise, nodes) => {
  const bp = filter(c, 'bandpass', 380, 1);
  const a = amp(c, 0.42);
  loopSource(c, noise, nodes).connect(bp);
  bp.connect(a);
  a.connect(out);
  lfo(c, 0.06, 170, bp.frequency, nodes);
  lfo(c, 0.09, 0.15, a.gain, nodes);

  const blade = filter(c, 'bandpass', 260, 1.4);
  const ba = amp(c, 0.15);
  loopSource(c, noise, nodes).connect(blade);
  blade.connect(ba);
  ba.connect(out);
  lfo(c, 0.62, 0.09, ba.gain, nodes); // satu "whoosh" bilah tiap ±1,6 detik

  const lo = filter(c, 'lowpass', 220, 0.6);
  const la = amp(c, 0.09);
  loopSource(c, noise, nodes).connect(lo);
  lo.connect(la);
  la.connect(out);
  lfo(c, 0.05, 0.04, la.gain, nodes, 0.5);
};

export const BUILDERS: Record<string, Builder> = { angin, pantai, turbin };
