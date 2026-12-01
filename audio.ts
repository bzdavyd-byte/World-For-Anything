/**
 * Звук вселенной.
 * 1) Если в public/audio/manifest.json указаны файлы — они проигрываются через Howler.
 * 2) Иначе звучит оригинальная процедурная атмосфера, синтезируемая Web Audio API
 *    (никаких сторонних записей — проблем с лицензиями нет).
 * Ничего не запускается до первого взаимодействия пользователя.
 * Любая ошибка звука глушится: сайт продолжает работать молча.
 */
import { Howl, Howler } from 'howler';
import type { SceneId, Settings } from '../types';

type AmbienceKey = 'intro' | 'map' | 'stars' | 'garden' | 'museum' | 'tree' | 'letters' | 'infinity';
type Manifest = Partial<Record<AmbienceKey | 'music', string>>;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let ambBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let manifest: Manifest = {};
let unlocked = false;
let settings: Settings | null = null;
let currentScene: AmbienceKey = 'intro';

interface Layer {
  stop: () => void;
}
let ambLayer: Layer | null = null;
let musicLayer: Layer | null = null;
const howls = new Map<string, Howl>();

const BASE = import.meta.env.BASE_URL;

function safe<T>(fn: () => T): T | undefined {
  try {
    return fn();
  } catch {
    return undefined;
  }
}

async function loadManifest() {
  try {
    const r = await fetch(`${BASE}audio/manifest.json`, { cache: 'no-cache' });
    if (r.ok) manifest = (await r.json()) as Manifest;
  } catch {
    manifest = {};
  }
}

function makeNoise(c: AudioContext) {
  const len = c.sampleRate * 3;
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    last = (last + 0.04 * w) / 1.04; // «розоватый» шум
    d[i] = last * 3.2 + w * 0.08;
  }
  return b;
}

export const audio = {
  async unlock(s: Settings) {
    settings = s;
    if (unlocked) return;
    unlocked = true;
    await loadManifest();
    safe(() => {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = Howler.ctx ?? new AC();
      master = ctx.createGain();
      master.connect(ctx.destination);
      musicBus = ctx.createGain();
      ambBus = ctx.createGain();
      sfxBus = ctx.createGain();
      musicBus.connect(master);
      ambBus.connect(master);
      sfxBus.connect(master);
      noiseBuf = makeNoise(ctx);
      void ctx.resume();
    });
    this.apply(s);
    this.setScene(currentScene, true);
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) void ctx.suspend();
      else void ctx.resume();
    });
  },

  apply(s: Settings) {
    settings = s;
    safe(() => {
      Howler.volume(s.volume);
      if (!ctx || !master || !musicBus || !ambBus || !sfxBus) return;
      const t = ctx.currentTime;
      master.gain.setTargetAtTime(s.volume, t, 0.2);
      musicBus.gain.setTargetAtTime(s.music ? 0.5 : 0, t, 0.4);
      ambBus.gain.setTargetAtTime(s.ambience ? 0.7 : 0, t, 0.4);
      sfxBus.gain.setTargetAtTime(s.ambience ? 0.6 : 0.25, t, 0.1);
      howls.forEach((h, k) => h.volume(k === 'music' ? (s.music ? 0.5 : 0) : s.ambience ? 0.7 : 0));
    });
  },

  setScene(scene: SceneId, force = false) {
    const key = scene as AmbienceKey;
    if (!force && key === currentScene) return;
    currentScene = key;
    if (!unlocked || !ctx) return;
    safe(() => {
      ambLayer?.stop();
      ambLayer = startAmbience(key);
      if (!musicLayer) musicLayer = startMusic();
    });
  },

  chime(kind: 'open' | 'soft' | 'magic' = 'open') {
    if (!ctx || !sfxBus) return;
    safe(() => {
      const c = ctx!;
      const notes = kind === 'magic' ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : kind === 'soft' ? [659.25] : [783.99, 1174.66];
      notes.forEach((f, i) => bell(c, sfxBus!, f, c.currentTime + i * 0.09, kind === 'magic' ? 2.4 : 1.6, 0.16));
    });
  },
};

