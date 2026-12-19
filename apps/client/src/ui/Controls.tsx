/**
 * Controles: joystick virtual, arraste de câmera, botões de ação (mobile) e teclado/mouse (computador).
 */
import { useEffect, useRef, useState } from 'react';
import { useGame, input, local, playEmote } from '../state/store';
import { isTouchDevice } from '../lib/quality';
import { sfx } from '../audio/audio';
import { exitVehicle } from '../game/player/LocalPlayer';
import { Footprints, ChevronsUp, Hand, PartyPopper, Video, OctagonX, Megaphone, DoorOpen, Pointer } from 'lucide-react';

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
  const [run, setRun] = useState(false);
  return (
    <div className="action-buttons">
      {prompt && (
        <button className="btn-action btn-interact" onClick={() => { sfx('click'); prompt.action(); }}>
          <Pointer className="ico" />
          {prompt.label}
        </button>
      )}
      {vehicle ? (
        <>
          <button className="btn-round btn-brake" {...hold((v) => (input.brake = v))}><OctagonX className="ico" /><small>Freio</small></button>
          <button className="btn-round" onClick={() => sfx('horn')}><Megaphone className="ico" /><small>Buzina</small></button>
          <button className="btn-round" onClick={exitVehicle}><DoorOpen className="ico" /><small>Sair</small></button>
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
  return (
    <>
      {touch ? (
        <>
          <CameraDrag />
          <Joystick />
        </>
      ) : (
        <MouseLook />
      )}
      <ActionButtons />
    </>
  );
}
