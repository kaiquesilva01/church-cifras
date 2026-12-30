# Colapso de estrofes repetidas (`xN`): plano de implementação (#210)

> **For agentic workers:** execute tarefa a tarefa, na ordem. Cada tarefa começa pelo teste (TDD). Passos com checkbox (`- [ ]`) para acompanhamento.

**Goal:** função pura que recebe as linhas classificadas do corpo de uma cifra (`ClassifiedLine[]`, saída de `formatCifraClub(...).lines`) e colapsa estrofes idênticas que aparecem **imediatamente em sequência** (só linhas em branco entre elas) num único bloco seguido de um marcador `(Nx)`. Devolve também a versão original, para ver ou restaurar o texto.

**Architecture:** módulo puro novo `packages/chords/src/cifraclubCollapse.ts`, com um tipo de entrada (`ClassifiedLine`, de `cifraclubLines.ts`). Nenhum I/O, nenhuma dependência nova, nenhum import de `formatCifraClub`.

**Tech Stack:** TypeScript `strict` (`noUncheckedIndexedAccess`, target ES2022), Vitest 5 (`packages/chords`).

**Issue:** #210, "Parte de #205". Análise Agêntica da #205: colapso `xN` é heurística e "precisa de forma de ver/restaurar o texto original, porque pode errar". Convenções: plano da #209 (`docs/superpowers/plans/2026-12-29-209-parsing-cifra-cifraclub.md`).

**Dono:** `backend-dev` (dono de `packages/chords`, conforme `AGENTS.md`). Nenhum arquivo de `apps/` é tocado.

---

## 1. Contexto

A #205 quer exportar a cifra do Cifra Club "sem as repetições de estrofes duplicadas seguidas (caso ocorra, adicionar o x2 ou x3)". A #209 entregou o parsing (texto, cabeçalho, classificação de linhas) e `formatCifraClub`, que devolve `lines: ClassifiedLine[]`. Esta entrega é a parte pura do colapso: recebe essas linhas e devolve a versão colapsada.

