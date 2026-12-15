/**
 * Respostas dos enigmas — SOMENTE no servidor (nunca empacotado no cliente).
 * Cada etapa aceita uma ou mais respostas (comparadas após normalização: minúsculas, sem acento).
 */
import { normalizeAnswer } from '@gbj/shared';

const ANSWERS: Record<string, string[]> = {
  'm04-b': ['lapa'],
  'm05-d': ['lapa', 'centro', 'centro e lapa'],
  'm07-b': ['azul amarelo verde vermelho'],
  'm09-b': ['1723'],
  'm14-b': ['maracana', 'estadio maracana', 'o maracana'],
  'm19-b': ['cristo redentor', 'o cristo redentor'],
  'm22-b': ['pao de acucar', 'o pao de acucar'],
  'm23-b': ['32'],
  'm24-c': ['70', 'setenta'],
  's15-b': ['mapa', 'um mapa', 'o mapa'],
};

export function checkAnswer(stepId: string, answer: string): boolean {
  const list = ANSWERS[stepId];
  if (!list) return false;
  const a = normalizeAnswer(answer ?? '');
  return list.some((x) => normalizeAnswer(x) === a);
}

export const PUZZLE_STEP_IDS = Object.keys(ANSWERS);
