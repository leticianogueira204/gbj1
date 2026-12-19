/**
 * Motor de áudio procedural (WebAudio). Sem arquivos pesados: música, efeitos, motor
 * e ambiente são sintetizados. Canais independentes: música, efeitos, ambiente.
 */
import { useGame } from '../state/store';

let ctx: AudioContext | null = null;
let master: GainNode, musicBus: GainNode, sfxBus: GainNode, ambBus: GainNode, reverbIn: GainNode;
let noiseBuf: AudioBuffer;

/** sala de eco gerada (ruído com decaimento): dá profundidade à música e aos efeitos sem baixar arquivos */
function makeReverb(c: AudioContext, seconds = 2.2) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  const conv = c.createConvolver();
  conv.buffer = buf;
  return conv;
}

export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  // compressor no final: deixa tudo mais "cheio" e evita estourar no celular
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3;
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.connect(comp);
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  ambBus = ctx.createGain();
  [musicBus, sfxBus, ambBus].forEach((b) => b.connect(master));
  const rev = makeReverb(ctx);
  reverbIn = ctx.createGain();
  reverbIn.gain.value = 1;
  const revOut = ctx.createGain();
  revOut.gain.value = 0.32;
  reverbIn.connect(rev).connect(revOut).connect(musicBus);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  useGame.subscribe((s, prev) => {
    if (s.settings !== prev.settings) applyVolumes();
    if (s.menu && !prev.menu) sfx('open');
  });
  startAmbient();
}

function applyVolumes() {
  if (!ctx) return;
  const s = useGame.getState().settings;
  musicBus.gain.value = s.music * 0.4;
  sfxBus.gain.value = s.sfx * 0.6;
  ambBus.gain.value = s.ambient * 0.5;
}

/** nota com envelope; `at` é o tempo absoluto do AudioContext */
function note(at: number, freq: number, dur: number, type: OscillatorType, vol: number, bus: AudioNode, opts: { slideTo?: number; attack?: number; send?: number; detune?: number; cutoff?: number; cutoffEnd?: number } = {}) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (opts.detune) o.detune.value = opts.detune;
  if (opts.slideTo) o.frequency.exponentialRampToValueAtTime(opts.slideTo, at + dur);
  const a = opts.attack ?? 0.01;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + a);
  g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(dur, a + 0.02));
  let out: AudioNode = g;
  if (opts.cutoff) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(opts.cutoff, at);
    if (opts.cutoffEnd) f.frequency.exponentialRampToValueAtTime(opts.cutoffEnd, at + dur * 0.8);
    g.connect(f);
    out = f;
  }
  o.connect(g);
  out.connect(bus);
  if (opts.send) { const sg = ctx.createGain(); sg.gain.value = opts.send; out.connect(sg).connect(reverbIn); }
  o.start(at);
  o.stop(at + dur + 0.05);
}

function burst(at: number, dur: number, freq: number, vol: number, bus: AudioNode, q = 1, type: BiquadFilterType = 'bandpass', send = 0) {
  if (!ctx) return;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(bus);
  if (send) { const sg = ctx.createGain(); sg.gain.value = send; g.connect(sg).connect(reverbIn); }
  src.start(at, Math.random());
  src.stop(at + dur + 0.05);
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.3, when = 0, bus: GainNode = sfxBus, slideTo?: number) {
  if (!ctx) return;
  note(ctx.currentTime + when, freq, dur, type, vol, bus, { slideTo, send: bus === sfxBus ? 0.15 : 0 });
}

function noise(dur: number, freq: number, vol = 0.2, when = 0, bus: GainNode = sfxBus, q = 1) {
  if (!ctx) return;
  burst(ctx.currentTime + when, dur, freq, vol, bus, q);
}

export type Sfx =
  | 'click' | 'coin' | 'buy' | 'error' | 'chat' | 'mission' | 'jump' | 'step' | 'stepSand' | 'door' | 'pickup' | 'horn' | 'levelup' | 'crash'
  | 'whoosh' | 'splash' | 'cheer' | 'kick' | 'notify' | 'open' | 'start' | 'win';

