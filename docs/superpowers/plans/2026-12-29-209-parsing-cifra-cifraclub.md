# Parsing e formatação do texto do Cifra Club: plano de implementação (#209)

> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos. Cada tarefa começa pelo teste (TDD). Passos com checkbox (`- [ ]`) para acompanhamento.

**Goal:** função pura que recebe o tom, o capotraste (opcional) e o corpo `<pre>` de uma página do Cifra Club, em texto puro ou HTML residual, e devolve o texto no formato `Tom: / Capotraste: / [Seção] ...`, sem `\u200B` e com a ambiguidade acorde-vs-palavra resolvida por heurística documentada.

**Architecture:** módulos puros novos em `packages/chords/src/` (prefixo `cifraclub`), reaproveitando `parseChord` (`chord.ts`) e `parseKey` (`keys.ts`). Nenhum I/O, nenhuma dependência nova.

**Tech Stack:** TypeScript `strict` (`noUncheckedIndexedAccess`, target ES2022), Vitest 5 (`packages/chords`).

**Issue:** #209, "Parte de #205". Spec: `docs/superpowers/specs/2026-11-13-church-cifras-design.md` §6.2 (pacote `@cifras/chords`) e §8 (estrutura do repositório). Análise Agêntica da #205: critérios 3 e 4, e o risco "ambiguidade acorde-vs-palavra".

**Dono:** `backend-dev` (dono de `packages/chords`, conforme `AGENTS.md`). Nenhum arquivo de `apps/` é tocado.

---

## 1. Contexto

A #205 quer importar cifras do Cifra Club. A #209 é a parte pura dessa importação: transformar o texto bruto da página em texto normalizado. A busca, a extração da página, o colapso de estrofes (`xN`), a transposição e a UI ficam nas #210 a #215.

