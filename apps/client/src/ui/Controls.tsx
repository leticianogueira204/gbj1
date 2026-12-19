/**
 * Controles: joystick virtual, arraste de câmera, botões de ação (mobile) e teclado/mouse (computador).
 */
import { useEffect, useRef, useState } from 'react';
import { useGame, input, local, playEmote } from '../state/store';
import { isTouchDevice } from '../lib/quality';
import { sfx } from '../audio/audio';
import { exitVehicle } from '../game/player/LocalPlayer';
import { Footprints, ChevronsUp, Hand, PartyPopper, Video, OctagonX, Megaphone, DoorOpen, Pointer, ChevronLeft, ChevronRight } from 'lucide-react';

function Joystick() {
  const base = useRef<HTMLDivElement>(null!);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const id = useRef<number | null>(null);
  const center = useRef({ x: 0, y: 0 });
  const R = 55;
  const move = (cx: number, cy: number) => {
    let dx = cx - center.current.x, dy = cy - center.current.y;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = (dx / d) * R; dy = (dy / d) * R; }
    setKnob({ x: dx, y: dy });
    input.moveX = dx / R;
    input.moveY = -dy / R;
    // empurrar até a borda = correr
    input.run = d > R * 0.92 || runLatch.on;
  };
  const end = () => {
    id.current = null;
    setKnob({ x: 0, y: 0 });
    input.moveX = 0;
    input.moveY = 0;
    input.run = runLatch.on;
  };
  return (
    <div
      className="joystick-zone"
      onPointerDown={(e) => {
        if (id.current !== null) return;
        id.current = e.pointerId;
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        const r = base.current.getBoundingClientRect();
        center.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        move(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => e.pointerId === id.current && move(e.clientX, e.clientY)}
      onPointerUp={(e) => e.pointerId === id.current && end()}
      onPointerCancel={(e) => e.pointerId === id.current && end()}
    >
      <div className="joystick" ref={base}>
        <div className="knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
    </div>
  );
}

const runLatch = { on: false };

/* ------------------------------ Direção no celular ------------------------------ */
const pedals = { gas: false, rev: false, left: false, right: false };
const applyPedals = () => {
  input.moveY = (pedals.gas ? 1 : 0) - (pedals.rev ? 1 : 0);
  input.moveX = (pedals.right ? 1 : 0) - (pedals.left ? 1 : 0);
};
function pedal(key: keyof typeof pedals) {
  const set = (v: boolean) => { pedals[key] = v; applyPedals(); };
  return {
    onPointerDown: (e: React.PointerEvent) => { e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); set(true); },
    onPointerUp: () => set(false),
    onPointerCancel: () => set(false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

/** Setas de direção (segurar) */
function SteerButtons() {
  return (
    <div className="steer-zone">
      <button className="steer-btn" aria-label="Virar para a esquerda" {...pedal('left')}><ChevronLeft className="ico" /></button>
      <button className="steer-btn" aria-label="Virar para a direita" {...pedal('right')}><ChevronRight className="ico" /></button>
    </div>
  );
}

/** Volante: arraste para os lados, volta ao centro ao soltar */
function SteeringWheel() {
  const [angle, setAngle] = useState(0);
  const start = useRef<{ id: number; x: number } | null>(null);
  const set = (v: number) => { input.moveX = v; setAngle(v * 110); };
  return (
    <div
      className="steer-zone wheel"
      onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); start.current = { id: e.pointerId, x: e.clientX }; }}
      onPointerMove={(e) => { if (start.current?.id === e.pointerId) set(Math.max(-1, Math.min(1, (e.clientX - start.current.x) / 70))); }}
      onPointerUp={() => { start.current = null; set(0); }}
      onPointerCancel={() => { start.current = null; set(0); }}
    >
      <svg viewBox="-50 -50 100 100" className="wheel-svg" style={{ transform: `rotate(${angle}deg)` }} aria-label="Volante">
        <circle r="44" fill="none" stroke="#1b1035" strokeWidth="12" />
        <circle r="44" fill="none" stroke="#e9ecef" strokeWidth="7" />
        <circle r="11" fill="#ff7a1a" stroke="#fff" strokeWidth="3" />
        <path d="M-40 4 L-11 4 M11 4 L40 4 M0 11 L0 42" stroke="#e9ecef" strokeWidth="8" strokeLinecap="round" />
        <rect x="-5" y="-48" width="10" height="9" rx="2" fill="#ff006e" />
      </svg>
    </div>
  );
}

function Speedometer() {
  const [v, setV] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setV(Math.round(Math.abs(local.speed) * 3.6)), 150);
    return () => clearInterval(t);
  }, []);
  return <div className="speedo"><b>{v}</b><small>km/h</small></div>;
}

function CameraDrag() {
  const last = useRef<Map<number, { x: number; y: number }>>(new Map());
  return (
    <div
      className="camera-zone"
      onPointerDown={(e) => {
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        last.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerMove={(e) => {
        const l = last.current.get(e.pointerId);
        if (!l) return;
        input.camDX += (e.clientX - l.x) * 1.4;
        input.camDY += (e.clientY - l.y) * 1.4;
        last.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }}
      onPointerUp={(e) => last.current.delete(e.pointerId)}
      onPointerCancel={(e) => last.current.delete(e.pointerId)}
    />
  );
}

function hold(set: (v: boolean) => void) {
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      set(true);
    },
    onPointerUp: () => set(false),
    onPointerLeave: () => set(false),
    onPointerCancel: () => set(false),
  };
}

