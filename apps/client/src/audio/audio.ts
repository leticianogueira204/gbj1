/**
 * Motor de áudio procedural (WebAudio). Sem arquivos pesados: música, efeitos, motor
 * e ambiente são sintetizados. Canais independentes: música, efeitos, ambiente.
 */
import { useGame } from '../state/store';

let ctx: AudioContext | null = null;
let master: GainNode, musicBus: GainNode, sfxBus: GainNode, ambBus: GainNode;
let noiseBuf: AudioBuffer;

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.connect(ctx.destination);
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  ambBus = ctx.createGain();
  [musicBus, sfxBus, ambBus].forEach((b) => b.connect(master));
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  useGame.subscribe((s, prev) => {
    if (s.settings !== prev.settings) applyVolumes();
  });
  startAmbient();
}

function applyVolumes() {
  if (!ctx) return;
  const s = useGame.getState().settings;
  musicBus.gain.value = s.music * 0.35;
  sfxBus.gain.value = s.sfx * 0.6;
  ambBus.gain.value = s.ambient * 0.5;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, when = 0, bus: GainNode = sfxBus, slideTo?: number) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur: number, freq: number, vol = 0.2, when = 0, bus: GainNode = sfxBus, q = 1) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(bus);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

export type Sfx = 'click' | 'coin' | 'buy' | 'error' | 'chat' | 'mission' | 'jump' | 'step' | 'door' | 'pickup' | 'horn' | 'levelup' | 'crash';

export function sfx(name: Sfx) {
  if (!ctx) return;
  switch (name) {
    case 'click': tone(880, 0.06, 'triangle', 0.15); break;
    case 'coin': tone(988, 0.08, 'square', 0.12); tone(1319, 0.2, 'square', 0.12, 0.08); break;
    case 'buy': tone(660, 0.1, 'triangle', 0.2); tone(880, 0.15, 'triangle', 0.2, 0.1); break;
    case 'error': tone(220, 0.18, 'sawtooth', 0.12); tone(180, 0.22, 'sawtooth', 0.12, 0.12); break;
    case 'chat': tone(1200, 0.07, 'sine', 0.15); tone(1500, 0.09, 'sine', 0.12, 0.07); break;
    case 'mission':
      // fanfarra: arpejo subindo, acorde final com brilho e um "tchss" de prato
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.2, i * 0.1));
      [1047, 1319, 1568].forEach((f) => tone(f, 0.9, 'triangle', 0.13, 0.42));
      [523, 659].forEach((f) => tone(f / 2, 0.9, 'sawtooth', 0.05, 0.42));
      noise(0.6, 7000, 0.08, 0.42, sfxBus, 0.7);
      break;
    case 'levelup':
      [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, 'square', 0.09, i * 0.07));
      [784, 988, 1175, 1568].forEach((f) => tone(f, 1.1, 'triangle', 0.12, 0.45));
      tone(196, 1.1, 'sawtooth', 0.06, 0.45);
      noise(0.8, 8000, 0.09, 0.45, sfxBus, 0.6);
      [2093, 2637, 3136].forEach((f, i) => tone(f, 0.12, 'sine', 0.06, 0.6 + i * 0.09));
      break;
    case 'jump': tone(300, 0.15, 'sine', 0.15, 0, sfxBus, 600); break;
    case 'step': noise(0.05, 900, 0.05); break;
    case 'door': noise(0.25, 300, 0.2, 0, sfxBus, 3); tone(140, 0.15, 'sine', 0.2, 0.1); break;
    case 'pickup': tone(1047, 0.08, 'sine', 0.2); tone(1568, 0.18, 'sine', 0.2, 0.06); break;
    case 'horn': tone(392, 0.35, 'square', 0.12); tone(494, 0.35, 'square', 0.1); break;
    case 'crash': noise(0.4, 200, 0.5, 0, sfxBus, 0.5); tone(80, 0.3, 'sawtooth', 0.2); break;
  }
}

/* -------------------------------- Motor -------------------------------- */
let engineOsc: OscillatorNode | null = null;
let engineGain: GainNode | null = null;
let engineSub: OscillatorNode | null = null;

export function setEngine(on: boolean, speed = 0, moto = false) {
  if (!ctx) return;
  if (on && !engineOsc) {
    engineOsc = ctx.createOscillator();
    engineSub = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineSub.type = 'square';
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0001;
    engineOsc.connect(f);
    engineSub.connect(f);
    f.connect(engineGain).connect(sfxBus);
    engineOsc.start();
    engineSub.start();
  }
  if (!on && engineOsc) {
    engineGain!.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.1);
    const o = engineOsc, s = engineSub!;
    setTimeout(() => { o.stop(); s.stop(); }, 400);
    engineOsc = null;
    engineSub = null;
    return;
  }
  if (engineOsc && engineSub && engineGain) {
    const base = moto ? 70 : 45;
    const rpm = base + Math.abs(speed) * (moto ? 6 : 4);
    engineOsc.frequency.setTargetAtTime(rpm, ctx.currentTime, 0.08);
    engineSub.frequency.setTargetAtTime(rpm / 2, ctx.currentTime, 0.08);
    engineGain.gain.setTargetAtTime(0.06 + Math.min(0.08, Math.abs(speed) / 400), ctx.currentTime, 0.1);
  }
}