export function sfx(name: Sfx) {
  if (!ctx) return;
  const t = ctx.currentTime;
  switch (name) {
    case 'click': tone(880, 0.05, 'triangle', 0.13); tone(1320, 0.04, 'sine', 0.05, 0.015); break;
    case 'open': tone(520, 0.12, 'sine', 0.1, 0, sfxBus, 880); noise(0.12, 3000, 0.04, 0, sfxBus, 0.8); break;
    case 'coin': tone(988, 0.08, 'square', 0.1); tone(1319, 0.25, 'square', 0.1, 0.08); tone(2637, 0.2, 'sine', 0.04, 0.08); break;
    case 'buy':
      // caixa registradora: "tlim" + gaveta
      noise(0.05, 2500, 0.15, 0, sfxBus, 4);
      [2093, 2637].forEach((f, i) => tone(f, 0.5, 'sine', 0.09, 0.06 + i * 0.05));
      noise(0.18, 600, 0.12, 0.2, sfxBus, 1.5);
      break;
    case 'error': tone(330, 0.12, 'square', 0.07); tone(247, 0.2, 'square', 0.07, 0.1); break;
    case 'notify': tone(784, 0.12, 'sine', 0.1); tone(1175, 0.25, 'sine', 0.08, 0.09); break;
    case 'chat': tone(1200, 0.07, 'sine', 0.15); tone(1500, 0.09, 'sine', 0.12, 0.07); break;
    case 'mission':
      // fanfarra: arpejo subindo, acorde final com brilho e um "tchss" de prato
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.2, i * 0.1));
      [1047, 1319, 1568].forEach((f) => tone(f, 0.9, 'triangle', 0.13, 0.42));
      [523, 659].forEach((f) => tone(f / 2, 0.9, 'sawtooth', 0.05, 0.42));
      noise(0.6, 7000, 0.08, 0.42, sfxBus, 0.7);
      kick(t + 0.42, sfxBus, 0.5);
      break;
    case 'levelup':
      [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.28, 'square', 0.09, i * 0.07));
      [784, 988, 1175, 1568].forEach((f) => tone(f, 1.1, 'triangle', 0.12, 0.45));
      tone(196, 1.1, 'sawtooth', 0.06, 0.45);
      noise(0.8, 8000, 0.09, 0.45, sfxBus, 0.6);
      [2093, 2637, 3136].forEach((f, i) => tone(f, 0.12, 'sine', 0.06, 0.6 + i * 0.09));
      break;
    case 'win': [659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, i * 0.08)); noise(0.4, 7000, 0.05, 0.3, sfxBus, 0.7); break;
    case 'jump': tone(300, 0.15, 'sine', 0.15, 0, sfxBus, 600); noise(0.06, 1200, 0.04); break;
    case 'step': noise(0.05, 700 + Math.random() * 500, 0.05, 0, sfxBus, 2); break;
    case 'stepSand': noise(0.09, 2600 + Math.random() * 800, 0.035, 0, sfxBus, 0.6); break;
    case 'door': noise(0.25, 300, 0.2, 0, sfxBus, 3); tone(140, 0.15, 'sine', 0.2, 0.1); tone(1800, 0.05, 'triangle', 0.05, 0.02); break;
    case 'pickup': tone(1047, 0.08, 'sine', 0.2); tone(1568, 0.18, 'sine', 0.2, 0.06); tone(2093, 0.25, 'sine', 0.06, 0.12); break;
    case 'horn': tone(392, 0.35, 'square', 0.12); tone(494, 0.35, 'square', 0.1); break;
    case 'crash': noise(0.4, 200, 0.5, 0, sfxBus, 0.5); tone(80, 0.3, 'sawtooth', 0.2); noise(0.3, 4000, 0.12, 0.05, sfxBus, 2); break;
    case 'whoosh': {
      // passagem rápida (trem, bondinho): ruído com filtro varrendo
      const src = ctx.createBufferSource(); src.buffer = noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2;
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3000, t + 0.5); f.frequency.exponentialRampToValueAtTime(400, t + 1.1);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.3, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
      src.connect(f).connect(g).connect(sfxBus); src.start(t); src.stop(t + 1.3);
      tone(660, 0.3, 'triangle', 0.06, 0.9); tone(880, 0.4, 'triangle', 0.06, 1.05);
      break;
    }
    case 'splash': noise(0.35, 1500, 0.25, 0, sfxBus, 0.7); noise(0.5, 600, 0.12, 0.05, sfxBus, 0.8); for (let i = 0; i < 4; i++) tone(900 + Math.random() * 900, 0.06, 'sine', 0.04, 0.1 + i * 0.05); break;
    case 'kick': kick(t, sfxBus, 0.5); noise(0.04, 2000, 0.12, 0, sfxBus, 2); break;
    case 'cheer':
      // torcida: várias faixas de ruído "vocal" subindo e descendo
      for (let i = 0; i < 5; i++) {
        const src = ctx.createBufferSource(); src.buffer = noiseBuf;
        const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6; f.frequency.value = 500 + i * 260;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.3 + i * 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2);
        src.connect(f).connect(g).connect(sfxBus); src.start(t, Math.random()); src.stop(t + 2.3);
      }
      break;
    case 'start': tone(60, 0.5, 'sawtooth', 0.12, 0, sfxBus, 140); noise(0.4, 300, 0.1, 0, sfxBus, 1); break;
  }
}

