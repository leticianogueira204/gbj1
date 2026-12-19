/**
 * Mapa grande interativo: arrastar, pinça/roda para zoom, duplo toque, centralizar em mim,
 * filtros, lista de lugares com busca e cartão do lugar com "Marcar no GPS".
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { POIS, DISTRICTS, currentChapter, type Poi } from '@gbj/shared';
import { Plus, Minus, LocateFixed, List, Search, X, Navigation, MapPin, Flag, Users } from 'lucide-react';
import { useGame, local } from '../../state/store';
import { drawMap, mapToScreen, mapToWorld, POI_ICON, POI_GROUP, type PoiGroup, type View } from '../mapDraw';
import { route } from '../gps';
import { navTarget } from '../../game/Director';
import { remotePlayers } from '../../game/net/network';
import { sfx } from '../../audio/audio';

const MIN_SCALE = 0.25, MAX_SCALE = 3;
const GROUPS: { id: PoiGroup; label: string }[] = [
  { id: 'lojas', label: '🛍️ Lojas' },
  { id: 'passeios', label: '⭐ Passeios' },
  { id: 'pessoas', label: '💬 Pessoas' },
];

const districtName = (id: string) => DISTRICTS.find((d) => d.id === id)?.name ?? '';
const fmtDist = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`);

export function MapMenu() {
  const wrap = useRef<HTMLDivElement>(null!);
  const canvas = useRef<HTMLCanvasElement>(null!);
  const save = useGame((s) => s.save);
  const waypoint = useGame((s) => s.waypoint);
  const [groups, setGroups] = useState<Set<PoiGroup>>(() => new Set(GROUPS.map((g) => g.id)));
  const [friends, setFriends] = useState(true);
  const [selected, setSelected] = useState<Poi | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [query, setQuery] = useState('');
  // visão do mapa fica fora do React para o arrastar ficar liso
  const view = useRef<View>({ cx: local.x, cz: local.z, scale: 0.8, w: 300, h: 300, rotate: 0 });
  const anim = useRef<{ cx: number; cz: number; scale: number } | null>(null);
  const state = useRef({ groups, friends, selected: selected?.id ?? null });
  state.current = { groups, friends, selected: selected?.id ?? null };
  const chapter = useMemo(() => (save ? currentChapter(Object.entries(save.missions).filter(([, m]) => m.status === 'done').map(([k]) => k)) : 1), [save]);

  const flyTo = (cx: number, cz: number, scale = view.current.scale) => { anim.current = { cx, cz, scale: Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale)) }; };
  const zoomAt = (factor: number, sx = view.current.w / 2, sy = view.current.h / 2) => {
    const v = view.current;
    const ns = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
    const [wx, wz] = mapToWorld(v, sx, sy);
    // mantém o ponto embaixo do dedo/cursor parado
    v.scale = ns;
    const [nx, nz] = mapToWorld(v, sx, sy);
    v.cx += wx - nx;
    v.cz += wz - nz;
    anim.current = null;
  };

  // desenho contínuo
  useEffect(() => {
    const c = canvas.current;
    const g = c.getContext('2d')!;
    const el = wrap.current;
    const resize = () => {
      if (!el.isConnected) return;
      const r = el.getBoundingClientRect();
      c.width = Math.round(r.width * devicePixelRatio);
      c.height = Math.round(r.height * devicePixelRatio);
      view.current.w = r.width;
      view.current.h = r.height;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    let raf = 0, lastRoute = 0;
    let path: { x: number; z: number }[] | null = null;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const v = view.current;
      if (anim.current) {
        const a = anim.current, k = 0.18;
        v.cx += (a.cx - v.cx) * k;
        v.cz += (a.cz - v.cz) * k;
        v.scale += (a.scale - v.scale) * k;
        if (Math.hypot(a.cx - v.cx, a.cz - v.cz) < 0.5 && Math.abs(a.scale - v.scale) < 0.005) anim.current = null;
      }
      const target = navTarget.current;
      if (t - lastRoute > 1000) {
        lastRoute = t;
        path = target && Math.hypot(target.x - local.x, target.z - local.z) > 40 ? route(local.x, local.z, target.x, target.z) : null;
      }
      g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      const st = state.current;
      drawMap(g, v, useGame.getState().save, path, target, { icons: true, labels: true, badges: true, groups: st.groups, friends: st.friends, selected: st.selected, waypoint: useGame.getState().waypoint });
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);

  // gestos: arrastar, pinça, toque, duplo toque, roda do mouse
  useEffect(() => {
    const c = canvas.current;
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0, downAt = 0, lastTap = 0, pinchDist = 0;
    const local2 = (e: PointerEvent | WheelEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const down = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, local2(e));
      if (pts.size === 1) { moved = 0; downAt = performance.now(); }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinchDist = Math.hypot(a.x - b.x, a.y - b.y); }
      anim.current = null;
    };
    const move = (e: PointerEvent) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const p = local2(e);
      const v = view.current;
      if (pts.size === 1) {
        v.cx -= (p.x - prev.x) / v.scale;
        v.cz -= (p.y - prev.y) / v.scale;
        moved += Math.abs(p.x - prev.x) + Math.abs(p.y - prev.y);
        pts.set(e.pointerId, p);
      } else if (pts.size === 2) {
        pts.set(e.pointerId, p);
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinchDist > 0) zoomAt(d / pinchDist, (a.x + b.x) / 2, (a.y + b.y) / 2);
        pinchDist = d;
        moved += 100;
      }
    };
    const up = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      if (pts.size === 1) pinchDist = 0;
      if (!p || pts.size > 0 || moved > 8 || performance.now() - downAt > 500) return;
      const now = performance.now();
      if (now - lastTap < 300) {
        lastTap = 0;
        zoomAt(1.8, p.x, p.y);
        return;
      }
      lastTap = now;
      tap(p.x, p.y);
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local2(e);
      zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
    };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', wheel, { passive: false });
    return () => {
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
      c.removeEventListener('wheel', wheel);
    };
  }, []);

  // toque: escolhe o lugar mais perto do dedo
  const tap = (sx: number, sy: number) => {
    const v = view.current;
    let best: Poi | null = null, bd = 26;
    for (const p of POIS) {
      if (!state.current.groups.has(POI_GROUP[p.kind])) continue;
      const [x, y] = mapToScreen(v, p.x, p.z);
      const d = Math.hypot(x - sx, y - sy);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) sfx('click');
    setSelected(best);
  };

  const select = (p: Poi) => {
    sfx('click');
    setSelected(p);
    setListOpen(false);
    flyTo(p.x, p.z + 0, Math.max(view.current.scale, 1.2));
  };
  const markGps = (p: Poi) => {
    sfx('click');
    useGame.getState().set({ waypoint: { x: p.x, z: p.z + 3, name: p.name } });
    useGame.getState().notify('info', `📍 GPS marcado: ${p.name}`);
  };
  const toggleGroup = (id: PoiGroup) => setGroups((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const places = useMemo(() => {
    const q = query.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return POIS.filter((p) => POI_GROUP[p.kind] !== 'pistas').filter((p) => !q || (p.name + ' ' + districtName(p.district)).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q))
      .map((p) => ({ p, d: Math.hypot(p.x - local.x, p.z - local.z) }))
      .sort((a, b) => a.d - b.d);
  }, [query, listOpen]);

  const locked = selected ? (DISTRICTS.find((d) => d.id === selected.district)?.unlockChapter ?? 1) > chapter : false;
  const objective = navTarget.current;
  const friendList = [...remotePlayers.values()].filter((p) => p.role !== 'visitor');

  return (
    <div className="map-screen">
      <div className="map-wrap" ref={wrap}>
        <canvas ref={canvas} className="bigmap" />
        <div className="map-filters">
          {GROUPS.map((g) => (
            <button key={g.id} className={groups.has(g.id) ? 'on' : ''} onClick={() => toggleGroup(g.id)}>{g.label}</button>
          ))}
          <button className={friends ? 'on' : ''} onClick={() => setFriends((f) => !f)}><Users className="ico" /> Amigos</button>
        </div>
        <div className="map-tools">
          <button aria-label="Aproximar" onClick={() => zoomAt(1.4)}><Plus className="ico" /></button>
          <button aria-label="Afastar" onClick={() => zoomAt(1 / 1.4)}><Minus className="ico" /></button>
          <button aria-label="Onde estou" onClick={() => { sfx('click'); flyTo(local.x, local.z, Math.max(1, view.current.scale)); }}><LocateFixed className="ico" /></button>
          {objective && <button aria-label="Ver destino" onClick={() => { sfx('click'); flyTo(objective.x, objective.z); }}><Flag className="ico" /></button>}
          <button aria-label="Lista de lugares" className={listOpen ? 'on' : ''} onClick={() => { sfx('click'); setListOpen((o) => !o); }}><List className="ico" /></button>
        </div>
        {friends && friendList.length > 0 && (
          <div className="map-friends">
            {friendList.map((f) => {
              const s = f.buf[f.buf.length - 1];
              return s ? <button key={f.name} onClick={() => { sfx('click'); flyTo(s.x, s.z, Math.max(1, view.current.scale)); }}>🟢 {f.name}</button> : null;
            })}
          </div>
        )}
        {selected && (
          <div className="map-card">
            <div className="map-card-icon">{POI_ICON[selected.kind] ?? '📍'}</div>
            <div className="map-card-info">
              <b>{selected.name}</b>
              <small>{districtName(selected.district)} · {fmtDist(Math.hypot(selected.x - local.x, selected.z - local.z))} de você{selected.enterable ? ' · dá para entrar' : ''}</small>
              {locked && <small className="warn">🔒 Bairro liberado mais adiante na história</small>}
            </div>
            <div className="map-card-actions">
              {waypoint && waypoint.name === selected.name ? (
                <button className="btn" onClick={() => { sfx('click'); useGame.getState().set({ waypoint: null }); }}><X className="ico" /> Desmarcar</button>
              ) : (
                <button className="btn primary" disabled={locked} onClick={() => markGps(selected)}><Navigation className="ico" /> Marcar no GPS</button>
              )}
              <button className="btn icon-only" aria-label="Fechar" onClick={() => setSelected(null)}><X className="ico" /></button>
            </div>
          </div>
        )}
        {!selected && waypoint && (
          <div className="map-card slim">
            <MapPin className="ico" style={{ color: '#ff006e' }} />
            <div className="map-card-info"><b>Indo para: {waypoint.name}</b><small>{fmtDist(Math.hypot(waypoint.x - local.x, waypoint.z - local.z))}</small></div>
            <button className="btn" onClick={() => { sfx('click'); useGame.getState().set({ waypoint: null }); }}><X className="ico" /> Desmarcar</button>
          </div>
        )}
        {listOpen && (
          <div className="map-list">
            <label className="map-search">
              <Search className="ico" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar lugar ou bairro" />
              {query && <button aria-label="Limpar" onClick={() => setQuery('')}><X className="ico" /></button>}
            </label>
            <ul>
              {places.map(({ p, d }) => (
                <li key={p.id}>
                  <button onClick={() => select(p)}>
                    <span className="pi">{POI_ICON[p.kind] ?? '📍'}</span>
                    <span className="pn"><b>{p.name}</b><small>{districtName(p.district)}</small></span>
                    <span className="pd">{fmtDist(d)}</span>
                  </button>
                </li>
              ))}
              {!places.length && <li className="empty">Nenhum lugar com esse nome.</li>}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
