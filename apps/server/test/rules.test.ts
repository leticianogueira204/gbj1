import { describe, it, expect } from 'vitest';
import { ALL_MISSIONS } from '@gbj/shared';
import { checkAnswer, PUZZLE_STEP_IDS } from '../src/services/puzzleAnswers';
import { filterChat } from '../src/services/chatFilter';

describe('enigmas', () => {
  it('todo enigma das missões tem resposta no servidor', () => {
    const ids = ALL_MISSIONS.flatMap((m) => m.steps.filter((s) => s.kind === 'puzzle').map((s) => s.id));
    for (const id of ids) expect(PUZZLE_STEP_IDS, id).toContain(id);
  });
  it('aceita variações de acento e caixa', () => {
    expect(checkAnswer('m22-b', 'PÃO DE AÇÚCAR')).toBe(true);
    expect(checkAnswer('m09-b', '1732')).toBe(false);
  });
});

describe('filtro de chat', () => {
  it('bloqueia links, e-mails, telefones e endereços', () => {
    expect(filterChat('entra em www.site.com').ok).toBe(false);
    expect(filterChat('meu email a@b.com').ok).toBe(false);
    expect(filterChat('liga 21987654321').ok).toBe(false);
    expect(filterChat('moro na rua das flores 123').ok).toBe(false);
  });
  it('censura palavrões e deixa mensagens normais', () => {
    expect(filterChat('que merda').text).not.toMatch(/merda/);
    expect(filterChat('Bora jogar!')).toEqual({ ok: true, text: 'Bora jogar!' });
  });
});