/* ------------------------------ Instrumentos (música) ------------------------------ */
function kick(at: number, bus: AudioNode, vol = 0.55) { note(at, 150, 0.28, 'sine', vol, bus, { slideTo: 42 }); }
function snare(at: number, bus: AudioNode, vol = 0.16) { burst(at, 0.16, 1900, vol, bus, 0.8, 'bandpass', 0.3); note(at, 190, 0.08, 'triangle', vol * 0.6, bus); }
function clap(at: number, bus: AudioNode, vol = 0.14) { for (let i = 0; i < 3; i++) burst(at + i * 0.011, 0.09, 1400, vol, bus, 1.2, 'bandpass', 0.35); }
function hat(at: number, bus: AudioNode, open = false, vol = 0.05) { burst(at, open ? 0.2 : 0.035, 8500, vol, bus, 0.7, 'highpass'); }
function shaker(at: number, bus: AudioNode, vol = 0.035) { burst(at, 0.06, 6000, vol, bus, 1); }
function surdo(at: number, bus: AudioNode, vol = 0.4) { note(at, 95, 0.45, 'sine', vol, bus, { slideTo: 62 }); }
function tamborim(at: number, bus: AudioNode, vol = 0.07) { note(at, 1250, 0.05, 'square', vol, bus, { cutoff: 3000 }); }
function rim(at: number, bus: AudioNode, vol = 0.07) { note(at, 1700, 0.035, 'triangle', vol, bus); burst(at, 0.02, 3000, vol * 0.6, bus, 3); }
function bass(at: number, f: number, dur: number, bus: AudioNode, vol = 0.24) {
  note(at, f, dur, 'triangle', vol, bus);
  note(at, f, dur * 0.7, 'sawtooth', vol * 0.25, bus, { cutoff: 700, cutoffEnd: 200 });
}
function pluck(at: number, f: number, bus: AudioNode, vol = 0.06, send = 0.2) { note(at, f, 0.35, 'sawtooth', vol, bus, { cutoff: 3200, cutoffEnd: 350, send }); }
function pad(at: number, freqs: number[], dur: number, bus: AudioNode, vol = 0.025) {
  for (const f of freqs) for (const dt of [-7, 7]) note(at, f, dur, 'sawtooth', vol, bus, { attack: Math.min(0.4, dur / 3), detune: dt, cutoff: 1100, send: 0.4 });
}
function lead(at: number, f: number, dur: number, bus: AudioNode, vol = 0.07) {
  note(at, f, dur, 'triangle', vol, bus, { send: 0.35, attack: 0.015 });
  note(at, f * 2, dur * 0.6, 'sine', vol * 0.25, bus, { send: 0.35 });
}
function bell(at: number, f: number, bus: AudioNode, vol = 0.06) {
  note(at, f, 1.2, 'sine', vol, bus, { send: 0.5 });
  note(at, f * 2.76, 0.4, 'sine', vol * 0.3, bus, { send: 0.5 });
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
let seaGain: GainNode, rainGain: GainNode, cityGain: GainNode, crowdGain: GainNode, windGain: GainNode;
const listener = { x: 0, y: 0, z: 0, night: false, indoors: true, raining: false };
const STADIUM_POS = { x: -360, z: -330 };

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
  crowdGain = loopNoise(750, 'bandpass', 0.9);
  windGain = loopNoise(380, 'lowpass', 1.2);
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
    // gaivotas perto da praia
    if (listener.z > 300 && Math.random() < 0.3) {
      tone(1900, 0.35, 'triangle', 0.035, 0, ambBus, 1250);
      tone(1800, 0.3, 'triangle', 0.03, 0.4, ambBus, 1200);
    }
  }, 2500);
  // grilos à noite (ao ar livre)
  setInterval(() => {
    const s = useGame.getState();
    if (s.screen !== 'game' || !listener.night || listener.indoors || listener.raining) return;
    const f = 4200 + Math.random() * 600;
    for (let i = 0; i < 3; i++) tone(f, 0.035, 'sine', 0.025, i * 0.06, ambBus);
  }, 900);
  // torcida do estádio: de vez em quando um "gol!"
  setInterval(() => {
    if (useGame.getState().screen !== 'game' || listener.indoors) return;
    const d = Math.hypot(listener.x - STADIUM_POS.x, listener.z - STADIUM_POS.z);
    if (d < 160 && Math.random() < 0.15) sfx('cheer');
  }, 6000);
}

