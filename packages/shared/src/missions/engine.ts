/**
 * Motor de missões — puro e determinístico. O SERVIDOR chama `advanceStep` com a posição
 * que ele mesmo conhece do jogador; o cliente só envia a intenção.
 */
import type { Mission, MissionStep } from './types';
import type { MissionProgress } from '../protocol';
import { poiById } from '../world/map';
import { npcById } from './npcs';

export interface StepContext {
  x: number;
  z: number;
  mode: 'foot' | 'car' | 'moto';
  interior: string;
  now: number; // ms
  checkAnswer: (stepId: string, answer: string) => boolean;
}

export interface StepInput {
  index?: number;
  answer?: string;
  score?: number;
}

export type StepResult =
  | { ok: true; progress: MissionProgress; missionDone: boolean; stepDone: boolean }
  | { ok: false; error: string; progress?: MissionProgress };

const TOL = 4; // tolerância de distância (lag de rede)

export function normalizeAnswer(s: string) {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function newProgress(now: number): MissionProgress {
  return { status: 'active', step: 0, collected: [], startedAt: now, stepStartedAt: now };
}

/** Posição-alvo de uma etapa (para GPS e marcadores). */
export function stepTarget(step: MissionStep, progress?: MissionProgress): { x: number; z: number } | null {
  switch (step.kind) {
    case 'goto':
    case 'shelter':
      return { x: step.x, z: step.z };
    case 'talk': {
      const n = npcById(step.npc);
      return n ? { x: n.x, z: n.z } : null;
    }
    case 'enter': {
      const p = poiById(step.poi);
      return { x: p.x, z: p.z };
    }
    case 'collect': {
      const next = step.items.findIndex((_, i) => !progress?.collected.includes(i));
      return next >= 0 ? step.items[next] : null;
    }
    case 'race': {
      const i = progress?.collected.length ?? 0;
      return step.checkpoints[Math.min(i, step.checkpoints.length - 1)];
    }
    case 'deliver':
      return (progress?.collected.length ?? 0) === 0 ? step.from : step.to;
    default:
      return null;
  }
}

const near = (ctx: StepContext, x: number, z: number, r: number) => Math.hypot(ctx.x - x, ctx.z - z) <= r + TOL;

export function advanceStep(mission: Mission, prog: MissionProgress, stepId: string, ctx: StepContext, input: StepInput = {}): StepResult {
  if (prog.status === 'done') return { ok: false, error: 'Missão já concluída' };
  const step = mission.steps[prog.step];
  if (!step) return { ok: false, error: 'Etapa inválida' };
  if (step.id !== stepId) return { ok: false, error: 'Etapa fora de ordem' };

  const p: MissionProgress = { ...prog, collected: [...prog.collected] };
  let stepDone = false;

  switch (step.kind) {
    case 'goto':
      if (step.vehicle && ctx.mode === 'foot') return { ok: false, error: 'Use um veículo' };
      if (!near(ctx, step.x, step.z, step.radius ?? 12)) return { ok: false, error: 'Você ainda não chegou ao local' };
      stepDone = true;
      break;
    case 'talk': {
      const n = npcById(step.npc);
      if (!n) return { ok: false, error: 'NPC desconhecido' };
      if (!near(ctx, n.x, n.z, 6)) return { ok: false, error: `Chegue perto de ${n.name}` };
      stepDone = true;
      break;
    }
    case 'enter': {
      const poi = poiById(step.poi);
      if (ctx.interior !== step.poi && !near(ctx, poi.x, poi.z, 14)) return { ok: false, error: `Entre em ${poi.name}` };
      stepDone = true;
      break;
    }
    case 'collect': {
      const i = input.index ?? -1;
      const item = step.items[i];
      if (!item) return { ok: false, error: 'Item inválido' };
      if (p.collected.includes(i)) return { ok: false, error: 'Já coletado' };
      if (!near(ctx, item.x, item.z, 4)) return { ok: false, error: 'Muito longe do item' };
      p.collected.push(i);
      stepDone = p.collected.length >= step.items.length;
      break;
    }
    case 'puzzle': {
      const ans = input.answer ?? '';
      if (!ctx.checkAnswer(step.id, ans)) return { ok: false, error: 'Resposta incorreta. Tente de novo!' };
      stepDone = true;
      break;
    }
    case 'race': {
      const i = input.index ?? -1;
      if (step.vehicle === 'foot' && ctx.mode !== 'foot') return { ok: false, error: 'Esta prova é a pé' };
      if (step.vehicle === 'car' && ctx.mode === 'foot') return { ok: false, error: 'Esta prova exige um veículo' };
      if (p.collected.length === 0 && i === 0) p.stepStartedAt = ctx.now; // largada
      if (i !== p.collected.length) return { ok: false, error: 'Ponto fora de ordem' };
      const cp = step.checkpoints[i];
      if (!cp || !near(ctx, cp.x, cp.z, 15)) return { ok: false, error: 'Fora do ponto de controle' };
      if (i > 0 && ctx.now - p.stepStartedAt > step.timeLimit * 1000) {
        p.collected = [];
        p.stepStartedAt = ctx.now;
        return { ok: false, error: 'Tempo esgotado! Volte ao primeiro ponto para tentar de novo.', progress: p };
      }
      p.collected.push(i);
      stepDone = p.collected.length >= step.checkpoints.length;
      break;
    }
    case 'deliver': {
      const i = input.index ?? -1;
      if (i === 0) {
        if (!near(ctx, step.from.x, step.from.z, 10)) return { ok: false, error: 'Vá até o ponto de coleta' };
        p.collected = [0];
        p.stepStartedAt = ctx.now;
        break;
      }
      if (i !== 1 || p.collected.length !== 1) return { ok: false, error: 'Pegue a encomenda primeiro' };
      if (!near(ctx, step.to.x, step.to.z, 10)) return { ok: false, error: 'Vá até o destino' };
      if (ctx.now - p.stepStartedAt > step.timeLimit * 1000) {
        p.collected = [];
        return { ok: false, error: 'Tempo esgotado! Pegue a encomenda de novo.', progress: p };
      }
      p.collected.push(1);
      stepDone = true;
      break;
    }
    case 'minigame': {
      const score = input.score ?? 0;
      if (score < step.target) return { ok: false, error: `Faça pelo menos ${step.target} pontos` };
      // anti-trapaça simples: cada ponto leva tempo mínimo
      const minMs = step.target * (step.game === 'arcade-runner' ? 20 : 400);
      if (ctx.now - p.stepStartedAt < minMs) return { ok: false, error: 'Pontuação impossível' };
      stepDone = true;
      break;
    }
    case 'shelter': {
      if (!near(ctx, step.x, step.z, 15)) return { ok: false, error: 'Chegue ao abrigo' };
      if (ctx.now - p.stepStartedAt > step.timeLimit * 1000) {
        p.stepStartedAt = ctx.now;
        return { ok: false, error: 'A tempestade te pegou! Tente de novo.', progress: p };
      }
      stepDone = true;
      break;
    }
  }

  if (stepDone) {
    p.step += 1;
    p.collected = [];
    p.stepStartedAt = ctx.now;
  }
  const missionDone = p.step >= mission.steps.length;
  if (missionDone) {
    p.status = 'done';
    p.completedAt = ctx.now;
  }
  return { ok: true, progress: p, missionDone, stepDone };
}
