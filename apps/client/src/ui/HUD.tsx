import { useEffect, useRef, useState } from 'react';
import { xpForLevel, missionById, characterById, CURRENCY } from '@gbj/shared';
import { useGame, local } from '../state/store';
import { drawMap } from './mapDraw';
import { route } from './gps';
import { navTarget, currentStep } from '../game/Director';
import { stamina } from '../game/player/LocalPlayer';
import { remotePlayers } from '../game/net/network';
import { sfx } from '../audio/audio';
import { MENU_BUTTONS } from './menuButtons';
import {
  BookOpen, Menu as MenuIcon, X, Coins, Heart, Zap,
  Sun, Moon, CloudSun, CloudRain, CloudLightning, Star, Diamond, Puzzle, Timer, WifiOff, Navigation,
} from 'lucide-react';

function Minimap() {
  const ref = useRef<HTMLCanvasElement>(null!);
  const north = useRef<HTMLSpanElement>(null);
  const save = useGame((s) => s.save);
  useEffect(() => {
    let raf = 0;
    let lastRoute = 0;
    let path: { x: number; z: number }[] | null = null;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const c = ref.current;
      if (!c) return;
      const g = c.getContext('2d')!;
      const target = navTarget.current;
      if (t - lastRoute > 1000) {
        lastRoute = t;
        path = target && Math.hypot(target.x - local.x, target.z - local.z) > 40 ? route(local.x, local.z, target.x, target.z) : target ? [{ x: local.x, z: local.z }, target] : null;
      }
      // gira junto com a câmera: o que está à frente fica sempre para cima
      const rot = local.cameraYaw + Math.PI;
      const st = useGame.getState();
      drawMap(g, { cx: local.x, cz: local.z, scale: st.vehicle || local.vehicleId ? 0.6 : 0.9, w: c.width, h: c.height, rotate: rot }, st.save, path, target, { icons: true, labels: false, waypoint: st.waypoint });
      if (north.current) {
        const r = c.clientWidth / 2 + 3;
        north.current.style.transform = `translate(${Math.sin(rot) * r}px, ${-Math.cos(rot) * r}px)`;
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [save?.userId]);
  return (
    <div className="minimap-wrap" onClick={() => useGame.getState().set({ menu: 'map' })}>
      <canvas ref={ref} width={170} height={170} className="minimap" />
      <span className="mm-north" ref={north}>N</span>
    </div>
  );
}

function Clock() {
  const t = useGame((s) => s.timeOfDay);
  const w = useGame((s) => s.forcedWeather ?? s.weather);
  const h = Math.floor(t), m = Math.floor((t - h) * 60);
  const Icon = w === 'rain' ? CloudRain : w === 'storm' ? CloudLightning : w === 'clouds' ? CloudSun : h >= 6 && h < 18 ? Sun : Moon;
  return <div className="clock"><Icon className="ico" /> {String(h).padStart(2, '0')}:{String(m).padStart(2, '0')}</div>;
}

function Bars() {
  const [, force] = useState(0);
  useEffect(() => {
    const t = setInterval(() => force((x) => x + 1), 250);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="bars">
      <div className="bar health" title="Vida"><Heart className="ico" /><i><span style={{ width: `${stamina.health}%` }} /></i></div>
      <div className="bar energy" title="Energia"><Zap className="ico" /><i><span style={{ width: `${stamina.value}%` }} /></i></div>
    </div>
  );
}

function Objective() {
  const tracked = useGame((s) => s.trackedMission);
  const save = useGame((s) => s.save);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  if (!save) return null;
  const m = tracked ? missionById(tracked) : null;
  const prog = tracked ? save.missions[tracked] : null;
  if (!m || !prog || prog.status !== 'active') {
    return (
      <button className="objective empty" onClick={() => useGame.getState().set({ menu: 'missions' })}>
        <BookOpen className="ico" /> Abra o diário e escolha uma missão
      </button>
    );
  }
  const step = m.steps[prog.step];
  let extra = '';
  if (step?.kind === 'collect') extra = ` (${prog.collected.length}/${step.items.length})`;
  if (step?.kind === 'race') {
    extra = ` (${prog.collected.length}/${step.checkpoints.length})`;
    if (prog.collected.length > 0) extra += ` · ${Math.max(0, Math.ceil(step.timeLimit - (now - prog.stepStartedAt) / 1000))}s`;
  }
  if (step?.kind === 'deliver' && prog.collected.length === 1) extra = ` · ${Math.max(0, Math.ceil(step.timeLimit - (now - prog.stepStartedAt) / 1000))}s`;
  if (step?.kind === 'shelter') extra = ` · ${Math.max(0, Math.ceil(step.timeLimit - (now - prog.stepStartedAt) / 1000))}s`;
  const dist = navTarget.current ? Math.round(Math.hypot(navTarget.current.x - local.x, navTarget.current.z - local.z)) : null;
  return (
    <div className="objective">
      <div className="obj-title">{m.main ? <Star className="ico" /> : <Diamond className="ico" />} {m.name}</div>
      <div className="obj-step">{step?.text}{extra.includes('s') && /\d+s$/.test(extra) ? <><Timer className="ico timer" /></> : null}{extra}{dist !== null && dist > 5 ? <b className="dist"> · {dist} m</b> : ''}</div>
      {step?.kind === 'puzzle' && (
        <button className="btn small" onClick={() => {
          const cur = currentStep();
          if (cur?.step.kind === 'puzzle') useGame.getState().set({ puzzle: { missionId: cur.id, stepId: cur.step.id, question: cur.step.question, hints: cur.step.hints } });
        }}><Puzzle className="ico" /> Resolver enigma</button>
      )}
    </div>
  );
}

function Friends() {
  useGame((s) => s.playersVersion);
  const list = [...remotePlayers.values()].filter((p) => p.role !== 'visitor');
  // em telas baixas (celular deitado) a lista some enquanto o botão de ação está na tela, para não cobri-lo
  const prompt = useGame((s) => s.prompt);
  if (!list.length || (prompt && window.innerHeight < 500)) return null;
  return (
    <div className="friends-strip">
      {list.map((p) => {
        const s = p.buf[p.buf.length - 1];
        const d = s ? Math.round(Math.hypot(s.x - local.x, s.z - local.z)) : 0;
        const ang = s ? Math.atan2(s.x - local.x, s.z - local.z) - local.cameraYaw : 0;
        return (
          <div key={p.sessionId} className={`friend ${p.online ? '' : 'off'}`}>
            <span className="dot" />
            {p.name} · {d} m
            <Navigation className="ico arrow" style={{ transform: `rotate(${-ang}rad)` }} />
          </div>
        );
      })}
    </div>
  );
}



export function HUD() {
  const save = useGame((s) => s.save);
  const unread = useGame((s) => s.unreadChat);
  const connected = useGame((s) => s.connected);
  const [open, setOpen] = useState(false);
  if (!save) return null;
  const need = xpForLevel(save.level);
  const ch = characterById(save.character);
  return (
    <div className="hud">
      <div className="hud-left">
        <div className="profile-chip" onClick={() => useGame.getState().set({ menu: 'profile' })}>
          <div className="avatar" style={{ background: save.appearance.skin }}>
            {ch.defaultName[0]}
            <span className="lvl-badge" title="Nível">{save.level}</span>
          </div>
          <div className="who">
            <div className="name">{save.displayName} {!connected && <WifiOff className="ico offline" aria-label="Desconectado" />}</div>
            <div className="level"><div className="xp"><span style={{ width: `${Math.min(100, (save.xp / need) * 100)}%` }} /></div><small>{save.xp}/{need} XP</small></div>
          </div>
        </div>
        <div className="money"><Coins className="ico" /><span className="cur">{CURRENCY}</span> {save.balance.toLocaleString('pt-BR')}</div>
        <Bars />
        <Objective />
      </div>
      <div className="hud-right">
        <Minimap />
        <Clock />
        <Friends />
      </div>
      <div className={`menu-bar ${open ? 'open' : ''}`}>
        <button className="menu-toggle" aria-label="Menu" onClick={() => { sfx('click'); setOpen(!open); }}>{open ? <X className="ico" /> : <MenuIcon className="ico" />}{unread > 0 && !open && <span className="badge">{unread}</span>}</button>
        {open && MENU_BUTTONS.map((b) => (
          <button key={b.id} className="menu-btn" onClick={() => { sfx('click'); useGame.getState().set({ menu: b.id, ...(b.id === 'friends' ? { unreadChat: 0 } : {}) }); setOpen(false); }}>
            <b.icon className="ico" />
            <small>{b.label}</small>
            {b.id === 'friends' && unread > 0 && <span className="badge">{unread}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
