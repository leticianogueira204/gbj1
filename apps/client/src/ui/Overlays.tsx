import { useEffect, useMemo, useRef, useState } from 'react';
import { npcById, characterById, missionById } from '@gbj/shared';
import { useGame } from '../state/store';
import { missionStep } from '../game/net/network';
import { sfx } from '../audio/audio';
import { Coins, Sparkles, Star, Trophy, X } from 'lucide-react';
import { CURRENCY } from '@gbj/shared';
import { currentStep } from '../game/Director';

const CONFETTI = ['#ffd23f', '#ff7a1a', '#00c2c7', '#d6336c', '#7b2cbf', '#06d6a0', '#ffffff'];

/** Comemoração em tela cheia: missão concluída e nível novo, com raios, confete e fanfarra. */
export function Celebrations() {
  const list = useGame((s) => s.celebrations);
  const c = list[0];
  const pieces = useMemo(() => Array.from({ length: 36 }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 0.6, dur: 1.6 + Math.random() * 1.2, rot: Math.random() * 360,
    color: CONFETTI[i % CONFETTI.length], w: 6 + Math.random() * 6,
  })), [c?.id]);
  useEffect(() => {
    if (!c) return;
    sfx(c.kind === 'level' ? 'levelup' : 'mission');
    const t = setTimeout(() => next(), c.kind === 'level' ? 3200 : 3600);
    return () => clearTimeout(t);
  }, [c?.id]);
  const next = () => useGame.setState((s) => ({ celebrations: s.celebrations.slice(1) }));
  if (!c) return null;
  return (
    <div key={c.id} className={`celebration ${c.kind}`} onClick={next}>
      <div className="rays" />
      <div className="confetti">
        {pieces.map((p, i) => (
          <i key={i} style={{ left: `${p.left}%`, background: p.color, width: p.w, height: p.w * 1.6, animationDelay: `${p.delay}s`, animationDuration: `${p.dur}s`, transform: `rotate(${p.rot}deg)` }} />
        ))}
      </div>
      <div className="cel-card">
        <div className="cel-icon">{c.kind === 'level' ? <Star className="ico" /> : <Trophy className="ico" />}</div>
        <div className="cel-sub">{c.subtitle}</div>
        <div className="cel-title">{c.title}</div>
        {(c.money || c.xp || c.extra) && (
          <div className="cel-rewards">
            {!!c.money && <span className="rw money-rw"><Coins className="ico" /> +{CURRENCY} {c.money.toLocaleString('pt-BR')}</span>}
            {!!c.xp && <span className="rw xp-rw"><Sparkles className="ico" /> +{c.xp} XP</span>}
            {c.extra && <span className="rw extra-rw">{c.extra}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

export function Notifications() {
  const notices = useGame((s) => s.notices);
  return (
    <div className="notices">
      {notices.map((n) => (
        <div key={n.id} className={`notice ${n.kind}`} onClick={() => useGame.getState().dismiss(n.id)}>
          {n.text}
        </div>
      ))}
    </div>
  );
}

function speakerName(id: string) {
  if (id === 'player') {
    const s = useGame.getState().save;
    return s ? s.displayName : 'Você';
  }
  return npcById(id)?.name ?? id;
}

export function Dialogue() {
  const d = useGame((s) => s.dialogue);
  if (!d) return null;
  const line = d.lines[d.index];
  const next = () => {
    sfx('click');
    if (d.index + 1 < d.lines.length) useGame.setState({ dialogue: { ...d, index: d.index + 1 } });
    else {
      useGame.setState({ dialogue: null });
      d.onDone?.();
    }
  };
  const npc = npcById(line.speaker);
  return (
    <div className="dialogue" onClick={next}>
      <div className="speaker" style={{ background: npc?.color ?? '#ff006e' }}>{speakerName(line.speaker)}</div>
      <div className="text">{line.text}</div>
      <div className="hint">Toque para continuar ▶</div>
    </div>
  );
}

export function Cutscene() {
  const c = useGame((s) => s.cutscene);
  const [i, setI] = useState(0);
  useEffect(() => { setI(0); }, [c]);
  if (!c) return null;
  const line = c.lines[i];
  const next = () => (i + 1 < c.lines.length ? setI(i + 1) : useGame.setState({ cutscene: null }));
  return (
    <div className="cutscene" onClick={next}>
      <div className="bar top" />
      <div className="cs-title">🎬 {c.title}</div>
      <div className="cs-line">
        <b>{speakerName(line.speaker)}:</b> {line.text}
      </div>
      <div className="bar bottom" />
    </div>
  );
}

export function Puzzle() {
  const p = useGame((s) => s.puzzle);
  const save = useGame((s) => s.save);
  const [answer, setAnswer] = useState('');
  const [hints, setHints] = useState(0);
  useEffect(() => {
    setAnswer('');
    // habilidade "Mente Afiada": começa com uma dica
    setHints(save && characterById(save.character).ability.id === 'mente' ? 1 : 0);
  }, [p?.stepId]);
  useEffect(() => {
    // fecha quando a etapa é concluída no servidor
    if (p && save && currentStep()?.step.id !== p.stepId) {
      sfx('mission');
      useGame.setState({ puzzle: null });
    }
  }, [save, p]);
  // pistas: o que foi coletado nas etapas anteriores da mesma missão (para não precisar decorar)
  const clues = useMemo(() => {
    const m = p ? missionById(p.missionId) : undefined;
    if (!m) return [] as string[];
    const idx = m.steps.findIndex((s) => s.id === p!.stepId);
    return m.steps.slice(0, Math.max(0, idx)).flatMap((s) => (s.kind === 'collect' ? s.items.map((i) => i.label) : []));
  }, [p?.missionId, p?.stepId]);
  if (!p) return null;
  return (
    <div className="modal">
      <div className="panel puzzle">
        <h2>🧩 Enigma</h2>
        <p className="question">{p.question}</p>
        {clues.length > 0 && (
          <div className="clues"><small>Pistas que você encontrou:</small>{clues.map((c) => <span key={c} className="tag">{c}</span>)}</div>
        )}
        {p.hints.slice(0, hints).map((h, i) => (
          <p key={i} className="hint-line">💡 {h}</p>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!answer.trim()) return;
            missionStep(p.missionId, p.stepId, { answer });
            sfx('click');
          }}
        >
          <input autoFocus value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Sua resposta" maxLength={60} />
          <div className="row">
            <button type="submit" className="btn primary">Responder</button>
            {hints < p.hints.length && <button type="button" className="btn" onClick={() => setHints(hints + 1)}>Pedir dica</button>}
            <button type="button" className="btn ghost" onClick={() => useGame.setState({ puzzle: null })}>Fechar</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ------------------------------ Minigames ------------------------------ */

const SHIRTS: Record<string, [string, string]> = { g: ['#16161d', '#f2c14e'], b: ['#d62828', '#111'], j: ['#e63946', '#fff'] };
function readBest(key: string) { try { return Number(localStorage.getItem(`gbj-best-${key}`)) || 0; } catch { return 0; } }
function writeBest(key: string, v: number) { try { localStorage.setItem(`gbj-best-${key}`, String(v)); } catch { /* sem storage */ } }

/** Pixel Corredor: corredor no calçadão. Toque para pular (toque de novo no ar = pulo duplo), pegue moedas e desvie dos obstáculos. */
function ArcadeRunner({ target, onEnd }: { target: number; onEnd: (score: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null!);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const [run, setRun] = useState(0);
  const [best, setBest] = useState(() => readBest('arcade'));
  const jump = useRef(false);
  const character = useGame((s) => s.save?.character ?? 'g');
  useEffect(() => {
    const c = ref.current, g = c.getContext('2d')!;
    const W = c.width, H = c.height, GROUND = H - 34;
    const [shirt, trim] = SHIRTS[character] ?? SHIRTS.g;
    let y = 0, vy = 0, sc = 0, bonus = 0, speed = 230, raf = 0, last = performance.now(), alive = true, jumps = 0, dist = 0;
    const obs: { x: number; kind: 'cone' | 'ball' | 'cart'; w: number; h: number }[] = [];
    const coins: { x: number; y: number; got: boolean }[] = [];
    const pops: { x: number; y: number; t: number }[] = [];
    let spawn = 1.1, coinT = 0.6, started = false;
    const hills = (off: number, base: number, amp: number, color: string, k: number) => {
      g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) {
        const u = (x + off) * k;
        g.lineTo(x, base - amp * Math.max(0, Math.sin(u) * 0.6 + Math.sin(u * 2.3 + 1) * 0.4) - (Math.sin(u * 0.37) > 0.82 ? amp * 0.9 : 0));
      }
      g.lineTo(W, H); g.fill();
    };
    const loop = (t: number) => {
      let dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (!started) { if (jump.current) { started = true; jump.current = false; } dt = 0; }
      if (jump.current && jumps < 2) { vy = jumps ? 380 : 440; jumps++; sfx('jump'); }
      jump.current = false;
      vy -= 1250 * dt;
      y = Math.max(0, y + vy * dt);
      if (y === 0) { vy = 0; jumps = 0; }
      spawn -= dt; coinT -= dt;
      if (spawn < 0) {
        const r = Math.random();
        const kind = sc > 150 && r < 0.25 ? 'cart' : r < 0.6 ? 'cone' : 'ball';
        obs.push(kind === 'cone' ? { x: W + 20, kind, w: 18, h: 26 } : kind === 'ball' ? { x: W + 20, kind, w: 22, h: 22 } : { x: W + 20, kind, w: 40, h: 30 });
        spawn = 0.85 + Math.random() * 0.9 - Math.min(0.35, sc / 3000);
      }
      if (coinT < 0) {
        const n = 3 + Math.floor(Math.random() * 3), cy = GROUND - 30 - Math.random() * 70;
        for (let i = 0; i < n; i++) coins.push({ x: W + 30 + i * 24, y: cy, got: false });
        coinT = 1.6 + Math.random() * 1.6;
      }
      speed += dt * 7;
      dist += speed * dt;
      sc += dt * 30;
      for (const o of obs) o.x -= speed * dt;
      for (const k of coins) k.x -= speed * dt;
      while (obs.length && obs[0].x < -60) obs.shift();
      while (coins.length && coins[0].x < -20) coins.shift();
      const px = 70, py = GROUND - y;
      for (const o of obs) if (px + 14 > o.x + 3 && px - 4 < o.x + o.w - 3 && py > GROUND - o.h + 3) alive = false;
      for (const k of coins) if (!k.got && Math.abs(k.x - (px + 5)) < 16 && Math.abs(k.y - (py - 16)) < 20) { k.got = true; bonus += 10; pops.push({ x: k.x, y: k.y, t: 0 }); sfx('coin'); }
      const total = Math.floor(sc) + bonus;
      // céu de fim de tarde
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#3a0ca3'); sky.addColorStop(0.55, '#f72585'); sky.addColorStop(0.85, '#ffb703');
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = '#ffd166'; g.beginPath(); g.arc(W * 0.78, GROUND - 60, 26, 0, Math.PI * 2); g.fill();
      hills(dist * 0.08, GROUND - 40, 70, '#5a189a', 0.012);
      hills(dist * 0.2 + 300, GROUND - 14, 46, '#3c096c', 0.02);
      // mar e areia
      g.fillStyle = '#1d6fa3'; g.fillRect(0, GROUND - 14, W, 8);
      g.fillStyle = '#f4dca0'; g.fillRect(0, GROUND - 6, W, 6);
      // calçadão de ondas
      g.fillStyle = '#f8f9fa'; g.fillRect(0, GROUND, W, H - GROUND);
      g.strokeStyle = '#212529'; g.lineWidth = 4; g.beginPath();
      const ph = dist % 40;
      for (let row = 0; row < 2; row++) {
        const yy = GROUND + 10 + row * 13;
        g.moveTo(-ph - 40, yy);
        for (let x = -ph - 40; x < W + 40; x += 40) { g.quadraticCurveTo(x + 10, yy - 7, x + 20, yy); g.quadraticCurveTo(x + 30, yy + 7, x + 40, yy); }
      }
      g.stroke();
      // moedas
      for (const k of coins) if (!k.got) {
        const sx = Math.abs(Math.sin(t / 160 + k.x / 30));
        g.fillStyle = '#ffd60a'; g.beginPath(); g.ellipse(k.x, k.y, 7 * sx + 1.5, 8, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff3b0'; g.fillRect(k.x - 1, k.y - 4, 2, 5);
      }
      // obstáculos
      for (const o of obs) {
        const top = GROUND - o.h;
        if (o.kind === 'cone') {
          g.fillStyle = '#ff7b00'; g.beginPath(); g.moveTo(o.x + o.w / 2, top); g.lineTo(o.x + o.w, GROUND); g.lineTo(o.x, GROUND); g.fill();
          g.fillStyle = '#fff'; g.fillRect(o.x + 5, top + 12, o.w - 10, 4);
        } else if (o.kind === 'ball') {
          const cx = o.x + 11, cy = GROUND - 11;
          g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 11, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#e63946'; g.beginPath(); g.arc(cx, cy, 11, t / 200, t / 200 + Math.PI / 2); g.lineTo(cx, cy); g.fill();
          g.fillStyle = '#06d6a0'; g.beginPath(); g.arc(cx, cy, 11, t / 200 + Math.PI, t / 200 + Math.PI * 1.5); g.lineTo(cx, cy); g.fill();
        } else {
          g.fillStyle = '#2a9d8f'; g.fillRect(o.x, top + 4, o.w, o.h - 12);
          g.fillStyle = '#e9c46a'; g.fillRect(o.x - 2, top, o.w + 4, 6);
          g.fillStyle = '#264653'; g.beginPath(); g.arc(o.x + 9, GROUND - 5, 5, 0, 7); g.arc(o.x + o.w - 9, GROUND - 5, 5, 0, 7); g.fill();
        }
      }
      // corredor (camisa do personagem)
      const legs = y > 0 ? 0 : Math.sin(t / 55) * 4;
      g.fillStyle = '#1b1035'; g.fillRect(px + legs * 0.5, py - 10, 4, 10); g.fillRect(px + 7 - legs * 0.5, py - 10, 4, 10);
      g.fillStyle = shirt; g.fillRect(px - 2, py - 24, 15, 15);
      g.fillStyle = trim; g.fillRect(px - 2, py - 18, 15, 3);
      g.fillStyle = '#c68b59'; g.fillRect(px, py - 34, 11, 10);
      g.fillStyle = '#1b1035'; g.fillRect(px - 1, py - 36, 13, 4); g.fillRect(px + 8, py - 31, 2, 2);
      // efeitos de moeda
      for (const p of pops) { p.t += dt; g.globalAlpha = Math.max(0, 1 - p.t * 2); g.fillStyle = '#fff'; g.font = 'bold 14px Rubik, sans-serif'; g.fillText('+10', p.x - 10, p.y - p.t * 40); }
      g.globalAlpha = 1;
      while (pops.length && pops[0].t > 0.5) pops.shift();
      // placar
      g.fillStyle = 'rgba(16,0,43,.55)'; g.fillRect(8, 8, 150, 30);
      g.fillStyle = total >= target ? '#06d6a0' : '#fff'; g.font = 'bold 18px Rubik, sans-serif'; g.fillText(`${total} / ${target}`, 16, 29);
      if (!started && Math.floor(t / 450) % 2 === 0) { g.textAlign = 'center'; g.font = 'bold 24px Rubik, sans-serif'; g.fillStyle = '#1b1035'; g.fillText('Toque para começar!', W / 2 + 2, H / 2 - 18); g.fillStyle = '#fff'; g.fillText('Toque para começar!', W / 2, H / 2 - 20); g.textAlign = 'start'; }
      setScore(total);
      if (alive) raf = requestAnimationFrame(loop);
      else {
        setOver(true); sfx(total >= target ? 'win' : 'error');
        if (total > readBest('arcade')) { writeBest('arcade', total); setBest(total); }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [target, run, character]);
  return (
    <div className="minigame" onPointerDown={(e) => { if (!(e.target as HTMLElement).closest('button')) jump.current = true; }} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'ArrowUp') { e.preventDefault(); jump.current = true; } }} tabIndex={0} autoFocus>
      <canvas ref={ref} width={560} height={230} />
      {over ? (
        <div className="row mg-end">
          <b>Fim de jogo! {score} pontos {score >= target ? '🏆' : ''}{best ? ` · recorde ${best}` : ''}</b>
          <button className="btn" onClick={() => { setOver(false); setScore(0); setRun((r) => r + 1); }}>Jogar de novo</button>
          <button className="btn primary" onClick={() => onEnd(score)}>Concluir</button>
        </div>
      ) : (
        <p className="small">Toque para pular, toque de novo no ar para o pulo duplo. Moedas valem +10!</p>
      )}
    </div>
  );
}

/** Futevôlei / Embaixadinhas: toque quando a bola estiver na faixa verde. */
function KeepyUppy({ target, onEnd, label }: { target: number; onEnd: (score: number) => void; label: string }) {
  const [hits, setHits] = useState(0);
  const [over, setOver] = useState(false);
  const [run, setRun] = useState(0);
  const [miss, setMiss] = useState(0);
  const key = label === 'Toques' ? 'footvolley' : 'keepy';
  const [best, setBest] = useState(() => readBest(key));
  const ball = useRef<HTMLDivElement>(null!);
  const hitsRef = useRef(0);
  const state = useRef({ y: 0, vy: 0, x: 50, vx: 0, rot: 0, t: performance.now(), started: false });
  const [started, setStarted] = useState(false);
  useEffect(() => {
    let raf = 0;
    hitsRef.current = 0;
    state.current = { y: 42, vy: 0, x: 50, vx: 0, rot: 0, t: performance.now(), started: false };
    setStarted(false);
    const loop = (t: number) => {
      const s = state.current;
      const dt = Math.min(0.05, (t - s.t) / 1000);
      s.t = t;
      if (!s.started) {
        s.y = 42 + Math.sin(t / 300) * 3;
        if (ball.current) ball.current.style.top = `${s.y}%`;
        raf = requestAnimationFrame(loop);
        return;
      }
      s.vy += (150 + Math.min(14, hitsRef.current) * 6) * dt;
      s.y += s.vy * dt;
      s.x = Math.min(88, Math.max(12, s.x + s.vx * dt));
      if (s.x <= 12 || s.x >= 88) s.vx *= -1;
      s.rot += s.vx * dt * 8;
      if (ball.current) { ball.current.style.top = `${s.y}%`; ball.current.style.left = `${s.x}%`; ball.current.style.transform = `translate(-50%, -50%) rotate(${s.rot}deg)`; }
      if (s.y > 95) {
        setOver(true); sfx('error');
        if (hitsRef.current > readBest(key)) { writeBest(key, hitsRef.current); setBest(hitsRef.current); }
        return;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [run, key]);
  const tap = (e: React.PointerEvent) => {
    if (over || (e.target as HTMLElement).closest('button')) return;
    const s = state.current;
    if (!s.started) { s.started = true; s.vy = -60; setStarted(true); sfx('click'); return; }
    if (s.y > 60 && s.y < 93) {
      // quanto mais perto do centro da faixa, mais alto e reto
      const perfect = Math.abs(s.y - 77) < 6;
      s.vy = -(perfect ? 112 : 96) - Math.random() * 10;
      s.vx = perfect ? s.vx * 0.5 : (Math.random() - 0.5) * 40;
      hitsRef.current += 1;
      setHits(hitsRef.current);
      sfx('kick'); if (perfect) sfx('pickup');
      if (hitsRef.current === target) sfx('win');
    } else {
      setMiss((m) => m + 1);
    }
  };
  return (
    <div className="minigame keepy" onPointerDown={tap}>
      <div className={`field ${miss % 2 ? 'shake' : ''}`} key={miss}>
        <div className="zone"><span /></div>
        <div ref={ball} className="ball">⚽</div>
        <div className="mg-score">{hits} / {target}</div>
        {!started && !over && <div className="mg-start">Toque para começar!</div>}
      </div>
      {over ? (
        <div className="row mg-end">
          <b>{label}: {hits} {hits >= target ? '🏆' : ''}{best ? ` · recorde ${best}` : ''}</b>
          <button className="btn" onClick={() => { setOver(false); setHits(0); setRun((r) => r + 1); }}>Jogar de novo</button>
          <button className="btn primary" onClick={() => onEnd(hits)}>Concluir</button>
        </div>
      ) : (
        <p className="small">Toque quando a bola estiver na faixa verde. No meio da faixa o toque sai perfeito!</p>
      )}
    </div>
  );
}

export function Minigame() {
  const mg = useGame((s) => s.minigame);
  if (!mg) return null;
  const end = (score: number) => {
    mg.onScore(score);
    useGame.setState({ minigame: null });
  };
  return (
    <div className="modal mg-modal">
      <div className="panel mg-panel">
        <h2>{mg.game === 'arcade-runner' ? '🕹️ Pixel Corredor' : mg.game === 'footvolley' ? '🏐 Futevôlei' : '⚽ Embaixadinhas'}</h2>
        {mg.game === 'arcade-runner' ? <ArcadeRunner target={mg.target} onEnd={end} /> : <KeepyUppy target={mg.target} onEnd={end} label={mg.game === 'footvolley' ? 'Toques' : 'Embaixadinhas'} />}
        <button className="mg-close" aria-label="Sair do jogo" onClick={() => useGame.setState({ minigame: null })}><X size={20} /></button>
      </div>
    </div>
  );
}

export function ChatTicker() {
  const chat = useGame((s) => s.chat);
  const menu = useGame((s) => s.menu);
  const [visible, setVisible] = useState<typeof chat>([]);
  useEffect(() => {
    if (!chat.length) return;
    setVisible(chat.slice(-3));
    const t = setTimeout(() => setVisible([]), 6000);
    return () => clearTimeout(t);
  }, [chat]);
  if (menu === 'friends' || !visible.length) return null;
  return (
    <div className="chat-ticker" onClick={() => useGame.getState().set({ menu: 'friends', unreadChat: 0 })}>
      {visible.map((m, i) => (
        <div key={i}><b>{m.name}:</b> {m.text}</div>
      ))}
    </div>
  );
}
