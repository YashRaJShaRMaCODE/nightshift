// Every sound here is worked out from numbers, so there is nothing to download.
const SECONDS = 9;
const wave = {
  static: (t, n) => n.white * (0.35 + 0.65 * (Math.sin(t * 7.3) * Math.sin(t * 2.1)) ** 2) * 0.5 + (Math.random() < 0.0006 ? n.white * 2 : 0),
  crackle: (t, n) => n.brown * 0.12 + (Math.random() < 0.0004 ? n.white : 0) + n.drop * 0.06,
  rain: (t, n) => (n.white - n.slow) * 0.16 + n.brown * 0.5 + n.drop * 0.35,
  fan: (t, n) => n.brown * (1.7 + 0.5 * Math.sin(t * Math.PI * 6)) + Math.sin(t * Math.PI * 200) * 0.03,
  crickets: (t) => {
    const beat = t % 0.75;
    const pulse = beat < 0.21 ? Math.sin((beat % 0.07) / 0.07 * Math.PI) ** 2 : 0;
    return Math.sin(t * Math.PI * 2 * 4300) * pulse * 0.16;
  },
  train: (t, n) => {
    const beat = t % 1.5;
    const hit = [0, 0.17].reduce((sum, at) => sum + (beat >= at ? Math.exp(-(beat - at) * 26) : 0), 0);
    return n.brown * (1.3 + hit * 3) + n.slow * hit * 0.5;
  },
};
export const SOUNDS = Object.keys(wave);

export function samples(kind, rate) {
  const size = SECONDS * rate;
  const fade = kind === "crickets" ? 0 : rate / 2;
  const out = new Float32Array(size + fade);
  const n = { white: 0, slow: 0, brown: 0, drop: 0 };
  for (let i = 0; i < out.length; i++) {
    n.white = Math.random() * 2 - 1;
    n.slow += (n.white - n.slow) * 0.2;
    n.brown = (n.brown + n.white * 0.02) / 1.02;
    n.drop = Math.random() < 0.0009 ? n.white : n.drop * 0.985;
    out[i] = Math.max(-1, Math.min(1, wave[kind](i / rate, n)));
  }
  // Blend the extra tail into the start, so the loop has no click.
  for (let i = 0; i < fade; i++) out[i] = out[i] * Math.sqrt(i / fade) + out[size + i] * Math.sqrt(1 - i / fade);
  return out.subarray(0, size);
}

let context;
const gains = {};
/** Set how loud one sound is. The first call has to come from a tap, as browsers ask. */
export function level(kind, value) {
  if (!value && !gains[kind]) return;
  context ??= new AudioContext();
  context.resume();
  if (!gains[kind]) {
    const buffer = context.createBuffer(1, SECONDS * context.sampleRate, context.sampleRate);
    buffer.copyToChannel(samples(kind, context.sampleRate), 0);
    const source = new AudioBufferSourceNode(context, { buffer, loop: true });
    gains[kind] = new GainNode(context, { gain: 0 });
    source.connect(gains[kind]).connect(context.destination);
    source.start();
  }
  gains[kind].gain.setTargetAtTime(value, context.currentTime, 0.08);
}