Fora do escopo desta entrega, de propósito:
- colapso de estrofes repetidas em `xN` (#210). Rótulos como `(2x)` ficam como estão;
- transposição ao remover o capotraste (#211). Esta entrega só expõe o tom como `Key` e a classificação das linhas, para a #211 usar;
- qualquer rede, Firebase ou UI.

## 2. Escolha de local e de interface

**Onde mora: `packages/chords`, em módulos novos `src/cifraclub*.ts`.**
- O spec (§8) define o pacote como o núcleo de acordes, e a heurística de acorde é exatamente o que ele já faz. Um pacote novo (`packages/cifraclub-import`) exigiria workspace, `package.json`, `tsconfig` e `vitest.config` próprios, e duplicaria `parseChord`, ou obrigaria a exportá-lo de `chords`. Isso contraria o spec sem ganho.
- A função depende só de `chord.ts`, `keys.ts` e do tipo `Key`. Não importa nada de `lines.ts` (que é do fluxo de PDF e tem tipos de PDF).

Proposta explícita de mudança: nenhuma no spec. A decisão cabe no pacote existente.

**Interface pública** (em `packages/chords/src/cifraclub.ts`, reexportada por `index.ts`). A declaração completa está só na Tarefa 5; aqui, o resumo:

- `formatCifraClub(input: CifraClubInput): CifraClubText`.
- `CifraClubInput`: `tone?`, `capo?` (textContent ou HTML residual de `button[data-anchor="--chord-tone"]` e `button[data-anchor="--chord-capo"]`; capo ausente quando não há capotraste) e `body` (textContent ou HTML de `#chordPage article pre`).
- `CifraClubText`: `text` (formato final, sem `\u200B`), `tone`, `key` (`Key | null`, tônica do tom), `capo`, `lines` (`ClassifiedLine[]` do corpo, para #210 e #211, ver §4) e `warnings`.
- `CifraClubWarning`: `'missing-tone' | 'unknown-key' | 'missing-body' | 'ambiguous-line'`.

## 3. Formato de saída

Exemplo (sintético, ver §6):

```
Tom: Bb (com forma de G)
Capotraste: 3ª casa

[Intro] G  C9  Em7  D

[Primeira Parte]

G                    C9
  Um caminho novo se abre à frente
```

Regras:
- Linha `Tom: <tom>` com um espaço depois dos dois-pontos. O exemplo da #205 mostra dois espaços, mas o formato escrito no mesmo corpo é `Tom: <tom>` (e o snippet da própria #205 gera `Tom: ${tom}`), então usamos um espaço. Registrar isto no PR.
- Linha `Capotraste: <capo>` só quando o capotraste existe.
- Uma linha em branco separa o cabeçalho do corpo.
- Cada `[Seção]` tem uma linha em branco antes (exceto a primeira) e uma depois, mesmo quando há acordes na mesma linha (`[Intro] G  C9`).
- Linhas em branco repetidas viram uma só. Sem linha em branco no início ou no fim.
- A indentação de cada linha é preservada (alinhamento acorde/sílaba). Só espaços à direita são removidos.
- `\u200B` é removido em todo lugar, inclusive dentro de palavras. `\u00A0` vira espaço comum.

## 4. Heurística acorde-vs-palavra

Cada linha, depois de `trimEnd`, é classificada assim:

1. **blank**: linha vazia ou só com espaços.
2. **section**: começa com `[Nome]` e o conteúdo entre colchetes não é um acorde (`[Am]` é acorde, `[Refrão 1]` é seção).
3. Senão, separa em tokens por espaço. Cada token é:
   - **chord**: `parseChord(token)` aceita o token inteiro (`C7(b9)`, `(A9)`), ou aceita o núcleo depois de tirar `(`/`[` do início e `)`/`]` do fim (`(G`, `D)`, `[Am]`);
   - **label**: núcleo vazio, pontuação `-`, `–`, `|`, `/`, contador `2x`/`x2`, ou rótulo `Intro:` (`\p{L}+:`);
   - **word**: qualquer outro.
4. Se algum token é **word**, a linha é **lyric**. Isso inclui linha com acorde e palavra juntos (`G Oi`): o acorde não é detectado e a linha sai como está, sem erro.
5. Se só há **label** (sem acorde), a linha é **label** (`(2x)`, `x2`), mantida como está.
6. Se há acordes e nenhuma palavra, a linha é **chords**, salvo o caso ambíguo do item 7.
7. **Ambiguidade A/E:** se a linha tem exatamente um acorde e ele é `A` ou `E` (sem qualidade; parênteses em volta, como `(E)`, não mudam nada, são tirados antes da checagem), ela é **ambígua**. Provisoriamente vira **lyric**, e `classifyBody` a resolve: vira **chords** se a linha imediatamente abaixo é **lyric**; senão continua **lyric**. Linha com dois acordes (`A   E`) não é ambígua: é **chords**.

Ao resolver uma ambígua, o resultado `ambiguous: true` é mantido, e `formatCifraClub` acrescenta `ambiguous-line` aos avisos. O texto de saída não muda com a resolução: a linha sai igual. A classificação importa para as próximas entregas (#211 precisa saber quais tokens transpor).

**Limites conhecidos (registrar no PR):**
- Uma letra que é só `A` ou `E` em linha isolada, seguida de letra, vira acorde. Se a letra for a palavra, ela aparece como acorde na transposição (#211). Mitigação: aviso `ambiguous-line`.
- Uma linha de acordes sem linha de letra embaixo e com `A`/`E` sozinho fica como letra, com aviso.
- Acorde colado em palavra (`G Oi`, `Amor` sem espaço) não é detectado.
- Palavras em português que casam com a gramática de acorde: nenhuma das comuns (`Da`, `Do`, `Bem`, `Eu`, `Sol`, `Sim`, `Mi`, `Lá` etc.) casa, verificado contra a regex de `chord.ts`. Só `A` e `E` são ambíguas.
- Entrada HTML: a quebra de linha vem só de `</div>`, `<br>` e `</p>`. `\n` cru entre tags é espaço (ignorado); assim, `<div>a</div>\n<div>b</div>` não vira linha em branco.
- Tabulação não é expandida (a `<pre>` do site não usa, na prática).

## 5. Tarefas

Dono de todas: `backend-dev`. Fluxo de cada tarefa: teste escrito e rodando em vermelho, código, teste verde.

### Tarefa 0: preparar o ambiente (sem TDD)

Arquivos: nenhum.

- [ ] Rodar `npm ci` na raiz da worktree (não há `node_modules` nesta worktree).
- [ ] Rodar `npm test -w @cifras/chords` e confirmar baseline verde antes de mexer. Se não estiver verde, parar e reportar ao orquestrador.

### Tarefa 1: fixtures sintéticas

Arquivos:
- Criar: `packages/chords/src/__tests__/cifraclubFixtures.ts`

Letra inventada para teste, sem relação com música real (direitos autorais). Não copiar letra de nenhuma música.

- [ ] Criar o arquivo com o conteúdo abaixo. A `BODY_LINES` é o `textContent` (com `\u200B` espalhados); `EXPECTED_FULL` é a saída exata com capotraste.

```ts
// Letra inventada para teste. Não é música real: sem direitos autorais.
export const ZW = '\u200B';

export const TONE = 'Bb (com forma de G)';
export const CAPO = '3ª casa';

// textContent do <pre>, linha a linha. ZW espalhados, inclusive dentro de palavra.
export const BODY_LINES: string[] = [
  `${ZW}[Intro] G  C9  Em7  D`,
  '',
  `${ZW}[Primeira Parte]`,
  '',
  `${ZW}G                    C9`,
  `${ZW}  Um caminho novo se abre à frente`,
  'Em7                  D',
  `  Eu sigo com passos fir${ZW}mes e leves`,
  '',
  '[Refrão]',
  '',
  'A                    E',
  '  Canto um hino de alegria',
  'E',
  '  Somos um só povo em oração',
];

export const BODY_TEXT = BODY_LINES.join('\n');

// Mesmo conteúdo em HTML residual: cada linha inteira envolvida numa <div>. Não há <b> nos
// acordes: a fixture não separa os acordes. Cobrir <b> é feito nos testes de htmlToText (Tarefa 2).
// Sem \n entre as <div>, porque o HTML real não tem quebra entre blocos.
export const BODY_HTML = BODY_LINES.map((l) => `<div>${l}</div>`).join('');

// Saída esperada para TONE + CAPO. Sem ZW, com a mesma indentação.
export const EXPECTED_FULL = [
  'Tom: Bb (com forma de G)',
  'Capotraste: 3ª casa',
  '',
  '[Intro] G  C9  Em7  D',
  '',
  '[Primeira Parte]',
  '',
  'G                    C9',
  '  Um caminho novo se abre à frente',
  'Em7                  D',
  '  Eu sigo com passos firmes e leves',
  '',
  '[Refrão]',
  '',
  'A                    E',
  '  Canto um hino de alegria',
  'E',
  '  Somos um só povo em oração',
].join('\n');
```

Nota para quem implementar: a linha `Em7                  D` está sem `ZW` de propósito (é o caso sem caractere invisível), e a linha `E` sozinha é o caso ambíguo.

### Tarefa 2: texto invisível e HTML residual (`cifraclubText`)

Grupo A (paralelo com a Tarefa 4).

Arquivos:
- Criar: `packages/chords/src/cifraclubText.test.ts`
- Criar: `packages/chords/src/cifraclubText.ts`

**Teste primeiro** (`cifraclubText.test.ts`). Casos:
- `stripInvisible` remove `\u200B` em qualquer posição (início, meio de palavra, fim): `'\u200BBa\u200Bla\u200B'` vira `'Bala'`.
- `stripInvisible` troca `\u00A0` por espaço comum: `'a\u00A0b'` vira `'a b'`.
- `htmlToText` com texto puro (sem tag) só remove `\u200B`: `'G   C9\n  Oi'` continua igual.
- HTML: `'<div><b>G</b>   <b>C9</b></div><div>  Um caminho</div>'` vira `'G   C9\n  Um caminho\n'`.
- Newline cru entre `<div>` é ignorado: `'<div>a</div>\n<div>b</div>'` vira `'a\nb\n'`.
- `<br>` vira quebra: `'<b>G</b><br><b>C9</b>'` vira `'G\nC9'`.
- Entidades (só em HTML): `'<b>a</b>&nbsp;b &amp; c&#8203;d'` vira `'a b & cd'`. O `&#8203;` some junto com o `\u200B`.
- Entidade desconhecida não quebra: `'<b>x</b>&foo;'` vira `'x&foo;'`.
- `htmlToText('a\r\nb')` vira `'a\nb'`.

Comando esperado antes do código: `npm test -w @cifras/chords -- cifraclubText` falhando (módulo não existe).

**Código depois** (`cifraclubText.ts`):

```ts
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

function decodeEntity(match: string, body: string): string {
  if (body.startsWith('#')) {
    const hex = body[1] === 'x' || body[1] === 'X';
    const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match; // NaN cai aqui e devolve o original
  }
  return NAMED_ENTITIES.get(body.toLowerCase()) ?? match;
}

// Texto puro passa direto (só sem ZW/nbsp). Se há tag, converte para texto de cifra:
// </div>, </p>, <br> viram quebra de linha; \n cru entre tags é ignorado; demais tags saem.
export function htmlToText(input: string): string {
  let text = input;
  if (HTML_TAG.test(text)) {
    text = text
      .replace(/[\r\n]+/g, '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(div|p|li|h[1-6])\s*>/gi, '\n')
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, decodeEntity);
  }
  return stripInvisible(text).replace(/\r\n?/g, '\n');
}
```

Nota: `NAMED_ENTITIES` é `Map` de propósito. Com objeto, `&constructor;` devolveria uma função do protótipo.

- [ ] Rodar `npm test -w @cifras/chords -- cifraclubText` e confirmar verde.

### Tarefa 3: tom e capotraste (`cifraclubHeader`)

Grupo B (depende da Tarefa 2, porque usa `htmlToText`).

Arquivos:
- Criar: `packages/chords/src/cifraclubHeader.test.ts`
- Criar: `packages/chords/src/cifraclubHeader.ts`

**Teste primeiro.** Os testes importam as fixtures da Tarefa 1 com este caminho (relativo ao arquivo de teste em `src/`):

```ts
import { CAPO, TONE } from './__tests__/cifraclubFixtures';
```

Casos:
- `parseHeader({ tone: TONE, capo: CAPO })` (fixtures): `tone` é `'Bb (com forma de G)'`, `key?.name` é `'Bb'`, `key?.minor` é `false`, `capo` é `'3ª casa'`, `warnings` é `[]`.
- Capotraste ausente (`capo` omitido) vira `capo: null`, sem aviso. O mesmo para `capo: ''` e `capo: '   '`.
- Tom com lixo invisível: `'\u200BBb\u00A0(com forma de G)\u200B'` vira `'Bb (com forma de G)'`.
- Tom com HTML residual: `'<b>Bb</b> (com forma de G)'` vira `'Bb (com forma de G)'`.
- Tom menor: `'Am'` vira `key.minor === true`, `key.name === 'Am'`.
- Tom ausente (`tone: null`, ou omitido): `tone: null`, `key: null`, `warnings: ['missing-tone']`.
- Tom não reconhecido (`'Xyz'`): `tone: 'Xyz'`, `key: null`, `warnings: ['unknown-key']`.

**Código depois** (`cifraclubHeader.ts`):

```ts
import { htmlToText } from './cifraclubText';
import { parseKey } from './keys';
import type { Key } from './keys';

export type HeaderWarning = 'missing-tone' | 'unknown-key';

export interface HeaderInput {
  tone?: string | null;
  capo?: string | null;
}

export interface HeaderResult {
  tone: string | null;
  key: Key | null;
  capo: string | null;
  warnings: HeaderWarning[];
}

// Raiz do tom no início: "Bb (com forma de G)" -> "Bb"; "Am" -> "Am".
const ROOT = /^[A-G][#b]?m?/;

function cleanField(value: string | null | undefined): string | null {
  const text = htmlToText(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return text === '' ? null : text;
}

export function parseHeader(input: HeaderInput): HeaderResult {
  const tone = cleanField(input.tone);
  const capo = cleanField(input.capo);
  if (tone === null) return { tone, key: null, capo, warnings: ['missing-tone'] };
  const root = ROOT.exec(tone)?.[0];
  const key = root === undefined ? null : parseKey(root);
  return { tone, key, capo, warnings: key === null ? ['unknown-key'] : [] };
}
```

- [ ] Rodar `npm test -w @cifras/chords -- cifraclubHeader` e confirmar verde.

### Tarefa 4: classificação de linhas (`cifraclubLines`)

Grupo A (paralelo com a Tarefa 2; não usa `cifraclubText`).

Arquivos:
- Criar: `packages/chords/src/cifraclubLines.test.ts`
- Criar: `packages/chords/src/cifraclubLines.ts`

**Teste primeiro.** `classifyLine` (uma linha):
- `'G  C9  Em7  D'` vira `chords`.
- `'( G  C9  Em7  D )'` vira `chords`.
- `'[Intro] G  C9  Em7  D'` vira `section`, com `text` igual à linha.
- `'[Refrão 1]'` vira `section`.
- `'[Am]'` vira `chords` (acorde entre colchetes não é seção).
- `'Agora eu volto com frutos'` vira `lyric`.
- `'E ainda estou aprendendo'` vira `lyric`. `E` sozinho com palavras depois não é ambíguo, é letra.
- `'  Há uma nova canção'` vira `lyric` e `text` mantém os dois espaços iniciais.
- `'(2x)'` e `'x2'` viram `label`.
- `'Intro: G D'` vira `chords` (rótulo com dois-pontos não é palavra).
- `''` e `'   '` viram `blank`.
- `'Dó Mi'` vira `lyric` (sílabas com acento não casam com acorde).

`classifyBody` (resolução de ambíguas, por linha vizinha imediata):
- `['A', '  Estou sonhando']`: `A` vira `chords` com `ambiguous: true`.
- `['E', '', '  Vamos']`: `E` continua `lyric` com `ambiguous: true` (vizinha imediata é vazia).
- `['(E)', '  Oi']`: `(E)` é tratado como `E`: vira `chords` com `ambiguous: true`.
- `['A                    E', '  Oi']`: não é ambígua (dois acordes), `chords`, `ambiguous: false`.
- `['  Vou com E', '', 'E', '  Somos']`: `E` vira `chords` (vizinha imediata é letra).
- Limite pinado: `['E', '  Estou aqui']` vira `chords` mesmo se a letra for a palavra "E" sozinha. O teste documenta o comportamento; não é um acerto.

**Código depois** (`cifraclubLines.ts`):

```ts
import { parseChord } from './chord';

export type LineKind = 'blank' | 'section' | 'chords' | 'label' | 'lyric';

export interface ClassifiedLine {
  kind: LineKind;
  /** Sem espaços à direita. A indentação fica (alinhamento acorde/sílaba). */
  text: string;
  /** Linha de uma só letra A/E: a classificação depende da linha de baixo (ver classifyBody). */
  ambiguous: boolean;
}

const AMBIGUOUS_CHORDS = new Set(['A', 'E']);
const SECTION = /^\[([^\]]+)\]/;
const COUNTER = /^(\d+x|x\d+)$/i;
const PUNCTUATION = /^[-–|/]+$/;
const LABEL_WORD = /^\p{L}+:$/u;

type TokenKind = 'chord' | 'label' | 'word';

// Tira parênteses e colchetes das pontas: `(G` -> `G`, `[Am]` -> `Am`, `(E)` -> `E`.
function stripBrackets(token: string): string {
  return token.replace(/^[(\[]+/, '').replace(/[)\]]+$/, '');
}

function classifyToken(token: string): TokenKind {
  if (parseChord(token)) return 'chord';
  const core = stripBrackets(token);
  if (core === '' || PUNCTUATION.test(core) || COUNTER.test(core) || LABEL_WORD.test(core)) {
    return 'label';
  }
  return parseChord(core) ? 'chord' : 'word';
}

export function classifyLine(raw: string): ClassifiedLine {
  const text = raw.trimEnd();
  const trimmed = text.trim();
  if (trimmed === '') return { kind: 'blank', text: '', ambiguous: false };
  const section = SECTION.exec(trimmed);
  if (section && parseChord(section[1]!) === null) {
    return { kind: 'section', text, ambiguous: false };
  }
  const tokens = trimmed.split(/\s+/);
  const kinds = tokens.map(classifyToken);
  if (kinds.includes('word')) return { kind: 'lyric', text, ambiguous: false };
  const chords = tokens.filter((_, i) => kinds[i] === 'chord');
  if (chords.length === 0) return { kind: 'label', text, ambiguous: false };
  if (chords.length === 1 && AMBIGUOUS_CHORDS.has(stripBrackets(chords[0]!))) {
    return { kind: 'lyric', text, ambiguous: true };
  }
  return { kind: 'chords', text, ambiguous: false };
}

// Linha ambígua vira acorde só quando a linha de baixo é letra (acorde fica acima da letra).
// Vizinho imediato, não "próximo não vazio": acorde e letra são vizinhos diretos na cifra.
export function classifyBody(rawLines: string[]): ClassifiedLine[] {
  const lines = rawLines.map(classifyLine);
  lines.forEach((line, i) => {
    if (line.ambiguous) line.kind = lines[i + 1]?.kind === 'lyric' ? 'chords' : 'lyric';
  });
  return lines;
}
```

Atenção: `classifyBody` lê `lines[i + 1].kind` depois de outras linhas já terem sido resolvidas no mesmo `forEach`. Para o caso `['A', 'E']`, a `A` vê `E` ainda como `lyric` provisória e vira `chords`. Isso é aceito (dois acordes sobre nada, no fim de estrofe) e não é testado.

- [ ] Rodar `npm test -w @cifras/chords -- cifraclubLines` e confirmar verde.

### Tarefa 5: função principal (`formatCifraClub`)

Depende das Tarefas 2, 3 e 4.

Arquivos:
- Criar: `packages/chords/src/cifraclub.test.ts`
- Criar: `packages/chords/src/cifraclub.ts`

**Teste primeiro.** Importar as fixtures com `import { BODY_HTML, BODY_TEXT, EXPECTED_FULL, TONE, CAPO } from './__tests__/cifraclubFixtures';`. Casos:
- Caso feliz: `formatCifraClub({ tone: TONE, capo: CAPO, body: BODY_TEXT }).text === EXPECTED_FULL`.
- Capotraste ausente: `formatCifraClub({ tone: TONE, body: BODY_TEXT }).text === EXPECTED_FULL.replace('Capotraste: 3ª casa\n', '')`. Não há linha `Capotraste:`, `capo === null`, sem aviso por isso.
- HTML residual dá a mesma saída: `formatCifraClub({ tone: TONE, capo: CAPO, body: BODY_HTML }).text === EXPECTED_FULL`.
- Newline cru entre `<div>`: `BODY_HTML` com `\n` entre as `<div>` também dá `EXPECTED_FULL`.
- `\u200B` espalhado não aparece no texto: `text` não contém `\u200B`. Também `tone` e `capo` com `\u200B` saem limpos.
- Tom ausente: `formatCifraClub({ body: BODY_TEXT, capo: CAPO })`: sem linha `Tom:`, o texto começa em `Capotraste: 3ª casa`, `warnings` contém `missing-tone`.
- Tom não reconhecido: `formatCifraClub({ tone: 'Xyz', body: BODY_TEXT })`: linha `Tom: Xyz` mantida, `key` é `null`, `warnings` contém `unknown-key`.
- Corpo vazio: `formatCifraClub({ tone: TONE, body: '' })`: `text` é só `Tom: Bb (com forma de G)`; `warnings` contém `missing-body`.
- Ambiguidade A/E: `formatCifraClub({ tone: TONE, body: BODY_TEXT })` tem `warnings` com `ambiguous-line`, e `lines` tem a linha `E` com `kind: 'chords'` e `ambiguous: true`.
- Letra `E` isolada entre linhas vazias: `formatCifraClub({ body: '  Vou com E\n\nE\n\n  Vamos' })` mantém `E` no `text`, `lines` marca `E` como `lyric` e `ambiguous: true`, e `warnings` contém `ambiguous-line`.
- Sem linha em branco repetida: `formatCifraClub({ body: 'G\n\n\n\nOi' }).lines` tem uma linha em branco entre `G` e `Oi`.
- Corpo de `lines` bate com o corpo de `EXPECTED_FULL`: `lines.map(l => l.text).join('\n') === EXPECTED_FULL.split('\n').slice(3).join('\n')` (as três primeiras linhas de `EXPECTED_FULL` são o cabeçalho e a linha em branco).

**Código depois** (`cifraclub.ts`):

```ts
import { parseHeader } from './cifraclubHeader';
import type { HeaderWarning } from './cifraclubHeader';
import { classifyBody } from './cifraclubLines';
import type { ClassifiedLine } from './cifraclubLines';
import { htmlToText } from './cifraclubText';
import type { Key } from './keys';

export interface CifraClubInput {
  tone?: string | null;
  capo?: string | null;
  body: string;
}

export type CifraClubWarning = HeaderWarning | 'missing-body' | 'ambiguous-line';

export interface CifraClubText {
  text: string;
  tone: string | null;
  key: Key | null;
  capo: string | null;
  lines: ClassifiedLine[];
  warnings: CifraClubWarning[];
}

const BLANK: ClassifiedLine = { kind: 'blank', text: '', ambiguous: false };

// Seção sempre com uma linha em branco antes (exceto a primeira) e uma depois.
// Linhas em branco repetidas viram uma; sem branco no início nem no fim.
function assembleBody(classified: ClassifiedLine[]): ClassifiedLine[] {
  const out: ClassifiedLine[] = [];
  const blank = (): void => {
    if (out.length > 0 && out[out.length - 1]!.kind !== 'blank') out.push(BLANK);
  };
  for (const line of classified) {
    if (line.kind === 'blank') {
      blank();
    } else if (line.kind === 'section') {
      blank();
      out.push({ ...line, text: line.text.trim() }, BLANK);
    } else {
      out.push(line);
    }
  }
  while (out.length > 0 && out[out.length - 1]!.kind === 'blank') out.pop();
  return out;
}

export function formatCifraClub(input: CifraClubInput): CifraClubText {
  const header = parseHeader({ tone: input.tone, capo: input.capo });
  const lines = assembleBody(classifyBody(htmlToText(input.body).split('\n')));
  const bodyText = lines.map((l) => l.text).join('\n');

  const warnings: CifraClubWarning[] = [...header.warnings];
  if (bodyText === '') warnings.push('missing-body');
  if (lines.some((l) => l.ambiguous)) warnings.push('ambiguous-line');

  const head: string[] = [];
  if (header.tone !== null) head.push(`Tom: ${header.tone}`);
  if (header.capo !== null) head.push(`Capotraste: ${header.capo}`);
  const text = [head.join('\n'), bodyText].filter((p) => p !== '').join('\n\n');

  return {
    text,
    tone: header.tone,
    key: header.key,
    capo: header.capo,
    lines,
    warnings,
  };
}
```

Observação: `htmlToText` se aplica também ao corpo em texto puro. Isso é intencional: o `textContent` já vem sem tag, então a função só remove `\u200B` e normaliza `\r\n`. Um `<` isolado no texto (sem forma de tag) passa direto.

- [ ] Rodar `npm test -w @cifras/chords -- cifraclub.test` e confirmar verde. O filtro também pega `cifraclubText`, `cifraclubHeader` e `cifraclubLines`; todos devem continuar verdes.

### Tarefa 6: exportação pública

Depende da Tarefa 5.

Arquivos:
- Modificar: `packages/chords/src/index.ts`

- [ ] Acrescentar ao final de `index.ts`:

```ts
export { formatCifraClub } from './cifraclub';
export type { CifraClubInput, CifraClubText, CifraClubWarning } from './cifraclub';
export { classifyBody, classifyLine } from './cifraclubLines';
export type { ClassifiedLine, LineKind } from './cifraclubLines';
```

`htmlToText` e `parseHeader` ficam internos. Só são exportados se #210/#211 precisarem (não agora).

- [ ] Sem teste novo para o `index.ts`: o typecheck cobre a exportação. Se algum import faltar, o `typecheck` falha.

## 6. Fixtures e direitos autorais

- Todas as fixtures são sintéticas, em `cifraclubFixtures.ts` (Tarefa 1). A letra é inventada. Nenhuma linha de música real, nem da página do Cifra Club, entra no repositório.
- Os testes não acessam a rede, o Cifra Club nem o Firebase.
- Não criar PDF nem texto de página real em nenhum teste.

## 7. Grupos de execução

| Grupo | Tarefas | Paralelo? | Arquivos tocados | Depende de |
| --- | --- | --- | --- | --- |
| 0 | 0, 1 | sequencial | `__tests__/cifraclubFixtures.ts` | — |
| A | 2 (`cifraclubText`) e 4 (`cifraclubLines`) | **sim**, arquivos disjuntos | `cifraclubText.*`, `cifraclubLines.*` | Grupo 0 |
| B | 3 (`cifraclubHeader`) | não | `cifraclubHeader.*` | Tarefa 2 |
| C | 5 (`cifraclub`) | não | `cifraclub.*` | Tarefas 2, 3, 4 |
| D | 6 (`index.ts`) | não | `index.ts` | Tarefa 5 |

Grupo A pode rodar em dois subagentes, cada um com a própria tarefa. Nenhum dos dois toca `index.ts`, `cifraclub.ts` ou as fixtures.

## 8. Verificação final (antes do PR)

- [ ] `npm test -w @cifras/chords`: tudo verde, incluindo os testes que já existiam.
- [ ] `npm run typecheck -w @cifras/chords`: verde (strict, `noUncheckedIndexedAccess`).
- [ ] `npm run lint`: verde para os arquivos novos.
- [ ] `npx prettier --check packages/chords/src`: verde. (O `.prettierignore` já ignora `docs` e `*.md`, então o plano não entra na checagem.)
- [ ] Busca por `\u200B` (ferramenta Grep, padrão `\\u200B`) em `packages/chords/src`: aparece só em `cifraclubFixtures.ts`, `cifraclubText.ts` e nos testes. Nenhum dado real.
- [ ] Confirmar que nenhum arquivo fora de `packages/chords/src/` foi alterado (`git diff --stat origin/develop...HEAD`, com três pontos, a partir do merge-base; o comando sem os três pontos compara com a `develop` inteira, que tem divergência de main e não diz nada desta entrega). `docs/sistema.md` não muda: a entrega não altera comportamento do app.

Fora de escopo nesta entrega, e que não exigem nada aqui: teste no celular (não mexe em `viewer/`, `setlists/` nem `pad/`), Paper e `docs/design-system.md` (sem UI).

## 9. Riscos e pendências para as próximas entregas

- **#210 (colapso `xN`):** vai comparar estrofes por texto. Deve usar `lines` (com os tipos) para não colapsar linhas de rótulo. Igualdade de estrofe depende da normalização de espaços, que esta entrega não altera.
- **#211 (transposição):** tem que transpor só os tokens de linhas `chords`, não as `lyric`. O caso `E` sozinho é o risco real: se for letra e virar acorde, a transposição corrompe a letra. Por isso o aviso `ambiguous-line` aparece no resultado e deve aparecer na UI (#215).
- **Alinhamento:** depende de a fonte do site ser monoespaçada. Esta entrega preserva espaços; não verifica a fonte.
- **Título, artista e navegação** ficam fora do `<pre>` e não entram aqui. Isso depende do seletor da #212.
