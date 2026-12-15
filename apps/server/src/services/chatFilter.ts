/**
 * Filtro de chat adequado à idade. Bloqueia palavrões comuns, links, telefones,
 * e-mails e tentativas de compartilhar endereço/dados pessoais.
 */
const BAD = [
  'merda', 'porra', 'caralho', 'puta', 'bosta', 'cacete', 'foda', 'fdp', 'vsf', 'pqp', 'idiota', 'otario', 'burro',
  'imbecil', 'retardado', 'viado', 'arrombado', 'cu', 'buceta', 'piroca', 'pinto', 'sexo', 'droga', 'maconha',
];

const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface FilterResult {
  ok: boolean;
  text: string;
  reason?: string;
}

export function filterChat(raw: string): FilterResult {
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
  if (!text) return { ok: false, text, reason: 'Mensagem vazia' };
  const plain = strip(text);
  if (/(https?:\/\/|www\.|\.com|\.br\b)/i.test(plain)) return { ok: false, text, reason: 'Links não são permitidos' };
  if (/\S+@\S+\.\S+/.test(plain)) return { ok: false, text, reason: 'Não compartilhe e-mails' };
  if (/(\d[\s.-]?){8,}/.test(plain)) return { ok: false, text, reason: 'Não compartilhe números de telefone ou documentos' };
  if (/\b(rua|avenida|av\.?|apto|apartamento|cep)\b.*\d/.test(plain)) return { ok: false, text, reason: 'Não compartilhe endereços' };
  let clean = text;
  for (const w of BAD) {
    const re = new RegExp(`\\b${w}\\b`, 'gi');
    if (re.test(plain)) clean = strip(clean).replace(re, '*'.repeat(w.length));
  }
  return { ok: true, text: clean };
}
