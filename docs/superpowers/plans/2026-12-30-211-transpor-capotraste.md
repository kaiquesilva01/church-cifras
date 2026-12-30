# Transpor os acordes ao remover o capotraste: plano de implementação (#211)

> **For agentic workers:** execute tarefa a tarefa, na ordem. Cada tarefa começa pelo teste (TDD). Passos com checkbox (`- [ ]`) para acompanhamento.

**Goal:** função pura que recebe o texto do capotraste (`"3ª casa"`), o tom em que as formas estão escritas (`G` em `Bb (com forma de G)`) e as linhas classificadas do corpo. Soma os semitons do capotraste aos acordes das linhas `chords` (e aos acordes depois do colchete de uma linha `section`), mantém a coluna de cada acorde quando há espaço, e devolve o tom soante resultante (para o `<select>` da #215) junto com as linhas transpostas.

**Architecture:** módulo puro novo `packages/chords/src/cifraclubCapo.ts`, na convenção `cifraclub*.ts` (#209, #210). Sem I/O, sem dependência nova. Não altera `cifraclubHeader.ts` nem `cifraclubLines.ts`.

**Tech Stack:** TypeScript `strict` (`noUncheckedIndexedAccess`, target ES2022), Vitest 5 (`packages/chords`).

**Issue:** #211, "Parte de #205". Base: `origin/main` (`28da4b4`), que já tem #209 e #210, como nas entregas anteriores. Dono: `backend-dev` (`packages/chords`). Nenhum arquivo de `apps/` é tocado.

---

## 1. Contexto

A #205 quer exportar a cifra do Cifra Club sem capotraste: o tom e os acordes precisam ser os soantes, e a linha `Capotraste:` sai. A decisão confirmada pela pessoa é **transpor**: capotraste na 3ª casa com forma de G vira acordes em Bb, e o campo de capotraste deixa de existir no texto exportado.

Pela convenção do Cifra Club, os acordes escritos no corpo são as **formas** (G, C9, Em7, D no exemplo da #205). O tom soante é o tom das formas somado às casas do capotraste: G + 3 semitons = Bb. Por isso a função precisa do tom das formas, não só do tom do cabeçalho.

O que já existe e é reaproveitado (nenhuma cópia):

- `parseChord` e `transposeChord` (`chord.ts`): detectam e trocam um acorde por semitons, com a grafia do tom de destino (`noteName`). Já tratam baixo (`G/B`), qualidade com parênteses (`C7(b9)`) e acorde entre parênteses inteiro (`(A9)`).
- `parseKey`, `KEY_OPTIONS` (`keys.ts`): constroem o `Key` e a grafia de cada tom (o `<select>` usa os mesmos nomes).
- `classifyLine` (`cifraclubLines.ts`): classifica a linha; a detecção de acorde por token é a mesma que `classifyToken` faz (`parseChord` no token e no miolo sem colchetes).
- `parseHeader` (`cifraclubHeader.ts`): já lê o tom soante do cabeçalho. Nesta entrega ele só serve de verificação cruzada no teste.

Não reaproveitado, de propósito: `buildTransposePlan` (`plan.ts`). Ele trabalha sobre `TextLine` do PDF (posição x, medida de fonte, `Replacement` para sobrepor no PDF). A cifra do Cifra Club é texto, sem coordenadas, então nada dali se aplica. O spec de transposição do PDF (`docs/sistema.md`, "Transposição") continua valendo para o fluxo do PDF.

Fora do escopo desta entrega, de propósito:
- UI do toggle e do `<select>` (#215), e a montagem do cabeçalho `Tom:` no texto final (#215 some a linha `Capotraste:` e escreve `Tom:` com `key.name`);
- persistência (#214) e busca/extração (#212);
- repetir a transposição sobre o texto de `collapseRepeats` além do que já funciona (a função aceita as linhas de qualquer um dos dois, mas o teste cobre só `formatCifraClub`).

## 2. Decisões de interface e de comportamento

1. **Onde mora: `packages/chords/src/cifraclubCapo.ts`.** Não entra em `cifraclubHeader.ts` (a #209 fica intocada) e não vira pacote novo.
2. **O tom soante é calculado, não lido.** `removeCapo` recebe `shapeKey` (tom das formas) e devolve `key = shapeKey + casas`. A saída bate com o tom do cabeçalho quando ele traz `(com forma de X)`: o teste da Tarefa 6 pina isso.
3. **`shapeKey` vem de `shapeKeyFromTone`.** Esta função lê `(com forma de X)` do texto do tom. **Sem essa expressão, a função não adivinha:** quem chama (#215) decide (ver §8, pendência 1). Esta entrega não assume nada.
4. **Capotraste desconhecido devolve `null`.** Não remove o capotraste em silêncio: quem chama mostra o aviso.
5. **Sem capotraste: nada muda.** `capo: null` vale 0 semitons; as linhas saem copiadas, sem respelling (um `A#` não vira `Bb` quando não há transposição).
6. **Alinhamento preservado.** Cada acorde começa na coluna original. Ele só anda para a direita quando o novo encostaria no seguinte, com um espaço de folga (em cadeia, nunca para a esquerda). A indentação inicial é mantida. Não há espaço no fim (como `ClassifiedLine.text`).
7. **Seção com acordes depois do colchete é transposta (desvio do enunciado, ver §8, pendência 2).** `[Intro] A  F9  Bm7  E` é classificada como `section` (o colchete não é acorde), mas os acordes depois dele são do corpo. Se ficassem, o Intro sairia no tom antigo. Só a parte depois do colchete muda, e só quando ela é de acordes (ou um A/E sozinho, ambíguo). `[Ponte] A vida passa` (letra depois do colchete) não muda.
8. **Linhas `lyric`, `label` e `blank` não mudam**, como no enunciado. `label` nunca tem acorde, por definição de `classifyLine`.
9. **Saída:** `lines` (linhas transpostas, mesmos `kind` e `ambiguous`), `text` (só o corpo, sem cabeçalho), `key` (tom soante, grafia da tabela `KEY_OPTIONS`) e `semitones`.
10. **Pura:** não muta a entrada; devolve cópias.

## 3. Interface TypeScript exata

Em `packages/chords/src/cifraclubCapo.ts`:

```ts
import type { Key } from './keys';
import type { ClassifiedLine } from './cifraclubLines';

export interface RemoveCapoInput {
  /** Texto do capotraste do cabeçalho ("3ª casa"); null quando a cifra não tem a linha. */
  capo: string | null;
  /** Tom em que as formas estão escritas no corpo: G em "Bb (com forma de G)". */
  shapeKey: Key;
  /** Linhas classificadas do corpo: `formatCifraClub(...).lines` ou `collapseRepeats(...).lines`. */
  lines: ClassifiedLine[];
}

export interface RemoveCapoResult {
  /** Tom soante, sem capotraste. Vai para o `<select>` do formulário (#215). */
  key: Key;
  /** Semitons somados aos acordes (0 sem capotraste). */
  semitones: number;
  /** Linhas com os acordes transpostos; os demais tipos e a ambiguidade ficam iguais. */
  lines: ClassifiedLine[];
  /** `lines` como texto do corpo, sem cabeçalho Tom/Capotraste. */
  text: string;
}

/** "3ª casa" -> 3. Sem linha de capotraste (null) vale 0. Texto que não é "Nª casa" (ou N > 12) -> null. */
export function capoSemitones(capo: string | null): number | null;

/** "Bb (com forma de G)" -> tom G. Sem a expressão (ou sem tom), null. */
export function shapeKeyFromTone(tone: string | null): Key | null;

/** Troca os acordes de um texto de linha, mantendo a coluna de cada token quando há espaço. */
export function transposeChordText(text: string, semitones: number, target: Key): string;

/** null quando `capo` não é reconhecido. */
export function removeCapo(input: RemoveCapoInput): RemoveCapoResult | null;
```

Reexportação em `packages/chords/src/index.ts` (Tarefa 7). `transposeChordText` fica só no módulo, para os testes:

```ts
export { capoSemitones, removeCapo, shapeKeyFromTone } from './cifraclubCapo';
export type { RemoveCapoInput, RemoveCapoResult } from './cifraclubCapo';
```

## 4. Tarefas

Fluxo de cada tarefa: teste escrito e rodando em vermelho, código, teste verde. As tarefas tocam o mesmo módulo em cadeia, por isso são sequenciais (ver §6).

### Tarefa 0: preparar o ambiente (sem TDD)

Arquivos: nenhum.

- [ ] Esta worktree não tem `node_modules`. Rodar `npm ci` na raiz da worktree.
- [ ] Rodar `npm test -w @cifras/chords` e confirmar baseline verde antes de mexer. Se não estiver verde, parar e reportar ao orquestrador.

### Tarefa 1: fixtures sintéticas

Arquivos:
- Criar: `packages/chords/src/__tests__/cifraclubCapoFixtures.ts`

Letra inventada para teste, do zero. Não usar frase do corpo da #205, nem dos testes da #209 e da #210 (lista em §5).

- [ ] Criar o arquivo com o conteúdo abaixo:

```ts
// Letra inventada para teste. Não é música real: sem direitos autorais.
export const TONE = 'E (com forma de D)';
export const CAPO = '2ª casa';

// Formas em D, capotraste na 2ª casa: soante em E. Colunas por padEnd, para não contar espaços à mão.
export const BODY = [
  '[Entrada] D  A  Bm7  G',
  '',
  `${'D'.padEnd(18)}A`,
  '  Rio manso passa perto da janela',
  `${'Bm7'.padEnd(18)}G`,
  '  Levo a luz que a manhã deixou',
  '',
  'A',
  '  Canto baixo pra não acordar',
].join('\n');
```

### Tarefa 2: testes de `capoSemitones`, `shapeKeyFromTone` e `transposeChordText` (vermelho)

Grupo: sequencial (depende da Tarefa 1; o código vem na Tarefa 3).

Arquivos:
- Criar: `packages/chords/src/cifraclubCapo.test.ts`

**Teste primeiro.** A Tarefa 4 acrescenta o bloco de `removeCapo` e troca a linha de importação.

```ts
import { describe, expect, it } from 'vitest';
import { capoSemitones, shapeKeyFromTone, transposeChordText } from './cifraclubCapo';
import { parseKey } from './keys';

const key = (name: string) => parseKey(name)!;

describe('capoSemitones', () => {
  it('lê o número ordinal da casa', () => {
    expect(capoSemitones('1ª casa')).toBe(1);
    expect(capoSemitones('3ª casa')).toBe(3);
    expect(capoSemitones('3º casa')).toBe(3);
    expect(capoSemitones('12ª casa')).toBe(12);
  });

  it('sem linha de capotraste (null) vale zero', () => {
    expect(capoSemitones(null)).toBe(0);
  });

  it('texto que não é casa, ou casa acima de 12, não é reconhecido', () => {
    expect(capoSemitones('Capo 3')).toBeNull();
    expect(capoSemitones('13ª casa')).toBeNull();
    expect(capoSemitones('')).toBeNull();
  });
});

describe('shapeKeyFromTone', () => {
  it('lê o tom das formas de "(com forma de X)"', () => {
    const shape = shapeKeyFromTone('Bb (com forma de G)');
    expect(shape?.name).toBe('G');
    expect(shape?.minor).toBe(false);
  });

  it('sem a expressão, ou sem tom, devolve null', () => {
    expect(shapeKeyFromTone('G')).toBeNull();
    expect(shapeKeyFromTone(null)).toBeNull();
  });
});

describe('transposeChordText', () => {
  const bb = key('Bb');

  it('soma os semitons e grafa pelo tom de destino', () => {
    expect(transposeChordText('G', 3, bb)).toBe('Bb');
    expect(transposeChordText('C9', 3, bb)).toBe('Eb9');
    expect(transposeChordText('Em7', 3, bb)).toBe('Gm7');
    expect(transposeChordText('D', 3, bb)).toBe('F');
  });

  it('mantém a coluna de cada acorde quando há espaço', () => {
    expect(transposeChordText('G'.padEnd(20) + 'C9', 3, bb)).toBe('Bb'.padEnd(20) + 'Eb9');
  });

  it('empurra o acorde seguinte só o necessário, com um espaço de folga', () => {
    expect(transposeChordText('C9 G', 3, bb)).toBe('Eb9 Bb');
    expect(transposeChordText('Intro: G D', 3, bb)).toBe('Intro: Bb F');
  });

  it('preserva a indentação inicial', () => {
    expect(transposeChordText('  G', 3, bb)).toBe('  Bb');
  });

  it('acorde entre parênteses ou colchetes mantém o invólucro', () => {
    expect(transposeChordText('(G)', 3, bb)).toBe('(Bb)');
    expect(transposeChordText('[Am]', 3, bb)).toBe('[Cm]');
    expect(transposeChordText('(G', 3, bb)).toBe('(Bb');
  });

  it('acorde com baixo e qualidade com parênteses', () => {
    expect(transposeChordText('G/B', 3, bb)).toBe('Bb/D');
    expect(transposeChordText('C7(b9)', 3, bb)).toBe('Eb7(b9)');
  });

  it('tokens que não são acorde ficam como estão', () => {
    expect(transposeChordText('(2x)', 3, bb)).toBe('(2x)');
    expect(transposeChordText('x2 | - Intro:', 3, bb)).toBe('x2 | - Intro:');
  });

  it('texto vazio ou só espaços vira texto vazio', () => {
    expect(transposeChordText('', 3, bb)).toBe('');
    expect(transposeChordText('   ', 3, bb)).toBe('');
  });
});
```

- [ ] Rodar `npm test -w @cifras/chords -- cifraclubCapo` e confirmar **falha** (o módulo ainda não existe). Só então seguir.

### Tarefa 3: implementação de `capoSemitones`, `shapeKeyFromTone` e `transposeChordText` (verde)

Arquivos:
- Criar: `packages/chords/src/cifraclubCapo.ts`

**Código depois do teste.** A função `removeCapo` e as linhas de tipo entram na Tarefa 5.

```ts
import { parseChord, transposeChord } from './chord';
import { KEY_OPTIONS, parseKey } from './keys';
import type { Key } from './keys';

const CAPO_CASA = /^(\d{1,2})\s*[ªº]?\s*casa$/i;
const MAX_CAPO = 12;
const SHAPE_NOTE = /\(com forma de ([A-G][#b]?m?)\)/;
const TOKEN = /\S+/g;
const BRACKETS = /^([([]*)(.*?)([)\]]*)$/;

/** "3ª casa" -> 3. Sem linha de capotraste (null) vale 0. Texto que não é "Nª casa" (ou N > 12) -> null. */
export function capoSemitones(capo: string | null): number | null {
  if (capo === null) return 0;
  const match = CAPO_CASA.exec(capo.trim());
  if (!match) return null;
  const casas = Number(match[1]);
  return casas <= MAX_CAPO ? casas : null;
}

/** "Bb (com forma de G)" -> tom G. Sem a expressão (ou sem tom), null. */
export function shapeKeyFromTone(tone: string | null): Key | null {
  const match = tone === null ? null : SHAPE_NOTE.exec(tone);
  return match ? parseKey(match[1]!) : null;
}

// Um token: acorde inteiro (`G/B`, `(A9)`, `C7(b9)`) ou acorde com colchete solto (`[Am`, `G)`).
function transposeToken(token: string, semitones: number, target: Key): string {
  const whole = parseChord(token);
  if (whole) return transposeChord(whole, semitones, target);
  const [, open = '', core = '', close = ''] = BRACKETS.exec(token) ?? [];
  const chord = parseChord(core);
  return chord ? `${open}${transposeChord(chord, semitones, target)}${close}` : token;
}

/**
 * Troca os acordes de um texto de linha e mantém a coluna de cada token quando há espaço:
 * o token só anda para a direita se o novo encostaria no seguinte (com um espaço de folga).
 * A indentação inicial fica. O resultado não tem espaço no fim, como ClassifiedLine.text.
 */
export function transposeChordText(text: string, semitones: number, target: Key): string {
  let out = '';
  for (const match of text.matchAll(TOKEN)) {
    const start = match.index!;
    const column = out === '' ? start : Math.max(start, out.length + 1);
    out += ' '.repeat(column - out.length) + transposeToken(match[0], semitones, target);
  }
  return out;
}
```

- [ ] Rodar `npm test -w @cifras/chords -- cifraclubCapo` e confirmar verde para os três blocos.
- [ ] Se algum caso de alinhamento falhar, conferir a conta com `padEnd` antes de mexer no código: o esperado é o que o teste diz, a coluna original tem prioridade.

### Tarefa 4: testes de `removeCapo` (vermelho)

Depende da Tarefa 3 (mesmo arquivo de teste).

Arquivos:
- Modificar: `packages/chords/src/cifraclubCapo.test.ts`

- [ ] Trocar a linha de importação para incluir `removeCapo`, e acrescentar as dependências:

```ts
import { capoSemitones, removeCapo, shapeKeyFromTone, transposeChordText } from './cifraclubCapo';
import { formatCifraClub } from './cifraclub';
import { classifyBody } from './cifraclubLines';
import { parseKey } from './keys';
import { BODY, CAPO, TONE } from './__tests__/cifraclubCapoFixtures';
```

- [ ] Acrescentar ao fim do arquivo:

```ts
// Saída esperada de BODY com D -> E (+2). Linha de acordes: coluna preservada (padEnd).
const EXPECTED_TEXT = [
  '[Entrada] E  B  C#m7 A',
  '',
  'E'.padEnd(18) + 'B',
  '  Rio manso passa perto da janela',
  'C#m7'.padEnd(18) + 'A',
  '  Levo a luz que a manhã deixou',
  '',
  'B',
  '  Canto baixo pra não acordar',
].join('\n');

describe('removeCapo', () => {
  const lines = formatCifraClub({ tone: TONE, capo: CAPO, body: BODY }).lines;

  it('capotraste 2ª casa com formas em D: tom soante E, +2 semitons, texto esperado', () => {
    const r = removeCapo({ capo: CAPO, shapeKey: key('D'), lines });
    expect(r?.semitones).toBe(2);
    expect(r?.key.name).toBe('E');
    expect(r?.text).toBe(EXPECTED_TEXT);
  });

  it('o tom soante bate com o tom do cabeçalho quando ele traz "(com forma de X)"', () => {
    const shape = shapeKeyFromTone(TONE);
    const r = removeCapo({ capo: CAPO, shapeKey: shape!, lines });
    expect(r?.key.name).toBe(formatCifraClub({ tone: TONE, capo: CAPO, body: BODY }).key?.name);
  });

  it('sem capotraste: 0 semitons, tom igual às formas, linhas iguais e em cópia', () => {
    const r = removeCapo({ capo: null, shapeKey: key('D'), lines });
    expect(r?.semitones).toBe(0);
    expect(r?.key.name).toBe('D');
    expect(r?.lines).toEqual(lines);
    expect(r?.lines).not.toBe(lines);
  });

  it('capotraste não reconhecido devolve null, sem remover em silêncio', () => {
    expect(removeCapo({ capo: 'Capo 2', shapeKey: key('D'), lines })).toBeNull();
  });

  it('letra, rótulo e linha em branco não mudam; os tipos de linha também não', () => {
    const r = removeCapo({ capo: CAPO, shapeKey: key('D'), lines });
    expect(r?.lines.map((l) => l.kind)).toEqual(lines.map((l) => l.kind));
    const lyrics = (ls: typeof lines) => ls.filter((l) => l.kind === 'lyric').map((l) => l.text);
    expect(lyrics(r!.lines)).toEqual(lyrics(lines));
  });

  it('seção com letra depois do colchete não tem a letra transposta', () => {
    const ponte = classifyBody(['[Ponte] A vida passa']);
    const r = removeCapo({ capo: CAPO, shapeKey: key('D'), lines: ponte });
    expect(r?.lines[0]?.text).toBe('[Ponte] A vida passa');
  });

  it('seção com acorde solto depois do colchete é transposta (A/E ambíguo incluído)', () => {
    const intro = classifyBody(['[Intro] E']);
    const r = removeCapo({ capo: CAPO, shapeKey: key('D'), lines: intro });
    expect(r?.lines[0]?.text).toBe('[Intro] F#');
  });

  it('seção Intro com acordes: capotraste 3ª casa, formas em G, coluna do D preservada', () => {
    const intro = classifyBody(['[Intro] A  F9  Bm7  E']);
    const r = removeCapo({ capo: '3ª casa', shapeKey: key('G'), lines: intro });
    expect(r?.key.name).toBe('Bb');
    expect(r?.lines[0]?.text).toBe('[Intro] C  Ab9 Dm7  G');
  });

  it('não muda a entrada', () => {
    const snapshot = JSON.parse(JSON.stringify(lines));
    removeCapo({ capo: CAPO, shapeKey: key('D'), lines });
    expect(lines).toEqual(snapshot);
  });
});
```

- [ ] Rodar `npm test -w @cifras/chords -- cifraclubCapo` e confirmar **falha** (`removeCapo` ainda não existe).

### Tarefa 5: implementação de `removeCapo` (verde)

Depende da Tarefa 4.

Arquivos:
- Modificar: `packages/chords/src/cifraclubCapo.ts`

- [ ] Acrescentar os imports e o código abaixo ao módulo. Atualizar o cabeçalho de imports para:

```ts
import { parseChord, transposeChord } from './chord';
import { classifyLine } from './cifraclubLines';
import type { ClassifiedLine } from './cifraclubLines';
import { KEY_OPTIONS, parseKey } from './keys';
import type { Key } from './keys';
```

- [ ] Acrescentar as interfaces e o código ao fim do módulo:

```ts
export interface RemoveCapoInput {
  /** Texto do capotraste do cabeçalho ("3ª casa"); null quando a cifra não tem a linha. */
  capo: string | null;
  /** Tom em que as formas estão escritas no corpo: G em "Bb (com forma de G)". */
  shapeKey: Key;
  /** Linhas classificadas do corpo: `formatCifraClub(...).lines` ou `collapseRepeats(...).lines`. */
  lines: ClassifiedLine[];
}

export interface RemoveCapoResult {
  /** Tom soante, sem capotraste. Vai para o `<select>` do formulário (#215). */
  key: Key;
  /** Semitons somados aos acordes (0 sem capotraste). */
  semitones: number;
  /** Linhas com os acordes transpostos; os demais tipos e a ambiguidade ficam iguais. */
  lines: ClassifiedLine[];
  /** `lines` como texto do corpo, sem cabeçalho Tom/Capotraste. */
  text: string;
}

const SECTION_HEAD = /^(\s*\[[^\]]+\])(.*)$/;

// Tom `shape` deslocado N semitons, com a grafia da tabela do tom (Bb, não A#).
function keyAt(shape: Key, semitones: number): Key {
  const tonicPc = (shape.tonicPc + semitones) % 12;
  const names = shape.minor ? KEY_OPTIONS.minor : KEY_OPTIONS.major;
  return parseKey(names[tonicPc]!)!;
}

// Seção com acordes depois do colchete ("[Intro] G  C9"): só a parte depois do colchete muda,
// e só quando ela é de acordes (ou um A/E sozinho, ambíguo). Letra depois do colchete fica.
function transposeLine(line: ClassifiedLine, semitones: number, target: Key): ClassifiedLine {
  if (line.kind === 'chords') {
    return { ...line, text: transposeChordText(line.text, semitones, target) };
  }
  const parts = line.kind === 'section' ? SECTION_HEAD.exec(line.text) : null;
  if (parts) {
    const [, head = '', tail = ''] = parts;
    const tailLine = classifyLine(tail);
    if (tailLine.kind === 'chords' || tailLine.ambiguous) {
      return { ...line, text: head + transposeChordText(tail, semitones, target) };
    }
  }
  return { ...line };
}

/** null quando `capo` não é reconhecido: quem chama decide o que mostrar. */
export function removeCapo(input: RemoveCapoInput): RemoveCapoResult | null {
  const semitones = capoSemitones(input.capo);
  if (semitones === null) return null;
  const key = keyAt(input.shapeKey, semitones);
  const lines =
    semitones === 0
      ? input.lines.map((line) => ({ ...line }))
      : input.lines.map((line) => transposeLine(line, semitones, key));
  return { key, semitones, lines, text: lines.map((line) => line.text).join('\n') };
}
```

- [ ] Rodar `npm test -w @cifras/chords -- cifraclubCapo` e confirmar verde para todos os blocos.
- [ ] Conferência manual dos números do `EXPECTED_TEXT`: `[Entrada]` ocupa 9 colunas, então o `D` está na coluna 10 e o `A` na 13. Com `E` (10) e `B` (13), o alinhamento fica igual ao original.

### Tarefa 6: consistência com o cabeçalho (teste extra, sem código novo)

Depende da Tarefa 5. Já coberta pelo teste "o tom soante bate com o tom do cabeçalho" (Tarefa 4). Nenhum arquivo novo. Esta tarefa só confirma que o teste roda verde junto com a suíte do pacote na Tarefa 8.

### Tarefa 7: exportação pública

Depende da Tarefa 5.

Arquivos:
- Modificar: `packages/chords/src/index.ts`

- [ ] Acrescentar ao final de `index.ts`:

```ts
export { capoSemitones, removeCapo, shapeKeyFromTone } from './cifraclubCapo';
export type { RemoveCapoInput, RemoveCapoResult } from './cifraclubCapo';
```

- [ ] Sem teste novo para `index.ts`: o typecheck cobre a exportação.

### Tarefa 8: suíte completa do pacote

Depende das Tarefas 5 e 7.

- [ ] Rodar `npm test -w @cifras/chords`: tudo verde, incluindo os testes da #209 e da #210, que não podem ser afetados.

## 5. Fixtures e direitos autorais

- Todas as fixtures são sintéticas, em `__tests__/cifraclubCapoFixtures.ts` (Tarefa 1), com letra inventada do zero.
- **Proibido** nesta entrega: qualquer frase do corpo da #205 (a música do exemplo), e as frases das fixtures e testes da #209 e da #210. Não podem reaparecer nos arquivos novos:
  - fixtures sintéticas da #209/#210: `Um caminho novo`, `Eu sigo com passos`, `Canto um hino`, `Somos um só povo`, `Vento leve na varanda`, `Sopra a tarde sem pressa`, `Ponte feita de sombra`, `Vou com a fé`, `Mais uma linha`, `Estou aqui`, `Vou com E`;
  - três frases de **letra real** que estão em `packages/chords/src/cifraclubLines.test.ts` (pendência 1 da Análise Agêntica da #205). Elas **não são escritas neste plano nem no repositório**: entram só no arquivo de padrões fora da worktree (§7).
- O corpo da #205 também entra só no arquivo de padrões fora da worktree (§7).
- Os testes não acessam rede, Cifra Club nem Firebase.

## 6. Grupos de execução

Não há grupos paralelos nesta entrega. Tudo cai no mesmo módulo (`cifraclubCapo.ts`) e no mesmo arquivo de teste, em cadeia: fixture → teste → código → teste → código → exportação. Dividir em subagentes geraria conflito de arquivo e retrabalho de interface.

| Ordem | Tarefa | Arquivos tocados | Depende de |
| --- | --- | --- | --- |
| 0 | ambiente | — | — |
| 1 | fixtures | `__tests__/cifraclubCapoFixtures.ts` | 0 |
| 2 | testes (vermelho) | `cifraclubCapo.test.ts` | 1 |
| 3 | código (verde) | `cifraclubCapo.ts` | 2 |
| 4 | testes de `removeCapo` (vermelho) | `cifraclubCapo.test.ts` | 3 |
| 5 | código de `removeCapo` (verde) | `cifraclubCapo.ts` | 4 |
| 6 | consistência com o cabeçalho (coberta na 4) | — | 5 |
| 7 | exportação | `index.ts` | 5 |
| 8 | suíte completa | — | 5, 7 |

## 7. Verificação final (antes do PR)

- [ ] `npm test -w @cifras/chords`: tudo verde.
- [ ] `npm run typecheck -w @cifras/chords`: verde (strict, `noUncheckedIndexedAccess`).
- [ ] `npm run lint`: verde.
- [ ] `npx prettier --check packages/chords/src`: verde (`printWidth` 100). `docs` e `*.md` estão no `.prettierignore`.
- [ ] **Preparar o arquivo de padrões (fora da worktree e fora do repositório).** Criar `$TEMP/211-proibidas.txt` com uma frase por linha: as três frases de letra real de `packages/chords/src/cifraclubLines.test.ts` (pendência 1 da Análise da #205) e as frases do corpo da #205 (`gh issue view 205 --json body -q .body`). Nunca copiar essas frases para o repositório, para o plano ou para o PR.
- [ ] **Filtrar o arquivo de padrões.** Linha vazia ou de 1 caractere (`A`, `E`) casa com quase tudo e deixa o gate sem valor. Rodar `grep -E '.{12,}' "$TEMP/211-proibidas.txt" > "$TEMP/211-proibidas-filtrado.txt"` e conferir que o resultado tem pelo menos uma linha (`test -s`). Se não tiver, parar: o gate não está verificando nada.
- [ ] **Gate vivo (prova de que o padrão funciona).** Rodar a busca do passo seguinte contra `packages/chords/src/cifraclubLines.test.ts`: tem que achar as três frases de letra real. Se não achar, o arquivo de padrões está errado; corrigir antes de seguir.
- [ ] **Letra real, arquivos novos (inclui não rastreados).** `git grep --untracked -n -i -F -f "$TEMP/211-proibidas-filtrado.txt" -- packages/chords/src/cifraclubCapo.ts packages/chords/src/cifraclubCapo.test.ts packages/chords/src/__tests__/cifraclubCapoFixtures.ts`
  Esperado: nenhum resultado. A opção `--untracked` é obrigatória: sem ela, `git grep` ignora arquivo novo que ainda não foi adicionado ao índice.
- [ ] **Letra real, pacote inteiro.** `git grep --untracked -n -i -F -f "$TEMP/211-proibidas-filtrado.txt" -- packages apps e2e`. Esperado: **só** `packages/chords/src/cifraclubLines.test.ts`, que já tinha trechos antes desta entrega (pendência da #205, ver §8). Nenhum resultado em qualquer outro arquivo.
- [ ] **Frases curtas das fixtures da #209/#210 nos arquivos novos** (abaixo de 12 caracteres, por isso fora do filtro, com `-w` para casar palavra inteira):
  `git grep --untracked -n -w -F -e "Estou aqui" -e "Vou com E" -- packages/chords/src/cifraclubCapo.ts packages/chords/src/cifraclubCapo.test.ts packages/chords/src/__tests__/cifraclubCapoFixtures.ts`
  Esperado: nenhum resultado.
- [ ] **Reuso das frases da #209 e da #210 nos arquivos novos:**
  `git grep --untracked -n -F -e "Um caminho novo" -e "Eu sigo com passos" -e "Canto um hino" -e "Somos um só povo" -e "Vento leve na varanda" -e "Sopra a tarde sem pressa" -e "Ponte feita de sombra" -e "Vou com a fé" -e "Mais uma linha" -- packages/chords/src/cifraclubCapo.ts packages/chords/src/cifraclubCapo.test.ts packages/chords/src/__tests__/cifraclubCapoFixtures.ts`
  Esperado: nenhum resultado.
- [ ] **Caractere invisível:** `git grep --untracked -n -P "\x{200B}" -- packages/chords/src/cifraclubCapo*.ts packages/chords/src/__tests__/cifraclubCapoFixtures.ts` não deve achar nada (a limpeza do texto cru é da #209).
- [ ] **Diff-stat contra `origin/main` com três pontos**, depois de `git fetch origin`: `git diff --stat origin/main...HEAD`. Esperado, exatamente:
  - `docs/superpowers/plans/2026-12-30-211-transpor-capotraste.md` (este plano);
  - `packages/chords/src/cifraclubCapo.ts`;
  - `packages/chords/src/cifraclubCapo.test.ts`;
  - `packages/chords/src/__tests__/cifraclubCapoFixtures.ts`;
  - `packages/chords/src/index.ts`.
- [ ] `docs/sistema.md` não muda: nada é ligado à UI nem ao fluxo de importação ainda.
- [ ] Paper e `docs/design-system.md`: não se aplicam (sem UI).
- [ ] Teste no celular: não se aplica (não mexe em `viewer/`, `setlists/` nem `pad/`).

## 8. Riscos e pendências

1. **Tom das formas sem a expressão `(com forma de X)`.** A função não adivinha. Se a cifra tiver capotraste e não tiver a expressão, a #215 deve avisar e não remover o capotraste em silêncio. Proposta para a pessoa decidir antes da #215: confirmar se, no Cifra Club, o tom sem a expressão é o tom das formas ou o tom soante. Não há essa informação no código nem no corpo da #205.
2. **Desvio do enunciado: seção com acordes.** O enunciado diz que `section` não muda, mas uma seção como `[Intro] A  F9  Bm7  E` é `section` e tem acordes depois do colchete. Esta entrega transpõe só a parte depois do colchete, e só quando ela é de acordes (§2, decisão 7). Se a pessoa preferir o texto literal, a mudança é uma linha em `transposeLine` e um teste a menos. A recomendação é manter, porque sem isso o Intro sai no tom antigo.
3. **Pendência herdada (não é desta entrega):** `packages/chords/src/cifraclubLines.test.ts` (da #209, em produção) tem trechos de letra real da música citada na #205. Já está registrada na Análise Agêntica da #205 como pendência, com decisão da pessoa de corrigir depois. Esta entrega não toca no arquivo; a conferência de §7 mostra esse arquivo como único resultado esperado.
4. **Alinhamento aproximado em linhas muito carregadas.** Quando um acorde novo é mais largo e a linha já está cheia, os seguintes são empurrados um pouco (folga de um espaço). O texto continua legível, mas as colunas deixam de bater com a letra abaixo nesse trecho. Sem a fonte real no navegador, não dá para medir o efeito; a #215 deve mostrar a prévia para conferir.
5. **Tom soante e grafia:** a grafia vem da tabela `KEY_OPTIONS` (Bb, Eb, F#), a mesma do `<select>`. Um tom que não está na tabela (ex.: `Db`) não aparece como opção, e isso é comportamento já existente do formulário, não desta entrega.
6. **Marcador `(Nx)` e acorde:** `collapseRepeats` (#210) gera linhas `label` com `(Nx)`. Elas não têm acorde, então a transposição as deixa iguais. A função aceita as linhas colapsadas, mas o teste de integração cobre só `formatCifraClub`.

## 9. Escolhas do tech-lead (para a pessoa redirecionar)

- Módulo novo em vez de estender `cifraclubHeader.ts` (decisão 1).
- `removeCapo` recebe `shapeKey` explícito e não lê o cabeçalho (decisão 2): quem decide a origem do tom é a #215.
- Capotraste desconhecido vira `null`, não exceção (decisão 4).
- Seção com acordes é transposta (decisão 7, pendência 2).
- Alinhamento por coluna, não por reflow (decisão 6).