/* ───────────── процедурные слои ───────────── */

function bell(c: AudioContext, out: AudioNode, freq: number, at: number, dur: number, vol: number) {
  const g = c.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  g.connect(out);
  [1, 2.01, 3.02].forEach((m, i) => {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq * m;
    const og = c.createGain();
    og.gain.value = [1, 0.25, 0.08][i];
    o.connect(og).connect(g);
    o.start(at);
    o.stop(at + dur + 0.05);
  });
}

function noiseSource(c: AudioContext) {
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  s.loopStart = Math.random();
  return s;
}

function fileLayer(key: string, bus: 'music' | 'amb'): Layer | null {
  const file = manifest[key as keyof Manifest];
  if (!file) return null;
  let h = howls.get(key);
  if (!h) {
    h = new Howl({
      src: [`${BASE}audio/${file}`],
      loop: true,
      volume: 0,
      html5: false,
      onloaderror: () => howls.delete(key),
      onplayerror: () => undefined,
    });
    howls.set(key, h);
  }
  const target = bus === 'music' ? (settings?.music ? 0.5 : 0) : settings?.ambience ? 0.7 : 0;
  h.play();
  h.fade(0, target, 1500);
  return {
    stop: () => {
      const hh = h!;
      hh.fade(hh.volume(), 0, 1200);
      setTimeout(() => hh.stop(), 1300);
    },
  };
}

function startAmbience(key: AmbienceKey): Layer {
  const fromFile = fileLayer(key, 'amb');
  if (fromFile) return fromFile;
  const c = ctx!;
  const out = c.createGain();
  out.gain.setValueAtTime(0, c.currentTime);
  out.gain.linearRampToValueAtTime(1, c.currentTime + 2.5);
  out.connect(ambBus!);
  const nodes: AudioScheduledSourceNode[] = [];
  const timers: number[] = [];
  const every = (min: number, max: number, fn: () => void) => {
    const tick = () => {
      fn();
      timers.push(window.setTimeout(tick, min + Math.random() * (max - min)));
    };
    timers.push(window.setTimeout(tick, min * Math.random()));
  };
  const windLayer = (freq: number, q: number, vol: number, lfoRate: number) => {
    const n = noiseSource(c);
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.value = vol;
    const lfo = c.createOscillator();
    lfo.frequency.value = lfoRate;
    const lg = c.createGain();
    lg.gain.value = vol * 0.7;
    lfo.connect(lg).connect(g.gain);
    const lfo2 = c.createOscillator();
    lfo2.frequency.value = lfoRate * 0.7;
    const lg2 = c.createGain();
    lg2.gain.value = freq * 0.4;
    lfo2.connect(lg2).connect(f.frequency);
    n.connect(f).connect(g).connect(out);
    n.start();
    lfo.start();
    lfo2.start();
    nodes.push(n, lfo, lfo2);
  };
  const pent = [0, 2, 4, 7, 9];
  const note = (root: number, steps: number) => root * Math.pow(2, (pent[steps % 5] + 12 * Math.floor(steps / 5)) / 12);

  switch (key) {
    case 'intro':
    case 'map':
    case 'stars':
      windLayer(420, 0.6, 0.05, 0.05);
      every(1400, 4200, () => bell(c, out, note(880, Math.floor(Math.random() * 8)), c.currentTime, 3.5, 0.025));
      break;
    case 'garden':
      windLayer(700, 0.5, 0.09, 0.09);
      windLayer(2400, 1.2, 0.025, 0.15);
      every(1800, 6000, () => {
        // птичка: короткие частотные трели
        const t0 = c.currentTime;
        const n = 2 + Math.floor(Math.random() * 4);
        const base = 2600 + Math.random() * 1600;
        for (let i = 0; i < n; i++) {
          const o = c.createOscillator();
          const g = c.createGain();
          const t = t0 + i * 0.11;
          o.frequency.setValueAtTime(base, t);
          o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.4), t + 0.06);
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.025, t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
          o.connect(g).connect(out);
          o.start(t);
          o.stop(t + 0.1);
        }
      });
      break;
    case 'museum':
      windLayer(260, 0.4, 0.03, 0.03);
      every(900, 2400, () => bell(c, out, note(523.25, Math.floor(Math.random() * 10)), c.currentTime, 2.8, 0.035));
      break;
    case 'tree':
      windLayer(1800, 0.7, 0.05, 0.22);
      windLayer(500, 0.5, 0.05, 0.07);
      break;
    case 'letters': {
      // дождь за окном
      const n = noiseSource(c);
      const hp = c.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1200;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 6000;
      const g = c.createGain();
      g.gain.value = 0.06;
      n.connect(hp).connect(lp).connect(g).connect(out);
      n.start();
      nodes.push(n);
      every(40, 260, () => {
        const t = c.currentTime;
        const o = c.createOscillator();
        const gg = c.createGain();
        o.frequency.setValueAtTime(1800 + Math.random() * 2500, t);
        o.frequency.exponentialRampToValueAtTime(600, t + 0.03);
        gg.gain.setValueAtTime(0.012 * Math.random(), t);
        gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
        o.connect(gg).connect(out);
        o.start(t);
        o.stop(t + 0.05);
      });
      // потрескивание лампы/камина
      every(120, 900, () => {
        const t = c.currentTime;
        const s = noiseSource(c);
        const f = c.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 3000;
        const gg = c.createGain();
        gg.gain.setValueAtTime(0.05 * Math.random(), t);
        gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.02);
        s.connect(f).connect(gg).connect(out);
        s.start(t);
        s.stop(t + 0.03);
      });
      break;
    }
    case 'infinity':
      windLayer(300, 0.4, 0.04, 0.04);
      every(700, 1600, () => bell(c, out, note(659.25, Math.floor(Math.random() * 10)), c.currentTime, 4, 0.03));
      break;
  }
  return {
    stop: () => {
      timers.forEach(clearTimeout);
      timers.length = 0;
      const t = c.currentTime;
      out.gain.cancelScheduledValues(t);
      out.gain.setValueAtTime(out.gain.value, t);
      out.gain.linearRampToValueAtTime(0, t + 1.2);
      setTimeout(() => {
        nodes.forEach((n) => safe(() => n.stop()));
        safe(() => out.disconnect());
      }, 1400);
    },
  };
}

