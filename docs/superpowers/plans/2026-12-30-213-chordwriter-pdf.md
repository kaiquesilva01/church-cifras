# Writer texto→PDF (`TextWriter`): plano de implementação (#213)

> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos (§6). Cada tarefa começa pelo teste (TDD), com o teste vermelho antes do código. Passos com checkbox (`- [ ]`) para acompanhamento. **Nenhum passo deste plano faz deploy, mexe em Rules/Functions ou liga o writer a alguma tela.** Agentes não commitam: o orquestrador commita por tarefa, depois da conferência.

**Goal:** entregar uma função pura de texto → PDF: recebe uma cifra já estruturada (título, tom, capotraste e as linhas classificadas que `formatCifraClub`/`collapseRepeats` devolvem) e gera um PDF A4 paginado, em fonte monoespaçada, com acordes alinhados por coluna. Esta entrega **não grava nada**, **não tem schema** (#214) e **não tem UI** (#215).

**Architecture:** tudo em `packages/overlay` (dono: `backend-dev`; não há UI). Três módulos novos, um de layout puro (sem PDF, testável sem fonte), um de desenho (`pdf-lib`) e a fonte de símbolos. O charset compartilhado ganha só as aspas. A fonte de símbolos é um arquivo novo, só para `♭` e `♯`.

**Tech Stack:** TypeScript `strict` (`noUncheckedIndexedAccess`), Vitest 5, `pdf-lib` 1.17.1, `@pdf-lib/fontkit` 1.1.1, `subset-font` 2.9.0 (script de geração). Nenhuma dependência nova no `package.json`; só uma fonte binária nova com licença OFL.

**Issue:** #213, "Parte de #205". **Base e PR:** `origin/main` (`b72c112`), PR direto para `main`, sem `develop` (exceção registrada na Análise da #205 e usada nas #209-#212; não reabrir). **Atenção:** `AGENTS.md` manda PR para `develop`; ver §7, último item. **Donos:** `backend-dev` (todo o `packages/overlay`). `frontend-dev` não participa: sem tela.

**Nota de nome:** a issue chama a entrega de `ChordWriter`. No código ela se chama **`TextWriter`** (§3, D1). O nome `ChordWriter` continua sendo da interface de overlay, em `packages/overlay/src/overlayWriter.ts`.

---

## 0. Decisões técnicas (registradas, sem pergunta pendente)

O único gatilho genuíno (5) foi respondido pela pessoa (§2). As decisões abaixo são de agentes, com motivo.

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Nome **`TextWriter`** / `createTextWriter`, com interface própria. **Não** implementa a `ChordWriter` existente. | A interface atual é `write(pdfBytes, plan: TransposePlan): Promise<Uint8Array>`: exige um PDF de entrada e um plano sobre posições de um PDF existente. Este caso não tem PDF de entrada nem plano. Forçar a assinatura exigiria parâmetros falsos. Reusar o nome geraria confusão: `ChordWriter` é overlay, `TextWriter` é gerado do zero. A #214 (`writer: 'text'`) e a #205 devem usar `TextWriter`. |
| D2 | A entrada é **`ClassifiedLine[]`** (de `@cifras/chords`), não string. | `formatCifraClub(...).lines` e `collapseRepeats(...).lines` já trazem o tipo de cada linha (`blank`, `section`, `chords`, `label`, `lyric`). Reclassificar a partir do texto duplicaria a lógica de #209 e poderia divergir dela. |
| D3 | Tom e capotraste vêm como **campos separados** (`tone`, `capo`), não lidos do texto. | `CifraClubText` já devolve `tone` e `capo` separados. A #214 vai guardar os dois. |
| D4 | **A4 retrato**, margens de 2 cm (56,7 pt), **só fonte monoespaçada** (Cifras Mono Regular/Bold). Nada de medir texto proporcional. | Acordes precisam cair sobre a sílaba certa (anti-objetivo da §3 do spec). Liberation Mono tem avanço de 0,6001 em para todos os caracteres usados (medido: `A`, espaço, `ç`, aspas, `♯`). Posição = coluna × célula, sem `fontkit.layout`. |
| D5 | **Tamanho automático** do corpo, um só para o documento: o maior entre 11, 10, 9 e 8 pt em que a linha mais longa cabe na largura útil (481,88 pt). | A 11 pt cabem **72 colunas**: 72 × 0,6001 × 11 = 475,3 pt. A 73 colunas dão 73 × 0,6001 × 11 = 481,8803 pt, que passa de 481,88 pt por 0,0003 pt: não cabe. Por isso 73 a 80 colunas caem para 10 pt (80 × 0,6001 × 10 = 480,1), 81 a 89 para 9 pt (89 × 0,6001 × 9 = 480,7) e 90 a 100 para 8 pt (100 × 0,6001 × 8 = 480,1). Um tamanho por documento evita páginas com tamanhos diferentes. |
| D6 | **Linha mais longa que 100 colunas (8 pt)** não é quebrada: sai pela margem e gera aviso `line-too-long`. | Quebrar a linha de acordes separaria acorde e sílaba (anti-objetivo). É caso raro; o aviso aparece na #215 para a pessoa corrigir. |
| D7 | **Paginação gulosa por unidades** (regras de unidade em D20); quebra de página dentro de uma seção é permitida. | A regra de não quebrar acorde da letra e de não deixar seção órfã no fim da página vem do uso no culto. Quebra greedy é suficiente: sem otimização global. |
| D8 | **Cabeçalho só na página 1** (título em negrito, `Tom:` e `Capotraste:`, tamanhos em D18). **Rodapé em todas as páginas**: `título · p. N/M` em 8 pt. | Título na primeira página economiza espaço; o rodapé deixa a folha identificável se ela se separar do conjunto. |
| D9 | **Aspas tipográficas** (`“ ” ‘ ’ „ ‚`, U+201C/D, U+2018/9, U+201E, U+201A) entram no **`SUBSET_CHARSET` compartilhado**. | Verificado: presentes nas **8** fontes-fonte. Entram nas 8 versões reduzidas sem binário novo. O teste de cobertura dos 8 continua válido. |
| D10 | **`♭` (U+266D) e `♯` (U+266F)** saem de uma **fonte de símbolos nova** (`CifrasSymbols-Regular.ttf`), não do charset compartilhado. | `♭` não existe em nenhuma das 8 fontes-fonte. `♯` existe só nas duas Liberation; Roboto e RobotoMono não têm. Pôr `♯` no charset compartilhado quebraria o teste de cobertura de Roboto/RobotoMono. Uma fonte só para os dois símbolos dá um mecanismo único. A fonte é **Noto Sans Mono** (não a Noto Music do pré-voo — ver D17: a A0 mediu o avanço da Noto Music, achou 0,299/0,325 em, fora da tolerância, e trocou de fonte como a própria regra manda). |
| D11 | **Fonte de símbolos só Regular**; os acordes em negrito que tenham `♭`/`♯` usam o mesmo arquivo. | Símbolo de tom sai de forma parecida em negrito e regular; não justifica uma segunda fonte. Evita `FontId` novo. |
| D12 | **Não se acrescenta `FontId` nem se altera `FONT_FILES`.** O writer recebe **dois carregadores**: `loadFont: FontBytesLoader` (Cifras Mono) e `loadSymbolFont: () => Promise<Uint8Array>`. | `FONT_FILES` é iterado por `glyphs.test.ts`, `fonts.test.ts` e `measure.ts`; um `FontId` novo exigiria um caso de teste novo para chord overlay sem motivo. |
| D13 | **Embutir fontes completas** (`embedFont(..., { subset: false })`), como `overlayWriter.ts`. | O subsetter do `@pdf-lib/fontkit` emite contornos quebrados em alguns glifos (comentário em `overlayWriter.ts`). Os arquivos já são reduzidos pelo `subset-fonts.mjs` (~30-40 KB); embutir inteiro custa pouco. Igual à regra de PDFs gerados (`sistema.md`, linha 193). |
| D14 | `subset-fonts.mjs` passa a ter **charset por arquivo**. | O script hoje aplica `SUBSET_CHARSET` a todo `source/*.ttf`. Um original novo sairia sem `♭`, e o teste de cobertura passaria a valer só para os 8 antigos. |
| D15 | **Agentes não commitam.** Cada tarefa volta como texto; o orquestrador grava e commita. | Dois `backend-dev` em paralelo na mesma worktree com commits próprios colidiriam no índice. |
| D16 | Fora do escopo desta entrega: a **gramática de acordes** (`CHORD_PATTERN` em `packages/chords/src/chord.ts`) continua sem `♭`/`♯`. | Mudar `packages/chords` é outra entrega. Consequência e pendência em §7. |
| D17 | **Avanço de `♭`/`♯` na fonte de símbolos.** A Tarefa A0 mede o `advanceWidth` dos dois glifos (`fontTools`). Se for 0,6001 em, nada muda. Se diferir, o glifo é **centrado na célula** (fórmula em §3.2). Se a diferença for maior que 0,05 em, a A0 procura outra fonte de símbolos com avanço monoespaçado; se não houver, fica a centralização, com a limitação registrada em `fonts/README.md`. **Aplicada:** a Noto Music tinha 0,299/0,325 em (fora da tolerância); a A0 trocou para **Noto Sans Mono** (0,600 em, mesmo commit do `google/fonts`), que ainda difere de 0,6001 em por uma fração desprezível (0,00005 em por lado) — a centralização se aplica, mas o deslocamento é imperceptível. | O layout assume célula de 0,6001 em para todo caractere (D4), mas a fonte de símbolos é de outra família. Centralizar é a única posição que não desalinha o glifo para um dos lados. Nenhum dos casos volta à pessoa. |
| D18 | **Cabeçalho cabe por redução de tamanho, não por quebra.** Título em negrito começa em 14 pt e desce em passos de 1 pt (14, 13, …, 8) até caber na largura útil; `Tom:` e `Capotraste:` em 10 pt, com a mesma regra (até 8 pt). Se nem 8 pt cabe, a linha sai pela margem com aviso `line-too-long` e `line: 0` (0 = cabeçalho). Contagem: cada caractere = 1 coluna. | Medido: a 14 pt cabem 57 colunas (481,88 ÷ (0,6001 × 14) = 57,3). Quebrar o título criaria mais uma linha de cabeçalho, com regra nova de quebra; reduzir reusa a mesma lógica do corpo (D5). Título com 58 colunas sai a 13 pt. |
| D19 | **Negrito por papel:** `title` e `chords` em negrito; `meta`, `section`, `lyric`, `label` e `blank` em regular. | Acordes em negrito é o uso de cifra impressa; D11 já pressupõe acordes em negrito. Seção, letra e rótulos ficam regulares para o acorde se destacar. |
| D20 | **Agrupamento de unidades (fecha a regra de §3.1 para `blank`, `label` e seção).** (1) `chords` + `lyric` seguinte = unidade de duas linhas. (2) `label` (inclusive `(Nx)`) cola na unidade anterior. (3) `section`, o `blank` que a sucede e a unidade seguinte (com seus `label`) são **uma** unidade. (4) `chords` ou `lyric` isolado = unidade de uma linha. (5) `blank` fora de seção é **separador**: sai se couber depois da unidade anterior; se não couber, é descartado; nunca abre página. Seção que é a última linha do corpo fica sozinha, como última linha do documento. | `assembleBody` (`packages/chords/src/cifraclub.ts`) sempre põe um `blank` depois de uma seção: a regra antiga tomaria esse `blank` como "unidade seguinte". O `label` do `(Nx)` sai de `collapseRepeats` logo após a estrofe e não pode abrir página sozinho. Separador descartável resolve "linha em branco nunca abre página" sem perder a regra de não deixar seção órfã. |
| D21 | **Helper `nameRecords()` vai para um arquivo de teste novo**, `packages/overlay/test/nameRecords.ts`, exportado e usado por `subsetFonts.test.ts` e `symbolFont.test.ts`. `helpers.ts` **não muda**. | `nameRecords()` é local em `subsetFonts.test.ts`. Mover para `helpers.ts` mexeria num arquivo que o writer e o overlay já usam; um arquivo próprio mantém o diff do Grupo A dentro do próprio grupo. Duplicar a função daria duas cópias de um parser binário. |
| D22 | **`RENAMES` ganha `CifrasSymbols-Regular.ttf` → família `Cifras Symbols`, estilo `Regular`**, mesmo que a fonte não declare nome reservado. | O nome do PDF é contrato (B3: o texto extraído mostra `CifrasSymbols`). Sem a entrada, o PDF mostra `NotoMusic-Regular`, nome de outra fonte. A regra de renomear vale para qualquer fonte modificada, não só para as reservadas. |

---

## 1. Contexto verificado (lido no código, não só no resumo)

**Charset atual** (`packages/overlay/scripts/charset.mjs`): ASCII imprimível de chord, Latin-1 (`U+00A0`-`U+00FF`) e `–—…`. O teste `test/subsetFonts.test.ts` repete o charset esperado à mão (`expectedCharset`) e exige cobertura em todos os 8 arquivos.

**Cobertura das fontes-fonte** (`packages/overlay/fonts/source/`, medida com `fontTools`):

| Caractere | Liberation Mono/Sans (×4) | Roboto (×2) | RobotoMono (×2) |
| --- | --- | --- | --- |
| `“ ” ‘ ’ „ ‚` (U+201C/D, U+2018/9, U+201E, U+201A) | presente | presente | presente |
| `♯` (U+266F) | presente | **ausente** | **ausente** |
| `♭` (U+266D) | **ausente** | **ausente** | **ausente** |

Avanço monoespaçado: Liberation Mono avança 0,6001 em para `A`, espaço, `ç`, `“` e `♯`. RobotoMono também em 0,6001 nos caracteres que testei (sem `♯`).

**Formato de entrada** (`packages/chords/src/cifraclub.ts`): `formatCifraClub({tone, capo, body})` devolve `{ text, tone, key, capo, lines, warnings }`. `lines` é `ClassifiedLine[]` do corpo, sem cabeçalho, com seções já separadas por linhas em branco: `assembleBody` põe sempre um `blank` depois de cada `section`, e só tira o último `blank` do fim do corpo (por isso uma seção pode ser a última linha). `collapseRepeats(lines)` (`cifraclubCollapse.ts`) devolve `lines` com o marcador `(Nx)` como `label`, colado logo após a estrofe. Tipos de linha (`cifraclubLines.ts`): `blank | section | chords | label | lyric`.

**Gramática** (`packages/chords/src/chord.ts`, linhas 12-13): `CHORD_PATTERN` aceita `#` e `b` ASCII. Um token com `♯` (ex.: `F♯m`) não casa, e `classifyToken` o trata como `word`, então a linha vira `lyric`. Verificado pela leitura da regex; **não rodei o teste**.

**Escrita atual** (`packages/overlay/src/overlayWriter.ts`): `createOverlayWriter(loadFont)` retorna `ChordWriter` (`write(pdfBytes, plan)`). Chama `doc.registerFontkit(fontkit)` (wrapper de `./fontkit`, o mesmo de `measure.ts`) e embute com `subset: false`. Exportado por `packages/overlay/src/index.ts` junto com `createRewriteWriter`.

**Utilitários de teste:** `loadFontFromDisk(id: FontId)` e `loadAllFonts()` estão em `packages/overlay/test/helpers.ts` (só carregam `FontId`). `readTextLines(data: Uint8Array)` é exportado por `packages/pdf/src/index.ts` e `overlay` já o importa em `test/writer.test.ts` (`@cifras/pdf` está em `devDependencies`/`dependencies` de `overlay`).

**Geração de fontes** (`packages/overlay/scripts/subset-fonts.mjs`): lê **todo** `fonts/source/*.ttf`, aplica `SUBSET_CHARSET` a todos, renomeia (`RENAMES`, chaveado pelo **nome do arquivo de origem**, ex.: `'LiberationMono-Regular.ttf'`), reescreve a tabela `name` (IDs 1-6 do subset ou do renomeio; IDs 0 e 7-14 copiados do original) e grava em `fonts/`. Saída **commitada** (o README diz "outputs are committed"). Comando: `npm run fonts:subset -w @cifras/overlay`.

**Ambiente:** `node_modules` não existe na worktree. Antes de qualquer teste: `npm ci`. `.nvmrc` pede Node 22 (a máquina tem v24.21).

---

## 2. Gatilhos (§5.1 do roteiro)

| # | Gatilho | Resultado |
| --- | --- | --- |
| 1 | Dado novo sobre pessoas | Não. Cifra é texto de música. |
| 2 | Muda o que um papel vê ou faz | Não. Sem tela, sem rota, sem Rules. |
| 3 | Custo Firebase/GCP | Não. Puro navegador/biblioteca. |
| 4 | Passo manual da pessoa | Não. A fonte é baixada e verificada pelo agente (A0). |
| 5 | Contraria não-objetivo de spec | **Resolvido pela pessoa (ver abaixo).** |
| 6 | Dado de produção sem volta | Não. |
| 7 | Altera travas (`.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md`, `CLAUDE.md`) | Não. `packages/overlay` não é trava. |

**Gatilho 5 (resolvido).** O spec `docs/superpowers/specs/2026-11-13-church-cifras-design.md` §3 lista como não-objetivo: "Editor de cifras no sistema (o PDF continua sendo feito no Google Docs)". `docs/sistema.md` (linha 48) diz: "Transposição parte sempre de um PDF feito à mão, nunca de um gerado". A #205 quer cifra **editável** em texto e PDF **gerado** pelo app, sem salvar o PDF.

**Resposta da pessoa (registrada):** implementar sem mexer em spec nem em `sistema.md` por enquanto. `TextWriter` é uma opção nova, em paralelo ao fluxo atual; a pessoa quer validar no site de teste antes de qualquer atualização de documentação. A atualização do spec e do `sistema.md` fica para depois dessa validação, fora desta entrega.

**Efeito:** **implementação liberada.** A1, B1 e a pesquisa A0 podem começar. Esta entrega não altera spec nem `docs/sistema.md`.

---

## 3. Interfaces TypeScript exatas

### 3.1 `packages/overlay/src/textLayout.ts` (nova, pura, sem `pdf-lib`)

```ts
import type { ClassifiedLine } from '@cifras/chords';

/** Entrada do writer. `lines` vem de `formatCifraClub(...).lines` ou `collapseRepeats(...).lines`. */
export interface TextCifra {
  /** Título da música. Vazio omite o título e gera aviso `missing-title`. */
  title: string;
  /** Tom como está no cabeçalho (`Bb (com forma de G)`). null omite a linha `Tom:`. */
  tone: string | null;
  /** Capotraste como está no cabeçalho (`3ª casa`). null omite a linha `Capotraste:`. */
  capo: string | null;
  lines: ClassifiedLine[];
}

export type TextWarning =
  /** `line` é a linha do corpo (base 1). */
  | { kind: 'unsupported-char'; codePoint: number; line: number }
  /** `line` é a linha do corpo (base 1); `line: 0` é o cabeçalho (título, `Tom:` ou `Capotraste:`). */
  | { kind: 'line-too-long'; line: number; columns: number }
  | { kind: 'missing-title' }
  | { kind: 'empty-body' };

/** Uma linha já pronta para desenhar. `height` em pt; a posição vertical é do writer. */
export interface TextRow {
  role: 'title' | 'meta' | 'section' | 'chords' | 'lyric' | 'label' | 'blank';
  /** Texto final: tabs expandidas, caracteres sem glifo trocados por `?`. Sem espaço à direita. */
  text: string;
  size: number;
  /** D19: true só para `title` e `chords`. */
  bold: boolean;
  height: number;
}

export interface TextLayout {
  /** Tamanho escolhido para o corpo (11, 10, 9 ou 8). */
  bodySize: number;
  /** Linhas de cada página, na ordem. Sempre pelo menos uma página. */
  pages: TextRow[][];
  warnings: TextWarning[];
}

export interface TextLayoutOptions {
  /** Largura de uma célula em em (0,6001 para Liberation Mono). */
  cellEm: number;
  /** Diz se o caractere tem glifo no conjunto monoespaçado ou no de símbolos (null = não tem). */
  coverage: (codePoint: number) => 'mono' | 'symbol' | null;
}

export const PAGE = { width: 595.28, height: 841.89 } as const;
export const MARGIN = 56.7;          // 2 cm
export const FIT_SIZES = [11, 10, 9, 8] as const;              // corpo (D5)
export const TITLE_SIZES = [14, 13, 12, 11, 10, 9, 8] as const; // título (D18)
export const META_SIZES = [10, 9, 8] as const;                  // Tom:/Capotraste: (D18)
export const MAX_COLUMNS_AT_MIN = 100; // a 8 pt, 481,88 / (0,6001 × 8) = 100,4 colunas
export const LINE_FACTOR = 1.3;       // altura de linha = tamanho × 1,3
export const TAB_STOP = 4;
export const FOOTER_HEIGHT = 8 * 1.3; // = 10,4 pt — rodapé em toda página (D8); achado no code-review de B1/B2, não no desenho original

export function layoutTextCifra(cifra: TextCifra, options: TextLayoutOptions): TextLayout;
```

Regras de `layoutTextCifra` (cada uma tem teste em B1). Largura útil do corpo = `PAGE.width − 2·MARGIN − FOOTER_HEIGHT` em toda página (o rodapé de D8 aparece em todas, então o espaço dele é descontado da altura útil, não só da largura). Largura horizontal útil = `PAGE.width − 2·MARGIN` = 481,88 pt (não muda com o rodapé, que é só uma linha a mais na vertical). Contagem: **cada caractere = 1 coluna**, `?` incluído.

- Expande tab para a próxima parada de `TAB_STOP`. Não gera aviso.
- Caractere com `coverage(cp) === null` vira `?` e gera `unsupported-char` com a linha (base 1).
- **Corpo** (`bodySize`): maior tamanho de `FIT_SIZES` em que `maxColumns × cellEm × size ≤ largura útil`, onde `maxColumns` é a linha mais longa do corpo. Se nem 8 pt cabe, `bodySize = 8` e o aviso `line-too-long` vale para cada linha acima de `MAX_COLUMNS_AT_MIN`.
- **Cabeçalho** (página 1 só), nesta ordem:
  - `title` (`bold`): maior tamanho de `TITLE_SIZES` em que cabe (D18). Altura = tamanho × `LINE_FACTOR`. Se nem 8 pt cabe, sai pela margem com `line-too-long` e `line: 0`.
  - `Tom: …` e `Capotraste: …` (regular): maior tamanho de `META_SIZES` em que cabe, mesma regra de aviso com `line: 0`.
  - depois uma linha em branco (altura do corpo).
- **Unidades de corpo** (D20), nesta ordem de aplicação:
  1. `chords` seguido de `lyric` = unidade de duas linhas.
  2. `label` (inclusive `(Nx)`) cola na unidade anterior: é parte dela, na mesma página. Sem unidade anterior, é unidade de uma linha.
  3. `section`, o `blank` que a sucede e a unidade seguinte (com seus `label`) são **uma** unidade. Se a seção é a última linha do corpo, a unidade é só ela.
  4. `chords` ou `lyric` isolado = unidade de uma linha.
  5. `blank` fora de seção é **separador**: é desenhado se couber depois da unidade anterior; se não couber, é descartado. Nunca é a primeira linha de página.
- Paginação gulosa: página nova quando a unidade não cabe (altura da unidade = soma das alturas das linhas dela).
- Altura do corpo = `bodySize × LINE_FACTOR`.
- **Negrito** (D19): `title` e `chords` são `bold: true`; `meta`, `section`, `lyric`, `label` e `blank` são `bold: false`.
- Sem título (`title` vazio): omite a linha de título e gera `missing-title`.
- Sem linhas de corpo: `pages` tem uma página só com o cabeçalho, e aviso `empty-body`.

### 3.2 `packages/overlay/src/textWriter.ts` (nova, `pdf-lib` + `fontkit`)

```ts
import type { FontBytesLoader } from './fonts';
import type { TextCifra, TextWarning } from './textLayout';

export interface TextWriterLoaders {
  /** Carrega `mono-regular` e `mono-bold` (Cifras Mono, via `FontId`). */
  loadFont: FontBytesLoader;
  /** Carrega `fonts/CifrasSymbols-Regular.ttf` (`♭` e `♯`). */
  loadSymbolFont: () => Promise<Uint8Array>;
}

export interface TextWriteResult {
  pdf: Uint8Array;
  warnings: TextWarning[];
}

export interface TextWriter {
  write(cifra: TextCifra): Promise<TextWriteResult>;
}

/** Writer de cifra-texto → PDF do zero (D1). Não é `ChordWriter`. */
export function createTextWriter(loaders: TextWriterLoaders): TextWriter;
```

Regras do desenho (testadas em B3):
- Para cada linha, a letra é desenhada em **runs**: caracteres com cobertura `mono` juntos, num único `drawText` na coluna inicial; cada caractere `symbol` sozinho, na sua coluna. Sem medição de texto.
- Posição horizontal de um caractere na coluna `col`, com `cellEm` e `size` da linha:
  - `mono`: `x = MARGIN + col × cellEm × size`.
  - `symbol` (D17): `x = MARGIN + (col × cellEm + (cellEm − adv) / 2) × size`, onde `adv` é o `advanceWidth / unitsPerEm` do glifo na fonte de símbolos. Com `adv = cellEm`, a fórmula dá a posição de `mono`.
- Rodapé em todas as páginas: `${title} · p. ${n}/${total}`, centralizado, 8 pt, mono regular, à `MARGIN` da base.
- Cor preta (`rgb(0,0,0)`), fundo branco implícito.

### 3.3 `packages/overlay/src/index.ts` (só exportações)

```ts
export { createTextWriter } from './textWriter';
export type { TextWriter, TextWriteResult, TextWriterLoaders } from './textWriter';
export { layoutTextCifra } from './textLayout';
export type { TextCifra, TextLayout, TextRow, TextWarning, TextLayoutOptions } from './textLayout';
```

Nada além disso sai no índice. `./light` (que é só tipos e `ops`) não muda.

### 3.4 `packages/overlay/package.json` (exports)

Acrescenta uma linha: `"./fonts/CifrasSymbols-Regular.ttf": "./fonts/CifrasSymbols-Regular.ttf"`.

---

## 4. Mapa de arquivos e paralelismo

Dois grupos sem nenhum arquivo em comum. O Grupo A é fonte e charset. O Grupo B é layout e writer. A única dependência é a **B3** (testes que usam fontes reais), que só roda depois de **A3**.

| Grupo | Arquivos (exclusivos do grupo) | Dono |
| --- | --- | --- |
| **A** (fontes) | `packages/overlay/scripts/charset.mjs`, `packages/overlay/scripts/subset-fonts.mjs`, `packages/overlay/fonts/*.ttf` (regerados), `packages/overlay/fonts/source/CifrasSymbols-Regular.ttf` (novo original, copiado da A0 — na prática, Noto Sans Mono, não Noto Music; ver D10/D17), `packages/overlay/fonts/README.md`, `packages/overlay/fonts/LICENSES/NotoSansMono-OFL-1.1.txt` (novo; nome corrigido depois da troca de fonte na A0), `packages/overlay/package.json` (só `exports`), `packages/overlay/test/subsetFonts.test.ts`, `packages/overlay/test/symbolFont.test.ts` (novo), `packages/overlay/test/nameRecords.ts` (novo, D21) | `backend-dev` A |
| **B** (writer) | `packages/overlay/src/textLayout.ts` (novo), `packages/overlay/src/textWriter.ts` (novo), `packages/overlay/src/index.ts`, `packages/overlay/test/textLayout.test.ts` (novo), `packages/overlay/test/textWriter.test.ts` (novo) | `backend-dev` B |

Sem sobreposição: `package.json` é tocado só pelo A; `index.ts` só pelo B; `helpers.ts` **não muda** (D21).

**Arquivos que não mudam** (conferência do `code-reviewer`): `src/overlayWriter.ts`, `src/rewriteWriter.ts`, `src/fonts.ts`, `src/fontkit.ts`, `src/measure.ts`, `src/ops.ts`, `test/helpers.ts`, `test/writer.test.ts`, `test/glyphs.test.ts`, `test/chordAlphabet.test.ts`, `apps/web/**`, `packages/chords/**`, `docs/superpowers/specs/**`, `docs/sistema.md` (resposta do gatilho 5).

---

## 5. Tarefas (TDD: teste antes do código)

Comandos de verificação de cada tarefa: `npm test -w @cifras/overlay`, `npm run typecheck -w @cifras/overlay`, `npm run lint` e `npm run format:check` (a #212 quebrou no CI por formatação que ninguém tinha rodado).

### Preparo (antes de A0 e B1)

- [ ] `npm ci` na worktree. Se os testes falharem por versão de Node, usar Node 22 (`.nvmrc`).
- [ ] Confirmar `npm test -w @cifras/overlay` verde antes de qualquer mudança (linha de base).

### Grupo A: fonte de símbolos e aspas

#### Tarefa A0: confirmar a fonte de símbolos e medir (pesquisa, sem arquivo no repo)

**Já executada; histórica.** A Noto Music falhou na medição de avanço (ver D10/D17): a fonte real usada é a **Noto Sans Mono**. Os passos abaixo ficam como registro de como a A0 foi conduzida, não como lista pendente.

**Arquivos:** nenhum no repo. Resultado vai para `fonts/README.md` na A3.

- [ ] Candidato escolhido no pré-voo do Grupo A: **Noto Music** (SIL OFL 1.1), família `ofl/notomusic` do repositório `google/fonts`, arquivo `NotoMusic-Regular.ttf`. Alternativa se ela falhar: outra fonte OFL ou de licença permissiva equivalente com `♭` (U+266D) e `♯` (U+266F).
- [ ] Baixar em uma pasta nova e vazia **fora do repo**, com URL **pelo commit** do `google/fonts` (não por `main`), para o download ser reproduzível. Ex.: `https://raw.githubusercontent.com/google/fonts/<commit>/ofl/notomusic/NotoMusic-Regular.ttf`. Registrar o commit.
- [ ] **Licença (lacuna 4):** baixar também `OFL.txt` da mesma pasta, no mesmo commit: `https://raw.githubusercontent.com/google/fonts/<commit>/ofl/notomusic/OFL.txt`. Registrar a URL, a versão da fonte (name ID 5 e `METADATA.pb`) e o SHA-256 **do `OFL.txt` e do `.ttf`**.
- [ ] Verificar com `fontTools` (`python -I`):
  - `cmap` tem `0x266D` e `0x266F`;
  - `fsType` permite embutir;
  - reserved font name: ler name IDs 0 e 13 e o texto do `OFL.txt`. Registrar se há RFN declarado (sim/não).
- [ ] **Avanço (lacuna 2):** medir `advanceWidth / unitsPerEm` de `♭` e `♯` na Noto Music. Comparar com 0,6001. Aplicar a regra de D17 e registrar o valor medido e a decisão na Análise (e depois em D17, no `fonts/README.md`).
- [ ] Registrar nesta tarefa: fonte, versão, URL com commit, SHA-256 do `.ttf` original, SHA-256 do `OFL.txt`, licença, RFN (sim/não), avanço medido de `♭` e `♯`, decisão de D17 aplicada.
- **Parada:** se nenhuma fonte livre tiver `♭`, o agente para e devolve o relatório com os candidatos verificados. Não embute fonte sem licença.

#### Tarefa A1: testes vermelhos (charset, fonte de símbolos, licença)

**Arquivos:** `packages/overlay/test/subsetFonts.test.ts` (alterar), `packages/overlay/test/nameRecords.ts` (novo), `packages/overlay/test/symbolFont.test.ts` (novo).

- [ ] `nameRecords.ts` (D21): exporta `nameRecords(font: Buffer): Map<number, string>`, movido **sem mudança de lógica** de `subsetFonts.test.ts`. `subsetFonts.test.ts` passa a importá-lo de `./nameRecords`.
- [ ] Em `subsetFonts.test.ts`, `expectedCharset` ganha as aspas, no fim e antes de `–—…`: `“”‘’„‚`. Teste `uses the agreed charset` passa a exigir o novo valor.
- [ ] Novo `symbolFont.test.ts`:
  - `it('ships the symbol font')`: `fonts/CifrasSymbols-Regular.ttf` existe.
  - `it('covers ♭ and ♯')`: `glyphForCodePoint` de `0x266D` e `0x266F` com `id !== 0` e contorno não vazio.
  - `it('is named CifrasSymbols-Regular')`: com `@pdf-lib/fontkit`, `postscriptName === 'CifrasSymbols-Regular'` e `familyName === 'Cifras Symbols'`. (Teste de verdade, não condicional.)
  - `it('has no Noto name in the family/full/PostScript records')`: name IDs 1, 4 e 6 de `nameRecords` não contêm `Noto`.
  - `it('keeps the license name records from the original')`: name IDs 0 e 13 iguais aos de `fonts/source/CifrasSymbols-Regular.ttf`.
  - `it('keeps TrueType outlines and is smaller than the source')`: tamanho < original/3.
  - `it('ships the OFL text')`: `fonts/LICENSES/NotoSansMono-OFL-1.1.txt` existe.
- [ ] Rodar: **esperado vermelho** (arquivo, aspas e licença ainda não existem; `nameRecords.ts` já existe). Anotar a saída.

#### Tarefa A2: charset, geração por arquivo e regeneração (verde)

**Arquivos:** `packages/overlay/scripts/charset.mjs`, `packages/overlay/scripts/subset-fonts.mjs`, `packages/overlay/fonts/source/CifrasSymbols-Regular.ttf` (copiar o original escolhido na A0, com este nome), `packages/overlay/fonts/*.ttf` (regerados).

- [ ] `charset.mjs`: `SUBSET_CHARSET` ganha `“”‘’„‚` (antes de `–—…`). Comentário atualizado. Não entra `♭`/`♯`.
- [ ] `subset-fonts.mjs`, charset por arquivo (D14): tabela `CHARSETS` com a chave sendo o **nome do arquivo de origem**. Padrão: `SUBSET_CHARSET`. `CifrasSymbols-Regular.ttf`: `SYMBOL_CHARSET = '♭♯'`.
- [ ] `subset-fonts.mjs`, renomeio (D22): `RENAMES` ganha `'CifrasSymbols-Regular.ttf': { family: 'Cifras Symbols', style: 'Regular' }`. A chave é o nome do arquivo em `fonts/source/`, igual às Liberation. Resultado esperado: PostScript `CifrasSymbols-Regular`.
- [ ] Rodar `npm run fonts:subset -w @cifras/overlay`. Conferir que os 8 `.ttf` antigos mudaram só nas aspas e que `fonts/CifrasSymbols-Regular.ttf` existe.
- [ ] Rodar `npm test -w @cifras/overlay`: **esperado verde** para `subsetFonts.test.ts` e `symbolFont.test.ts`, exceto o teste da licença (A3). Rodar também `glyphs.test.ts` e `writer.test.ts` (não podem quebrar).

#### Tarefa A3: documentação e exportações de fonte

**Arquivos:** `packages/overlay/fonts/README.md`, `packages/overlay/fonts/LICENSES/NotoSansMono-OFL-1.1.txt` (novo, texto integral do `OFL.txt` baixado na A0), `packages/overlay/package.json`.

- [ ] `LICENSES/NotoSansMono-OFL-1.1.txt`: copiar o `OFL.txt` da A0, sem alterar o texto.
- [ ] `README.md`:
  - charset atualizado (aspas);
  - linha nova na tabela de originais (`source/CifrasSymbols-Regular.ttf`: URL com commit, versão, SIL OFL 1.1, SHA-256);
  - seção nova para `CifrasSymbols-Regular.ttf`: origem (Noto Music), versão, licença, SHA-256 do original, do `OFL.txt` e da reduzida, caracteres `♭`/`♯`, motivo de existir, **avanço medido e decisão D17** (incluindo, se a centralização for usada, a limitação);
  - tabela de hashes das reduzidas regerada pelo script;
  - remover a frase "Um acorde com caractere fora desse conjunto (ex.: `♭`, `♯`) não tem glyph na fonte reduzida" e substituir pela regra nova: `♭`/`♯` vêm de `CifrasSymbols-Regular.ttf`, fora do charset das fontes Cifras;
  - no bloco de licenças, parágrafo sobre `CifrasSymbols` (Noto Music, OFL, renomeada por D22).
- [ ] `package.json`: acrescentar `./fonts/CifrasSymbols-Regular.ttf` em `exports`.
- [ ] `npm test -w @cifras/overlay` verde; `npm run format:check`.

### Grupo B: layout e writer

#### Tarefa B1: testes vermelhos do layout (sem fonte real)

**Arquivos:** `packages/overlay/test/textLayout.test.ts` (novo). Usa `cellEm: 0.6001` e um `coverage` fake (`cp` ASCII/Latin-1 → `'mono'`; `♭`/`♯` → `'symbol'`; resto → `null`). Não lê arquivo de fonte.

Corpo (D5):
- [ ] `escolhe 11 pt quando a linha mais longa tem 72 colunas` (72 × 0,6001 × 11 = 475,3 ≤ 481,88).
- [ ] `não cabe 11 pt com 73 colunas: escolhe 10 pt` (73 × 0,6001 × 11 = 481,8803 > 481,88 — o limite exato).
- [ ] `escolhe 10 pt para 80 colunas` (80 × 0,6001 × 10 = 480,1 ≤ 481,88; a 11 pt não cabe).
- [ ] `escolhe 9 pt para 85 colunas e 8 pt para 90` (85 não cabe a 10 pt: 85 × 0,6001 × 10 = 510,1; 90 não cabe a 9 pt: 486,1).
- [ ] `cai para 8 pt e avisa line-too-long acima de 100 colunas` (100 colunas cabem a 8 pt: 480,1; 101 não: 484,1).
- [ ] `expande tab para a próxima parada de 4 colunas`.
- [ ] `troca caractere sem cobertura por ? e avisa unsupported-char com a linha`.
- [ ] `mantém ♭ e ♯ no texto (cobertura symbol) sem aviso`.

Cabeçalho (D18):
- [ ] `título em negrito a 14 pt quando tem até 57 colunas` (57 × 0,6001 × 14 = 478,9).
- [ ] `título com 58 colunas sai a 13 pt` (58 × 0,6001 × 14 = 487,3 não cabe; × 13 = 452,5 cabe).
- [ ] `título sem caber a 8 pt sai pela margem com line-too-long e line: 0`.
- [ ] `Tom: e Capotraste: em 10 pt regular; reduzem até 8 pt se não cabem`.
- [ ] `cabeçalho só na página 1, seguido de linha em branco`.
- [ ] `omite Tom: e Capotraste: quando são null`; `omite o título e avisa missing-title quando vazio`.

Negrito (D19):
- [ ] `title e chords são bold; meta, section, lyric, label e blank são regulares`.

Unidades (D20):
- [ ] `acordes e letra da mesma unidade não se separam em quebra de página`.
- [ ] `seção + blank real + corpo formam uma unidade: seção não fica no fim da página e o blank não abre página` (lista: `section`, `blank`, `chords`, `lyric` com a unidade anterior enchendo a página).
- [ ] `seção fica com a unidade seguinte mesmo com label entre eles` (`section`, `blank`, `label`, `chords`, `lyric`).
- [ ] `seção que é a última linha do corpo fica sozinha, como última linha do documento`.
- [ ] `label (Nx) cola na unidade anterior: não abre página sozinho` (estrofe de duas linhas que termina no fim da página, seguida de `(2x)`: o `(2x)` vai para a página nova junto com a estrofe, nunca sozinho).
- [ ] `blank fora de seção é descartado se não couber e nunca abre página`.
- [ ] `linha em branco nunca é a primeira linha de página`.
- [ ] `cifra sem linhas de corpo: uma página, aviso empty-body`.
- [ ] `é determinístico: mesma entrada, mesma saída`.

- [ ] Rodar: **esperado vermelho** (`textLayout.ts` não existe). Anotar a saída.

#### Tarefa B2: implementação do layout (verde)

**Arquivos:** `packages/overlay/src/textLayout.ts` (novo).

- [ ] Implementar `layoutTextCifra` e as constantes da §3.1 (incluindo `TITLE_SIZES` e `META_SIZES`), seguindo as regras da §3.1 (D5, D18, D19, D20).
- [ ] `npm test -w @cifras/overlay -- textLayout` verde; typecheck verde.

#### Tarefa B3: testes vermelhos do writer (com fontes reais)

**Dependência:** **A3 concluída** (usa `CifrasSymbols-Regular.ttf` e as aspas do charset).

**Arquivos:** `packages/overlay/test/textWriter.test.ts` (novo).

Carregadores (lacunas 4 e B4):
- `loadFont` (mono): `loadFontFromDisk` de `./helpers` (só `FontId`, serve para as Cifras Mono).
- `loadSymbolFont`: **loader próprio**, `readFileSync(resolve(import.meta.dirname, '../fonts/CifrasSymbols-Regular.ttf'))`. Não usa `loadFontFromDisk` (D12: a fonte de símbolos não tem `FontId`).
- Leitura do PDF: `readTextLines` de `@cifras/pdf`, como `writer.test.ts`.

Testes:
- [ ] `gera um PDF que o pdf-lib reabre, com o número de páginas do layout`.
- [ ] `coloca o acorde na coluna certa: mono em MARGIN + col × 0,6001 × tamanho; símbolo com a centralização de D17` (conferir com `readTextLines`).
- [ ] `avanço do negrito igual ao regular (0,6001 em): cellEm medido de Bold e Regular coincidem`.
- [ ] `desenha ♭ e ♯ pela fonte de símbolos (nome CifrasSymbols no PDF) e o texto extraído traz os dois`.
- [ ] `rodapé em todas as páginas: "título · p. N/M"`.
- [ ] `caractere sem glifo vira ? no PDF e volta em warnings`.
- [ ] `fonte embutida é inteira (subset: false)`: nome da fonte no PDF sem prefixo de subset (`ABCDEF+`).
- [ ] Rodar: **esperado vermelho**. Anotar a saída.

#### Tarefa B4: implementação do writer (verde)

**Arquivos:** `packages/overlay/src/textWriter.ts` (novo), `packages/overlay/src/index.ts`.

- [ ] **Registro do fontkit (lacuna B5):** `doc.registerFontkit(fontkit)`, com `fontkit` de `./fontkit` (o mesmo de `overlayWriter.ts` e `measure.ts`), **antes** de `doc.embedFont(..., { subset: false })`. O comentário de `overlayWriter.ts` sobre o subsetter quebrado vale aqui também.
- [ ] `createTextWriter`: carrega as duas fontes (`loaders.loadFont` para `mono-regular` e `mono-bold`; `loaders.loadSymbolFont()` para a de símbolos).
- [ ] `coverage(cp)`, com as **fontes reduzidas** de `fonts/` (não as originais): `'mono'` se Cifras Mono Regular tem o glifo (`glyphForCodePoint(cp).id !== 0`); senão `'symbol'` se a fonte de símbolos tem; senão `null`. Por isso `♯` cai em `symbol`, pois o charset das Cifras não o inclui (D10).
- [ ] `cellEm` = `advanceWidth / unitsPerEm` de `A` na Cifras Mono Regular. `advance` de cada símbolo lido da fonte de símbolos, para a fórmula de D17.
- [ ] Chama `layoutTextCifra`, desenha página a página conforme §3.2, grava com `doc.save()`.
- [ ] Exportações em `index.ts` (§3.3).
- [ ] `npm test -w @cifras/overlay` verde; typecheck; lint; format.

#### Tarefa B5: conferência final do pacote

- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run format:check`, `npm run build` na raiz: tudo verde.
- [ ] `git diff --stat` da branch: só os arquivos das §4 (grupos A e B). Nenhum arquivo de `apps/`, `packages/chords/`, `.claude/`, `AGENTS.md`, `CLAUDE.md`, `docs/superpowers/specs/` ou `docs/sistema.md`.
- [ ] Medir e reportar o tamanho do PDF gerado (§7).
- [ ] Opcional (QA, Haiku low): gerar um PDF sintético de duas páginas em pasta fora do repo e conferir visualmente acordes, aspas, `♭`/`♯` e rodapé.

---

## 6. Ordem, paralelismo e gates

1. **Preparo** (sequencial).
2. **Gatilho 5 resolvido** (§2): não há espera. A pesquisa A0 e as tarefas A1 e B1 começam já.
3. **Grupo A (A0 → A1 → A2 → A3)** e **Grupo B até B2** (B1 → B2) em paralelo: dois `backend-dev`, cada um na sua lista de arquivos (§4).
4. **B3** depois de A3 (testes com fontes reais).
5. **B4** depois de B3 vermelho.
6. **B5** conferência final.
7. **Por tarefa:** `code-reviewer` (Haiku high) confere cada tarefa antes do commit do orquestrador (roteiro, etapa 4). Ao fim: revisão final (Sonnet high) e QA (Haiku low, opcional em B5).

Gate de entrada no release: tudo verde em B5; sem pendência crítica ou importante do `code-reviewer`.

---

## 7. Riscos e pendências (registrados, não resolvidos aqui)

- **Gramática não aceita `♭`/`♯` (D16).** `F♯m` vira `lyric` no `classifyLine` (#209). O writer desenha a linha como letra, mas sem o negrito e sem o alinhamento de acorde. Correção = mudar `CHORD_PATTERN` em `packages/chords`: outra entrega, a decidir antes da #215.
- **Evidência de `♭`/`♯` no Cifra Club não verificada.** A issue afirma que aparecem; no repo não há nenhuma ocorrência em fixtures nem código. Vale conferir com uma página real antes da #215, porque decide se D16 importa.
- **Overflow acima de 100 colunas** (D6): a linha sai pela margem, com aviso. A #215 precisa mostrar o aviso. O mesmo vale para o cabeçalho (D18, `line: 0`).
- **Spec §3 e `sistema.md`**: não mudam nesta entrega (resposta do gatilho 5). A atualização de documentação fica para depois da validação no site de teste, em decisão separada da #213.
- **Fonte de símbolos (A0)**: se nenhuma fonte livre tiver `♭`, a Tarefa A0 para e a #213 volta à pessoa com as opções (`b` e `#` no lugar de `♭`/`♯`, ou remover o caso). Se a fonte tiver `♭`/`♯` com avanço diferente de 0,6001 em, aplica-se D17 sem voltar à pessoa.
- **Tamanho do PDF**: fontes completas reduzidas (~30-40 KB) por documento, mais a de símbolos; medir o PDF gerado na B5 e reportar.
- **Rodapé sem limite de largura (achado no code-review de B3/B4).** `drawFooter` não mede nem quebra o título: um título muito longo (acima de ~150 caracteres a 8 pt) sai pela margem do rodapé, com `x` negativo e sem aviso. É o mesmo tipo de caso que D6/D18 já aceitam para corpo e cabeçalho, mas o rodapé não tem a mesma proteção. Aceito como limitação conhecida por ora (títulos de música raramente passam disso); se aparecer na prática, vira um aviso novo (`footer-too-long` ou reaproveitar `line-too-long` com `line: -1`) numa correção futura, não nesta entrega.
- **Base do PR (conflito com `AGENTS.md`)**: §9 manda PR para `main` pela exceção da #205. `AGENTS.md` (Fluxo Git) diz que só `develop` abre PR para `main` e que entregas vão para `develop`. A exceção não foi verificada nesta rodada. O orquestrador confirma a base antes da etapa 4 do roteiro, e o hook `git-guard` pode bloquear o `--base main`.

---

## 8. Passos manuais da pessoa

Nenhum nesta entrega. Os passos da #215 (tela) são outros.

---

## 9. Git e PR

- **Branch:** `feat/213-chordwriter-pdf` (worktree atual, a partir de `origin/main`, `b72c112`). Base sujeita à confirmação de §7, último item.
- **Commits:** um por tarefa conferida, com Conventional Commits em inglês (ex.: `feat(overlay): add text layout for cifra PDF (#213)`), autor `Thiago Ogando <108489917+thiagoogando@users.noreply.github.com>`, rodapé `Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>`.
- **PR:** `gh pr create --base main --draft` (sujeito à confirmação de §7), corpo pt-BR com `Resolve #213` e `Parte de #205`, descrição das decisões D1-D22 e da resposta do gatilho 5 (spec e `sistema.md` não mudam nesta entrega).
- **Não dar push neste plano.** O push e o PR são da etapa 4 do roteiro.