Fora do escopo desta entrega, de propósito:
- transposição (#211), busca e extração (#212), writer de PDF (#213);
- schema e persistência do texto original em `arrangements` (#214): esta entrega só devolve as duas versões; quem salva decide;
- UI de "ver original" e de desfazer (#215);
- repetição de **bloco de mais de uma estrofe** (`A, B, A, B`), ver §2, decisão 6;
- qualquer rede, Firebase ou UI.

## 2. Decisões de interface e de comportamento

1. **Onde mora: `packages/chords/src/cifraclubCollapse.ts`.** Mesmo pacote e prefixo da #209 (`cifraclub*`). Depende só do tipo `ClassifiedLine`. Não é um pacote novo: não há ganho em workspace próprio para uma função de 60 linhas. Nenhuma mudança no spec.
2. **Entrada são as linhas, não o texto.** `ClassifiedLine` carrega o tipo de cada linha (acorde, letra, rótulo, seção, branco). A #211 precisa desse tipo para transpor só acordes, e o colapso precisa dele para não tratar um rótulo como estrofe. O cabeçalho (`Tom:`, `Capotraste:`) não entra: quem compõe o texto final é quem chama.
3. **Saída devolve as duas versões e os metadados.** `lines`/`text` (colapsado) e `original`/`originalText` (entrada, intacta). Restaurar o texto inteiro é trocar para `originalText`. `collapses` descreve cada colapso (posição no colapsado e no original), o que permite desfazer um colapso só no futuro, sem recalcular. Desfazer um colapso só **não** é implementado nesta entrega.
4. **Definição de estrofe:** linhas seguidas que não são branco nem seção. Seção e branco separam estrofes, como no formato da #209.
5. **Repetição exata:** duas estrofes são iguais quando têm o mesmo número de linhas, e cada linha tem o mesmo `text`, `kind` e `ambiguous`. Diferença de um espaço **não** conta: falso negativo (não colapsar) é aceitável; falso positivo apagaria uma letra diferente. Uma estrofe que é só o início de outra maior (prefixo) **não** é repetição.
6. **Escopo: repetição de período 1.** A #210 pede "estrofes idênticas imediatamente em sequência". Um refrão de duas estrofes que se repete em bloco (`A, B, A, B`, como o "Refrão 2" do exemplo da #205) **não** colapsa nesta entrega. Isso é pergunta em aberto para a pessoa (ver §8).
7. **Marcador:** linha própria, tipo `label`, texto `(Nx)`, logo **depois** do bloco e **sem** linha em branco entre o bloco e o marcador. Segue o formato que `classifyLine` já reconhece (`(2x)` vira `label`, teste da #209). A linha em branco que separava o grupo do conteúdo seguinte é mantida.
8. **Bloco só de rótulos não colapsa** (ex.: `(2x)` repetido): é mantido como está.
9. **Linhas em branco entre repetições somem** (qualquer quantidade); as demais linhas do grupo são mantidas com a indentação.
10. **Pura:** não muta a entrada. Devolve cópias.

## 3. Interface TypeScript exata

Em `packages/chords/src/cifraclubCollapse.ts`:

```ts
import type { ClassifiedLine } from './cifraclubLines';

/** Um colapso feito: as repetições seguidas de uma estrofe viraram um bloco e um marcador. */
export interface StropheCollapse {
  /** Índice em `lines` (colapsado) da primeira linha do bloco. */
  at: number;
  /** Quantas vezes a estrofe aparecia seguida (>= 2). O marcador gerado é `(${times}x)`. */
  times: number;
  /** Índice em `original` da primeira linha do grupo repetido. */
  originalStart: number;
  /** Quantas linhas o grupo ocupa em `original`: as repetições, com as linhas em branco entre elas. */
  originalLength: number;
}

export interface CollapseResult {
  /** Corpo com as estrofes repetidas colapsadas: a versão a exibir e salvar. */
  lines: ClassifiedLine[];
  /** `lines` como texto do corpo (sem cabeçalho Tom/Capotraste). */
  text: string;
  /** Corpo como entrou, sem alteração: é o texto original para ver ou restaurar. */
  original: ClassifiedLine[];
  /** `original` como texto do corpo. */
  originalText: string;
  /** Um item por colapso; vazio quando nada foi colapsado. */
  collapses: StropheCollapse[];
}

export function collapseRepeats(lines: ClassifiedLine[]): CollapseResult;
```

Reexportação em `packages/chords/src/index.ts` (Tarefa 4):

```ts
export { collapseRepeats } from './cifraclubCollapse';
export type { CollapseResult, StropheCollapse } from './cifraclubCollapse';
```

## 4. Tarefas

Fluxo de cada tarefa: teste escrito e rodando em vermelho, código, teste verde.

### Tarefa 0: preparar o ambiente (sem TDD)

Arquivos: nenhum.

- [ ] Esta worktree não tem `node_modules`. Rodar `npm ci` na raiz da worktree.
- [ ] Rodar `npm test -w @cifras/chords` e confirmar baseline verde antes de mexer. Se não estiver verde, parar e reportar ao orquestrador.

### Tarefa 1: fixtures sintéticas

Arquivos:
- Criar: `packages/chords/src/__tests__/cifraclubCollapseFixtures.ts`

Letra inventada para teste, sem relação com música real (direitos autorais). Não copiar letra de nenhuma música, nem a do exemplo da #205.

- [ ] Criar o arquivo com o conteúdo abaixo:

```ts
// Letra inventada para teste. Não é música real: sem direitos autorais.
export const SECTION = '[Refrão 1]';

// Estrofe de quatro linhas: acordes, letra, acordes, letra.
export const CHORUS: string[] = [
  'G                 C9',
  '  Vento leve na varanda',
  'Em7                D',
  '  Sopra a tarde sem pressa',
];

// Estrofe de duas linhas, diferente do refrão.
export const BRIDGE: string[] = ['C9                G', '  Ponte feita de sombra'];
```

### Tarefa 2: testes de `collapseRepeats` (vermelho)

Grupo: sequencial (depende da Tarefa 1; o código vem na Tarefa 3).

Arquivos:
- Criar: `packages/chords/src/cifraclubCollapse.test.ts`

**Teste primeiro.** Os casos cobrem: o caso feliz, repetições de ordem maior, seção, não consecutivas, prefixo, trecho parcialmente repetido, dois grupos, linhas em branco extras, linha ambígua, rótulo, releitura e pureza.

```ts
import { describe, expect, it } from 'vitest';
import { collapseRepeats } from './cifraclubCollapse';
import { classifyBody } from './cifraclubLines';
import { BRIDGE, CHORUS, SECTION } from './__tests__/cifraclubCollapseFixtures';

// Linhas de corpo (texto cru) -> linhas classificadas, pelo mesmo caminho de formatCifraClub.
const body = (rows: string[]) => classifyBody(rows);

describe('collapseRepeats', () => {
  it('sem repetição: nada muda e não há colapso', () => {
    const r = collapseRepeats(body([...CHORUS, '', ...BRIDGE]));
    expect(r.text).toBe([...CHORUS, '', ...BRIDGE].join('\n'));
    expect(r.collapses).toEqual([]);
  });

  it('duas estrofes idênticas seguidas viram uma com (2x)', () => {
    const r = collapseRepeats(body([...CHORUS, '', ...CHORUS]));
    expect(r.text).toBe([...CHORUS, '(2x)'].join('\n'));
    expect(r.collapses).toEqual([{ at: 0, times: 2, originalStart: 0, originalLength: 9 }]);
  });

  it('três repetições seguidas viram (3x)', () => {
    const r = collapseRepeats(body([...CHORUS, '', ...CHORUS, '', ...CHORUS]));
    expect(r.text).toBe([...CHORUS, '(3x)'].join('\n'));
    expect(r.collapses).toEqual([{ at: 0, times: 3, originalStart: 0, originalLength: 14 }]);
  });

  it('colapsa dentro de uma seção e mantém a linha em branco depois do grupo', () => {
    const r = collapseRepeats(body([SECTION, '', ...CHORUS, '', ...CHORUS, '', ...BRIDGE]));
    expect(r.text).toBe([SECTION, '', ...CHORUS, '(2x)', '', ...BRIDGE].join('\n'));
    expect(r.collapses).toEqual([{ at: 2, times: 2, originalStart: 2, originalLength: 9 }]);
  });

  it('estrofes iguais separadas por outra estrofe ou por seção não colapsam', () => {
    const outraEstrofe = collapseRepeats(body([...CHORUS, '', ...BRIDGE, '', ...CHORUS]));
    expect(outraEstrofe.collapses).toEqual([]);
    expect(outraEstrofe.text).toBe([...CHORUS, '', ...BRIDGE, '', ...CHORUS].join('\n'));

    const comSecao = collapseRepeats(body([...CHORUS, '', '[Ponte]', '', ...CHORUS]));
    expect(comSecao.collapses).toEqual([]);
  });

  it('estrofe que é só início de outra maior não colapsa', () => {
    const rows = [...CHORUS, '', ...CHORUS, '  Mais uma linha'];
    const r = collapseRepeats(body(rows));
    expect(r.collapses).toEqual([]);
    expect(r.text).toBe(rows.join('\n'));
  });

  it('só o trecho repetido colapsa: X, Y, Y vira X, Y, (2x)', () => {
    const r = collapseRepeats(body([...BRIDGE, '', ...CHORUS, '', ...CHORUS]));
    expect(r.text).toBe([...BRIDGE, '', ...CHORUS, '(2x)'].join('\n'));
    expect(r.collapses).toEqual([{ at: 3, times: 2, originalStart: 3, originalLength: 9 }]);
  });

  it('dois grupos repetidos na mesma cifra colapsam cada um', () => {
    const r = collapseRepeats(body([...CHORUS, '', ...CHORUS, '', ...BRIDGE, '', ...BRIDGE]));
    expect(r.text).toBe([...CHORUS, '(2x)', '', ...BRIDGE, '(2x)'].join('\n'));
    expect(r.collapses.map((c) => c.at)).toEqual([0, 6]);
  });

  it('linhas em branco extras entre as repetições somem no colapso', () => {
    const r = collapseRepeats(body([...CHORUS, '', '', ...CHORUS]));
    expect(r.text).toBe([...CHORUS, '(2x)'].join('\n'));
    expect(r.collapses[0]?.originalLength).toBe(10);
  });

  it('estrofe com linha ambígua (E) colapsa e preserva a classificação', () => {
    const estrofe = ['  Vou com a fé', 'E'];
    const r = collapseRepeats(body([...estrofe, '', ...estrofe]));
    expect(r.text).toBe([...estrofe, '(2x)'].join('\n'));
    expect(r.lines[1]).toEqual({ kind: 'lyric', text: 'E', ambiguous: true });
  });

  it('bloco só de rótulos não colapsa', () => {
    const r = collapseRepeats(body(['(2x)', '', '(2x)']));
    expect(r.collapses).toEqual([]);
    expect(r.text).toBe('(2x)\n\n(2x)');
  });

  it('o texto colapsado relê com os mesmos tipos de linha (o marcador é rótulo)', () => {
    const r = collapseRepeats(body([...CHORUS, '', ...CHORUS]));
    const reread = classifyBody(r.text.split('\n'));
    expect(reread.map((l) => l.kind)).toEqual(r.lines.map((l) => l.kind));
    expect(reread.at(-1)?.kind).toBe('label');
  });

  it('não altera a entrada e devolve o original intacto', () => {
    const input = body([...CHORUS, '', ...CHORUS]);
    const snapshot = JSON.parse(JSON.stringify(input));
    const r = collapseRepeats(input);
    expect(input).toEqual(snapshot);
    expect(r.originalText).toBe([...CHORUS, '', ...CHORUS].join('\n'));
    expect(r.original).toEqual(snapshot);
  });
});
```

- [ ] Rodar `npm test -w @cifras/chords -- cifraclubCollapse` e confirmar **falha** (o módulo ainda não existe). Só então seguir.

### Tarefa 3: implementação de `collapseRepeats` (verde)

Arquivos:
- Criar: `packages/chords/src/cifraclubCollapse.ts`

**Código depois do teste.** A busca de repetição fica numa função à parte (`nextRepeat`), sem `while (true)`, para não depender de regra de lint sobre laço infinito.

```ts
import type { ClassifiedLine } from './cifraclubLines';

/** Um colapso feito: as repetições seguidas de uma estrofe viraram um bloco e um marcador. */
export interface StropheCollapse {
  /** Índice em `lines` (colapsado) da primeira linha do bloco. */
  at: number;
  /** Quantas vezes a estrofe aparecia seguida (>= 2). O marcador gerado é `(${times}x)`. */
  times: number;
  /** Índice em `original` da primeira linha do grupo repetido. */
  originalStart: number;
  /** Quantas linhas o grupo ocupa em `original`: as repetições, com as linhas em branco entre elas. */
  originalLength: number;
}

export interface CollapseResult {
  /** Corpo com as estrofes repetidas colapsadas: a versão a exibir e salvar. */
  lines: ClassifiedLine[];
  /** `lines` como texto do corpo (sem cabeçalho Tom/Capotraste). */
  text: string;
  /** Corpo como entrou, sem alteração: é o texto original para ver ou restaurar. */
  original: ClassifiedLine[];
  /** `original` como texto do corpo. */
  originalText: string;
  /** Um item por colapso; vazio quando nada foi colapsado. */
  collapses: StropheCollapse[];
}

const copy = (line: ClassifiedLine): ClassifiedLine => ({ ...line });

// Estrofe: linhas seguidas que não são branco nem seção. Branco e seção separam estrofes.
function isStrophe(line: ClassifiedLine | undefined): boolean {
  return line !== undefined && line.kind !== 'blank' && line.kind !== 'section';
}

// Mesmas linhas, na mesma ordem, com o mesmo texto, tipo e marca de ambiguidade.
function sameStrophe(a: ClassifiedLine[], b: ClassifiedLine[]): boolean {
  return (
    a.length === b.length &&
    a.every((line, k) => {
      const other = b[k];
      return (
        other !== undefined &&
        line.text === other.text &&
        line.kind === other.kind &&
        line.ambiguous === other.ambiguous
      );
    })
  );
}

// Início da próxima repetição de `strophe` depois de `end` (só linhas em branco no meio), ou -1.
// Se a estrofe repetida é só o começo de uma estrofe maior, não é repetição.
function nextRepeat(original: ClassifiedLine[], end: number, strophe: ClassifiedLine[]): number {
  let start = end;
  while (original[start]?.kind === 'blank') start += 1;
  const tail = start + strophe.length;
  if (!sameStrophe(strophe, original.slice(start, tail))) return -1;
  return isStrophe(original[tail]) ? -1 : start;
}

export function collapseRepeats(lines: ClassifiedLine[]): CollapseResult {
  const original = lines.map(copy);
  const out: ClassifiedLine[] = [];
  const collapses: StropheCollapse[] = [];
  let i = 0;
  while (i < original.length) {
    if (!isStrophe(original[i])) {
      out.push(copy(original[i]!));
      i += 1;
      continue;
    }
    let len = 1;
    while (isStrophe(original[i + len])) len += 1;
    const strophe = original.slice(i, i + len);

    let end = i + len;
    let times = 1;
    let next = nextRepeat(original, end, strophe);
    while (next !== -1) {
      times += 1;
      end = next + len;
      next = nextRepeat(original, end, strophe);
    }

    // Bloco só de rótulos (ex.: `(2x)`) não é estrofe: fica como está.
    const labelOnly = strophe.every((line) => line.kind === 'label');
    if (times > 1 && !labelOnly) {
      collapses.push({ at: out.length, times, originalStart: i, originalLength: end - i });
      out.push(...strophe.map(copy), { kind: 'label', text: `(${times}x)`, ambiguous: false });
      i = end;
    } else {
      out.push(...strophe.map(copy));
      i += len;
    }
  }
  const joined = (ls: ClassifiedLine[]): string => ls.map((l) => l.text).join('\n');
  return {
    lines: out,
    text: joined(out),
    original,
    originalText: joined(original),
    collapses,
  };
}
```

Nota: com `labelOnly` e `times > 1`, a primeira cópia é emitida e `i` avança só um bloco; as cópias seguintes são reavaliadas e também saem como estão. O resultado é a entrada inalterada, sem laço infinito, porque `i` sempre avança.

- [ ] Rodar `npm test -w @cifras/chords -- cifraclubCollapse` e confirmar verde (todos os casos da Tarefa 2).

### Tarefa 4: exportação pública

Depende da Tarefa 3.

Arquivos:
- Modificar: `packages/chords/src/index.ts`

- [ ] Acrescentar ao final de `index.ts`:

```ts
export { collapseRepeats } from './cifraclubCollapse';
export type { CollapseResult, StropheCollapse } from './cifraclubCollapse';
```

- [ ] Sem teste novo para o `index.ts`: o typecheck cobre a exportação. Se um nome faltar, o `typecheck` falha.

### Tarefa 5: suíte completa do pacote

Depende das Tarefas 3 e 4.

- [ ] Rodar `npm test -w @cifras/chords`: tudo verde, incluindo os testes da #209 (`cifraclub*`, `lines`, `lyrics` etc.), que não podem ser afetados.

## 5. Fixtures e direitos autorais

- Todas as fixtures são sintéticas, em `__tests__/cifraclubCollapseFixtures.ts` (Tarefa 1). A letra é inventada.
- Nenhuma linha da música do exemplo da #205 entra no repositório, nem em teste, nem em comentário.
- Os testes não acessam rede, Cifra Club nem Firebase.

## 6. Grupos de execução

Não há grupos paralelos nesta entrega. É um módulo novo com arquivos em cadeia: fixture → teste → código → exportação. Dividir em subagentes só geraria retrabalho de interface.

| Ordem | Tarefa | Arquivos tocados | Depende de |
| --- | --- | --- | --- |
| 0 | ambiente | — | — |
| 1 | fixtures | `__tests__/cifraclubCollapseFixtures.ts` | 0 |
| 2 | testes (vermelho) | `cifraclubCollapse.test.ts` | 1 |
| 3 | código (verde) | `cifraclubCollapse.ts` | 2 |
| 4 | exportação | `index.ts` | 3 |
| 5 | suíte completa | — | 3, 4 |

## 7. Verificação final (antes do PR)

- [ ] `npm test -w @cifras/chords`: tudo verde.
- [ ] `npm run typecheck -w @cifras/chords`: verde (strict, `noUncheckedIndexedAccess`).
- [ ] `npm run lint`: verde.
- [ ] `npx prettier --check packages/chords/src`: verde. (`docs` e `*.md` estão no `.prettierignore`, então o plano não entra na checagem.)
- [ ] Grep de letra real: `git grep -n -E "Há uma nova canção|Estou sonhando|Grandes coisas|Quem diria|Eu já sai|Sublime|FHOP" -- packages`: nenhum resultado.
- [ ] Grep de caractere invisível no código novo: `git grep -n "u200B" -- packages/chords/src/cifraclubCollapse.ts` não deve achar nada (o colapso não trata texto cru; a limpeza fica na #209).
- [ ] Diff-stat contra `origin/main` (não `origin/develop`: esta branch parte de `origin/main`, como a #209). Antes, `git fetch origin`. Usar três pontos, a partir do merge-base: `git diff --stat origin/main...HEAD`. Esperado: só `packages/chords/src/cifraclubCollapse.ts`, `cifraclubCollapse.test.ts`, `__tests__/cifraclubCollapseFixtures.ts`, `index.ts` e este plano.
- [ ] `docs/sistema.md` não muda: a entrega não altera comportamento do app (nada é ligado à UI nem ao fluxo de importação ainda).
- [ ] Paper e `docs/design-system.md`: não se aplicam (sem UI).
- [ ] Teste no celular: não se aplica (não mexe em `viewer/`, `setlists/` nem `pad/`).

## 8. Riscos e pendências

- **Decisão para a pessoa (antes da #215):** o "Refrão 2" do exemplo da #205 é `A, B, A, B` (duas estrofes que se repetem em bloco). Esta entrega não colapsa esse caso, porque a #210 pede estrofes idênticas em sequência. Ampliar para bloco de estrofes é uma heurística maior e mais arriscada (pode colapsar trecho que não é refrão). Proposta: manter período 1 agora e decidir a ampliação com a pessoa, em entrega própria, se ela quiser.
- **Persistência do original (#214):** esta entrega devolve `originalText`, mas não o salva. Recomendação para a #214: guardar `originalText` ao lado de `text` em `arrangements`, porque a heurística pode errar e a restauração depois de salvar depende disso. O custo é pequeno, é só texto.
- **Falso negativo aceito:** estrofes iguais com diferença de um espaço não colapsam. Isso é deliberado (ver §2, decisão 5).
- **Linha `E` sozinha:** a ambiguidade A/E vem da #209. Aqui ela entra na comparação com o `kind` e o `ambiguous` da linha, então estrofes com `E` só colapsam quando a classificação bate. Como a classificação depende da linha de baixo, não há caso real de mesmo texto com tipo diferente dentro de uma estrofe maximal; o teste de linha ambígua pina o comportamento.
- **Marcador `(Nx)` antes ou depois:** o plano põe o marcador depois do bloco, em linha própria. Se a pessoa preferir `(2x)` antes do bloco ou na linha do cabeçalho `[Refrão]`, muda só a montagem em `out.push` (Tarefa 3) e os testes que pinam o formato.
