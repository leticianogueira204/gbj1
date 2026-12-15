/**
 * GPS interno: grafo da malha viária (cruzamentos e pontas das ruas) e caminho mais curto (A*).
 */
import { ROADS } from '@gbj/shared';

interface Node { x: number; z: number; edges: { to: number; w: number }[] }

function intersect(a: [number, number], b: [number, number], c: [number, number], d: [number, number]): [number, number] | null {
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  if (t < -1e-6 || t > 1 + 1e-6 || u < -1e-6 || u > 1 + 1e-6) return null;
  return [a[0] + t * r[0], a[1] + t * r[1]];
}

const nodes: Node[] = [];
function nodeAt(x: number, z: number) {
  const i = nodes.findIndex((n) => Math.hypot(n.x - x, n.z - z) < 1);
  if (i >= 0) return i;
  nodes.push({ x, z, edges: [] });
  return nodes.length - 1;
}

(function build() {
  for (const r of ROADS) {
    const pts: { t: number; i: number }[] = [];
    const len = Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);
    pts.push({ t: 0, i: nodeAt(r.a[0], r.a[1]) }, { t: 1, i: nodeAt(r.b[0], r.b[1]) });
    for (const o of ROADS) {
      if (o === r) continue;
      const p = intersect(r.a, r.b, o.a, o.b);
      if (p) pts.push({ t: Math.hypot(p[0] - r.a[0], p[1] - r.a[1]) / len, i: nodeAt(p[0], p[1]) });
    }
    pts.sort((a, b) => a.t - b.t);
    for (let k = 1; k < pts.length; k++) {
      const A = nodes[pts[k - 1].i], B = nodes[pts[k].i];
      const w = Math.hypot(A.x - B.x, A.z - B.z);
      if (w < 0.5) continue;
      A.edges.push({ to: pts[k].i, w });
      B.edges.push({ to: pts[k - 1].i, w });
    }
  }
})();

function nearestNode(x: number, z: number) {
  let best = 0, bd = Infinity;
  nodes.forEach((n, i) => {
    const d = Math.hypot(n.x - x, n.z - z);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

/** Caminho pela malha viária entre dois pontos. Retorna a lista de pontos (inclui origem e destino). */
export function route(fromX: number, fromZ: number, toX: number, toZ: number): { x: number; z: number }[] {
  const s = nearestNode(fromX, fromZ), g = nearestNode(toX, toZ);
  const dist = new Map<number, number>([[s, 0]]);
  const prev = new Map<number, number>();
  const open = new Set([s]);
  const h = (i: number) => Math.hypot(nodes[i].x - nodes[g].x, nodes[i].z - nodes[g].z);
  while (open.size) {
    let cur = -1, best = Infinity;
    for (const i of open) {
      const f = (dist.get(i) ?? Infinity) + h(i);
      if (f < best) { best = f; cur = i; }
    }
    if (cur === g) break;
    open.delete(cur);
    for (const e of nodes[cur].edges) {
      const nd = (dist.get(cur) ?? Infinity) + e.w;
      if (nd < (dist.get(e.to) ?? Infinity)) {
        dist.set(e.to, nd);
        prev.set(e.to, cur);
        open.add(e.to);
      }
    }
  }
  const path: { x: number; z: number }[] = [{ x: toX, z: toZ }];
  let c: number | undefined = g;
  while (c !== undefined) {
    path.push({ x: nodes[c].x, z: nodes[c].z });
    c = prev.get(c);
  }
  path.push({ x: fromX, z: fromZ });
  return path.reverse();
}
