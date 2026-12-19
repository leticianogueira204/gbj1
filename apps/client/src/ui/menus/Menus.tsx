/** Menus do jogo: mapa, missões, inventário, loja, concessionária, garagem, visual, amigos, ranking, perfil, ajustes, casa e trabalhos. */
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MapMenu } from './MapMenu';
import { MENU_BUTTONS } from '../menuButtons';
import {
  ALL_MISSIONS, ITEMS, VEHICLES, POIS, PAINT_COLORS, WHEEL_STYLES, PAINT_PRICE, QUICK_MESSAGES, EMOJIS, ACHIEVEMENTS, JOBS, CURRENCY,
  isMissionAvailable, currentChapter, itemById, vehicleById, characterById, priceForRepair, dailiesFor, brasiliaDate, xpForLevel,
  type Slot, type Mission, type Attributes,
} from '@gbj/shared';
import { useGame, local, type Menu } from '../../state/store';
import { send, remotePlayers } from '../../game/net/network';
import { api } from '../../lib/api';
import { drawMap } from '../mapDraw';
import { sfx } from '../../audio/audio';
import { startJob, jobState, enterInterior } from '../../game/Director';
import { PROFILES, autoQuality, isAutoQuality, isTouchDevice, type QualityLevel } from '../../lib/quality';

const QUALITY_NAMES: Record<QualityLevel, string> = { low: 'Leve', medium: 'Média', high: 'Alta' };
import { disconnect } from '../../game/net/network';
import { storeSession } from '../../lib/api';

const ClosingCtx = createContext(false);

/**
 * Menu em tela cheia: abas para os menus principais no topo, conteúdo em cartões,
 * animação de entrada e de saída.
 */
function Panel({ title, children, wide }: { title: string; children: React.ReactNode; wide?: boolean }) {
  const closing = useContext(ClosingCtx);
  const current = useGame((s) => s.menu);
  const hasSave = useGame((s) => !!s.save);
  const close = () => { sfx('click'); useGame.getState().set({ menu: null }); };
  const clean = title.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u, '');
  const isMain = MENU_BUTTONS.some((b) => b.id === current);
  return (
    <div className={`modal full ${closing ? 'closing' : ''}`} onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className={`panel menu ${wide ? 'wide' : ''}`}>
        <div className="panel-head">
          <h2>{clean}</h2>
          <button className="close" aria-label="Fechar" onClick={close}><X className="ico" /></button>
        </div>
        {isMain && hasSave && (
          <nav className="menu-tabs">
            {MENU_BUTTONS.map((b) => (
              <button key={b.id} className={b.id === current ? 'on' : ''} onClick={() => { if (b.id !== current) { sfx('click'); useGame.getState().set({ menu: b.id, ...(b.id === 'friends' ? { unreadChat: 0 } : {}) }); } }}>
                <b.icon className="ico" /><span>{b.label}</span>
              </button>
            ))}
          </nav>
        )}
        <div className="panel-body" key={current ?? ''}>{children}</div>
      </div>
    </div>
  );
}

const money = (n: number) => `${CURRENCY} ${n.toLocaleString('pt-BR')}`;

/* ------------------------------ Mapa ------------------------------ */
function MapPanel() {
  return (
    <Panel title="🗺️ Mapa de Rio de Verão" wide>
      <MapMenu />
    </Panel>
  );
}

