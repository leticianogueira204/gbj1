/** Desenho 2D do mapa (minimapa e mapa grande). */
import { DISTRICTS, ROADS, POIS, HILLS, OCEAN_Z, BEACH_Z, WORLD_HALF, currentChapter, type PoiKind } from '@gbj/shared';
import { remotePlayers } from '../game/net/network';
import { local } from '../state/store';
import { LAGOON, STADIUM } from '../game/world/cityLayout';
import type { PlayerSave } from '@gbj/shared';

export const POI_ICON: Partial<Record<PoiKind, string>> = {
  home: '🏠', mall: '🛍️', arcade: '🕹️', clothing: '👕', restaurant: '🍽️', dealer: '🚗', garage: '🔧', gas: '⛽', square: '🎪',
  landmark: '⭐', museum: '🏛️', park: '🌳', shop: '📚', npc: '💬',
};

export interface View { cx: number; cz: number; scale: number; w: number; h: number; rotate: number }

/** 'pistas' ficam escondidas no mapa grande (fazem parte do mistério) */
export type PoiGroup = 'lojas' | 'passeios' | 'pessoas' | 'pistas';
export const POI_GROUP: Record<PoiKind, PoiGroup> = {
  mall: 'lojas', clothing: 'lojas', restaurant: 'lojas', dealer: 'lojas', garage: 'lojas', gas: 'lojas', shop: 'lojas', arcade: 'lojas',
  landmark: 'passeios', museum: 'passeios', park: 'passeios', square: 'passeios',
  npc: 'pessoas', home: 'pessoas', clue: 'pistas',
};

export interface MapOpts {
  icons: boolean;
  labels: boolean;
  /** grupos de lugares visíveis (null = todos) */
  groups?: Set<PoiGroup> | null;
  friends?: boolean;
  selected?: string | null;
  waypoint?: { x: number; z: number } | null;
  /** ícones em "bolinhas" grandes, fáceis de tocar */
  badges?: boolean;
}

/** Converte coordenadas do mundo para a tela do mapa. */
export function mapToScreen(v: View, x: number, z: number): [number, number] {
  const dx = (x - v.cx) * v.scale, dz = (z - v.cz) * v.scale;
  const c = Math.cos(v.rotate), s = Math.sin(v.rotate);
  return [v.w / 2 + dx * c - dz * s, v.h / 2 + dx * s + dz * c];
}

/** Converte um ponto da tela do mapa para o mundo. */
export function mapToWorld(v: View, sx: number, sy: number): [number, number] {
  const dx = sx - v.w / 2, dy = sy - v.h / 2;
  const c = Math.cos(-v.rotate), s = Math.sin(-v.rotate);
  return [v.cx + (dx * c - dy * s) / v.scale, v.cz + (dx * s + dy * c) / v.scale];
}

