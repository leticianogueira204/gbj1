/** Telas: abertura, login (usuário + senha, sem e-mail), visitante com convite, seleção de personagem, carregamento. */
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { CHARACTERS, characterById, type CharacterId } from '@gbj/shared';
import { useGame } from '../state/store';
import { login, visitorLogin, resumeSession, api, loadSession } from '../lib/api';
import { connect } from '../game/net/network';
import { initAudio, playMusic, sfx } from '../audio/audio';

export function TitleScreen() {
  const [hasSession, setHasSession] = useState(!!loadSession());
  const [busy, setBusy] = useState(false);
  useEffect(() => { setHasSession(!!loadSession()); }, []);
  const cont = async () => {
    initAudio();
    playMusic('title');
    setBusy(true);
    const s = await resumeSession();
    setBusy(false);
    if (!s) {
      setHasSession(false);
      useGame.getState().notify('warn', 'Sua sessão expirou. Entre novamente.');
      useGame.setState({ screen: 'login' });
      return;
    }
    useGame.setState({ session: s, screen: s.user.role === 'admin' ? 'admin' : s.user.role === 'visitor' || s.user.character ? 'loading' : 'select' });
  };
  const music = () => { initAudio(); playMusic('title'); };
  return (
    <div className="screen title-screen" onPointerDown={music}>
      <div className="title-left">
        <img src="/logo-wordmark.svg" alt="GBJ I" className="wordmark" />
        <p className="tagline"><span>Férias no Rio de Verão</span><span>O Mistério da Bússola</span></p>
        <nav className="title-menu">
          {hasSession && <button className="menu-item primary" disabled={busy} onClick={cont}><i>▶</i>{busy ? 'Entrando...' : 'Continuar'}</button>}
          <button className={`menu-item ${hasSession ? '' : 'primary'}`} onClick={() => { music(); sfx('click'); useGame.setState({ screen: 'login' }); }}>
            <i>{hasSession ? '⇄' : '▶'}</i>{hasSession ? 'Trocar de conta' : 'Novo jogo / Entrar'}
          </button>
          <button className="menu-item" onClick={() => { initAudio(); useGame.getState().set({ menu: 'settings' }); }}><i>⚙</i>Configurações</button>
        </nav>
      </div>
      <p className="credits">Jogo original · Personagens, cidade e história fictícios</p>
    </div>
  );
}

/* ------------------- fundo 3D das telas de menu ------------------- */
const TitleScene = lazy(() => import('../game/TitleScene'));

class SceneGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e: unknown) { console.warn('Fundo 3D indisponível, usando o fundo simples.', e); }
  render() { return this.state.failed ? null : this.props.children; }
}

/** A cidade de verdade passando ao fundo da abertura, do login e da escolha de personagem. */
export function MenuBackdrop({ paused = false }: { paused?: boolean }) {
  const [ready, setReady] = useState(false);
  return (
    <div className="menu-backdrop" aria-hidden>
      <div className="sunset" />
      <div className="skyline" />
      <div className="waves" />
      <div className={`backdrop-3d ${ready ? 'on' : ''}`}>
        <SceneGuard>
          <Suspense fallback={null}>
            <TitleScene paused={paused} onReady={() => setReady(true)} />
          </Suspense>
        </SceneGuard>
      </div>
      <div className="vignette" />
    </div>
  );
}

