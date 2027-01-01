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
const TABS_DIV_OPEN = /<div\b[^>]*\bclass=["'][^"']*\btabs\b[^"']*["'][^>]*>/gi;
const DIV_TAG = /<div\b[^>]*>|<\/div>/gi;
// O Cifra Club junta a linha de acordes e a de letra abaixo dela num único <div>, separadas por um
// \n cru logo depois do último acorde (às vezes com algo como "2x" entre o </b> e o \n): sem isso,
// os dois viram uma linha só (acorde some da contagem, vira "lyric" por ter palavra junto). Vira
// quebra de verdade, como </div>/<br>. Não casa quando o que segue é outro acorde (<b>): aí o \n só
// separa dois acordes por formatação do HTML, vira espaço como o \n cru solto de sempre (ver abaixo).
const CHORD_LINE_BREAK = /(<\/b>)([^<]*)[\r\n]+(?!\s*<b\b)/gi;
// \n\n+ cru dentro de um único <div> sem acorde (ex.: "Afinação: ...\n\n[Intro]") também é quebra de
// verdade: só um \n cru simples solto no meio de uma frase vira espaço (ver o replace mais abaixo).
const PARAGRAPH_BREAK = /[\r\n]{2,}(?!\s*<b\b)/g;
const BREAK_MARK = '\u0000';

function decodeEntity(match: string, body: string): string {
  if (body.startsWith('#')) {
    const hex = body[1] === 'x' || body[1] === 'X';
    const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match; // NaN cai aqui e devolve o original
  }
  return NAMED_ENTITIES.get(body.toLowerCase()) ?? match;
}

// Acha o </div> que fecha de verdade o <div class="...tabs..."> que começa em `from` (posição logo
// depois do `>` da tag de abertura), contando aninhamento: o primeiro </div> que aparece pode ser de
// uma <div> aninhada dentro do bloco (ex. de um anúncio), não o fechamento do bloco. -1 se não fecha.
function findMatchingDivClose(html: string, from: number): number {
  let depth = 1;
  DIV_TAG.lastIndex = from;
  let m: RegExpExecArray | null;
  while ((m = DIV_TAG.exec(html))) {
    if (m[0][1] === '/') {
      depth -= 1;
      if (depth === 0) return m.index + m[0].length;
    } else {
      depth += 1;
    }
  }
  return -1;
}

// Remove cada bloco de tablatura inteiro (tag de abertura até o </div> balanceado), com eventuais
// acordes dentro (já repetidos na letra): não é "letra com acordes" (pedido da pessoa).
function stripTabsDivs(html: string): string {
  let result = '';
  let cursor = 0;
  TABS_DIV_OPEN.lastIndex = 0;
  let open: RegExpExecArray | null;
  while ((open = TABS_DIV_OPEN.exec(html))) {
    result += html.slice(cursor, open.index);
    const end = findMatchingDivClose(html, TABS_DIV_OPEN.lastIndex);
    cursor = end === -1 ? html.length : end;
    TABS_DIV_OPEN.lastIndex = cursor;
  }
  return result + html.slice(cursor);
}

// Texto puro passa direto (só sem ZW/nbsp). Se há tag, converte para texto de cifra:
// bloco de tablatura some inteiro; </div>, </p>, <br> viram quebra de linha; \n cru colado a essas
// tags é ignorado; \n cru logo após acorde ou em sequência de 2+ (fora de uma linha de acordes)
// também vira quebra de verdade; \n cru solto no meio de texto vira espaço (senão cola as
// palavras); demais tags saem.
export function htmlToText(input: string): string {
  let text = input;
  if (HTML_TAG.test(text)) {
    text = stripTabsDivs(text)
      .replace(BREAK_BEFORE_NL, '$1')
      .replace(BREAK_AFTER_NL, '')
      .replace(CHORD_LINE_BREAK, `$1$2${BREAK_MARK}`)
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