function pin(g: CanvasRenderingContext2D, x: number, y: number, color: string) {
  g.save();
  g.translate(x, y);
  g.fillStyle = color;
  g.strokeStyle = '#fff';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-4, -8, -11, -13, -11, -21);
  g.arc(0, -21, 11, Math.PI, 0);
  g.bezierCurveTo(11, -13, 4, -8, 0, 0);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(0, -21, 4.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

export function drawMap(g: CanvasRenderingContext2D, v: View, save: PlayerSave | null, route: { x: number; z: number }[] | null, target: { x: number; z: number } | null, opts: MapOpts) {
  const chapter = save ? currentChapter(Object.entries(save.missions).filter(([, m]) => m.status === 'done').map(([k]) => k)) : 1;
  g.save();
  g.clearRect(0, 0, v.w, v.h);
  g.translate(v.w / 2, v.h / 2);
  g.rotate(v.rotate);
  g.scale(v.scale, v.scale);
  g.translate(-v.cx, -v.cz);
  // terra
  g.fillStyle = '#e7dfcc';
  g.fillRect(-WORLD_HALF, -WORLD_HALF, WORLD_HALF * 2, BEACH_Z + WORLD_HALF);
  for (const d of DISTRICTS) {
    const locked = d.unlockChapter > chapter;
    g.fillStyle = locked ? 'rgba(60,60,80,0.55)' : d.color + '40';
    g.fillRect(d.rect[0], d.rect[1], d.rect[2] - d.rect[0], Math.min(d.rect[3], BEACH_Z) - d.rect[1]);
  }
  // areia e mar
  g.fillStyle = '#f4dca0';
  g.fillRect(-WORLD_HALF, BEACH_Z, WORLD_HALF * 2, OCEAN_Z - BEACH_Z);
  g.fillStyle = '#3fa7d6';
  g.fillRect(-WORLD_HALF - 200, OCEAN_Z, WORLD_HALF * 2 + 400, 600);
  g.beginPath();
  g.arc(LAGOON.x, LAGOON.z, LAGOON.r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#6a994e';
  for (const h of HILLS) {
    g.beginPath();
    g.arc(h.x, h.z, h.r * 0.8, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#ced4da';
  g.beginPath();
  g.arc(STADIUM.x, STADIUM.z, STADIUM.r, 0, Math.PI * 2);
  g.fill();
  // ruas
  g.strokeStyle = '#ffffff';
  g.lineCap = 'round';
  for (const r of ROADS) {
    g.lineWidth = r.width;
    g.beginPath();
    g.moveTo(r.a[0], r.a[1]);
    g.lineTo(r.b[0], r.b[1]);
    g.stroke();
  }
  // rota do GPS
  if (route && route.length > 1) {
    g.strokeStyle = '#7b2cbf';
    g.lineWidth = 6 / Math.max(0.3, v.scale);
    g.setLineDash([12 / v.scale, 8 / v.scale]);
    g.beginPath();
    g.moveTo(route[0].x, route[0].z);
    for (const p of route) g.lineTo(p.x, p.z);
    g.stroke();
    g.setLineDash([]);
  }
  // nomes dos bairros bloqueados
  g.restore();
  const toScreen = (x: number, z: number) => mapToScreen(v, x, z);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (opts.labels) {
    g.font = 'bold 13px Rubik, system-ui, sans-serif';
    for (const d of DISTRICTS) {
      const [x, y] = toScreen((d.rect[0] + d.rect[2]) / 2, (d.rect[1] + Math.min(d.rect[3], BEACH_Z)) / 2);
      g.fillStyle = d.unlockChapter > chapter ? '#fff' : '#333';
      g.fillText(d.unlockChapter > chapter ? `🔒 ${d.name} (cap. ${d.unlockChapter})` : d.name, x, y);
    }
  }
  if (opts.icons) {
    const showNames = opts.labels && v.scale > 0.75;
    for (const p of POIS) {
      if (opts.groups && !opts.groups.has(POI_GROUP[p.kind])) continue;
      const [x, y] = toScreen(p.x, p.z);
      if (x < -20 || y < -20 || x > v.w + 20 || y > v.h + 20) continue;
      const sel = opts.selected === p.id;
      if (opts.badges) {
        const r = sel ? 17 : 13;
        g.fillStyle = sel ? '#ffd60a' : 'rgba(255,255,255,0.92)';
        g.strokeStyle = sel ? '#1b1035' : 'rgba(27,16,53,0.35)';
        g.lineWidth = sel ? 3 : 1.5;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.font = `${sel ? 18 : 14}px sans-serif`;
        g.fillStyle = '#000';
        g.fillText(POI_ICON[p.kind] ?? '•', x, y + 1);
      } else {
        g.font = `${opts.labels ? 18 : 13}px sans-serif`;
        g.fillText(POI_ICON[p.kind] ?? '•', x, y);
      }
      if (showNames || sel) {
        g.font = `bold ${sel ? 13 : 11}px Rubik, system-ui, sans-serif`;
        g.lineWidth = 3;
        g.strokeStyle = 'rgba(255,255,255,0.9)';
        g.strokeText(p.name, x, y + (opts.badges ? 24 : 14));
        g.fillStyle = '#1b1035';
        g.fillText(p.name, x, y + (opts.badges ? 24 : 14));
      }
    }
  }
  if (opts.waypoint) {
    const [x, y] = toScreen(opts.waypoint.x, opts.waypoint.z);
    pin(g, Math.max(12, Math.min(v.w - 12, x)), Math.max(34, Math.min(v.h - 2, y)), '#ff006e');
  }
  if (target && !(opts.waypoint && Math.hypot(target.x - opts.waypoint.x, target.z - opts.waypoint.z) < 1)) {
    const [x, y] = toScreen(target.x, target.z);
    const cx = Math.max(10, Math.min(v.w - 10, x)), cy = Math.max(10, Math.min(v.h - 10, y));
    g.fillStyle = '#ffd60a';
    g.strokeStyle = '#000';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, 7, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  // amigos
  for (const rp of opts.friends === false ? [] : remotePlayers.values()) {
    const s = rp.buf[rp.buf.length - 1];
    if (!s) continue;
    const [x, y] = toScreen(s.x, s.z);
    const cx = Math.max(8, Math.min(v.w - 8, x)), cy = Math.max(8, Math.min(v.h - 8, y));
    g.fillStyle = rp.role === 'visitor' ? '#ffd166' : '#06d6a0';
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(cx, cy, 6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    if (opts.labels) {
      g.fillStyle = '#000';
      g.font = 'bold 11px system-ui';
      g.fillText(rp.name, cx, cy - 12);
    }
  }
  // jogador (seta)
  const [px, py] = toScreen(local.x, local.z);
  g.save();
  g.translate(px, py);
  g.rotate(-local.ry + Math.PI + v.rotate);
  g.fillStyle = '#ff006e';
  g.strokeStyle = '#fff';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -9);
  g.lineTo(6, 7);
  g.lineTo(0, 3);
  g.lineTo(-6, 7);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}