/* ------------------------------ Missões ------------------------------ */
function MissionsMenu() {
  const save = useGame((s) => s.save)!;
  const tracked = useGame((s) => s.trackedMission);
  const [tab, setTab] = useState<'available' | 'active' | 'done'>('available');
  const [sel, setSel] = useState<Mission | null>(null);
  const done = useMemo(() => new Set(Object.entries(save.missions).filter(([, m]) => m.status === 'done').map(([k]) => k)), [save]);
  const chapter = currentChapter(done);
  const lists = {
    available: ALL_MISSIONS.filter((m) => isMissionAvailable(m, done, save.level) && !save.missions[m.id]),
    active: ALL_MISSIONS.filter((m) => save.missions[m.id]?.status === 'active'),
    done: ALL_MISSIONS.filter((m) => done.has(m.id)),
  };
  const mainDone = [...done].filter((d) => d.startsWith('M')).length;
  const start = (m: Mission) => {
    if (!save.missions[m.id]) send({ t: 'mission:start', id: m.id });
    useGame.getState().set({ trackedMission: m.id, menu: null });
  };
  return (
    <Panel title={`📒 Diário de missões · Capítulo ${chapter}`} wide>
      <div className="progress-line">Campanha: {mainDone}/25 principais · {done.size}/40 no total</div>
      <div className="tabs">
        {(['available', 'active', 'done'] as const).map((t) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {{ available: 'Disponíveis', active: 'Em andamento', done: 'Concluídas' }[t]} ({lists[t].length})
          </button>
        ))}
      </div>
      <div className="split">
        <ul className="list">
          {lists[tab].map((m) => (
            <li key={m.id} className={`${sel?.id === m.id ? 'sel' : ''} ${tracked === m.id ? 'tracked' : ''}`} onClick={() => setSel(m)}>
              <b>{m.main ? '⭐' : '◆'} {m.id} · {m.name}</b>
              <small>Cap. {m.chapter} · {'★'.repeat(m.difficulty)}</small>
            </li>
          ))}
          {!lists[tab].length && <li className="empty">Nada por aqui ainda.</li>}
        </ul>
        {sel ? (
          <div className="detail">
            <h3>{sel.name}</h3>
            <p>{sel.description}</p>
            <p><b>Objetivo:</b> {sel.objective}</p>
            <p><b>Local:</b> {sel.location} · <b>Categoria:</b> {sel.category}</p>
            <p><b>Recompensa:</b> {money(sel.reward.money)} · {sel.reward.xp} XP {sel.reward.items?.length ? `· ${sel.reward.items.map((i) => itemById(i)?.name).join(', ')}` : ''} {sel.coopBonus ? '· +25% em grupo' : ''}</p>
            <ol className="steps">
              {sel.steps.map((s, i) => {
                const p = save.missions[sel.id];
                const state = p?.status === 'done' || (p && i < p.step) ? '✅' : p && i === p.step ? '▶️' : '⬜';
                return <li key={s.id}>{state} {s.text}</li>;
              })}
            </ol>
            <p className="muted">Concluir: {sel.completion}</p>
            {tab !== 'done' && <button className="btn primary" onClick={() => start(sel)}>{save.missions[sel.id] ? 'Acompanhar' : 'Começar missão'}</button>}
          </div>
        ) : (
          <div className="detail muted">Escolha uma missão para ver os detalhes.</div>
        )}
      </div>
    </Panel>
  );
}

/* ------------------------------ Loja de roupas / barbearia ------------------------------ */
function ShopMenu({ hairOnly }: { hairOnly?: boolean }) {
  const save = useGame((s) => s.save)!;
  const discount = characterById(save.character).ability.id === 'carisma' ? 0.05 : 0;
  const slots: Slot[] = hairOnly ? ['hair'] : ['shirt', 'pants', 'shoes', 'hat', 'glasses', 'backpack', 'accessory'];
  const [slot, setSlot] = useState<Slot>(slots[0]);
  const names: Record<Slot, string> = { shirt: 'Camisetas', pants: 'Calças e bermudas', shoes: 'Tênis', hat: 'Bonés', glasses: 'Óculos', backpack: 'Mochilas', accessory: 'Acessórios', hair: 'Cortes' };
  return (
    <Panel title={hairOnly ? '💈 Barbearia' : '🛍️ Loja Estilo Carioca'} wide>
      <div className="tabs">
        {slots.map((s) => <button key={s} className={slot === s ? 'on' : ''} onClick={() => setSlot(s)}>{names[s]}</button>)}
      </div>
      <div className="grid">
        {ITEMS.filter((i) => i.slot === slot).map((i) => {
          const owned = save.inventory.includes(i.id);
          const price = Math.round(i.price * (1 - discount));
          const locked = (i.minLevel ?? 1) > save.level;
          return (
            <div key={i.id} className={`card ${owned ? 'owned' : ''}`}>
              <div className="swatch" style={{ background: i.color2 ? `linear-gradient(90deg, ${i.color} 50%, ${i.color2} 50%)` : i.color }} />
              <b>{i.name}</b>
              <small>{price ? money(price) : 'Grátis'}{locked ? ` · Nível ${i.minLevel}` : ''}</small>
              {owned ? <span className="tag">Comprado ✓</span> : (
                <button className="btn small primary" disabled={locked || save.balance < price} onClick={() => send({ t: 'buy:item', id: i.id })}>{price ? 'Comprar' : 'Pegar'}</button>
              )}
            </div>
          );
        })}
      </div>
      <button className="btn" onClick={() => useGame.getState().set({ menu: 'customize' })}>Vestir / trocar visual →</button>
    </Panel>
  );
}

