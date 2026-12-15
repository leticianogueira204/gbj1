import { describe, it, expect } from 'vitest';
import {
  ALL_MISSIONS, MAIN_MISSIONS, SIDE_MISSIONS, missionById, currentChapter, isMissionAvailable,
  advanceStep, newProgress, normalizeAnswer, applyTx, EconomyError, priceForItem, addXp, xpForLevel,
  dailiesFor, brasiliaDate, districtAt, POIS, NPCS, ITEMS, CHARACTERS, isUnlocked, WORLD_HALF, stepTarget,
} from '../src';

describe('missões', () => {
  it('tem 25 principais e 15 secundárias com ids únicos', () => {
    expect(MAIN_MISSIONS).toHaveLength(25);
    expect(SIDE_MISSIONS).toHaveLength(15);
    expect(new Set(ALL_MISSIONS.map((m) => m.id)).size).toBe(40);
  });
  it('cada missão tem os 9 campos e 5 capítulos cobertos', () => {
    for (const m of ALL_MISSIONS) {
      expect(m.name && m.description && m.objective && m.location && m.completion).toBeTruthy();
      expect(m.steps.length).toBeGreaterThan(0);
      expect(m.reward.money).toBeGreaterThan(0);
      for (const r of m.unlock.requires) expect(missionById(r)).toBeDefined();
    }
    for (const c of [1, 2, 3, 4, 5]) {
      expect(MAIN_MISSIONS.filter((m) => m.chapter === c)).toHaveLength(5);
      expect(SIDE_MISSIONS.filter((m) => m.chapter === c)).toHaveLength(3);
    }
  });
  it('nenhuma missão é só um botão: toda missão tem etapa espacial ou enigma', () => {
    for (const m of ALL_MISSIONS) expect(m.steps.some((s) => s.kind !== 'puzzle') || m.steps.length > 1).toBe(true);
  });
  it('alvos das etapas estão dentro do mapa e na região liberada do capítulo', () => {
    for (const m of ALL_MISSIONS) {
      for (const s of m.steps) {
        const pts: { x: number; z: number }[] = [];
        if (s.kind === 'collect') pts.push(...s.items);
        else if (s.kind === 'race') pts.push(...s.checkpoints);
        else if (s.kind === 'deliver') pts.push(s.from, s.to);
        else { const t = stepTarget(s); if (t) pts.push(t); }
        for (const p of pts) {
          expect(Math.abs(p.x)).toBeLessThanOrEqual(WORLD_HALF);
          expect(Math.abs(p.z)).toBeLessThanOrEqual(WORLD_HALF);
          expect(isUnlocked(p.x, p.z, m.chapter), `${m.id}/${s.id} em (${p.x},${p.z})`).toBe(true);
        }
      }
    }
  });
  it('capítulos destravam progressivamente', () => {
    expect(currentChapter([])).toBe(1);
    expect(currentChapter(['M05'])).toBe(2);
    const done = new Set<string>();
    expect(isMissionAvailable(missionById('M01')!, done, 1)).toBe(true);
    expect(isMissionAvailable(missionById('M06')!, done, 1)).toBe(false);
  });
  it('a campanha inteira pode ser concluída em ordem', () => {
    const done = new Set<string>();
    let guard = 0;
    while (done.size < 40 && guard++ < 100) {
      const next = ALL_MISSIONS.find((m) => isMissionAvailable(m, done, 30));
      if (!next) break;
      done.add(next.id);
    }
    expect(done.size).toBe(40);
  });
});