/** Медленный нежный эмбиент-пэд: оригинальная последовательность аккордов. */
function startMusic(): Layer {
  const fromFile = fileLayer('music', 'music');
  if (fromFile) return fromFile;
  const c = ctx!;
  const out = c.createGain();
  out.gain.value = 0.0;
  out.gain.linearRampToValueAtTime(0.22, c.currentTime + 4);
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1400;
  out.connect(lp).connect(musicBus!);
  // Fmaj7 – Am7 – Dm9 – Bbmaj7 (частоты в Гц)
  const chords = [
    [174.61, 220, 261.63, 329.63],
    [220, 261.63, 329.63, 392],
    [146.83, 220, 261.63, 329.63],
    [233.08, 293.66, 349.23, 440],
  ];
  let i = 0;
  let stopped = false;
  const play = () => {
    if (stopped) return;
    const t = c.currentTime;
    const dur = 9;
    chords[i % chords.length].forEach((f, k) => {
      [-3, 3].forEach((det) => {
        const o = c.createOscillator();
        o.type = k === 0 ? 'sine' : 'triangle';
        o.frequency.value = f;
        o.detune.value = det;
        const g = c.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.05 / (k + 1), t + 3);
        g.gain.linearRampToValueAtTime(0, t + dur + 2);
        o.connect(g).connect(out);
        o.start(t);
        o.stop(t + dur + 2.2);
      });
    });
    // редкая мелодическая нота
    if (Math.random() < 0.7) bell(c, out, chords[i % 4][Math.floor(Math.random() * 4)] * 4, t + 2 + Math.random() * 4, 4, 0.05);
    i++;
    timer = window.setTimeout(play, dur * 1000);
  };
  let timer = window.setTimeout(play, 300);
  return {
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