/* ------------------------------ Personalização ------------------------------ */
function CustomizeMenu() {
  const save = useGame((s) => s.save)!;
  const a = save.appearance;
  const owned = save.inventory.map(itemById).filter(Boolean);
  const base = characterById(save.character).baseAppearance;
  const equip = (patch: Record<string, string | null>) => { sfx('click'); send({ t: 'equip', appearance: patch }); };
  const slotKey: Record<string, keyof typeof a> = { shirt: 'shirt', pants: 'pants', shoes: 'shoes', hat: 'hat', glasses: 'glasses', backpack: 'backpack', accessory: 'accessory' };
  const optional = ['hat', 'glasses', 'backpack', 'accessory'];
  const hairs = [{ variant: base.hairStyle, color: base.hairColor, name: 'Original' }, ...owned.filter((i) => i!.slot === 'hair').map((i) => ({ variant: i!.variant!, color: i!.color, name: i!.name }))];
  return (
    <Panel title="👕 Personalização" wide>
      <p className="muted">As mudanças são salvas na sua conta. Compre mais peças na Loja Estilo Carioca ou no shopping.</p>
      <h4>Cabelo</h4>
      <div className="chips">
        {hairs.map((h, i) => (
          <button key={i} className={a.hairStyle === h.variant && a.hairColor === h.color ? 'on' : ''} onClick={() => equip({ hairStyle: h.variant, hairColor: h.color })}>
            <span className="dot" style={{ background: h.color }} /> {h.name}
          </button>
        ))}
      </div>
      {Object.entries(slotKey).map(([slot, key]) => (
        <div key={slot}>
          <h4>{{ shirt: 'Camiseta', pants: 'Calça/bermuda', shoes: 'Tênis', hat: 'Boné', glasses: 'Óculos', backpack: 'Mochila', accessory: 'Acessório' }[slot]}</h4>
          <div className="chips">
            {optional.includes(slot) && <button className={!a[key] ? 'on' : ''} onClick={() => equip({ [key]: null })}>Nenhum</button>}
            {owned.filter((i) => i!.slot === slot).map((i) => (
              <button key={i!.id} className={a[key] === i!.id ? 'on' : ''} onClick={() => equip({ [key]: i!.id })}>
                <span className="dot" style={{ background: i!.color }} /> {i!.name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </Panel>
  );
}

/* ------------------------------ Inventário ------------------------------ */
function InventoryMenu() {
  const save = useGame((s) => s.save)!;
  return (
    <Panel title="🎒 Inventário">
      <h4>Roupas e acessórios ({save.inventory.length})</h4>
      <div className="chips">
        {save.inventory.map((id) => { const i = itemById(id); return i ? <span key={id} className="chip"><span className="dot" style={{ background: i.color }} /> {i.name}</span> : null; })}
      </div>
      <h4>Veículos ({save.vehicles.length})</h4>
      <div className="chips">
        {save.vehicles.map((v) => <span key={v.id} className="chip"><span className="dot" style={{ background: v.color }} /> {vehicleById(v.model)?.name}</span>)}
        {!save.vehicles.length && <span className="muted">Nenhum ainda. Visite a Concessionária Rodas do Sol!</span>}
      </div>
    </Panel>
  );
}

/* ------------------------------ Concessionária ------------------------------ */
function DealerMenu() {
  const save = useGame((s) => s.save)!;
  const discount = characterById(save.character).ability.id === 'carisma' ? 0.05 : 0;
  const cls = { popular: 'Popular', sport: 'Esportivo', moto: 'Moto' };
  return (
    <Panel title="🚗 Concessionária Rodas do Sol" wide>
      <div className="grid">
        {VEHICLES.map((v) => {
          const price = Math.round(v.price * (1 - discount));
          const locked = (v.minLevel ?? 1) > save.level;
          return (
            <div key={v.id} className="card">
              <div className="swatch car" style={{ background: v.defaultColor }}>{v.cls === 'moto' ? '🏍️' : '🚗'}</div>
              <b>{v.name}</b>
              <small>{cls[v.cls]} · {Math.round(v.maxSpeed * 3.6)} km/h · {v.seats} lugares</small>
              <small>{money(price)}{locked ? ` · Nível ${v.minLevel}` : ''}</small>
              <button className="btn small primary" disabled={locked || save.balance < price} onClick={() => send({ t: 'buy:vehicle', id: v.id })}>Comprar</button>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/* ------------------------------ Garagem ------------------------------ */
function GarageMenu() {
  const save = useGame((s) => s.save)!;
  useGame((s) => s.playersVersion);
  const [sel, setSel] = useState(save.vehicles[0]?.id ?? '');
  const [friends, setFriends] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    api<{ ranking: { id: string; name: string }[] }>('/ranking').then((r) => setFriends(r.ranking.filter((f) => f.id !== save.userId))).catch(() => {});
  }, [save.userId]);
  const v = save.vehicles.find((x) => x.id === sel);
  return (
    <Panel title="🔧 Minha garagem" wide>
      {!save.vehicles.length && <p>Você ainda não tem veículos. Compre na Concessionária Rodas do Sol, ou pegue o carro emprestado da Dona Neide na Garagem dos Amigos.</p>}
      <div className="chips">
        {save.vehicles.map((x) => (
          <button key={x.id} className={x.id === sel ? 'on' : ''} onClick={() => setSel(x.id)}>
            <span className="dot" style={{ background: x.color }} /> {vehicleById(x.model)?.name} {x.lentTo ? '(emprestado)' : ''}
          </button>
        ))}
      </div>
      {v && (
        <div className="detail">
          <p><b>{vehicleById(v.model)?.name}</b> · Dano: {v.damage}% {v.damage >= 60 ? '💨' : ''}</p>
          <div className="row">
            <button className="btn primary" onClick={() => { send({ t: 'vehicle:spawn', id: v.id }); useGame.getState().set({ menu: null }); useGame.getState().notify('info', 'Seu veículo está ao seu lado! Chegue perto e toque em "Entrar".'); }}>Chamar veículo</button>
            <button className="btn" disabled={!v.damage || save.balance < priceForRepair(v.damage)} onClick={() => send({ t: 'vehicle:repair', id: v.id })}>Consertar ({money(priceForRepair(v.damage))})</button>
          </div>
          <h4>Pintura ({money(PAINT_PRICE)})</h4>
          <div className="chips">
            {PAINT_COLORS.map((c) => <button key={c} className={`color ${v.color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => send({ t: 'vehicle:paint', id: v.id, color: c })} />)}
          </div>
          <h4>Rodas</h4>
          <div className="chips">
            {WHEEL_STYLES.map((w) => <button key={w.id} className={v.wheels === w.id ? 'on' : ''} onClick={() => send({ t: 'vehicle:wheels', id: v.id, style: w.id })}>{w.name} {w.price ? `(${money(w.price)})` : ''}</button>)}
          </div>
          <h4>Emprestar para um amigo</h4>
          <div className="chips">
            <button className={!v.lentTo ? 'on' : ''} onClick={() => send({ t: 'vehicle:lend', id: v.id, to: null })}>Só eu</button>
            {friends.map((f) => <button key={f.id} className={v.lentTo === f.id ? 'on' : ''} onClick={() => send({ t: 'vehicle:lend', id: v.id, to: f.id })}>{f.name}</button>)}
          </div>
        </div>
      )}
      <LentToMe />
    </Panel>
  );
}

function LentToMe() {
  const [list, setList] = useState<{ id: string; model: string; color: string; owner: string }[]>([]);
  useEffect(() => { api('/me/borrowed').then((r) => setList(r.vehicles)).catch(() => {}); }, []);
  if (!list.length) return <p className="muted small">Quando um amigo emprestar um veículo para você, ele aparece aqui.</p>;
  return (
    <div>
      <h4>Emprestados para você</h4>
      <div className="chips">
        {list.map((v) => (
          <button key={v.id} onClick={() => { send({ t: 'vehicle:spawn', id: v.id }); useGame.getState().set({ menu: null }); }}>
            <span className="dot" style={{ background: v.color }} /> {vehicleById(v.model)?.name} de {v.owner} — chamar
          </button>
        ))}
      </div>
      <p className="muted small">O dono precisa estar online para você chamar o veículo.</p>
    </div>
  );
}

/* ------------------------------ Amigos e chat ------------------------------ */
function FriendsMenu() {
  const chat = useGame((s) => s.chat);
  const save = useGame((s) => s.save)!;
  useGame((s) => s.playersVersion);
  const [text, setText] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { endRef.current?.scrollIntoView(); }, [chat]);
  const visitor = save.role === 'visitor';
  return (
    <Panel title="💬 Amigos" wide>
      <div className="split">
        <div>
          <h4>No mundo agora</h4>
          <ul className="list">
            {[...remotePlayers.values()].map((p) => (
              <li key={p.sessionId}>
                <b>{p.online ? '🟢' : '⚪'} {p.name}</b> <small>Nv {p.level}{p.role === 'visitor' ? ' · visitante' : ''}</small>
              </li>
            ))}
            {!remotePlayers.size && <li className="empty">Nenhum amigo online. Você pode jogar sozinho, eles verão seu progresso!</li>}
          </ul>
          <h4>Mensagens rápidas</h4>
          <div className="chips">
            {Object.entries(QUICK_MESSAGES).map(([id, t]) => <button key={id} onClick={() => send({ t: 'quick', id })}>{t}</button>)}
          </div>
          <h4>Emojis</h4>
          <div className="chips emojis">
            {EMOJIS.map((e) => <button key={e} onClick={() => send({ t: 'emoji', e })}>{e}</button>)}
          </div>
        </div>
        <div className="chat">
          <div className="chat-log">
            {chat.map((m, i) => <div key={i} className={m.from === save.userId ? 'me' : ''}><b>{m.name}:</b> {m.text}</div>)}
            <div ref={endRef} />
          </div>
          {visitor ? (
            <p className="muted">Visitantes usam apenas mensagens rápidas e emojis.</p>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { send({ t: 'chat', text }); setText(''); } }}>
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Mensagem para os amigos" />
              <button className="btn primary">Enviar</button>
            </form>
          )}
          <p className="muted small">Chat privado só entre os três amigos. Não compartilhe endereço, telefone ou senhas.</p>
        </div>
      </div>
    </Panel>
  );
}

/* ------------------------------ Ranking ------------------------------ */
function RankingMenu() {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { api('/ranking').then((r) => setRows(r.ranking)).catch((e) => useGame.getState().notify('error', e.message)); }, []);
  return (
    <Panel title="🏆 Ranking dos amigos">
      {!rows ? <p>Carregando...</p> : (
        <table className="table">
          <thead><tr><th>#</th><th>Jogador</th><th>Nível</th><th>Missões</th><th>Conquistas</th><th>km</th></tr></thead>
          <tbody>
            {rows.map((r, i) => <tr key={r.id}><td>{['🥇', '🥈', '🥉'][i] ?? i + 1}</td><td>{r.name}</td><td>{r.level}</td><td>{r.missions}</td><td>{r.achievements}</td><td>{r.distance}</td></tr>)}
          </tbody>
        </table>
      )}
    </Panel>
  );
}

/* ------------------------------ Perfil ------------------------------ */
function ProfileMenu() {
  const save = useGame((s) => s.save)!;
  const ch = characterById(save.character);
  const [txs, setTxs] = useState<any[]>([]);
  useEffect(() => { api('/me/transactions').then((r) => setTxs(r.transactions)).catch(() => {}); }, [save.balance]);
  const attrNames: Record<keyof Attributes, string> = { velocidade: 'Velocidade', resistencia: 'Resistência', inteligencia: 'Inteligência', investigacao: 'Investigação', esporte: 'Habilidade esportiva' };
  const hours = Math.floor(save.playSeconds / 3600), mins = Math.floor((save.playSeconds % 3600) / 60);
  return (
    <Panel title={`👤 ${save.displayName}`} wide>
      <div className="split">
        <div>
          <p><b>{ch.nickname}</b> — {ch.personality}</p>
          <p>✨ <b>{ch.ability.name}:</b> {ch.ability.description}</p>
          <p>Nível {save.level} · XP {save.xp}/{xpForLevel(save.level)} · Tempo de jogo {hours}h{mins}m</p>
          <h4>Atributos {save.attributePoints > 0 && <span className="tag">{save.attributePoints} pontos para usar</span>}</h4>
          {(Object.keys(attrNames) as (keyof Attributes)[]).map((k) => (
            <div key={k} className="attr">
              <span>{attrNames[k]}</span>
              <div className="bar"><span style={{ width: `${(save.attributes[k] / 20) * 100}%` }} /></div>
              <b>{save.attributes[k]}</b>
              {save.attributePoints > 0 && <button className="btn small" onClick={() => send({ t: 'attr:spend', key: k })}>+</button>}
            </div>
          ))}
          <h4>Estatísticas</h4>
          <p className="muted">A pé: {((save.stats.distFoot ?? 0) / 1000).toFixed(1)} km · Dirigindo: {((save.stats.distDrive ?? 0) / 1000).toFixed(1)} km · Missões: {save.stats.missionsDone ?? 0} · Recorde no fliperama: {save.stats['best:arcade-runner'] ?? 0}</p>
        </div>
        <div>
          <h4>Medalhas e conquistas ({save.achievements.length}/{Object.keys(ACHIEVEMENTS).length})</h4>
          <div className="chips">
            {Object.entries(ACHIEVEMENTS).map(([id, a]) => (
              <span key={id} className={`chip ${save.achievements.includes(id) ? '' : 'locked'}`} title={a.description}>{a.icon} {a.name}</span>
            ))}
          </div>
          <h4>Carteira — histórico</h4>
          <ul className="list tx">
            {txs.map((t) => <li key={t.id}><span className={t.amount > 0 ? 'plus' : 'minus'}>{t.amount > 0 ? '+' : ''}{t.amount}</span> {t.description} <small>{new Date(t.createdAt).toLocaleString('pt-BR')}</small></li>)}
          </ul>
        </div>
      </div>
    </Panel>
  );
}

/* ------------------------------ Ajustes ------------------------------ */
function SettingsMenu() {
  const s = useGame((st) => st.settings);
  const up = useGame((st) => st.updateSettings);
  const save = useGame((st) => st.save);
  const [auto, setAuto] = useState(isAutoQuality());
  const logout = async () => {
    await disconnect();
    storeSession(null);
    useGame.setState({ session: null, save: null, screen: 'title', menu: null });
  };
  return (
    <Panel title="⚙️ Configurações">
      {(['music', 'sfx', 'ambient'] as const).map((k) => (
        <label key={k} className="slider">
          {{ music: '🎵 Música', sfx: '🔊 Efeitos', ambient: '🌊 Ambiente' }[k]}
          <input type="range" min={0} max={1} step={0.05} value={s[k]} onChange={(e) => up({ [k]: Number(e.target.value) })} />
        </label>
      ))}
      <label className="slider">🎥 Sensibilidade da câmera
        <input type="range" min={0.3} max={2.5} step={0.1} value={s.camSensitivity} onChange={(e) => up({ camSensitivity: Number(e.target.value) })} />
      </label>
      <h4>Qualidade gráfica</h4>
      <div className="chips">
        <button className={auto ? 'on' : ''} onClick={() => { localStorage.removeItem('gbj.quality.manual'); setAuto(true); up({ quality: autoQuality() }); }}>Automático</button>
        {(Object.keys(PROFILES) as QualityLevel[]).map((q) => (
          <button key={q} className={!auto && s.quality === q ? 'on' : ''} onClick={() => { localStorage.setItem('gbj.quality.manual', '1'); setAuto(false); up({ quality: q }); }}>{QUALITY_NAMES[q]}</button>
        ))}
      </div>
      {auto && <p className="muted small">O jogo escolheu "{QUALITY_NAMES[s.quality]}" para este aparelho e ajusta sozinho se ficar lento.</p>}
      {isTouchDevice() && (
        <>
          <h4>Dirigir no celular</h4>
          <div className="chips">
            {([['buttons', 'Setas + pedais'], ['wheel', 'Volante + pedais'], ['joystick', 'Joystick']] as const).map(([k, l]) => (
              <button key={k} className={(s.driveControls ?? 'buttons') === k ? 'on' : ''} onClick={() => up({ driveControls: k })}>{l}</button>
            ))}
          </div>
        </>
      )}
      <label className="check"><input type="checkbox" checked={s.showFps} onChange={(e) => up({ showFps: e.target.checked })} /> Mostrar FPS</label>
      <h4>Instalar o jogo</h4>
      <p className="muted small">Android/Chrome: menu ⋮ → "Instalar app". iPhone/Safari: botão Compartilhar → "Adicionar à Tela de Início".</p>
      {save?.role === 'admin' && <button className="btn" onClick={() => useGame.setState({ screen: 'admin', menu: null })}>Painel do administrador</button>}
      {save && <button className="btn danger" onClick={logout}>Sair da conta</button>}
    </Panel>
  );
}

/* ------------------------------ Casa ------------------------------ */
function HomeMenu() {
  const save = useGame((s) => s.save)!;
  const opts: Record<string, { label: string; values: string[] }> = {
    wall: { label: 'Cor das paredes', values: ['#f1faee', '#ffd6a5', '#caffbf', '#9bf6ff', '#bdb2ff', '#ffc6ff'] },
    bed: { label: 'Cama', values: ['#3a86ff', '#ff006e', '#06d6a0', '#ffbe0b'] },
    rug: { label: 'Tapete', values: ['#e63946', '#457b9d', '#2a9d8f', '#f4a261'] },
  };
  return (
    <Panel title="🏠 Minha casa">
      {Object.entries(opts).map(([k, o]) => (
        <div key={k}>
          <h4>{o.label}</h4>
          <div className="chips">
            {o.values.map((v) => <button key={v} className={`color ${save.home.decor[k] === v ? 'on' : ''}`} style={{ background: v }} onClick={() => send({ t: 'home:decor', key: k, value: v })} />)}
          </div>
        </div>
      ))}
      <label className="check"><input type="checkbox" checked={save.home.open} onChange={(e) => send({ t: 'home:permission', open: e.target.checked })} /> Amigos podem visitar minha casa</label>
    </Panel>
  );
}

/* ------------------------------ Condomínio: escolher casa ------------------------------ */
const CHAR_EMOJI: Record<string, string> = { g: '⚽', b: '♟️', j: '🎉' };
function HomesMenu() {
  const save = useGame((s) => s.save)!;
  const list = useGame((s) => s.homeList);
  const goMine = () => {
    sfx('click');
    const home = POIS.find((p) => p.kind === 'home');
    useGame.setState({ homeVisit: null, menu: null });
    if (home) enterInterior(home.id);
  };
  return (
    <Panel title="🏢 Condomínio Brisa do Mar">
      <p className="muted">Escolha qual apartamento você quer visitar.</p>
      <ul className="home-list">
        <li>
          <button className="home-row mine" onClick={goMine}>
            <span className="home-ico">🏠</span>
            <span className="home-name"><b>Minha casa</b><small>Decorar, descansar e lanchar</small></span>
            <span className="home-go">Entrar</span>
          </button>
        </li>
        {list === null && <li className="muted">Procurando os vizinhos...</li>}
        {list?.length === 0 && <li className="muted">Nenhum amigo cadastrado ainda.</li>}
        {list?.map((h) => (
          <li key={h.userId}>
            <button className="home-row" disabled={!h.open} onClick={() => { sfx('click'); send({ t: 'home:visit', owner: h.userId }); }}>
              <span className="home-ico">{CHAR_EMOJI[h.character ?? ''] ?? '🏡'}</span>
              <span className="home-name">
                <b>Casa de {h.name}</b>
                <small>{h.open ? (h.online ? '🟢 Jogando agora · porta aberta' : 'Porta aberta para visitas') : '🔒 Fechada para visitas'}</small>
              </span>
              <span className="home-go">{h.open ? 'Visitar' : 'Fechada'}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small">Quer receber visitas? Em casa, use "Decorar a casa" e marque "Amigos podem visitar minha casa"{save.home.open ? ' (a sua está aberta)' : ' (a sua está fechada)'}.</p>
    </Panel>
  );
}

/* ------------------------------ Trabalhos e diárias ------------------------------ */
function JobsMenu() {
  const save = useGame((s) => s.save)!;
  const today = brasiliaDate();
  const dailies = dailiesFor(today);
  return (
    <Panel title="💼 Trabalhos e desafios do dia" wide>
      <h4>Trabalhos (entregas pela cidade)</h4>
      <div className="grid">
        {JOBS.map((j) => (
          <div key={j.id} className="card">
            <b>{j.name}</b>
            <small>{j.description}</small>
            <small>{money(j.pay)} · {j.xp} XP</small>
            <button className="btn small primary" disabled={!!jobState.job} onClick={() => startJob(j.id)}>{jobState.job?.id === j.id ? 'Em andamento' : 'Aceitar'}</button>
          </div>
        ))}
      </div>
      <h4>Desafios diários · {today.split('-').reverse().join('/')} (horário de Brasília)</h4>
      <div className="grid">
        {dailies.map((d) => {
          const prog = save.daily.date === today ? save.stats[`daily:${d.id}`] ?? 0 : 0;
          const done = save.daily.date === today && save.daily.done.includes(d.id);
          return (
            <div key={d.id} className={`card ${done ? 'owned' : ''}`}>
              <b>{d.name}</b>
              <small>{d.description}</small>
              <small>{Math.min(Math.round(prog), d.target)}/{d.target} · {money(d.reward.money)} · {d.reward.xp} XP</small>
              {done ? <span className="tag">Resgatado ✓</span> : <button className="btn small primary" disabled={prog < d.target} onClick={() => send({ t: 'daily:claim', id: d.id })}>Resgatar</button>}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

export function Menus() {
  const menu = useGame((s) => s.menu) as Menu;
  const save = useGame((s) => s.save);
  // mantém o último menu na tela por um instante para a animação de saída
  const [shown, setShown] = useState<Menu>(menu);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (menu) { setShown(menu); setClosing(false); return; }
    if (!shown) return;
    setClosing(true);
    const t = setTimeout(() => { setShown(null); setClosing(false); }, 180);
    return () => clearTimeout(t);
  }, [menu]);
  const m = menu ?? shown;
  return <ClosingCtx.Provider value={closing && !menu}>{renderMenu(m, !!save)}</ClosingCtx.Provider>;
}

function renderMenu(menu: Menu, hasSave: boolean) {
  if (menu === 'settings') return <SettingsMenu />;
  if (!menu || !hasSave) return null;
  switch (menu) {
    case 'map': return <MapPanel />;
    case 'missions': return <MissionsMenu />;
    case 'inventory': return <InventoryMenu />;
    case 'shop': return <ShopMenu />;
    case 'customize': return <CustomizeMenu />;
    case 'hair': return <HairOrCustomize />;
    case 'dealer': return <DealerMenu />;
    case 'garage': return <GarageMenu />;
    case 'friends': return <FriendsMenu />;
    case 'ranking': return <RankingMenu />;
    case 'profile': return <ProfileMenu />;
    case 'home': return <HomeMenu />;
    case 'jobs': return <JobsMenu />;
    case 'homes': return <HomesMenu />;
  }
  return null;
}

function HairOrCustomize() {
  const [shop, setShop] = useState(true);
  return shop ? (
    <>
      <ShopMenu hairOnly />
      <button className="floating-switch btn" onClick={() => setShop(false)}>Trocar visual →</button>
    </>
  ) : <CustomizeMenu />;
}

void local;