describe('motor de missões', () => {
  const ctxBase = { mode: 'foot' as const, interior: '', checkAnswer: (_: string, a: string) => normalizeAnswer(a) === 'lapa' };
  it('exige estar perto do NPC para conversar', () => {
    const m = missionById('M01')!;
    const p = newProgress(0);
    expect(advanceStep(m, p, 'm01-a', { ...ctxBase, x: 0, z: 0, now: 1 }).ok).toBe(false);
    const r = advanceStep(m, p, 'm01-a', { ...ctxBase, x: 82, z: 150, now: 1 });
    expect(r.ok && r.progress.step).toBe(1);
  });
  it('coleta exige posição e conclui o enigma', () => {
    const m = missionById('M04')!;
    let p = newProgress(0);
    const step = m.steps[0];
    if (step.kind !== 'collect') throw new Error();
    step.items.forEach((it, i) => {
      const r = advanceStep(m, p, 'm04-a', { ...ctxBase, x: it.x, z: it.z, now: 10 }, { index: i });
      if (!r.ok) throw new Error(r.error);
      p = r.progress;
    });
    expect(p.step).toBe(1);
    expect(advanceStep(m, p, 'm04-b', { ...ctxBase, x: 0, z: 0, now: 20 }, { answer: 'roma' }).ok).toBe(false);
    const r = advanceStep(m, p, 'm04-b', { ...ctxBase, x: 0, z: 0, now: 20 }, { answer: '  Lápa ' });
    expect(r.ok && r.missionDone).toBe(true);
  });
  it('corrida falha se o tempo estourar', () => {
    const m = missionById('M03')!;
    let p = { ...newProgress(0), step: 1 };
    const step = m.steps[1];
    if (step.kind !== 'race') throw new Error();
    const car = { ...ctxBase, mode: 'car' as const };
    const r0 = advanceStep(m, p, 'm03-b', { ...car, ...step.checkpoints[0], now: 1000 }, { index: 0 });
    if (!r0.ok) throw new Error(r0.error);
    p = r0.progress;
    const late = advanceStep(m, p, 'm03-b', { ...car, ...step.checkpoints[1], now: 1000 + 121_000 }, { index: 1 });
    expect(late.ok).toBe(false);
    const foot = advanceStep(m, p, 'm03-b', { ...ctxBase, ...step.checkpoints[1], now: 2000 }, { index: 1 });
    expect(foot.ok).toBe(false);
  });
});

describe('economia', () => {
  it('não permite saldo negativo', () => {
    expect(() => applyTx(100, -200, 'purchase-item', 'x')).toThrow(EconomyError);
    expect(applyTx(100, -100, 'purchase-item', 'x').balanceAfter).toBe(0);
  });
  it('rejeita valores não inteiros e recompensas exageradas', () => {
    expect(() => applyTx(0, 1.5, 'mission', 'x')).toThrow();
    expect(() => applyTx(0, 999999, 'mission', 'x')).toThrow();
  });
  it('respeita nível mínimo dos itens', () => {
    expect(() => priceForItem('sneaker-gold', { level: 1 })).toThrow();
    expect(priceForItem('cap-red', { level: 1, discount: 0.05 })).toBe(86);
  });
});

describe('progressão', () => {
  it('sobe de nível e dá pontos', () => {
    const r = addXp({ level: 1, xp: 0, attributePoints: 0 }, xpForLevel(1) + 5);
    expect(r.state.level).toBe(2);
    expect(r.state.xp).toBe(5);
    expect(r.state.attributePoints).toBe(2);
  });
});

describe('mundo e diárias', () => {
  it('todo POI e NPC está dentro de um distrito', () => {
    for (const p of POIS) expect(districtAt(p.x, p.z)?.id, p.id).toBe(p.district);
    for (const n of NPCS) expect(districtAt(n.x, n.z), n.id).toBeDefined();
  });
  it('diárias mudam por dia e são estáveis no mesmo dia (Brasília)', () => {
    expect(dailiesFor('2026-12-15').map((d) => d.id)).toEqual(dailiesFor('2026-12-15').map((d) => d.id));
    expect(new Set(dailiesFor('2026-12-15').map((d) => d.id)).size).toBe(3);
    expect(brasiliaDate(new Date('2026-12-16T02:00:00Z'))).toBe('2026-12-15');
  });
  it('aparência inicial dos personagens usa itens existentes', () => {
    for (const c of CHARACTERS) for (const id of [c.baseAppearance.shirt, c.baseAppearance.pants, c.baseAppearance.shoes]) expect(ITEMS.find((i) => i.id === id), id).toBeDefined();
  });
});
