/**
 * Web Audio SFX for Sealed Miner — synthesized, no audio files.
 * Sound map (event -> cue):
 *  tap        pitched pick strike; pitch climbs a pentatonic ladder with combo
 *  collect    coin cascade arpeggio, brighter with amount
 *  buy        cash-register two-note confirm
 *  hire       warm major chord swell
 *  research   rising sweep + sparkle
 *  goal       small fanfare arpeggio
 *  milestone  bigger fanfare + sub thump
 *  prestige   long rising shimmer
 *  error      low muted buzz (only on a rejected action)
 * Init lazily on first user gesture (autoplay policy). Mute persists.
 */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = typeof localStorage !== "undefined" && localStorage.getItem("sm-muted") === "1";
let lastPlay: Record<string, number> = {};

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem("sm-muted", value ? "1" : "0");
  } catch {
    /* ignore */
  }
  if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 0.5, ctx.currentTime, 0.02);
}

function ensureCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    master.connect(comp);
    comp.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** rate-limit identical cues so rapid tapping never stacks into noise */
function gate(key: string, minGapMs: number): boolean {
  const now = performance.now();
  if (now - (lastPlay[key] ?? 0) < minGapMs) return false;
  lastPlay[key] = now;
  return true;
}

interface ToneOpts {
  freq: number;
  endFreq?: number;
  type?: OscillatorType;
  dur?: number;
  gain?: number;
  delay?: number;
}

function tone({ freq, endFreq, type = "sine", dur = 0.16, gain = 0.2, delay = 0 }: ToneOpts): void {
  const ac = ensureCtx();
  if (!ac || !master || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const env = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 1), t0 + dur);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env);
  env.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur = 0.05, gain = 0.12, delay = 0, freq = 3200): void {
  const ac = ensureCtx();
  if (!ac || !master || muted) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  filter.Q.value = 1.1;
  const env = ac.createGain();
  env.gain.setValueAtTime(gain, t0);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(env);
  env.connect(master);
  src.start(t0);
}

/** pentatonic ladder so combo pitch always sounds musical */
const LADDER = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const BASE = 523.25; // C5

export const sfx = {
  /** call on any pointer gesture to unlock audio */
  unlock(): void {
    ensureCtx();
  },
  tap(combo: number): void {
    if (!gate("tap", 45)) return;
    const step = LADDER[Math.min(combo, LADDER.length - 1)];
    const freq = BASE * Math.pow(2, step / 12);
    noiseBurst(0.045, 0.1, 0, 2600 + combo * 160);
    tone({ freq, endFreq: freq * 0.72, type: "triangle", dur: 0.14, gain: 0.16 });
    tone({ freq: freq * 2, dur: 0.07, gain: 0.045 });
  },
  collect(amount: number): void {
    if (!gate("collect", 90)) return;
    const notes = amount > 100000 ? 6 : amount > 1000 ? 5 : 4;
    for (let i = 0; i < notes; i++) {
      const step = LADDER[Math.min(i + 2, LADDER.length - 1)];
      tone({ freq: BASE * Math.pow(2, step / 12), type: "sine", dur: 0.22, gain: 0.13, delay: i * 0.055 });
    }
    noiseBurst(0.09, 0.05, 0, 5200);
  },
  buy(): void {
    if (!gate("buy", 80)) return;
    tone({ freq: 880, type: "triangle", dur: 0.1, gain: 0.16 });
    tone({ freq: 1318.5, type: "triangle", dur: 0.2, gain: 0.16, delay: 0.07 });
    noiseBurst(0.05, 0.06, 0.02, 4200);
  },
  hire(): void {
    if (!gate("hire", 120)) return;
    [523.25, 659.25, 783.99].forEach((f, i) =>
      tone({ freq: f, type: "triangle", dur: 0.42, gain: 0.11, delay: i * 0.06 }));
  },
  research(): void {
    if (!gate("research", 120)) return;
    tone({ freq: 440, endFreq: 1320, type: "sine", dur: 0.34, gain: 0.12 });
    tone({ freq: 1568, dur: 0.3, gain: 0.08, delay: 0.24 });
    tone({ freq: 2093, dur: 0.36, gain: 0.06, delay: 0.32 });
  },
  goal(): void {
    if (!gate("goal", 150)) return;
    [659.25, 783.99, 1046.5].forEach((f, i) =>
      tone({ freq: f, type: "triangle", dur: 0.3, gain: 0.14, delay: i * 0.08 }));
  },
  milestone(): void {
    if (!gate("milestone", 200)) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      tone({ freq: f, type: "triangle", dur: 0.44, gain: 0.15, delay: i * 0.085 }));
    tone({ freq: 130.8, endFreq: 65.4, type: "sine", dur: 0.5, gain: 0.22 });
    noiseBurst(0.16, 0.07, 0.1, 6000);
  },
  prestige(): void {
    if (!gate("prestige", 300)) return;
    for (let i = 0; i < 8; i++) {
      const step = LADDER[Math.min(i + 1, LADDER.length - 1)];
      tone({ freq: (BASE / 2) * Math.pow(2, step / 12), type: "sine", dur: 0.6, gain: 0.11, delay: i * 0.09 });
    }
    tone({ freq: 98, endFreq: 49, type: "sine", dur: 0.9, gain: 0.2, delay: 0.2 });
  },
  error(): void {
    if (!gate("error", 160)) return;
    tone({ freq: 164.8, endFreq: 130.8, type: "square", dur: 0.16, gain: 0.05 });
  },
};
