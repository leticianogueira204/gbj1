/** Telas: abertura, login (usuário + senha, sem e-mail), visitante com convite, seleção de personagem, carregamento. */
import { useEffect, useState } from 'react';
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
  return (
    <div className="screen title-screen" onPointerDown={() => { initAudio(); playMusic('title'); }}>
      <div className="sunset" />
      <div className="skyline" />
      <div className="waves" />
      <div className="logo-wrap">
        <img src="/logo.svg" alt="GBJ I" className="logo" />
        <h1>GBJ I</h1>
        <p className="tagline">Férias no Rio de Verão · O Mistério da Bússola</p>
      </div>
      <div className="title-buttons">
        {hasSession && <button className="btn big primary" disabled={busy} onClick={cont}>▶ Continuar</button>}
        <button className="btn big" onClick={() => { initAudio(); playMusic('title'); sfx('click'); useGame.setState({ screen: 'login' }); }}>
          {hasSession ? 'Trocar de conta' : '▶ Novo jogo / Entrar'}
        </button>
        <button className="btn" onClick={() => { initAudio(); useGame.getState().set({ menu: 'settings' }); }}>⚙️ Configurações</button>
      </div>
      <p className="credits">Jogo original · Personagens, cidade e história fictícios</p>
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
      <div className="sunset" />
      <form className="panel login" onSubmit={submit}>
        <img src="/logo.svg" alt="" className="logo small" />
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

export function SelectScreen() {
  const session = useGame((s) => s.session)!;
  const [sel, setSel] = useState<CharacterId>(session.user.character ?? 'g');
  const [err, setErr] = useState('');
  const choose = async () => {
    try {
      await api('/me/character', { body: { character: sel } });
      useGame.setState({ session: { ...session, user: { ...session.user, character: sel } }, screen: 'loading' });
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div className="screen select-screen">
      <div className="sunset" />
      <h2>Escolha seu personagem</h2>
      <div className="char-cards">
        {CHARACTERS.map((c) => (
          <button key={c.id} className={`char-card ${sel === c.id ? 'on' : ''}`} onClick={() => { sfx('click'); setSel(c.id); }}>
            <div className="char-portrait" style={{ background: `linear-gradient(180deg, ${c.baseAppearance.hairColor} 0 22%, ${c.baseAppearance.skin} 22% 55%, ${shirtColor(c.baseAppearance.shirt)} 55%)` }}>
              <span>{c.id.toUpperCase()}</span>
            </div>
            <b>{c.nickname}</b>
            <small>{c.personality}</small>
            <small>✨ <b>{c.ability.name}</b>: {c.ability.description}</small>
          </button>
        ))}
      </div>
      {err && <p className="error">{err}</p>}
      <button className="btn big primary" onClick={choose}>Jogar com {characterById(sel).nickname}</button>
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
      <img src="/logo.svg" alt="" className="logo spin" />
      <p>{msg}</p>
      {msg.startsWith('Não') && <button className="btn" onClick={() => useGame.setState({ screen: 'title' })}>Voltar</button>}
      <p className="tip">Dica: siga a coluna de luz amarela para encontrar o próximo objetivo!</p>
    </div>
  );
}