/* -------------------------------- Ambiente -------------------------------- */
let seaGain: GainNode, rainGain: GainNode, cityGain: GainNode;

function loopNoise(freq: number, type: BiquadFilterType, q: number): GainNode {
  const src = ctx!.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx!.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx!.createGain();
  g.gain.value = 0;
  src.connect(f).connect(g).connect(ambBus);
  src.start();
  return g;
}

function startAmbient() {
  seaGain = loopNoise(500, 'lowpass', 0.7);
  rainGain = loopNoise(3000, 'highpass', 0.5);
  cityGain = loopNoise(250, 'bandpass', 0.6);
  // ondas: modula o volume do mar
  let phase = 0;
  setInterval(() => {
    phase += 0.1;
    ambientTarget.seaMod = 0.6 + Math.sin(phase) * 0.4;
  }, 100);
  // pássaros durante o dia, ocasionalmente
  setInterval(() => {
    const s = useGame.getState();
    if (s.screen !== 'game' || s.timeOfDay < 6 || s.timeOfDay > 18 || s.weather === 'rain' || s.interior) return;
    if (Math.random() < 0.35) {
      const base = 2500 + Math.random() * 1500;
      for (let i = 0; i < 3; i++) tone(base + Math.random() * 400, 0.07, 'sine', 0.05, i * 0.1, ambBus, base * 1.3);
    }
  }, 2500);
}

const ambientTarget = { sea: 0, rain: 0, city: 0, seaMod: 1 };

/** chamado a cada frame com a distância até o mar e estado do clima */
export function updateAmbient(distToSea: number, raining: boolean, indoors: boolean) {
  if (!ctx || !seaGain) return;
  const t = ctx.currentTime;
  const sea = indoors ? 0 : Math.max(0, 1 - distToSea / 160) * 0.5 * ambientTarget.seaMod;
  seaGain.gain.setTargetAtTime(sea, t, 0.3);
  rainGain.gain.setTargetAtTime(raining ? (indoors ? 0.05 : 0.25) : 0, t, 0.5);
  cityGain.gain.setTargetAtTime(indoors ? 0.03 : 0.08, t, 0.5);
}

/* -------------------------------- Música -------------------------------- */
let musicTimer: number | undefined;
let musicMode: 'title' | 'game' | null = null;

/** trilha sintetizada original, ritmo de bossa leve */
export function playMusic(mode: 'title' | 'game' | null) {
  if (!ctx || mode === musicMode) return;
  musicMode = mode;
  window.clearInterval(musicTimer);
  if (!mode) return;
  const prog = mode === 'title'
    ? [[220, 277, 330, 415], [196, 247, 294, 370], [174, 220, 262, 330], [196, 247, 294, 349]]
    : [[262, 330, 392, 494], [220, 262, 330, 392], [175, 220, 262, 330], [196, 247, 294, 349]];
  const melody = mode === 'title' ? [659, 0, 587, 659, 784, 0, 659, 587, 523, 0, 494, 523, 587, 0, 523, 494] : [523, 0, 0, 587, 659, 0, 587, 0, 523, 0, 440, 0, 392, 0, 440, 0];
  let step = 0;
  const bpm = mode === 'title' ? 112 : 96;
  const stepDur = 60 / bpm / 2;
  musicTimer = window.setInterval(() => {
    if (!ctx) return;
    const chord = prog[Math.floor(step / 8) % prog.length];
    const s8 = step % 8;
    // baixo
    if (s8 === 0 || s8 === 3 || s8 === 4 || s8 === 7) tone(chord[0] / 2, stepDur * 1.6, 'triangle', 0.25, 0, musicBus);
    // acordes sincopados (bossa)
    if ([0, 2, 3, 5, 6].includes(s8)) chord.slice(1).forEach((f) => tone(f, stepDur * 0.9, 'sine', 0.06, 0, musicBus));
    // shaker
    noise(0.04, 6000, 0.04, 0, musicBus, 1);
    const m = melody[step % melody.length];
    const vol = useGame.getState().screen === 'game' ? 0.05 : 0.09;
    if (m) tone(m, stepDur * 1.8, 'triangle', vol, 0, musicBus);
    step++;
  }, stepDur * 1000);
}