const ambientTarget = { sea: 0, rain: 0, city: 0, seaMod: 1 };

/** chamado a cada frame com a distância até o mar, o clima e a posição (torcida, vento no alto do morro, grilos) */
export function updateAmbient(distToSea: number, raining: boolean, indoors: boolean, pos?: { x: number; y: number; z: number; night: boolean }) {
  if (!ctx || !seaGain) return;
  const t = ctx.currentTime;
  if (pos) Object.assign(listener, pos);
  listener.indoors = indoors;
  listener.raining = raining;
  const dStadium = Math.hypot(listener.x - STADIUM_POS.x, listener.z - STADIUM_POS.z);
  crowdGain.gain.setTargetAtTime(indoors ? 0 : Math.max(0, 1 - dStadium / 180) * 0.22, t, 0.5);
  windGain.gain.setTargetAtTime(indoors ? 0 : Math.min(0.35, Math.max(0, (listener.y - 30) / 150)), t, 0.6);
  const sea = indoors ? 0 : Math.max(0, 1 - distToSea / 160) * 0.5 * ambientTarget.seaMod;
  seaGain.gain.setTargetAtTime(sea, t, 0.3);
  rainGain.gain.setTargetAtTime(raining ? (indoors ? 0.05 : 0.25) : 0, t, 0.5);
  cityGain.gain.setTargetAtTime(indoors ? 0.03 : 0.08, t, 0.5);
}


/* -------------------------------- Trilhas -------------------------------- */
export type MusicMood = 'dia' | 'noite' | 'estrada' | 'casa' | 'acao';

/** nome da nota (ex.: 'A3', 'F#4') para frequência */
const N = (name: string) => {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name)!;
  const base = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[m[1] as 'A'];
  const semis = base + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * Math.pow(2, semis / 12);
};
const chord = (s: string) => s.split(' ').map(N);

type DrumKey = 'kick' | 'snare' | 'clap' | 'hat' | 'ohat' | 'shaker' | 'surdo' | 'tamborim' | 'rim';
interface Song {
  bpm: number;
  swing: number; // atraso das semicolcheias ímpares (0..0.3)
  bars: number[][]; // acordes por compasso: [baixo, ...vozes]
  drums: Partial<Record<DrumKey, string>>; // 16 passos, 'x' = toca
  bassPat: string; // 16 passos: 'x' fundamental, 'o' oitava, '5' quinta
  comp: 'pluck' | 'pad' | 'bell-arp' | 'stab';
  compPat: string;
  melody: { scale: string; density: number; inst: 'lead' | 'bell' | 'pluck' };
  level: number;
}

