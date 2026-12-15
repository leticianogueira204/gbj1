import { useEffect, useRef, useState } from 'react';
import { npcById, characterById } from '@gbj/shared';
import { useGame } from '../state/store';
import { missionStep } from '../game/net/network';
import { sfx } from '../audio/audio';
import { currentStep } from '../game/Director';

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
  if (!p) return null;
  return (
    <div className="modal">
      <div className="panel puzzle">
        <h2>🧩 Enigma</h2>
        <p className="question">{p.question}</p>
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

/** Pixel Corredor: corredor infinito — toque para pular os obstáculos. */
function ArcadeRunner({ target, onEnd }: { target: number; onEnd: (score: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null!);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const jump = useRef(false);
  useEffect(() => {
    const c = ref.current, g = c.getContext('2d')!;
    let y = 0, vy = 0, sc = 0, speed = 220, raf = 0, last = performance.now(), alive = true;
    const obs: { x: number; w: number; h: number }[] = [];
    let spawn = 1;
    const loop = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (jump.current && y === 0) { vy = 420; sfx('jump'); }
      jump.current = false;
      vy -= 1100 * dt;
      y = Math.max(0, y + vy * dt);
      if (y === 0) vy = 0;
      spawn -= dt;
      if (spawn < 0) {
        obs.push({ x: c.width + 20, w: 18 + Math.random() * 18, h: 22 + Math.random() * 26 });
        spawn = 0.8 + Math.random() * 0.9 - Math.min(0.4, sc / 3000);
      }
      speed += dt * 6;
      sc += dt * 30;
      for (const o of obs) o.x -= speed * dt;
      while (obs.length && obs[0].x < -40) obs.shift();
      const px = 60, py = c.height - 30 - y;
      for (const o of obs) if (px + 18 > o.x && px < o.x + o.w && py > c.height - 30 - o.h) alive = false;
      // desenho
      g.fillStyle = '#10002b'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#3c096c'; for (let i = 0; i < 20; i++) g.fillRect((i * 53 - (t / 20) % 53), 40 + (i % 3) * 20, 2, 2);
      g.fillStyle = '#7b2cbf'; g.fillRect(0, c.height - 30, c.width, 30);
      g.fillStyle = '#00f5d4'; g.fillRect(px, py - 24, 18, 24);
      g.fillStyle = '#fee440'; g.fillRect(px + 10, py - 20, 4, 4);
      g.fillStyle = '#f15bb5'; for (const o of obs) g.fillRect(o.x, c.height - 30 - o.h, o.w, o.h);
      g.fillStyle = '#fff'; g.font = 'bold 18px monospace'; g.fillText(`${Math.floor(sc)} / ${target}`, 10, 24);
      setScore(Math.floor(sc));
      if (alive) raf = requestAnimationFrame(loop);
      else { setOver(true); sfx('error'); }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return (
    <div className="minigame" onPointerDown={() => (jump.current = true)} onKeyDown={() => (jump.current = true)} tabIndex={0}>
      <canvas ref={ref} width={480} height={220} />
      {over ? (
        <div className="row">
          <b>Fim de jogo! {score} pontos {score >= target ? '🏆' : ''}</b>
          <button className="btn primary" onClick={() => onEnd(score)}>Concluir</button>
        </div>
      ) : (
        <p>Toque na tela (ou espaço) para pular!</p>
      )}
    </div>
  );
}

/** Futevôlei / Embaixadinhas: toque quando a bola estiver na zona brilhante. */
function KeepyUppy({ target, onEnd, label }: { target: number; onEnd: (score: number) => void; label: string }) {
  const [hits, setHits] = useState(0);
  const [over, setOver] = useState(false);
  const ball = useRef<HTMLDivElement>(null!);
  const state = useRef({ y: 0, vy: 0, t: performance.now() });
  useEffect(() => {
    let raf = 0;
    state.current = { y: 10, vy: 0, t: performance.now() };
    const loop = (t: number) => {
      const s = state.current;
      const dt = Math.min(0.05, (t - s.t) / 1000);
      s.t = t;
      s.vy += (160 + hits * 4) * dt;
      s.y += s.vy * dt;
      if (ball.current) ball.current.style.top = `${s.y}%`;
      if (s.y > 95) { setOver(true); sfx('error'); return; }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [over]);
  const tap = () => {
    if (over) return;
    const s = state.current;
    if (s.y > 62 && s.y < 92) {
      s.vy = -95 - Math.random() * 15;
      setHits((h) => h + 1);
      sfx('coin');
    }
  };
  return (
    <div className="minigame keepy" onPointerDown={tap}>
      <div className="field">
        <div className="zone" />
        <div ref={ball} className="ball">⚽</div>
      </div>
      <b>{label}: {hits} / {target}</b>
      {over && <button className="btn primary" onClick={() => onEnd(hits)}>Concluir</button>}
      {!over && <p>Toque quando a bola estiver na faixa verde!</p>}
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
    <div className="modal">
      <div className="panel">
        <h2>{mg.game === 'arcade-runner' ? '🕹️ Pixel Corredor' : mg.game === 'footvolley' ? '🏐 Futevôlei' : '⚽ Embaixadinhas'}</h2>
        {mg.game === 'arcade-runner' ? <ArcadeRunner target={mg.target} onEnd={end} /> : <KeepyUppy target={mg.target} onEnd={end} label={mg.game === 'footvolley' ? 'Toques' : 'Embaixadinhas'} />}
        <button className="btn ghost" onClick={() => useGame.setState({ minigame: null })}>Sair</button>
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
