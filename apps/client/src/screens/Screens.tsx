/** Telas: abertura, login (usuário + senha, sem e-mail), visitante com convite, seleção de personagem, carregamento. */
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { CHARACTERS, characterById, type CharacterId } from '@gbj/shared';
import { useGame } from '../state/store';
import { login, visitorLogin, resumeSession, api, loadSession } from '../lib/api';
import { connect } from '../game/net/network';
import { initAudio, playMusic, sfx } from '../audio/audio';
import { Lightbulb } from 'lucide-react';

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

const TIPS = [
  'Siga a coluna de luz amarela para achar o próximo objetivo.',
  'Toque no minimapa para abrir o mapa inteiro da cidade.',
  'Correr gasta energia: pare um pouco para ela voltar.',
  'Aperte o botão Festa (ou a tecla G) para comemorar com os amigos.',
  'Os trabalhos do dia dão dinheiro extra para a sua garagem.',
  'Bonés, óculos e mochilas da loja aparecem de verdade no seu boneco.',
  'No canto da tela você vê a distância até cada amigo.',
  'Enigma difícil? O Benjamin ganha uma dica grátis.',
  'O Gui corre mais rápido nas corridas a pé.',
  'Converse com os moradores: eles sabem segredos da Bússola!',
];

/** Ilustração da tela de carregamento: orla ao pôr do sol, morros, prédios, coqueiros e ondas. */
function LoadingArt() {
  return (
    <svg className="loading-art" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id="ls-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#1d0f45" /><stop offset=".45" stopColor="#7b2cbf" /><stop offset=".75" stopColor="#ff4d6d" /><stop offset="1" stopColor="#ffb347" />
        </linearGradient>
        <linearGradient id="ls-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#00a6a6" /><stop offset="1" stopColor="#005f73" /></linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#ls-sky)" />
      <circle className="ls-sun" cx="1080" cy="560" r="130" fill="#ffd23f" opacity=".9" />
      <path d="M0 610 C120 560 200 470 280 520 C330 550 360 430 420 420 C470 410 520 560 600 580 L600 700 L0 700Z" fill="#3a1d6e" />
      <path d="M1180 700 C1230 600 1280 420 1350 380 C1410 350 1450 480 1480 560 C1510 520 1560 560 1600 600 L1600 700Z" fill="#2b1655" />
      <g fill="#24124a">
        {[[560, 520, 60, 180], [630, 470, 70, 230], [710, 540, 50, 160], [770, 500, 80, 200], [860, 560, 60, 140], [930, 490, 70, 210], [1010, 545, 55, 155], [1070, 590, 70, 110]].map(([x, y, w, h], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} rx="4" />
        ))}
      </g>
      <g fill="#ffd23f" opacity=".55">
        {Array.from({ length: 46 }, (_, i) => <rect key={i} x={572 + (i % 23) * 22} y={540 + Math.floor(i / 23) * 50 + ((i * 37) % 3) * 14} width="8" height="10" />)}
      </g>
      <rect y="690" width="1600" height="40" fill="#f4c95d" />
      <path d="M0 728 L1600 728 L1600 900 L0 900Z" fill="url(#ls-sea)" />
      <g className="ls-waves" stroke="#ffffff" strokeWidth="6" fill="none" opacity=".6">
        <path d="M-100 760 Q0 740 100 760 T300 760 T500 760 T700 760 T900 760 T1100 760 T1300 760 T1500 760 T1700 760" />
        <path d="M-50 815 Q50 795 150 815 T350 815 T550 815 T750 815 T950 815 T1150 815 T1350 815 T1550 815 T1750 815" opacity=".6" />
      </g>
      {[[180, 700, 1], [330, 700, 0.8], [1300, 700, 0.9], [1460, 700, 1.1]].map(([x, y, s], i) => (
        <g key={i} transform={`translate(${x} ${y}) scale(${s})`} fill="#1b1035">
          <path d="M-6 0 Q-10 -90 4 -170 L12 -168 Q2 -90 8 0Z" />
          <g className="ls-palm" style={{ transformOrigin: '8px -170px', animationDelay: `${i * 0.4}s` }}>
            <path d="M8 -170 Q-50 -200 -100 -160 Q-50 -185 8 -165Z" /><path d="M8 -170 Q60 -210 110 -165 Q60 -190 8 -164Z" />
            <path d="M8 -172 Q-20 -230 -60 -235 Q-20 -210 6 -168Z" /><path d="M8 -172 Q40 -235 80 -230 Q40 -210 10 -168Z" />
          </g>
        </g>
      ))}
    </svg>
  );
}

export function LoadingView({ msg, progress, error, onBack }: { msg: string; progress: number; error?: boolean; onBack?: () => void }) {
  const [tip, setTip] = useState(() => Math.floor(Math.random() * TIPS.length));
  useEffect(() => {
    const t = setInterval(() => setTip((i) => (i + 1) % TIPS.length), 4000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="screen loading-screen">
      <LoadingArt />
      <div className="loading-shade" />
      <img src="/logo-wordmark.svg" alt="GBJ I" className="wordmark loading" />
      <div className="loading-box">
        <div className="loading-msg">{msg}</div>
        {!error && <div className="loading-bar"><span style={{ width: `${Math.round(progress * 100)}%` }} /></div>}
        {error && onBack && <button className="menu-item primary" onClick={onBack}><i>◀</i>Voltar</button>}
      </div>
      <div className="tip-card" key={tip}>
        <Lightbulb className="ico" />
        <span><b>Dica:</b> {TIPS[tip]}</span>
      </div>
    </div>
  );
}

export function LoadingScreen() {
  const [msg, setMsg] = useState('Conectando ao mundo...');
  const [progress, setProgress] = useState(0.15);
  const [error, setError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await connect();
        if (cancelled) return;
        setMsg('Buscando seu progresso...');
        setProgress(0.5);
        // espera o save chegar
        for (let i = 0; i < 100 && !useGame.getState().save; i++) await new Promise((r) => setTimeout(r, 50));
        if (cancelled) return;
        if (!useGame.getState().save) throw new Error('O servidor não enviou seus dados.');
        setMsg('Carregando a cidade...');
        setProgress(0.85);
        initAudio();
        playMusic('game');
        useGame.setState({ screen: 'game' });
      } catch (e) {
        if (cancelled) return;
        setError(true);
        setMsg(`Não foi possível entrar: ${(e as Error).message}`);
      }
    })();
    return () => { cancelled = true; };
  }, []);
  return <LoadingView msg={msg} progress={progress} error={error} onBack={() => useGame.setState({ screen: 'title' })} />;
}
