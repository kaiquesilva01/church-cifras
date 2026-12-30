// Caracteres invisíveis e espaço não quebrável não aparecem na cifra e desalinham os acordes.
export function stripInvisible(input: string): string {
  return input.replace(/\u200B/g, '').replace(/\u00A0/g, ' ');
}

const NAMED_ENTITIES = new Map<string, string>([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', ' '],
]);
const HTML_TAG = /<\/?[a-z][^>]*>/i;
// Tags que já geram quebra de linha: \n cru colado nelas é formatação do HTML, não conteúdo.
const BREAK_TAG = '<\\/?(?:div|p|li|h[1-6]|br)\\b[^>]*>';
const BREAK_BEFORE_NL = new RegExp(`(${BREAK_TAG})[\\r\\n]+`, 'gi');
const BREAK_AFTER_NL = new RegExp(`[\\r\\n]+(?=${BREAK_TAG})`, 'gi');

function decodeEntity(match: string, body: string): string {
  if (body.startsWith('#')) {
    const hex = body[1] === 'x' || body[1] === 'X';
    const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match; // NaN cai aqui e devolve o original
  }
  return NAMED_ENTITIES.get(body.toLowerCase()) ?? match;
}

// Texto puro passa direto (só sem ZW/nbsp). Se há tag, converte para texto de cifra:
// </div>, </p>, <br> viram quebra de linha; \n cru colado a essas tags é ignorado;
// \n cru no meio de texto vira espaço (senão cola as palavras); demais tags saem.
export function htmlToText(input: string): string {
  let text = input;
  if (HTML_TAG.test(text)) {
    text = text
      .replace(BREAK_BEFORE_NL, '$1')
      .replace(BREAK_AFTER_NL, '')
      .replace(/[\r\n]+/g, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(div|p|li|h[1-6])\s*>/gi, '\n')
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, decodeEntity);
  }
  return stripInvisible(text).replace(/\r\n?/g, '\n');
}