export function LoginScreen() {
  const [mode, setMode] = useState<'player' | 'visitor'>('player');
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [code, setCode] = useState('');
  const [nick, setNick] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const s = mode === 'player' ? await login(u, p) : await visitorLogin(code, nick);
      sfx('coin');
      useGame.setState({ session: s, screen: s.user.role === 'admin' ? 'admin' : s.user.role === 'visitor' || s.user.character ? 'loading' : 'select' });
    } catch (e) {
      setErr((e as Error).message === 'Failed to fetch' ? 'Não consegui falar com o servidor do jogo. Verifique a internet.' : (e as Error).message);
      sfx('error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="screen login-screen">
      <form className="panel login" onSubmit={submit}>
        <img src="/logo-wordmark.svg" alt="GBJ I" className="wordmark small" />
        <div className="tabs">
          <button type="button" className={mode === 'player' ? 'on' : ''} onClick={() => setMode('player')}>Jogador</button>
          <button type="button" className={mode === 'visitor' ? 'on' : ''} onClick={() => setMode('visitor')}>Tenho um convite</button>
        </div>
        {mode === 'player' ? (
          <>
            <label>Usuário<input value={u} onChange={(e) => setU(e.target.value)} autoCapitalize="none" autoComplete="username" required /></label>
            <label>Senha<input type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" required /></label>
            <p className="muted small">As contas são criadas pelo responsável do jogo. Não precisa de e-mail.</p>
          </>
        ) : (
          <>
            <label>Código do convite<input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} required maxLength={12} /></label>
            <label>Apelido<input value={nick} onChange={(e) => setNick(e.target.value)} maxLength={16} required /></label>
            <p className="muted small">Visitantes podem passear e usar mensagens rápidas, sem acesso a dados dos jogadores.</p>
          </>
        )}
        {err && <p className="error">{err}</p>}
        <div className="row">
          <button type="button" className="btn ghost" onClick={() => useGame.setState({ screen: 'title' })}>Voltar</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Entrando...' : 'Entrar'}</button>
        </div>
      </form>
    </div>
  );
}

const CharacterShowcase = lazy(() => import('./CharacterShowcase'));

export function SelectScreen() {
  const session = useGame((s) => s.session)!;
  const [sel, setSel] = useState<CharacterId>(session.user.character ?? 'g');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const c = characterById(sel);
  const choose = async () => {
    setBusy(true);
    try {
      await api('/me/character', { body: { character: sel } });
      sfx('coin');
      useGame.setState({ session: { ...session, user: { ...session.user, character: sel } }, screen: 'loading' });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="screen select-screen">
      <div className="showcase">
        <SceneGuard>
          <Suspense fallback={null}>
            <CharacterShowcase id={sel} />
          </Suspense>
        </SceneGuard>
        <div className="showcase-name"><b>{c.defaultName}</b><span>{c.nickname}</span></div>
      </div>
      <div className="select-panel">
        <h2>Escolha seu personagem</h2>
        <div className="char-tabs">
          {CHARACTERS.map((ch) => (
            <button key={ch.id} className={`char-tab ${sel === ch.id ? 'on' : ''}`} onClick={() => { sfx('click'); setSel(ch.id); }}>
              <span className="char-badge" style={{ background: shirtColor(ch.baseAppearance.shirt) }}>{ch.defaultName[0]}</span>
              <span><b>{ch.defaultName}</b><small>{ch.nickname}</small></span>
            </button>
          ))}
        </div>
        <div className="char-info">
          <p>{c.personality}</p>
          <p className="ability">✨ <b>{c.ability.name}</b>: {c.ability.description}</p>
        </div>
        {err && <p className="error">{err}</p>}
        <button className="menu-item primary play" disabled={busy} onClick={choose}><i>▶</i>{busy ? 'Entrando...' : `Jogar com ${c.defaultName}`}</button>
      </div>
    </div>
  );
}

function shirtColor(id: string) {
  return id === 'shirt-red-classic' ? '#c8102e' : id === 'shirt-redblack-stripes' ? 'repeating-linear-gradient(90deg,#1a1a1a 0 12px,#c8102e 12px 24px)' : '#151515';
}

export function LoadingScreen() {
  const [msg, setMsg] = useState('Conectando ao mundo...');
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await connect();
        // espera o save chegar
        for (let i = 0; i < 100 && !useGame.getState().save; i++) await new Promise((r) => setTimeout(r, 50));
        if (cancelled) return;
        if (!useGame.getState().save) throw new Error('O servidor não enviou seus dados.');
        setMsg('Carregando a cidade...');
        initAudio();
        playMusic('game');
        useGame.setState({ screen: 'game' });
      } catch (e) {
        if (cancelled) return;
        setMsg(`Não foi possível entrar: ${(e as Error).message}`);
      }
    })();
    return () => { cancelled = true; };
  }, []);
  return (
    <div className="screen loading-screen">
      <div className="sunset" />
      <img src="/logo-wordmark.svg" alt="GBJ I" className="wordmark loading" />
      <p>{msg}</p>
      {msg.startsWith('Não') && <button className="btn" onClick={() => useGame.setState({ screen: 'title' })}>Voltar</button>}
      <p className="tip">Dica: siga a coluna de luz amarela para encontrar o próximo objetivo!</p>
    </div>
  );
}