export function ActionButtons() {
  const prompt = useGame((s) => s.prompt);
  const vehicle = useGame((s) => s.vehicle);
  const mode = useGame((s) => s.settings.driveControls ?? 'buttons');
  const [run, setRun] = useState(false);
  const touchDrive = !!vehicle && isTouchDevice() && mode !== 'joystick';
  return (
    <div className={`action-buttons ${touchDrive ? 'driving' : ''}`}>
      {prompt && (
        <button className="btn-action btn-interact" onClick={() => { sfx('click'); prompt.action(); }}>
          <Pointer className="ico" />
          {prompt.label}
        </button>
      )}
      {vehicle ? (
        <>
          {touchDrive ? (
            <>
              <button className="btn-round small-act" onClick={() => sfx('horn')}><Megaphone className="ico" /><small>Buzina</small></button>
              <button className="btn-round small-act" onClick={exitVehicle}><DoorOpen className="ico" /><small>Sair</small></button>
              <Speedometer />
              <button className="pedal rev" {...pedal('rev')}><OctagonX className="ico" /><small>Freio / Ré</small></button>
              <button className="pedal gas" {...pedal('gas')}><ChevronsUp className="ico" /><small>Acelerar</small></button>
            </>
          ) : (
            <>
              <button className="btn-round btn-brake" {...hold((v) => (input.brake = v))}><OctagonX className="ico" /><small>Freio</small></button>
              <button className="btn-round" onClick={() => sfx('horn')}><Megaphone className="ico" /><small>Buzina</small></button>
              <button className="btn-round" onClick={exitVehicle}><DoorOpen className="ico" /><small>Sair</small></button>
            </>
          )}
        </>
      ) : (
        <>
          <button
            className={`btn-round ${run ? 'on' : ''}`}
            onClick={() => {
              runLatch.on = !runLatch.on;
              input.run = runLatch.on;
              setRun(runLatch.on);
            }}
          >
            <Footprints className="ico" /><small>Correr</small>
          </button>
          <button className="btn-round btn-jump" onPointerDown={(e) => { e.stopPropagation(); input.jump = true; }}><ChevronsUp className="ico" /><small>Pular</small></button>
          <button className="btn-round small-act" onClick={() => playEmote('wave')}><Hand className="ico" /><small>Acenar</small></button>
          <button className="btn-round small-act" onClick={() => playEmote('celebrate', 2400)}><PartyPopper className="ico" /><small>Festa</small></button>
        </>
      )}
      <button className="btn-round small-act" onClick={() => useGame.setState((s) => ({ firstPerson: !s.firstPerson }))}><Video className="ico" /><small>Câmera</small></button>
    </div>
  );
}

/** Teclado e mouse (computador) */
function useKeyboard() {
  useEffect(() => {
    const keys = new Set<string>();
    const update = () => {
      input.moveY = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      input.moveX = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      input.run = keys.has('ShiftLeft') || keys.has('ShiftRight') || runLatch.on;
      input.brake = keys.has('Space') && !!local.vehicleId;
    };
    const down = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return;
      const g = useGame.getState();
      if (e.code === 'Escape') {
        if (g.menu) g.set({ menu: null });
        return;
      }
      if (g.menu || g.dialogue || g.puzzle || g.minigame) return;
      keys.add(e.code);
      if (e.code === 'Space' && !local.vehicleId) input.jump = true;
      if (e.code === 'KeyE' || e.code === 'KeyF') g.prompt?.action();
      if (e.code === 'KeyC') useGame.setState((s) => ({ firstPerson: !s.firstPerson }));
      if (e.code === 'KeyG') playEmote('celebrate', 2400);
      if (e.code === 'KeyM') g.set({ menu: 'map' });
      if (e.code === 'KeyJ') g.set({ menu: 'missions' });
      if (e.code === 'KeyH') sfx('horn');
      update();
    };
    const up = (e: KeyboardEvent) => {
      keys.delete(e.code);
      update();
    };
    const blur = () => {
      keys.clear();
      update();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);
}

function MouseLook() {
  // no computador: arrastar com o mouse gira a câmera (a área inteira)
  return <CameraDrag />;
}

export function Controls() {
  useKeyboard();
  const touch = isTouchDevice();
  const vehicle = useGame((s) => s.vehicle);
  const mode = useGame((s) => s.settings.driveControls ?? 'buttons');
  // ao entrar/sair do carro, zera pedais e direção
  useEffect(() => {
    pedals.gas = pedals.rev = pedals.left = pedals.right = false;
    input.moveX = 0;
    input.moveY = 0;
  }, [vehicle, mode]);
  const drive = touch && !!vehicle && mode !== 'joystick';
  return (
    <>
      {touch ? (
        <>
          <CameraDrag />
          {drive ? (mode === 'wheel' ? <SteeringWheel /> : <SteerButtons />) : <Joystick />}
        </>
      ) : (
        <MouseLook />
      )}
      <ActionButtons />
    </>
  );
}
