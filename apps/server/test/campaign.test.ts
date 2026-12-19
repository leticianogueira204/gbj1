/**
 * Revisão da campanha: joga as 40 missões do começo ao fim pelo GameService (as mesmas regras do servidor),
 * andando até cada alvo, e confere se os tempos das corridas e entregas são alcançáveis por uma criança.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ALL_MISSIONS, isMissionAvailable, npcById, poiById, isUnlocked, currentChapter, type PlayerSave, type Mission } from '@gbj/shared';
import { FileStore } from '../src/persistence/fileStore';
import { GameService, type PlayerCtx } from '../src/services/game';

const ANSWERS: Record<string, string> = {
  'm04-b': 'Lapa', 'm05-d': 'Lapa', 'm07-b': 'azul amarelo verde vermelho', 'm09-b': '1723', 'm14-b': 'Maracanã',
  'm19-b': 'Cristo Redentor', 'm22-b': 'Pão de Açúcar', 'm23-b': '32', 'm24-c': '70', 's15-b': 'mapa',
};
// velocidades realistas (m/s) e fator de caminho (ruas não são retas)
const FOOT = 6.5, CAR = 20, PATH = 1.35;

let store: FileStore;
let game: GameService;
let save: PlayerSave;
beforeAll(async () => {
  store = new FileStore(mkdtempSync(join(tmpdir(), 'gbj-camp-')));
  await store.init();
  const u = await store.createUser({ username: 'campanha', displayName: 'Campanha', password: 'senha-forte-123', role: 'player', character: 'b' });
  save = await store.loadSave(u.id);
  game = new GameService(store);
});

describe('campanha completa', () => {
  it('as 40 missões podem ser jogadas e concluídas em ordem, com tempos alcançáveis', async () => {
    let clock = Date.now();
    const ctx: PlayerCtx = { x: 0, z: 0, mode: 'foot', interior: '', friendsNearby: 0, now: clock };
    const moveTo = (x: number, z: number, speed: number) => {
      const t = (Math.hypot(x - ctx.x, z - ctx.z) * PATH) / speed;
      ctx.x = x; ctx.z = z;
      clock += Math.ceil(t * 1000) + 500;
      ctx.now = clock;
      return t;
    };
    const tight: string[] = [];
    const order: string[] = [];
    for (let guard = 0; guard < 60 && order.length < ALL_MISSIONS.length; guard++) {
      const done = new Set(order);
      const m: Mission | undefined = ALL_MISSIONS.find((x) => !done.has(x.id) && isMissionAvailable(x, done, save.level));
      if (!m) break;
      const chapter = currentChapter([...done]);
      expect(m.chapter, `${m.id} só deveria aparecer no capítulo ${m.chapter}`).toBeLessThanOrEqual(chapter);
      await game.startMission(save, m.id);
      for (const s of m.steps) {
        const send = async (data?: { index?: number; answer?: string; score?: number }) => {
          const out = await game.missionStep(save, ctx, m.id, s.id, data);
          const warn = out.find((o) => o.t === 'notify' && o.kind === 'warn');
          expect(warn, `${m.id}/${s.id}: ${warn && 'text' in warn ? warn.text : ''}`).toBeUndefined();
        };
        ctx.mode = 'foot'; ctx.interior = '';
        switch (s.kind) {
          case 'goto':
            ctx.mode = s.vehicle ? 'car' : 'foot';
            moveTo(s.x, s.z, s.vehicle ? CAR : FOOT);
            await send(); break;
          case 'talk': { const n = npcById(s.npc)!; expect(isUnlocked(n.x, n.z, chapter), `${m.id}: NPC ${n.id} em região bloqueada`).toBe(true); moveTo(n.x + 1, n.z, FOOT); await send(); break; }
          case 'enter': { const p = poiById(s.poi); moveTo(p.x, p.z, FOOT); ctx.interior = s.poi; await send(); break; }
          case 'collect':
            for (let i = 0; i < s.items.length; i++) { moveTo(s.items[i].x, s.items[i].z, FOOT); await send({ index: i }); }
            break;
          case 'puzzle': await send({ answer: ANSWERS[s.id] }); break;
          case 'minigame': clock += s.target * (s.game === 'arcade-runner' ? 40 : 1500); ctx.now = clock; await send({ score: s.target }); break;
          case 'shelter': { const t = moveTo(s.x, s.z, FOOT); if (t > s.timeLimit * 0.8) tight.push(`${m.id}/${s.id} abrigo ${t.toFixed(0)}s de ${s.timeLimit}s`); await send(); break; }
          case 'race': {
            const speed = s.vehicle === 'foot' ? FOOT : CAR;
            ctx.mode = s.vehicle === 'foot' ? 'foot' : 'car';
            moveTo(s.checkpoints[0].x, s.checkpoints[0].z, speed);
            await send({ index: 0 });
            let total = 0;
            for (let i = 1; i < s.checkpoints.length; i++) { total += moveTo(s.checkpoints[i].x, s.checkpoints[i].z, speed); await send({ index: i }); }
            if (total > s.timeLimit * 0.8) tight.push(`${m.id}/${s.id} corrida ${total.toFixed(0)}s de ${s.timeLimit}s`);
            break;
          }
          case 'deliver': {
            moveTo(s.from.x, s.from.z, FOOT); await send({ index: 0 });
            const t = moveTo(s.to.x, s.to.z, FOOT);
            if (t > s.timeLimit * 0.8) tight.push(`${m.id}/${s.id} entrega a pé ${t.toFixed(0)}s de ${s.timeLimit}s`);
            await send({ index: 1 });
            break;
          }
        }
      }
      expect(save.missions[m.id].status, m.id).toBe('done');
      order.push(m.id);
    }
    expect(order.length).toBe(40);
    expect(tight, `tempos apertados demais:\n${tight.join('\n')}`).toEqual([]);
    expect(save.level).toBeGreaterThanOrEqual(5);
    console.log(`campanha: ${order.join(' ')} | nível ${save.level} | saldo ${save.balance}`);
  });
});