const SONGS: Record<'title' | MusicMood, Song> = {
  // abertura: bossa
  title: {
    bpm: 112, swing: 0.12, level: 1,
    bars: [chord('A2 C4 E4 G4 B4'), chord('D2 C4 F#4 A4 E5'), chord('G2 B3 D4 F#4 A4'), chord('C3 B3 E4 G4 D5'), chord('F2 A3 E4 G4 C5'), chord('B1 A3 D#4 F#4 B4'), chord('E2 G#3 D4 F#4 B4'), chord('E2 G#3 D4 E4 B4')],
    drums: { rim: 'x..x..x...x..x..', shaker: 'xxxxxxxxxxxxxxxx', kick: 'x......xx......x' },
    bassPat: 'x..5x..5x..5x..5', comp: 'pluck', compPat: 'x.xx.x.x..x.x.x.',
    melody: { scale: 'A4 B4 C5 D5 E5 G5 A5', density: 0.45, inst: 'lead' },
  },
  // dia na cidade: samba-pop leve (teleco-teco no tamborim, surdo marcando)
  dia: {
    bpm: 100, swing: 0.08, level: 0.75,
    bars: [chord('C3 E4 G4 C5'), chord('A2 E4 A4 C5'), chord('F2 F4 A4 C5'), chord('G2 D4 G4 B4'), chord('C3 E4 G4 C5'), chord('E2 E4 G#4 B4'), chord('F2 F4 A4 C5'), chord('G2 D4 F4 B4')],
    drums: { surdo: '....x.......x...', tamborim: 'x.x.x..x.x.x..x.', shaker: 'xxxxxxxxxxxxxxxx', kick: 'x.......x.......' },
    bassPat: 'x..x..5.x..x..o.', comp: 'pluck', compPat: '..x..x.x..x..x.x',
    melody: { scale: 'C5 D5 E5 G5 A5 C6', density: 0.35, inst: 'lead' },
  },
  // noite: lo-fi tranquilo
  noite: {
    bpm: 78, swing: 0.18, level: 0.8,
    bars: [chord('F2 A3 C4 E4 G4'), chord('E2 G3 B3 D4 F#4'), chord('D2 F3 A3 C4 E4'), chord('C2 E3 G3 B3 D4')],
    drums: { kick: 'x.........x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' },
    bassPat: 'x.........x..5..', comp: 'pad', compPat: 'x...............',
    melody: { scale: 'A4 C5 D5 E5 G5 A5', density: 0.25, inst: 'bell' },
  },
  // dirigindo: funk-pop animado
  estrada: {
    bpm: 116, swing: 0.04, level: 0.8,
    bars: [chord('E2 G4 B4 D5'), chord('C3 G4 B4 E5'), chord('D3 F#4 A4 D5'), chord('B1 F#4 A4 D5')],
    drums: { kick: 'x...x...x...x...', clap: '....x.......x...', hat: 'x.xxx.xxx.xxx.xx', ohat: '..x...x...x...x.' },
    bassPat: 'x.o.x.ox.xo.x.o.', comp: 'stab', compPat: '...x..x....x..x.',
    melody: { scale: 'E5 G5 A5 B5 D6 E6', density: 0.4, inst: 'lead' },
  },
  // dentro de casa e lojas: calmo, sem bateria
  casa: {
    bpm: 84, swing: 0.1, level: 0.7,
    bars: [chord('G2 B3 D4 F#4'), chord('E2 G3 B3 D4'), chord('C3 E4 G4 B4'), chord('D3 F#4 A4 C5')],
    drums: { shaker: '..x...x...x...x.' },
    bassPat: 'x.......5.......', comp: 'bell-arp', compPat: 'x.x.x.x.x.x.x.x.',
    melody: { scale: 'D5 E5 G5 A5 B5', density: 0.18, inst: 'bell' },
  },
  // corridas, entregas e tempestade: tensão e ritmo rápido
  acao: {
    bpm: 132, swing: 0, level: 0.85,
    bars: [chord('A2 A3 C4 E4'), chord('F2 A3 C4 F4'), chord('G2 B3 D4 G4'), chord('E2 G#3 B3 E4')],
    drums: { kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'xxxxxxxxxxxxxxxx' },
    bassPat: 'xxoxxxoxxxoxxxox', comp: 'stab', compPat: 'x..x..x...x..x..',
    melody: { scale: 'A4 C5 D5 E5 G5 A5', density: 0.5, inst: 'pluck' },
  },
};

/** gerador com semente: a melodia se repete a cada 8 compassos (forma A A' B A), então "gruda" na cabeça */
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
}
const melodyCache = new Map<string, number[]>();
function melodyFor(song: Song, key: string, bar: number): number[] {
  const phrase = [0, 0, 1, 0][Math.floor((bar % 8) / 2)];
  const half = bar % 2;
  const variant = bar % 8 === 3 || bar % 8 === 7 ? 1 : 0;
  const ck = `${key}:${phrase}:${half}:${variant}`;
  const hit = melodyCache.get(ck);
  if (hit) return hit;
  const scale = song.melody.scale.split(' ').map(N);
  const rnd = seeded(key.length * 977 + key.charCodeAt(0) * 31 + phrase * 131 + half * 17 + variant * 5);
  const out: number[] = new Array(16).fill(0);
  let idx = Math.floor(scale.length / 2);
  for (let i = 0; i < 16; i += 2) {
    if (rnd() < song.melody.density * (i % 4 === 0 ? 1.4 : 0.8)) {
      idx = Math.max(0, Math.min(scale.length - 1, idx + Math.round((rnd() - 0.5) * 3)));
      out[i] = scale[idx];
    }
  }
  if (half === 1) { out[12] = scale[0]; out[14] = 0; } // fim de frase descansa na tônica
  melodyCache.set(ck, out);
  return out;
}

let musicTimer: number | undefined;
let musicMode: 'title' | 'game' | null = null;
let mood: MusicMood = 'dia';
let current: 'title' | MusicMood = 'title';
let nextTime = 0;
let stepIdx = 0;
let barIdx = 0;
let songGain: GainNode | null = null;

