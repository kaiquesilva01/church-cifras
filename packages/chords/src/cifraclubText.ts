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
// Bloco de tablatura (diagrama de cordas: "E|--0--0--|"): o Cifra Club marca com esta classe.
// Removido inteiro (com eventuais acordes dentro, já repetidos na letra): não é "letra com acordes".
const TABS_DIV = /<div\b[^>]*\bclass=["'][^"']*\btabs\b[^"']*["'][^>]*>[\s\S]*?<\/div>/gi;
// O Cifra Club junta a linha de acordes e a de letra abaixo dela num único <div>, separadas por um
// \n cru logo após o </b> do último acorde: sem isso, os dois viram uma linha só (acorde some da
// contagem, vira "lyric" por ter palavra junto). Vira uma quebra de verdade, como </div>/<br>.
// Não casa quando o \n separa só dois acordes (o próximo </b> é outro <b>): aí é o mesmo caso de
// "\n cru solto" de sempre (sobra de formatação do HTML), viram espaço (não cola os dois tokens).
const CHORD_LINE_BREAK = /(<\/b>)[\r\n]+(?!\s*<b\b)/gi;
// \n\n+ cru dentro de um único <div> (ex.: "Afinação: ...\n\n[Intro]") também é quebra de verdade:
// só uma linha perdida no meio de uma frase usa \n cru simples para virar espaço (ver abaixo).
const PARAGRAPH_BREAK = /[\r\n]{2,}/g;
const BREAK_MARK = '\u0000';

function decodeEntity(match: string, body: string): string {
  if (body.startsWith('#')) {
    const hex = body[1] === 'x' || body[1] === 'X';
    const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match; // NaN cai aqui e devolve o original
  }
  return NAMED_ENTITIES.get(body.toLowerCase()) ?? match;
}

// Texto puro passa direto (só sem ZW/nbsp). Se há tag, converte para texto de cifra:
// bloco de tablatura some inteiro; </div>, </p>, <br> viram quebra de linha; \n cru colado a essas
// tags é ignorado; \n cru logo após </b> (acorde) ou em sequência de 2+ (parágrafo) também vira
// quebra de verdade; \n cru solto no meio de texto vira espaço (senão cola as palavras); demais
// tags saem.
export function htmlToText(input: string): string {
  let text = input;
  if (HTML_TAG.test(text)) {
    text = text
      .replace(TABS_DIV, '')
      .replace(BREAK_BEFORE_NL, '$1')
      .replace(BREAK_AFTER_NL, '')
      .replace(CHORD_LINE_BREAK, `$1${BREAK_MARK}`)
      .replace(PARAGRAPH_BREAK, BREAK_MARK)
      .replace(/[\r\n]+/g, ' ')
      .replace(new RegExp(BREAK_MARK, 'g'), '\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(div|p|li|h[1-6])\s*>/gi, '\n')
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, decodeEntity);
  }
  return stripInvisible(text).replace(/\r\n?/g, '\n');
}
