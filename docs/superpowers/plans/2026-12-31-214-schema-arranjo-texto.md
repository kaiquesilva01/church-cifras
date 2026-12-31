# Arranjo em texto: schema, Rules e guardas (#214): plano de implementação

> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos (§6). Cada tarefa começa pelo teste (TDD), com o teste vermelho antes do código. Passos com checkbox (`- [ ]`) para acompanhamento. **Nenhum passo deste plano faz deploy, push, merge nem mexe na interface de cadastro ou no viewer além das guardas listadas.** Agentes não commitam: o orquestrador commita por tarefa, depois da conferência.

**Goal:** permitir que `songs/{songId}/arrangements/{slug}` guarde um arranjo **em texto** (`writer: 'text'`, campo `text`, sem `storagePath`), reescrever as Rules e as guardas de todos os consumidores que assumem PDF, dar um caminho próprio de `songLyrics` para o texto e ajustar `lyrics:backfill` para tratar arranjo de texto como "sem PDF". Esta entrega **não cria tela** de cadastro de texto (isso é a #215) e **não grava** arranjo de texto por nenhuma interface: só deixa o schema, as Rules e as guardas prontos.

**Architecture:** o arranjo de texto é um `handmade` sem PDF. Quem decide se um arranjo é PDF ou texto é o campo `writer`. O formato tem nove campos nos dois casos; o que muda é `storagePath` (só PDF) por `text` (só texto). A função pura de texto (`cifraTextStats`) mora em `packages/chords` e é usada pelo cliente para calcular `chordCount` e a letra. A letra de texto é gravada na mesma batch do arranjo, pelo cliente, como já se faz no upload de PDF. Nenhuma Function nova.

**Tech Stack:** TypeScript `strict`, Vitest, `@firebase/rules-unit-testing` (emulador do Firestore), Firebase Functions Node, React + Vite. Nenhuma dependência nova. Nenhum índice novo (a consulta de `lyrics:backfill` usa `source == 'handmade'`, que já tem índice de campo único).

**Issue:** #214, "Parte de #205". **Base e PR:** `origin/main` (`680dd6c`), PR direto para `main`, sem estágio `develop`. É a exceção de toda a #205, registrada na Análise e usada nas #209-#213; não reabrir. **Donos:** `backend-dev` (`firestore.rules`, `tests/rules`, `apps/functions`, `packages/chords`); `frontend-dev` (`apps/web`). Os dois grupos não compartilham arquivo; a única dependência entre eles é indicada em §6.

**Gatilho 6 (dado de produção sem volta): resolvido.** A própria issue registra "confirmada pela pessoa dona do produto (gatilho 6 do AGENTS.md)". Não se pergunta de novo.

**Teste no celular:** a entrega toca `apps/web/src/viewer/` (`ViewerPage.tsx`, `useSongArrangements.ts`, `transposeSource.ts`, `useNextPreload.ts`). O PR **espera o "ok" explícito da pessoa (`teste-celular-ok`) antes do merge**, mesmo com a base indo direto para `main` (exceção da #205). Ver §8.

---

## 0. Gatilhos (§5.1 do roteiro)

Resultado de cada um, conferido contra o código e o spec. Nenhum dispara uma parada nova.

| # | Gatilho | Resultado |
| --- | --- | --- |
| 1 | Dado novo sobre pessoas | **Não.** O texto é a cifra (conteúdo musical). `createdBy` já existe no modelo. |
| 2 | Muda o que um papel vê ou faz | **Não.** Quem grava arranjo de texto usa a mesma permissão de quem sobe PDF feito à mão (`canUploadSong`, Rules de `arrangements`). Nenhum papel ganha ação nova. O viewer não exibe texto nesta entrega (D9), então o que cada papel vê não muda. |
| 3 | Custo no Firebase ou GCP | **Não relevante.** Um documento de arranjo passa a poder ter até 20.000 caracteres e a letra é gravada duas vezes (arranjo e `songLyrics`). Sem função, API ou índice novo. Não é custo relevante para o ministério. |
| 4 | Passo manual da pessoa | **Não.** Nada novo. O `lyrics:backfill` já é pendência antiga (`sistema.md`, "Pendências abertas"); esta entrega não o torna mais necessário nem cria passo novo. |
| 5 | Contraria não-objetivo de spec | **Não dispara de novo.** A pergunta já foi respondida pela pessoa na #213 (cifra editável em texto e PDF gerado são o escopo da #205, com implementação sem mexer no spec). Esta entrega é a parte de schema dessa mesma decisão. |
| 6 | Dado de produção sem volta | **Resolvido** pela pessoa (texto da issue, ver acima). |
| 7 | Altera travas (`.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md`, `CLAUDE.md`) | **Não.** `firestore.rules`, `tests/rules/`, `apps/functions/`, `packages/chords/`, `apps/web/` e `docs/` não são travas. |

---

## 1. Decisões técnicas (registradas, com motivo)

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | **`source: 'handmade'` com `writer: 'text'`.** Não há terceiro valor de `source`. | `source` diz se o arranjo é **original** (`handmade`) ou **derivado** de outro (`generated`, com `derivedFromKey`). Texto é conteúdo original: `derivedFromKey` fica `null`. Um terceiro valor quebraria `source in ['handmade', 'generated']` em `toArrangement`, na ramificação das Rules, em `summarizeArrangements` (que calcula `handmadeKeys`) e em todo `source === 'generated'`. `writer` já é o campo que diz de onde veio o conteúdo. |
| D2 | **Mesmos nove campos nos dois casos; `text` troca `storagePath`.** Texto: `key, source, derivedFromKey, writer, text, chordCount, collisions, createdBy, createdAt`. | Mantém a contagem fixa de campos e a forma das Rules (`hasOnly`/`hasAll` por ramo). Um arranjo de texto **não tem** `storagePath`. |
| D3 | **`chordCount` = número de tokens de acorde nas linhas de acorde** (`kind === 'chords'`), calculado pelo cliente com `cifraTextStats`. **Regra: `>= 1`**, como no PDF. | É o mesmo significado do PDF (`findChords`). Serve para recusar texto sem acorde (`no-chords`), antes de gravar. As Rules não conferem o número, igual ao PDF. |
| D4 | **`collisions` fica presente e fixo em `0`** (Rules: `== 0`). | Colisão é um conceito do overlay sobre PDF. Texto não sobrepõe nada. Manter o campo evita mudar `toArrangement` e os consumidores que leem `collisions`. |
| D5 | **Geração (`writer: 'overlay'`) não deriva de texto.** `validGeneratedSource` passa a exigir `source.writer == 'upload'`. | Gerar tom é sobrepor acordes num PDF. Sem PDF de origem não há o que sobrepor. |
| D6 | **Limite do texto: 1 a 20.000 caracteres** (o mesmo teto de `songLyrics`, `MAX_LYRICS_CHARS`). Acima disso, **recusa**, não corta. | Cortar uma cifra em silêncio gera música errada. As Rules e o cliente recusam o mesmo limite. |
| D7 | **Capotraste não entra no schema desta entrega.** | Não está no que a issue pede. Se a #215 precisar guardar o capotraste de um texto, é campo **opcional e aditivo**, com as Rules atualizadas na mesma entrega dela. |
| D8 | **`songLyrics` de arranjo de texto é preenchido pelo cliente, na mesma batch do arranjo, a partir das linhas de letra do próprio texto** (`cifraTextStats(text).lyrics`). Só grava se `songLyrics/{songId}` ainda não existe (leitura antes da batch). | `songLyrics` é create-only nas Rules e o upload de PDF já grava letra na mesma batch. Uma Function separada teria callable, custo e um ponto a mais de falha sem ganho. A checagem antes da batch evita que a regra de create negue a batch inteira quando a música já tem letra vinda do PDF. |
| D9 | **O viewer não exibe arranjo de texto nesta entrega.** `ViewerPage` filtra para PDF (`isPdfArrangement`). | A tela de texto é a #215. Texto não tem PDF: abri-lo daria tela vazia. Hoje nenhum texto existe no banco (quem grava é a #215), então o comportamento de quem usa o app não muda. Um tom de texto na URL cai no fallback que já existe para tom inexistente. |
| D10 | **`pickTransposeSource` escolhe só entre PDFs feitos à mão.** | A sobreposição (`overlay`) precisa de PDF de origem. Hoje ele escolhe qualquer `handmade`, e texto é `handmade`. |
| D11 | **`ArrangementView` = `ArrangementSummary & { slug }`.** `toView` não inventa `storagePath`. | O tipo passa a dizer a verdade: texto não tem caminho. |
| D12 | **`toArrangement` aceita `writer: 'text'`.** Documento sem `writer` com `storagePath` vira `upload` (compatibilidade com documentos antigos). | Hoje `toArrangement` devolve `null` para quem não tem `storagePath`. Sem essa mudança, o arranjo de texto **sumiria da lista sem erro**. |
| D13 | **`padPrefetch` não é consumidor de arranjo: nenhuma mudança.** | A issue o listou, mas `padPrefetch.ts` só lê `PAD_SAMPLES[note].storagePath` (amostra de áudio do pad, `padNotes.ts`). Não há relação com `arrangements`. Fica registrado para a pessoa; não gera tarefa. |
| D14 | **`saveGenerated`, `replaceArrangement` (web) e `UploadPage`/`decideUpload`: nenhuma mudança de código.** Recebem teste de regressão. | Nenhum deles lê `storagePath` de arranjo **existente**. `decideUpload` só lê `source`, e tom de texto é `handmade`, então vira `blocked`, que é o certo. |
| D15 | **Backend: `arrangementInfo()` devolve `storagePath: null` para texto; `deleteArrangement` e `deleteSong` pulam a remoção de arquivo quando é `null`.** | Achado fora da lista: os adaptadores de `index.ts` fazem `String(d.data().storagePath ?? '')`, o que vira `deleteFile('')` para texto. |
| D16 | **`lyrics:backfill`: arranjo de texto não é PDF.** `pickHandmadeSource` separa três casos: PDF (`{ storagePath }`), só texto (`'text-only'`) e nenhum (`null`). O relatório mostra `textOnly` separado de `noPdf`. | Pedido da issue: pular arranjos sem `storagePath`. Separar o caso dá um número honesto no relatório. O backfill **não** grava letra de texto: ela já sai do cadastro (D8). |
| D17 | **Rules de `songLyrics`: sem mudança.** | A regra atual já cobre o caso (`canUploadSong`, música existente na mesma operação). |
| D18 | **`docs/sistema.md` e o spec ficam sem alteração nesta entrega.** | A pessoa respondeu na #213 que a atualização de spec e `sistema.md` fica para depois da validação no site de teste. Isso vale para o texto como um todo. **Conflito com o `AGENTS.md`** (cada PR de entrega atualiza `sistema.md` quando muda modelo): a decisão específica da pessoa vence a regra geral, mas registro para ela confirmar (§9). |
| D19 | **`getStats` (admin) passa a contar texto como "feito à mão"** (`handmadeCount`). Mantido. | Texto é conteúdo original. Sem efeito enquanto ninguém gravar texto (a #215 grava). |
| D20 | **Pendências que ficam para a #215, sem mudança aqui:** `setlists/items.ts` (default `handmadeKeys[0] ?? keys[0]`) pode apontar para um tom de texto; o viewer já cai no fallback, mas o item do repertório fica com o tom errado. | Fora do que a issue pede. Registro em §9. |
| D21 | **Gramática de acorde (`CHORD_PATTERN`) continua sem `♯`/`♭`** (D16 da #213). | Texto digitado com `F♯m` cai como `lyric`: `chordCount` sai menor e a linha de acorde vira letra no `songLyrics`. Mudar `packages/chords/src/chord.ts` é outra entrega. Registro em §9 como risco da #215. |
| D22 | **Base e PR:** `origin/main`, PR direto para `main` (exceção da #205). Espera `teste-celular-ok`. | Decisão já tomada e registrada (#205, #209-#213). |

---

## 2. Contexto verificado (lido no código)

- `firestore.rules:147-175`: `validArrangement` exige os nove campos atuais (com `storagePath`), `writer` em `upload`/`overlay` (ramo `handmade` aceita só `upload`), `storagePath` com padrão `songs/{songId}/{slug}-[A-Za-z0-9_-]+[.]pdf`, `chordCount >= 1`, `collisions >= 0`. `validGeneratedSource` (178-182) só confere `source == 'handmade'` e o modo maior/menor.
- `firestore.rules:257-265`: `match /arrangements/{slug}`: create por `canUploadSong()` (handmade) ou `canContributeCatalog()` (generated), com `existsAfter` na música. Sem update e sem delete.
- `firestore.rules:267-273`: `songLyrics`: create por `canUploadSong()`, com `existsAfter` da música e `validLyrics`. Sem update e sem delete.
- `tests/rules/firestore.rules.test.ts`: `arrData` (linha 72) e `generatedData` (linha 276) são as fixtures de PDF; `describe('songLyrics rules')` na linha 609.
- `apps/functions/src/songs/adminSongs.ts`: `ArrangementInfo.storagePath: string` (linha 11); `deleteArrangement` (linha 133) e `deleteSong` (linha 149) chamam `removeFile(storagePath)`.
- `apps/functions/src/index.ts:171,185`: adaptadores `listArrangements` e `deleteArrangementGuarded` com `storagePath: String(d.data().storagePath ?? '')`.
- `apps/functions/src/songs/keys.ts`: `summarizeArrangements` põe em `handmadeKeys` todo `source == 'handmade'`. Texto entra sem mudança.
- `apps/functions/src/songs/replaceArrangement.ts:61-68` e `index.ts:103-114`: a troca só aceita `generated`; `handmade` (inclui texto) volta como `'handmade'`, e `current.storagePath` só é lido depois desse teste.
- `apps/functions/src/lyrics/backfill.ts`: `BackfillDeps.handmadeStoragePath` devolve `string | null`; `noPdf` recebe o `null`. `backfillCli.ts:58-65` consulta `where source == 'handmade'` e passa `storagePath` por `pickHandmadePath` (`handmadePath.ts`), que já ignora valor não-string.
- `apps/web/src/catalog/types.ts`: `ArrangementSummary` (linha 15) tem `storagePath: string` obrigatório, sem `writer`.
- `apps/web/src/catalog/catalogApi.ts`: `toArrangement` (94-105) devolve `null` sem `storagePath` (D12). `getArrangement` (201-208) devolve `{source, storagePath}` ou `null`. `arrangementData` (145-155) grava PDF `upload`. `createGeneratedArrangement` (275-289) grava `overlay`.
- Quem chama `getArrangement`: `useNextPreload.ts:36` (lê `storagePath`), `saveGenerated.ts:39` (só existência), `catalogApi.ts:335` (`saveUpload`, só existência), `UploadPage.tsx:90` (via `decideUpload`, lê `source`).
- Quem chama `subscribeArrangements`: só `useSongArrangements.ts:36`, usado só por `ViewerPage.tsx:170`.
- `apps/web/src/viewer/transposeSource.ts`: `pickTransposeSource` escolhe `source === 'handmade'` (D10).
- `apps/web/src/viewer/ViewerPage.tsx`: `selected` (176-178) e `pickTransposeSource` (194) escolhem `handmade`; `path = displayed?.storagePath ?? null` (201); `confirm` (377) abre `target` se já existe na lista.
- `apps/web/src/viewer/useSongArrangements.ts`: a interface `ArrangementView` (6-13) é o que a issue chama de `ArrangementView`. Não há componente com esse nome.
- `apps/web/src/viewer/saveGenerated.ts:39`: lê o existente só para devolver `status: 'existing'`.
- `apps/web/src/pad/padPrefetch.ts:16`: `PAD_SAMPLES[note].storagePath` (D13).
- `apps/web/src/upload/decideUpload.ts:6-10`: `arrangement: { source: string } | null`; só `source`.
- `apps/web/src/test/fakeCatalogApi.ts:56-65`: monta `ArrangementSummary` com `storagePath` (vai quebrar o tipo sem `writer`).
- `packages/chords/src/cifraclubLines.ts`: `classifyBody`, `classifyLine` (exportados), `stripBrackets` (privado, linha 20). Os tipos de linha são `blank | section | chords | label | lyric`.
- `packages/chords/src/chord.ts:15`: `parseChord(token)`, exportado.
- `apps/functions/src/stats/getStats.ts:99`: `handmadeCount` (D19).
- `sistema.md`: 308 linhas; `sistema.test.mjs` exige no máximo 350. Esta entrega não o altera (D18).

---

## 3. Schema de `songs/{songId}/arrangements/{slug}` com `writer: 'text'`

### 3.1 Arranjo de texto (novo)

```json
{
  "key": "D",
  "source": "handmade",
  "derivedFromKey": null,
  "writer": "text",
  "text": "D          G\nGrande é o Senhor\n\n[Refrão]\nA          D\nSonda-me, ó Deus",
  "chordCount": 2,
  "collisions": 0,
  "createdBy": "<uid de quem gravou>",
  "createdAt": "<serverTimestamp>"
}
```

- **Presentes:** `key`, `source` (sempre `handmade`), `derivedFromKey` (sempre `null`), `writer` (sempre `text`), `text` (1 a 20.000 caracteres, sem `\r`), `chordCount` (inteiro `>= 1`), `collisions` (sempre `0`), `createdBy` (== uid), `createdAt` (== `request.time`).
- **Ausentes:** `storagePath`. Não existe PDF.
- **Slug:** `slug == key.replace('#', 's')`, como hoje.

### 3.2 Arranjo de PDF (inalterado no formato)

Os mesmos nove campos de hoje: `key, storagePath, source, derivedFromKey, writer (upload|overlay), chordCount, collisions, createdBy, createdAt`. Sem `text`.

### 3.3 Rules: alvo exato (`firestore.rules`, substitui a função `validArrangement` e o bloco de `validGeneratedSource`)

```
    // Arranjo em PDF (upload ou overlay): exige storagePath no Storage.
    function validPdfArrangement(data, songId, slug) {
      return data.keys().hasOnly([
          'key', 'storagePath', 'source', 'derivedFromKey', 'writer',
          'chordCount', 'collisions', 'createdBy', 'createdAt'
        ])
        && data.keys().hasAll([
          'key', 'storagePath', 'source', 'derivedFromKey', 'writer',
          'chordCount', 'collisions', 'createdBy', 'createdAt'
        ])
        && data.storagePath is string
        && data.storagePath.size() <= 300
        && data.storagePath.matches('songs/' + songId + '/' + slug + '-[A-Za-z0-9_-]+[.]pdf')
        && data.collisions is int && data.collisions >= 0;
    }

    // Arranjo em texto (#214): feito à mão, sem PDF; o conteúdo é o próprio texto da cifra.
    function validTextArrangement(data) {
      return data.keys().hasOnly([
          'key', 'source', 'derivedFromKey', 'writer', 'text',
          'chordCount', 'collisions', 'createdBy', 'createdAt'
        ])
        && data.keys().hasAll([
          'key', 'source', 'derivedFromKey', 'writer', 'text',
          'chordCount', 'collisions', 'createdBy', 'createdAt'
        ])
        && data.text is string
        && data.text.size() >= 1 && data.text.size() <= 20000
        && data.collisions == 0;
    }

    function validArrangement(data, songId, slug) {
      return validId(songId)
        && data.key is string
        && data.key in keyNames()
        && slug == data.key.replace('#', 's')
        && data.source in ['handmade', 'generated']
        && (data.source == 'handmade'
          ? (data.derivedFromKey == null && data.writer in ['upload', 'text'])
          : (data.derivedFromKey is string
            && data.derivedFromKey in keyNames()
            && data.derivedFromKey != data.key
            && data.writer == 'overlay'
            && validGeneratedSource(data, songId)))
        && (data.writer == 'text' ? validTextArrangement(data) : validPdfArrangement(data, songId, slug))
        && data.chordCount is int && data.chordCount >= 1
        && data.createdBy == request.auth.uid
        && data.createdAt == request.time;
    }

    // O tom gerado precisa partir de um tom feito à mão em PDF (writer upload), do mesmo modo (maior/menor).
    function validGeneratedSource(data, songId) {
      let source = get(/databases/$(database)/documents/songs/$(songId)/arrangements/$(data.derivedFromKey.replace('#', 's')));
      return source.data.source == 'handmade'
        && source.data.writer == 'upload'
        && data.key.matches('.*m$') == data.derivedFromKey.matches('.*m$');
    }
```

`match /arrangements/{slug}` (create) e `songLyrics` ficam como estão. O create de arranjo de texto usa `canUploadSong()` porque `source == 'handmade'`.

> Confirmar na A2 que `data.writer == 'text'` com `writer` ausente nega (sem erro de avaliação que aprove). Os testes de negação cobrem isso.

---

## 4. Interfaces entre pacotes (explícitas)

### 4.1 `packages/chords` (dono: backend-dev)

Arquivo novo `packages/chords/src/cifraText.ts`; export em `packages/chords/src/index.ts`. `stripBrackets` passa a ser exportado de `cifraclubLines.ts` (uma palavra a mais).

```ts
export interface CifraTextStats {
  /** Tokens de acorde nas linhas de acorde (kind 'chords'). Linhas de letra, rótulos e seções não contam. */
  chordCount: number;
  /** Linhas de letra (kind 'lyric'), sem espaços nas pontas, unidas por '\n'. Sem seções, rótulos nem linhas de acorde. */
  lyrics: string;
}
export function cifraTextStats(text: string): CifraTextStats;
```

Regras: a entrada é o corpo (sem cabeçalho de título, tom ou capotraste). Quebra de linha `\r\n` e `\n` aceitas. `chordCount` conta só em `kind === 'chords'` (uma palavra solta "A" de letra não entra). Tokens de acorde: `parseChord(stripBrackets(token)) !== null`.

### 4.2 `apps/web/src/catalog/types.ts` (dono: frontend-dev)

```ts
import type { KeyName } from '@cifras/chords';

interface ArrangementBase {
  key: KeyName;
  source: 'handmade' | 'generated';
  derivedFromKey: KeyName | null;
  collisions: number;
}

/** Arranjo com PDF no Storage. `writer: 'upload'` é feito à mão; `'overlay'` é gerado. */
export interface PdfArrangementSummary extends ArrangementBase {
  writer: 'upload' | 'overlay';
  storagePath: string;
}

/** Arranjo em texto (#214): feito à mão, sem PDF. */
export interface TextArrangementSummary extends ArrangementBase {
  source: 'handmade';
  writer: 'text';
  text: string;
}

export type ArrangementSummary = PdfArrangementSummary | TextArrangementSummary;

/** Guarda: `true` só para arranjo com PDF. Use antes de ler `storagePath`. */
export function isPdfArrangement<T extends ArrangementSummary>(
  a: T,
): a is Extract<T, PdfArrangementSummary>;

/** Resposta de `getArrangement`: texto não tem `storagePath`. */
export type ArrangementRef =
  | Pick<PdfArrangementSummary, 'source' | 'writer' | 'storagePath'>
  | Pick<TextArrangementSummary, 'source' | 'writer'>;
```

`isPdfArrangement` mora em `types.ts` (ou em arquivo irmão, a critério do frontend-dev, sem mudar o nome). Implementação: `a.writer !== 'text'`.

### 4.3 `apps/web/src/catalog/textArrangement.ts` (novo; dono: frontend-dev)

```ts
import { cifraTextStats } from '@cifras/chords';

/** Teto de caracteres do texto de arranjo (igual ao de songLyrics; as Rules usam o mesmo número). */
export const MAX_ARRANGEMENT_TEXT_CHARS = 20_000;

export type PreparedText =
  | { ok: true; text: string; chordCount: number; lyrics: string }
  | { ok: false; reason: 'empty' | 'too-long' | 'no-chords' };

/** Normaliza (CRLF → LF, sem espaços no fim do texto), recusa vazio, longo demais ou sem acorde; calcula chordCount e a letra. Nunca corta. */
export function prepareTextArrangement(raw: string): PreparedText;
```

Contagem de caracteres: `[...text].length` (pontos de código), e o teste de limite compara com o teto da Rules nos dois lados.

### 4.4 `apps/web/src/catalog/catalogApi.ts` (dono: frontend-dev)

Acrescentar à interface `CatalogApi`:

```ts
/** Grava música nova com arranjo de texto e, se houver, a letra (mesma batch). */
createSongWithTextArrangement(input: NewSongWithTextInput): Promise<string>;
/** Grava arranjo de texto em música existente; grava `songLyrics` só se ainda não existir. */
addTextArrangement(songId: string, input: NewTextArrangementInput): Promise<void>;
```

Tipos em `types.ts`:

```ts
export interface NewTextArrangementInput {
  key: KeyName;
  text: string;      // já preparado por prepareTextArrangement
  chordCount: number;
  lyrics: string;    // vazio não grava songLyrics
}
export interface NewSongWithTextInput extends NewTextArrangementInput {
  songId: string;    // reservado com newSongId()
  title: string;
  artistName: string;
}
```

`getArrangement` passa a devolver `ArrangementRef | null`. `subscribeArrangements` passa a devolver `ArrangementSummary[]`.

### 4.5 `apps/web/src/viewer` (dono: frontend-dev)

```ts
// useSongArrangements.ts
export type ArrangementView = ArrangementSummary & { slug: string };
```

`toView` vira `(a) => ({ ...a, slug: keySlug(a.key) })`. Sem `storagePath` fabricado.

```ts
// transposeSource.ts
export function pickTransposeSource(arrangements: ArrangementView[], openKey: KeyName | null): PdfArrangementView | null;
```
Candidatos: só `isPdfArrangement` e `source === 'handmade'`.

`ViewerPage.tsx`: `const arrangements = useMemo(() => allArrangements.filter(isPdfArrangement), [allArrangements]);` e o resto do arquivo continua usando `arrangements` como hoje. É a única mudança do viewer (D9).

### 4.6 `apps/functions/src/songs/arrangementInfo.ts` (novo; dono: backend-dev)

```ts
export type ArrangementInfo = { slug: string; key: string; source: string; storagePath: string | null };
export function arrangementInfo(slug: string, data: Record<string, unknown>): ArrangementInfo;
```
`storagePath` vira `null` quando o campo não é string não vazia. `adminSongs.ts` usa `ArrangementInfo` de lá. `index.ts` usa `arrangementInfo(d.id, d.data())` nos dois adaptadores.

### 4.7 `apps/functions/src/lyrics/handmadePath.ts` e `backfill.ts` (dono: backend-dev)

```ts
// handmadePath.ts
export type HandmadeSource = { storagePath: string } | 'text-only' | null;
/** Dos arranjos feitos à mão da música: o primeiro com PDF; 'text-only' se só há texto; null se não há nenhum. */
export function pickHandmadeSource(arrangements: Array<{ writer?: unknown; storagePath?: unknown }>): HandmadeSource;
```

`BackfillDeps.handmadeStoragePath` vira `handmadeSource(songId): Promise<HandmadeSource>`. `BackfillReport` ganha `textOnly: string[]`. `backfillCli.ts` usa `pickHandmadeSource` no `realDeps` e imprime a linha de `textOnly`.

---

## 5. Guardas por consumidor

Todas as guardas abaixo têm teste de regressão ou de caso novo (ver §6).

| # | Consumidor (caminho real) | O que assumia | Guarda | Teste |
| --- | --- | --- | --- | --- |
| 1 | `useSongArrangements` (`apps/web/src/viewer/useSongArrangements.ts`) | `storagePath` em todo arranjo | Tipo unido; `toView` sem `storagePath` fabricado | `useSongArrangements.test.tsx`: arranjo de texto chega com `writer: 'text'` e sem caminho |
| 2 | `ArrangementView` (mesmo arquivo, a interface) | `storagePath: string` | `ArrangementSummary & { slug }` | cobertura pelo item 1 (tipo) |
| 3 | `transposeSource` (`apps/web/src/viewer/transposeSource.ts`) | qualquer `handmade` é fonte | Só `isPdfArrangement` entra; `openKey` de texto não é fonte | `transposeSource.test.ts`: texto nunca é fonte, mesmo aberto |
| 4 | `ViewerPage` (`apps/web/src/viewer/ViewerPage.tsx`) | `displayed.storagePath` e lista de tons só com PDF | `arrangements` filtrado por `isPdfArrangement` (D9) | `ViewerPage.test.tsx`: tom de texto não aparece no painel; `?tom=` de texto cai no fallback |
| 5 | `useNextPreload` (`apps/web/src/viewer/useNextPreload.ts`) | `arrangement.storagePath` do próximo item | Retorna cedo se `writer === 'text'` (não baixa nada) | `useNextPreload.test.tsx` (novo): próximo de texto não chama `getPdfBytes` |
| 6 | `saveGenerated` (`apps/web/src/viewer/saveGenerated.ts`) | só existência | Sem mudança de código; o existente de texto conta como `existing` | `saveGenerated.test.ts`: existente de texto → `status: 'existing'` e arquivo recém-subido é apagado |
| 7 | `padPrefetch` (`apps/web/src/pad/padPrefetch.ts`) | **não é consumidor** (D13) | Nenhuma | — |
| 8 | `catalogApi` (`apps/web/src/catalog/catalogApi.ts`) | `toArrangement` descarta sem `storagePath`; `getArrangement` com `storagePath` | `toArrangement` aceita texto (D12); `getArrangement` devolve `ArrangementRef` | `catalogApi.test.ts` (mock) e `catalogApi.firebase.test.ts` (emulador): texto aparece na lista e em `getArrangement` |
| 9 | `replaceArrangement`: web `catalogApi.replaceArrangement` + `saveUpload` (`replace-generated`), e Function `apps/functions/src/songs/replaceArrangement.ts` | lê `storagePath` do existente | Web: a entrada é PDF por construção, sem leitura de existente. Function: `handmade` (texto incluso) vira `failed-precondition` antes de ler o caminho | `replaceArrangement.test.ts`: caso com `writer: 'text'` (além do `handmade` que já existe) |
| 10 | `decideUpload` / `UploadPage` (`apps/web/src/upload/`) | `source` | Sem mudança (D14). Texto é `handmade`: `blocked` | `decideUpload.test.ts`: caso de texto → `blocked` |
| 11 | `deleteArrangement` e `deleteSong` (`apps/functions/src/songs/adminSongs.ts`) | `removeFile(storagePath)` com caminho sempre presente | `arrangementInfo` + só remove arquivo se houver caminho (D15). **Achado fora da lista** | `adminSongs.test.ts`: apagar texto não chama `deleteFile`; apagar PDF chama |
| 12 | Adaptadores de `index.ts` (`listArrangements`, `deleteArrangementGuarded`) | `String(... ?? '')` | `arrangementInfo` (D15). **Achado fora da lista** | `arrangementInfo.test.ts` |
| 13 | `lyrics:backfill` (`apps/functions/src/lyrics/*.ts`) | arranjo sem `storagePath` caía em `noPdf` | `pickHandmadeSource` → `'text-only'` vira `textOnly` (D16) | `handmadePath.test.ts`, `backfill.test.ts` |
| 14 | `songLyrics` na criação de arranjo de texto (`catalogApi`) | letra vinha do PDF (`readPdfSuggestion`) | `createSongWithTextArrangement` e `addTextArrangement` gravam a letra do próprio texto (D8) | `catalogApi.firebase.test.ts`: letra gravada; letra existente não é sobrescrita |
| 15 | `getStats` (`apps/functions/src/stats/getStats.ts`) | conta `handmade` | Sem mudança (D19) | — |
| 16 | `setlists/items.ts` (`apps/web/src/setlists/items.ts`) | default de tom = `handmadeKeys[0]` (pode ser texto) | **Sem mudança aqui** (D20): o viewer cai no fallback | — (pendência §9) |
| 17 | `batch.ts` de importação (`apps/web/src/import/batch.ts`) | `handmadeKeys` | Sem mudança: tom de texto conta como "já existe" | — |

---

## 6. Tarefas (TDD)

**Setup (A0, antes de tudo):** `npm ci` na worktree (não existe `node_modules`). Node 22 (`.nvmrc`; a máquina tem Node 24, usar Node 22 ou o contêiner). Baseline verde antes de mudar qualquer coisa: `npm test`, `npm run lint`, `npm run typecheck`, `npm run test:harness`. Para `npm run test:rules` no Windows sem Java 21, usar `docker compose run --rm --no-deps emulators npm run test:rules` (AGENTS.md, Comandos).

**Grafo de dependências:**

```
A0 ─┬─ A1 (packages/chords) ──────────────┐
    ├─ A2 (Rules) ─┐                      │
    ├─ A3 (Functions) ──── independente   │
    ├─ A4 (backfill) ──── independente    │
    ├─ B1 (tipos web) ─ B2 (catalogApi leitura) ─ B3 (texto: catalogApi escrita + textArrangement.ts) ←┘
    └─ B4 (viewer: useSongArrangements, transposeSource, ViewerPage, useNextPreload)
C (fechamento) depois de A2, A3, A4, B3 e B4.
```

Grupo A (`backend-dev`) e grupo B (`frontend-dev`) rodam em paralelo, exceto **B3**, que só começa depois de **A1** (importa `cifraTextStats`). Nenhum arquivo aparece em dois grupos.

### Grupo A (backend-dev)

#### A1. `cifraTextStats` em `packages/chords`
Arquivos: `packages/chords/src/cifraText.test.ts` (novo), `packages/chords/src/cifraText.ts` (novo), `packages/chords/src/cifraclubLines.ts` (exporta `stripBrackets`), `packages/chords/src/index.ts`.

- [ ] Teste vermelho: `cifraTextStats` conta `chordCount` só em linhas de acorde (`G  D  Em` → 3); não conta acorde em linha de letra; `A` sozinho numa linha de letra não conta; `(2x)` e `[Refrão]` não contam; `lyrics` traz só linhas de letra, sem espaços nas pontas, unidas por `\n`; aceita `\r\n`; texto sem acorde → `chordCount: 0`; texto vazio → `{ chordCount: 0, lyrics: '' }`.
- [ ] Implementar com `classifyBody` (resolve linhas ambíguas) e `parseChord(stripBrackets(token))`.
- [ ] Verde; `npm run typecheck`.

#### A2. Rules de `arrangements` (`writer: 'text'`)
Arquivos: `tests/rules/firestore.rules.test.ts` (acrescentar `describe('arranjo em texto (#214)')`), `firestore.rules`.

- [ ] Fixture `textData` (ver §3.1) e `seedText`. Escrever os testes **antes**:
  - aceita: membro com `canUploadSong` cria música + arranjo de texto + `songLyrics` na mesma batch;
  - aceita: membro com `canUploadSong` adiciona arranjo de texto a música existente;
  - aceita: texto com exatamente 20.000 caracteres;
  - nega: membro sem `canUploadSong` (só `hasMinistry`) cria arranjo de texto;
  - nega: texto com `storagePath`;
  - nega: `text` ausente, vazio, com 20.001 caracteres ou não string;
  - nega: `collisions` diferente de `0`;
  - nega: `derivedFromKey` não nulo;
  - nega: `writer: 'upload'` ou `'overlay'` com campo `text`, e `source: 'generated'` com `writer: 'text'`;
  - nega: `chordCount` `0`;
  - nega: PDF (`writer: 'upload'`) sem `storagePath`, e PDF com campo `text`;
  - nega: gerado (`overlay`) com `derivedFromKey` apontando para arranjo de texto (semeado como `D` de texto; gerado `Eb` com `derivedFromKey: 'D'`);
  - mantém verdes todos os testes atuais de PDF, em especial `allows generated derived from an existing handmade of the same mode` (a semente precisa ter `writer: 'upload'`; confirmar).
- [ ] Ver que os novos testes de negação falham onde deveriam (texto ainda não é aceito).
- [ ] Trocar `validArrangement` e `validGeneratedSource` pelo texto de §3.3. Manter `validSong`, `validLyrics` e as Rules de `songLyrics` como estão.
- [ ] `npm run test:rules` verde (todos os testes, não só os novos).

#### A3. Functions: remoção de arquivo sem caminho
Arquivos: `apps/functions/src/songs/arrangementInfo.ts` (novo), `apps/functions/src/songs/arrangementInfo.test.ts` (novo), `apps/functions/src/songs/adminSongs.ts`, `apps/functions/src/songs/adminSongs.test.ts`, `apps/functions/src/index.ts` (só os dois adaptadores, linhas ~171 e ~185).

- [ ] Teste vermelho de `arrangementInfo`: PDF → `storagePath` string; texto (sem campo) → `null`; string vazia → `null`.
- [ ] Teste vermelho de `adminSongs`: `deleteArrangement` de tom de texto apaga o doc e **não** chama `deleteFile`; `deleteSong` com um texto e um PDF chama `deleteFile` só para o PDF.
- [ ] Implementar: `ArrangementInfo.storagePath: string | null`; `removeFile` só quando não é `null`; adaptadores de `index.ts` usam `arrangementInfo(d.id, d.data())`.
- [ ] Verde; `npm test`; `npm run typecheck`.

#### A4. `lyrics:backfill` ignora texto
Arquivos: `apps/functions/src/lyrics/handmadePath.ts`, `handmadePath.test.ts`, `backfill.ts`, `backfill.test.ts`, `backfillCli.ts`.

- [ ] Teste vermelho de `pickHandmadeSource`: lista com PDF → `{ storagePath }`; só texto → `'text-only'`; vazia ou sem nada → `null`; PDF e texto juntos → o caminho do PDF.
- [ ] Teste vermelho de `backfillLyrics`: música só com texto vai para `report.textOnly`, **não** para `noPdf`, não lê PDF e não grava letra.
- [ ] Implementar. `backfillCli.ts` passa `pickHandmadeSource` no `realDeps` e imprime `textOnly` no relatório (mesma formatação de `noPdf`).
- [ ] Verde; `npm test`.

### Grupo B (frontend-dev)

#### B1. Tipos e guarda de PDF
Arquivos: `apps/web/src/catalog/types.ts`, `apps/web/src/test/fakeCatalogApi.ts`, teste novo `apps/web/src/catalog/types.test.ts`.

- [ ] Teste vermelho de `isPdfArrangement`: `upload` e `overlay` → `true`; `text` → `false`.
- [ ] Implementar os tipos de §4.2. Em `fakeCatalogApi.ts`, cada arranjo gerado ganha `writer: 'upload'` (ou `'overlay'` quando `source === 'generated'`).
- [ ] `npm run typecheck` verde (os usos antigos de `ArrangementSummary` precisam compilar; corrigir fixtures que faltam `writer`).

#### B2. Leitura do catálogo (`toArrangement` e `getArrangement`)
Arquivos: `apps/web/src/catalog/catalogApi.ts` (só leitura), `apps/web/src/catalog/catalogApi.test.ts`.

- [ ] Teste vermelho: `subscribeArrangements` devolve arranjo de texto (`writer: 'text'`, `text` preservado, sem `storagePath`); documento sem `writer` com `storagePath` vira `writer: 'upload'`; texto vazio ou `source` inválido é descartado; `getArrangement` de texto devolve `{ source: 'handmade', writer: 'text' }`.
- [ ] Implementar `toArrangement` (D12) e `getArrangement` (`ArrangementRef`).
- [ ] Verde; `npm test -w <pacote web>` (ou `npm test`).

#### B3. Escrita de texto e letra (depende de A1)
Arquivos: `apps/web/src/catalog/textArrangement.ts` (novo), `apps/web/src/catalog/textArrangement.test.ts` (novo), `apps/web/src/catalog/catalogApi.ts` (só escrita), `apps/web/src/catalog/catalogApi.firebase.test.ts`, `apps/web/src/catalog/types.ts` (tipos de §4.4).

- [ ] Teste vermelho de `prepareTextArrangement`: CRLF vira LF; vazio ou só espaço → `empty`; 20.000 caracteres aceita, 20.001 → `too-long` (sem cortar); sem acorde → `no-chords`; `chordCount` e `lyrics` batem com `cifraTextStats`.
- [ ] Implementar `prepareTextArrangement`.
- [ ] Teste vermelho (`catalogApi.firebase.test.ts`, emulador): `createSongWithTextArrangement` grava música, arranjo (`writer: 'text'`, `collisions: 0`, sem `storagePath`) e `songLyrics`; `addTextArrangement` em música que já tem `songLyrics` grava só o arranjo (a letra antiga fica); em música sem letra grava a letra nova.
- [ ] Implementar `createSongWithTextArrangement` e `addTextArrangement` (D8). `addTextArrangement` lê `songLyrics/{songId}` antes da batch.
- [ ] Verde.

#### B4. Viewer: guardas (`useSongArrangements`, `transposeSource`, `ViewerPage`, `useNextPreload`, regressão de `saveGenerated`)
Arquivos: `apps/web/src/viewer/useSongArrangements.ts`, `useSongArrangements.test.tsx`, `transposeSource.ts`, `transposeSource.test.ts`, `ViewerPage.tsx`, `ViewerPage.test.tsx` (e os irmãos de teste do viewer, só se o tipo quebrar), `useNextPreload.ts`, `useNextPreload.test.tsx` (novo), `saveGenerated.test.ts`, `apps/web/src/upload/decideUpload.test.ts`.

Ordem dentro do grupo (mesmo dono, sequencial):

- [ ] `useSongArrangements`: teste vermelho (texto chega sem `storagePath`) → `ArrangementView` de §4.5.
- [ ] `transposeSource`: teste vermelho (texto nunca é fonte; `openKey` de texto cai no PDF) → filtro por `isPdfArrangement`.
- [ ] `useNextPreload`: teste vermelho (próximo de texto não baixa PDF; PDF continua baixando) → guarda `writer === 'text'`.
- [ ] `ViewerPage`: teste vermelho (painel de tons não lista tom de texto; `?tom=<texto>` abre o primeiro PDF) → `arrangements` filtrado.
- [ ] Regressão: `saveGenerated.test.ts` (existente de texto → `existing`, arquivo apagado) e `decideUpload.test.ts` (texto → `blocked`). Só testes; sem mudança de código.
- [ ] `npm run typecheck`, `npm test`, `npm run lint`.

### Grupo C (fechamento; sequencial; depois dos grupos A e B)

#### C1. Verificação completa e revisão
- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:harness`, `npm run test:rules` verdes. E2E do CI verde no head.
- [ ] `git diff --stat origin/main...HEAD`: confirmar que só entram os arquivos listados em §6 e este plano.
- [ ] Revisão pelo `code-reviewer` (conferência por tarefa e revisão final), sem pendência crítica nem importante aberta.
- [ ] QA (`qa`): E2E de regressão do viewer com PDFs sintéticos (abrir cifra, trocar tom, salvar tom gerado, navegar no repertório). Não há tela nova, então o QA confirma que nada mudou para quem usa o app.

Nenhuma tarefa de C mexe em `docs/`, conforme D18.

---

## 7. Verificação e PR

- **Commits:** um por tarefa (A1..B4), feitos pelo orquestrador depois da conferência. Mensagens em inglês, Conventional Commits (ex.: `feat(chords): add cifraTextStats`, `feat(rules): accept text arrangements`).
- **PR:** `gh pr create --base main --draft --title "<título>" --body-file <arquivo>`, com o template de `.github/pull_request_template.md`: `Resolve #214` e `Parte de #205`, o que muda, o que conferir na produção (Rules mudadas; sem tela nova; nenhum texto é gravado até a #215), risco (Rules e formato de dado), rollback (reverter o PR; arranjos de texto gravados depois ficam no banco e são ignorados pelo viewer, que só lê PDF), os checks rodados, e a espera de `teste-celular-ok`. Corpo termina com a linha do rodapé de atribuição enviada pela sessão.
- **Ordem do PR:** CI verde no head (`gh pr checks <n> --watch`), `revisado`, `qa-ok`, depois `teste-celular-ok` só com o "ok" explícito da pessoa, registrado na Análise com data.
- **Merge:** o PR vai direto para `main` (exceção da #205), então não há PR de release separado. O merge é feito pelo orquestrador com `gh pr merge <n> --merge --match-head-commit <sha>` (SHA literal, sem `--squash` nem `--rebase`), depois do CI verde e das etiquetas, e fora da janela do culto (quinta e domingo, 16h30 a 23h59, America/Sao_Paulo). Se o hook recusar, registrar "Release aguardando a janela" na Análise e parar.

---

## 8. Teste no celular

- **Por que espera:** o PR toca `apps/web/src/viewer/`. O hook exige `teste-celular-ok`.
- **Site de teste:** `https://louvor-hajaluz-teste.web.app`, com os dados de produção. Publicar a cada push que muda `apps/web/` (fila pela etiqueta `no-site-teste`; ver roteiro, § Site de teste a cada mudança). Dispara-se sempre a partir da `main`: `gh workflow run site-teste.yml --ref main -f branch=<branch> -f issue=214`.
- **Roteiro que a pessoa recebe** (começa com a frase fixa do roteiro: "O site de teste usa os dados de produção: não crie, altere nem apague dados reais além do que o roteiro pede."):
  1. Abrir uma cifra com PDF (de preferência uma com mais de um tom) e confirmar que a tela abre e mostra o PDF como antes.
  2. Abrir o painel de tons, trocar para outro tom existente e confirmar que a troca funciona.
  3. Repetir a ação no repertório: próximo e anterior trocam a cifra sem travar.
  
  Não há nada novo para ver: esta entrega não cria tela. O ponto de teste é provar que o viewer continua igual.

---

## 9. Pendências e riscos (fora desta entrega)

- **Decisão para a pessoa confirmar (D18):** `docs/sistema.md` (tabela de `arrangements` e a linha "Tom gerado exige...") e o spec §6.5 ficam sem atualização. A resposta da #213 pede que a documentação espere a validação no site de teste. O `AGENTS.md` pede atualizar `sistema.md` quando o modelo muda. Se a pessoa preferir a regra geral, a atualização da tabela de `arrangements` entra numa tarefa C2 de uma linha.
- **Capotraste sem campo (D7):** a #215 decide. Campo novo opcional é aditivo, mas exige Rules na mesma entrega.
- **Setlist com tom de texto (D20):** `apps/web/src/setlists/items.ts` escolhe `handmadeKeys[0]` como tom padrão. Hoje o viewer cai no fallback. A #215 precisa filtrar o padrão para PDF (ou ter tela de texto).
- **Gramática sem `♯`/`♭` (D21):** texto com `F♯m` vira letra. A #215 que aceita `♯` depende de uma entrega de `packages/chords`.
- **Estatística (D19):** `handmadeCount` passa a contar texto. Só vale quando a #215 gravar texto.
- **Mistura de `writer` com arranjo gerado de texto:** proibida pelas Rules (D5). Se a #215 quiser gerar tom a partir de texto, é regra nova, com gatilho 6 de novo.
- **Corrida na letra:** dois membros gravando texto na mesma música ao mesmo tempo podem colidir no `songLyrics` (`create` negado). A batch falha inteira; a pessoa tenta de novo. Aceito por ser raro e não destruir dado.
- **`deleteArrangement` com tom gerado órfão (já existe hoje):** apagar um PDF `upload` que é origem de um `overlay` é permitido quando há outro `handmade` (texto inclusive). Não muda nesta entrega.
- **Backfill (pendência antiga, `sistema.md`):** continua manual e dono do produto; esta entrega não muda essa dependência.

---

## 10. Definição de pronto

- [ ] Testes novos escritos antes do código, e passando; testes atuais continuam verdes.
- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:harness` e `npm run test:rules` verdes.
- [ ] Rules: arranjo de texto aceito só com `canUploadSong`, sem `storagePath`, com `text` de 1 a 20.000 e `collisions == 0`; PDF inalterado; gerado não deriva de texto.
- [ ] Nenhum consumidor da §5 lê `storagePath` de arranjo de texto (verificado por tipo e por teste).
- [ ] `lyrics:backfill` mostra arranjo de texto em `textOnly`, sem contar como sem PDF, e não grava letra de texto.
- [ ] Letra de texto entra na mesma batch do arranjo, sem sobrescrever letra existente.
- [ ] Viewer igual para quem usa o app (PDF), validado pelo QA e pelo teste no celular.
- [ ] `code-reviewer` sem pendência crítica nem importante; `revisado` e `qa-ok` no PR; `teste-celular-ok` só com o "ok" da pessoa, registrado na Análise com data.
- [ ] PR para `main` com `Resolve #214` e `Parte de #205`, e corpo em pt-BR.