/** escolhe o clima da trilha durante o jogo (troca no início do próximo compasso) */
export function setMusicMood(m: MusicMood) { mood = m; }
export function getMusicState() { return { mode: musicMode, song: current, bar: barIdx }; }

function scheduleStep(song: Song, at: number) {
  if (!songGain) return;
  const bus = songGain;
  const i = stepIdx;
  const d = song.drums;
  const on = (p?: string) => !!p && p[i] === 'x';
  const sixteenth = 60 / song.bpm / 4;
  if (on(d.kick)) kick(at, bus, 0.45 * song.level);
  if (on(d.snare)) snare(at, bus);
  if (on(d.clap)) clap(at, bus);
  if (on(d.hat)) hat(at, bus, false, i % 4 === 0 ? 0.05 : 0.035);
  if (on(d.ohat)) hat(at, bus, true, 0.04);
  if (on(d.shaker)) shaker(at, bus, i % 4 === 2 ? 0.045 : 0.028);
  if (on(d.surdo)) surdo(at, bus, i === 12 ? 0.42 : 0.3);
  if (on(d.tamborim)) tamborim(at, bus);
  if (on(d.rim)) rim(at, bus);
  const ch = song.bars[barIdx % song.bars.length];
  const b = song.bassPat[i];
  if (b && b !== '.') bass(at, b === 'o' ? ch[0] * 2 : b === '5' ? ch[0] * 1.5 : ch[0], sixteenth * 2.2, bus, 0.22 * song.level);
  const voices = ch.slice(1);
  if (song.compPat[i] === 'x') {
    if (song.comp === 'pluck') voices.forEach((f, k) => pluck(at + k * 0.012, f, bus, 0.035));
    else if (song.comp === 'stab') voices.forEach((f) => note(at, f, sixteenth * 1.4, 'sawtooth', 0.025, bus, { cutoff: 2200, cutoffEnd: 600, send: 0.2 }));
    else if (song.comp === 'pad') pad(at, voices, sixteenth * 16, bus);
    else bell(at, voices[(i / 2) % voices.length], bus, 0.035);
  }
  const mel = melodyFor(song, current, barIdx)[i];
  if (mel) {
    if (song.melody.inst === 'lead') lead(at, mel, sixteenth * 2.6, bus, 0.06 * song.level);
    else if (song.melody.inst === 'bell') bell(at, mel, bus, 0.05);
    else pluck(at, mel, bus, 0.06, 0.3);
  }
}

/** agenda as notas um pouco à frente no relógio do áudio (não depende do setInterval ser exato) */
function scheduler() {
  if (!ctx || !musicMode) return;
  if (nextTime < ctx.currentTime - 0.5) nextTime = ctx.currentTime + 0.05; // aba voltou do segundo plano
  while (nextTime < ctx.currentTime + 0.15) {
    if (stepIdx === 0) {
      const want = musicMode === 'title' ? 'title' : mood;
      if (want !== current) { current = want; barIdx = 0; switchGain(); }
    }
    const song = SONGS[current];
    const sixteenth = 60 / song.bpm / 4;
    scheduleStep(song, nextTime + (stepIdx % 2 === 1 ? sixteenth * song.swing : 0));
    nextTime += sixteenth;
    stepIdx = (stepIdx + 1) % 16;
    if (stepIdx === 0) barIdx++;
  }
}

function switchGain() {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (songGain) { const old = songGain; old.gain.setTargetAtTime(0.0001, t, 0.25); setTimeout(() => old.disconnect(), 2500); }
  songGain = ctx.createGain();
  songGain.gain.setValueAtTime(0.0001, t);
  songGain.gain.setTargetAtTime(musicMode === 'game' ? 0.75 : 1, t, 0.4);
  songGain.connect(musicBus);
}

/** trilha sintetizada original: bossa na abertura e, no jogo, muda com o momento (dia, noite, dirigindo, em casa, ação) */
export function playMusic(mode: 'title' | 'game' | null) {
  if (!ctx || mode === musicMode) return;
  musicMode = mode;
  window.clearInterval(musicTimer);
  if (!mode) { if (songGain) songGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2); return; }
  current = mode === 'title' ? 'title' : mood;
  barIdx = 0;
  stepIdx = 0;
  nextTime = ctx.currentTime + 0.1;
  switchGain();
  musicTimer = window.setInterval(scheduler, 25);
}
