# Formulário de importação do Cifra Club, UI completa (#215): plano de implementação

> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos (§6). Cada tarefa começa pelo teste (TDD), com o teste vermelho antes do código. Passos com checkbox (`- [ ]`) para acompanhamento. **Nenhum passo deste plano faz deploy, push, merge nem mexe em `docs/sistema.md` ou no spec.** Agentes não commitam: o orquestrador commita por tarefa, depois da conferência.

**Goal:** a tela "Nova cifra" ganha o segmento "Enviar PDF" / "Buscar no Cifra Club". No modo novo: busca por nome (#212), lista de candidatos, extração da página escolhida, formulário com capotraste (toggle manter/remover, #211), edição do texto em tela cheia própria (limitada a esta importação), gravação como arranjo de texto (#214) e exportação de PDF sob demanda no visualizador (#213).

**Architecture:** a busca e a extração rodam **no navegador** (`fetch` direto contra o Jina Reader e, se falhar, proxies CORS públicos; ver §0). A transformação do texto (cabeçalho, capotraste, colapso) é função pura em `packages/chords`, testada sem UI. Gravação usa os métodos de `CatalogApi` que a #214 já entregou, mais **uma** callable nova para trocar um tom gerado por texto. O visualizador ganha um caminho de renderização em HTML para arranjo de texto; o PDF é gerado no cliente só na exportação, sem persistir.

**Tech Stack:** TypeScript `strict`, Vitest, React + Vite, `@firebase/rules-unit-testing` (só se Rules mudarem; não mudam), Firebase Functions Node. Nenhuma dependência nova. Nenhum índice novo. Nenhum token de design novo.

**Issue:** #215, "Parte de #205". **Base e PR:** `origin/develop` (worktree `C:/Users/SPO/Documents/Church/215-importacao-cifraclub`, branch `feat/215-importacao-cifraclub`). PR **rascunho para `develop`** (`gh pr create --base develop --draft`), squash na `develop` ao final do PR, e release `develop → main` feito pelo orquestrador. **Donos:** `backend-dev` (`packages/chords`, `apps/functions`); `frontend-dev` (`apps/web`). Nenhum arquivo aparece em dois grupos (§6).

---

## 0. Correção da especificação do designer (custo e infraestrutura)

O texto do designer (na Análise da issue) diz que a busca é "Cloud Function com navegador headless, tem custo". **Isso está desatualizado.** Estado real, verificado no código:

- `apps/web/src/cifraclub/searchCifraClub.ts:20-42`: busca por nome com `fetch` **direto do navegador** contra `https://r.jina.ai/...` (`JINA_SOURCE`, `X-Return-Format: html`).
- `apps/web/src/cifraclub/fetchPage.ts:22-47`: extração de uma página. Fontes `primary` (Jina) uma a uma; só se nenhuma venceu, fontes `fallback` em corrida (`allorigins-raw`, `allorigins-get`, `codetabs`, `corsproxy`) — `apps/web/src/cifraclub/pageSources.ts:27-57`.
- Não há Cloud Function, Chromium nem Gemini no caminho. `apps/functions` não participa da busca nem da extração.

**Consequências para esta entrega:**

1. O comportamento de UI pedido pelo designer **não muda**: botão "Buscar" explícito, sem debounce, estados de carregando, vazio e erro. A razão agora é **latência e instabilidade dos proxies públicos**, não custo de Cloud Function.
2. **Não há custo novo de Firebase.** Nenhuma função, índice, API Google ou armazenamento novo. O gatilho 3 não dispara.
3. A restrição de acesso (pendência 5, P-Q1) é checagem **só de tela**, sem servidor (§2, D2).
4. Terceiros recebem o texto da busca e a URL da página (Jina e proxies públicos). Nenhum dado pessoal vai junto; o risco de terceiro já foi aceito na #212 (R8, R-P2, R-B4).

---

## 1. Gatilhos (§5.1 do roteiro)

Resultado de cada um, conferido contra o código, os specs e as respostas da pessoa registradas na Análise da #205 e nos planos da #212, #213 e #214. **Nenhum dispara uma parada nova. Não há pergunta para a pessoa neste plano.**

| # | Gatilho | Resultado |
| --- | --- | --- |
| 1 | Dado novo sobre pessoas | **Não.** A cifra é conteúdo musical. Nenhum campo de pessoa novo. `createdBy` já existe no modelo de arranjo e de música. |
| 2 | Muda o que um papel vê ou faz | **Não dispara de novo.** P-Q1 foi **respondida pela pessoa em 30/12**: busca só para quem tem ministério, com checagem na tela desta entrega (#212, §3.3). Aplicada em D2. A tela "Nova cifra" continua exigindo `canUpload` (rota, como hoje). |
| 3 | Custo no Firebase ou GCP | **Não.** Ver §0. A exportação de PDF é no cliente (`pdf-lib`). Nenhuma função nova além de `replaceArrangementText` (callable que só roda quando alguém troca um tom gerado, custo desprezível e igual ao de `replaceArrangement`). |
| 4 | Passo manual da pessoa | **Não para o desenvolvimento.** A verificação de G3 (termos de uso e `robots.txt` do Cifra Club) é passo da pessoa antes do release, não tarefa de código. Ver §9. Nenhuma tarefa depende dela. |
| 5 | Contraria não-objetivo de spec | **Não dispara de novo.** O não-objetivo "Editor de cifras no sistema" (`docs/superpowers/specs/2026-11-13-church-cifras-design.md` §3; `docs/sistema.md` linha 231) foi reaberto **pela própria pessoa** no texto da #215 ("reabertura documentada ..., escopo limitado a esta importação"), e a pergunta geral foi respondida em 31/12 na #213: cifra editável em texto e PDF gerado são o escopo da #205, com implementação sem mexer no spec. O editor desta entrega é esse escopo. Spec e `docs/sistema.md` **não** são atualizados (D17). |
| 6 | Dado de produção sem volta | **Não.** O formato de arranjo de texto já está em produção (#214). Esta entrega só grava dados desse formato. O campo novo `handmadePdfKeys` (D9) é **derivado**, recalculado pelo trigger `onArrangementWritten`, sem migração nem backfill: é reversível. |
| 7 | Altera travas (`.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md`, `CLAUDE.md`) | **Não.** Nenhum desses arquivos entra no diff. `firestore.rules` **não muda** (D9). |

---

## 2. Decisões técnicas (registradas, com motivo)

Decisões numeradas. Quando uma decisão fecha uma pendência da Análise da #205, a pendência é citada.

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Busca e extração no navegador, sem Function (ver §0). Botão "Buscar" explícito, sem debounce. Mínimo 2 e máximo 100 caracteres (`normalizeQuery`, `packages/chords/src/cifraclubSearch.ts:20-26`); botão desabilitado fora disso. Máximo de 10 candidatos (`MAX_CANDIDATES`). | O designer pediu ação explícita. A razão mudou para latência e instabilidade de proxy público. |
| D2 | **Pendência 5 (P-Q1):** `canSearchCifraClub(s) = s.access === 'granted' && s.ministry !== null` em `apps/web/src/auth/permissions.ts`, mesmo critério de `canListSetlists` (linha 4). A aba "Buscar no Cifra Club" só aparece com esse predicado. Na rota, `?origem=cifraclub` sem permissão cai na aba PDF. Checagem **só de tela**, sem servidor. | A pessoa decidiu "só quem tem ministério" (30/12) e o servidor não checa mais a busca. Interpretação literal: na prática, combinada com `canUpload` (rota), só vê a aba o **admin de ministério**; o admin da app sem vínculo não vê. Registrar na Análise que é essa a leitura. |
| D3 | **Pendência 2 (A, B, A, B):** **não** estender `collapseRepeats` (`packages/chords/src/cifraclubCollapse.ts`). Usa-se o colapso atual (período 1, estrofe igual seguida). Vira **nova pendência P-215-2**. | Estender pede definir fronteira de bloco de estrofes (seção, linha em branco, `(2x)` de bloco) e colapsar sem trocar letra; é algoritmo novo com risco de apagar verso real. Fora do que a #215 precisa para fechar. Se a pessoa quiser, é entrega própria. |
| D4 | **Pendência 3 (tom das formas sem `(com forma de X)`):** função `resolveShapeKey(tone, headerKey)` em `cifraclubCapo.ts`. Com a expressão: tom das formas = X (`shapeKeyFromTone`, linha 23). Sem ela: tom das formas = **tom do cabeçalho**, marcado como `assumed: true`. A tela mostra a suposição ("o tom das formas veio do cabeçalho: X"). Se `removeCapo` não reconhecer o capotraste (`null`, linha 99), o toggle "remover" fica desabilitado. | Convenção do Cifra Club: `Tom: X` sem a expressão é o tom escrito nas formas (o exemplo do designer, "acordes como no Cifra Club (forma G); remover reescreve para o tom real (A)", e o teste de #211 `cifraclubCapo.test.ts:116`, usam essa leitura). **Risco aceito:** se a leitura estiver errada, "remover" desloca os acordes pelo número de casas. Mitigação: a suposição aparece na tela e a pessoa confere no texto completo antes de salvar. |
| D5 | **Tom do formulário** (campo `key`): "manter" → tom das formas (`shapeKey`, o que está escrito nos acordes); "remover" → tom soante (`removeCapo(...).key`); sem capotraste → tom do cabeçalho. | Cumpre "campo Tom coerente com a decisão do toggle" (issue #215). Ao remover, o tom que o músico toca sem capotraste é o que o arranjo representa. |
| D6 | **Texto gravado** = cabeçalho + corpo no formato do exemplo da #205 (`Tom:`, `Capotraste:`, linha em branco, corpo). "Manter": cabeçalho inalterado. "Remover": cabeçalho vira `Tom: <tom soante>` (sem a expressão) e **some** a linha `Capotraste:`. **Pendência 9 (capo de texto fora do schema): resolvida sem campo novo**: o capotraste mora no próprio texto, como na #205 (Rules e schema inalterados). | Sem campo novo não há Rules nova, nem `test:rules` para ela. O texto já carrega a informação do capo para quem lê. |
| D7 | **Tela cheia (`26 Editar texto da cifra`)** é uma camada `role="dialog" aria-modal` dentro da página "Nova cifra", **não** uma rota. Estado (busca, candidato, texto, formulário) fica no componente pai. | Não perde o texto ao sair e não exige nova rota no roteador nem passar estado por URL. |
| D8 | **Abas "Enviar PDF" / "Buscar no Cifra Club"**: as duas páginas ficam **montadas**; a inativa recebe `hidden`. Estado preservado ao trocar (exigência do designer). Padrão `.tabs` de `apps/web/src/search/HomePage.tsx:155`. | Desmontar perderia busca, candidato e texto. |
| D9 | **Pendência 8 (setlist escolhe tom de texto):** o trigger `summarizeArrangements` (`apps/functions/src/songs/keys.ts`) passa a gravar `handmadePdfKeys` na música: os tons `handmade` que **não** são `writer: 'text'`. O cliente (`defaultKeyFor`, `apps/web/src/setlists/items.ts:13-15`) usa `handmadePdfKeys[0] ?? handmadeKeys[0] ?? keys[0]`. Campo **opcional** no `SongSummary` (não quebra fixtures). Música antiga sem o campo segue com o comportamento de hoje até a próxima escrita de arranjo (sem backfill). **Rules não mudam:** o cliente nunca grava esse campo (o trigger grava com Admin SDK, que passa por cima das Rules). | O `SongSummary` não diz qual tom é PDF. Sem campo derivado, não há como preferir PDF. O campo é derivado e reversível; backfill seria passo manual (gatilho 4) e não é necessário. |
| D10 | **Trocar tom gerado por texto** (`replace-generated` com texto): callable **nova** `replaceArrangementText`, ao lado de `replaceArrangement` (PDF, intacta). Usa o mesmo `replaceIfGenerated` transacional (só troca se o tom existe e é gerado; `handmade` → `failed-precondition`). Arranjo de texto **não grava letra** nesse caminho (`songLyrics` é create-only e a música já existe). | As Rules negam `update` em arranjo (`firestore.rules:314`), então `addTextArrangement` (create) não substitui um gerado. A callable nova não mexe no caminho de PDF que está em produção. |
| D11 | **Visualizador com arranjo de texto:** `TextArrangementView` renderiza o texto em HTML (`<pre>`, `white-space: pre`, rolagem horizontal). A exportação gera PDF com `createTextWriter` de `@cifras/overlay`, **importado dinamicamente** (o teste `apps/web/src/viewer/lazyOverlay.test.ts` proíbe import estático do pacote completo), e baixa/compartilha sem persistir. **Transposição de texto fica fora:** o transpose atual (`pickTransposeSource`, `apps/web/src/viewer/transposeSource.ts`) só usa PDF; um tom de texto é mostrado no tom salvo. Tom só de texto **não** vira fonte de transposição. | O issue pede exibir texto em HTML e exportar PDF sob demanda. Transpor texto é outro escopo, sem pedido. |
| D12 | **Estado "parcial":** `warnings` de `formatCifraClub` (`packages/chords/src/cifraclub.ts:14`) com algum item **diferente de `missing-body`** (`missing-tone`, `unknown-key`, `ambiguous-line`). Banner de aviso, segue com texto disponível. `missing-body` ou `chordCount < 1` (`prepareTextArrangement`, `apps/web/src/catalog/textArrangement.ts:19`) → erro "Não há cifra com acordes nessa página". | O designer pediu "segue com texto bruto, sem travar"; sem corpo não há o que seguir. |
| D13 | **Repetição de estrofe** (#210): aplicada por padrão na importação (`collapseRepeats`, `cifraclubCollapse.ts:61`), sem toggle novo. O texto completo é editável, então a pessoa desfaz um colapso à mão. Sem botão "ver original" (não está no designer). | A issue pede o texto "sem as repetições de estrofes duplicadas seguidas (caso ocorra, adicionar o x2 ou x3)". Botão novo seria UI não especificada. |
| D14 | **Banners de troca de tom** (`replace-generated` e `blocked`) em `apps/web/src/upload/UploadPage.tsx:437-448`: "PDF feito à mão" vira neutro: "O que você está enviando vai substituir o gerado." e "Essa música já tem um arranjo enviado à mão em {tom}." Textos em `apps/web/src/upload/decisionCopy.ts` (novo), usados pelas duas abas. | Designer pediu versão válida para PDF e texto. |
| D15 | **Pendência 7 (`♭`/`♯` não reconhecidos em `CHORD_PATTERN`, `packages/chords/src/chord.ts`):** **fora desta entrega**, registrada em §9. Linha `F♯m` vira letra na importação; a pessoa corrige no texto completo. | É mudança na gramática de acordes de `packages/chords` que afeta toda a leitura, não só a importação. Precisa de entrega própria (o plano da #214, D21, já dizia isso). |
| D16 | **Pendência 4 (G3, termos, `robots.txt`):** passo da pessoa **antes do release**, marcado como tal. Nenhuma tarefa de código depende. | Pedido explícito da Análise da #205. |
| D17 | **`docs/sistema.md` e o spec não são atualizados nesta entrega** (decisão D18 da #213/#214, pendência 6). O PR diz isso no corpo. O `code-reviewer` não deve cobrar por isso. | Decisão já registrada, aguardando validação no site de teste. |
| D18 | **Paper:** telas 22f–22l e 26/26b **pendentes** (MCP indisponível na sessão). O PR escreve "Paper pendente: telas 22f–22l (busca, lista, extração) e 26/26b (edição em tela cheia, toggle de capotraste)". | `AGENTS.md` (Design e Paper). A especificação textual do designer é a base. |
| D19 | **Fluxo Git padrão:** worktree a partir de `origin/develop` (feito), PR rascunho com `--base develop`, squash na `develop`, release `develop → main` feito pelo orquestrador. | Pedido da pessoa para esta entrega (Análise da #205, decisão de 01/01). |

---

## 3. Contexto verificado (lido no código)

Lido nesta sessão; conferir de novo antes de cada tarefa (pré-voo).

**`packages/chords`**
- `cifraclub.ts:48-70` — `formatCifraClub({tone, capo, body})` → `CifraClubText` com `text` (cabeçalho `Tom:`/`Capotraste:` + corpo), `tone`, `key` (raiz do tom, `parseHeader`), `capo`, `lines: ClassifiedLine[]`, `warnings`. Cabeçalho montado em `cifraclub.ts:57-60`.
- `cifraclubHeader.ts:29-36` — `parseHeader`: `key` é a raiz de `tone` (`Bb (com forma de G)` → `Bb`); `warnings`: `missing-tone`, `unknown-key`.
- `cifraclubCapo.ts:14-20` — `capoSemitones(capo)`: `null` → 0; `"Nª casa"` → N (máx. 12); outro texto → `null`.
- `cifraclubCapo.ts:23-26` — `shapeKeyFromTone(tone)`: só lê `(com forma de X)`; sem ela → `null`.
- `cifraclubCapo.ts:42` — `transposeChordText(text, semitones, target)`; **não exportado** em `index.ts`.
- `cifraclubCapo.ts:99-108` — `removeCapo({capo, shapeKey, lines}) → {key, semitones, lines, text} | null`. Corpo sem cabeçalho.
- `cifraclubCollapse.ts:61-104` — `collapseRepeats(lines) → {lines, text, original, originalText, collapses}`; só período 1 (`nextRepeat`, linha 53).
- `cifraclubLines.ts:22` — `stripBrackets`; `:56` — `classifyBody(rawLines)` resolve `A`/`E` sozinho pela linha de baixo.
- `cifraText.ts:12` — `cifraTextStats(text) → {chordCount, lyrics}`.
- `index.ts:29-54` — exports atuais. `transposeChordText` **não** está exportado (não é necessário nesta entrega).
- `keys.ts:5` — `Key {tonicPc, minor, name}`; `KeyName = string`.

**`apps/functions`**
- `songs/keys.ts:5-22` — `summarizeArrangements(docs: {key, source}[]) → {keys, handmadeKeys}`; `:24-40` — `onArrangementWritten` (trigger em `songs/{songId}/arrangements/{slug}`, região `southamerica-east1`) mapeia só `key` e `source` (`:31-34`) e faz `tx.update` no song.
- `songs/replaceArrangement.ts:28-90` — callable de PDF (`storagePath`), valida, chama `deps.replaceIfGenerated(songId, slug, data)` e depois `deps.deleteFile(previousPath)`. `index.ts:128-139` — wrapper `onCall` com `requireUploader(guardDeps, uid)`.
- `auth/guards.ts:48` — `requireCatalogContributor`; `index.ts:156` usa para `discardUpload`.

**`firestore.rules`** (não muda nesta entrega)
- `:134-143` — `validSong` com `hasOnly`/`hasAll` de 9 campos em `songs` (create do cliente).
- `:303-306` — `songs`: create com `canUploadSong()`, update/delete fechados.
- `:308-315` — `arrangements`: create com `canUploadSong()` (handmade) ou `canContributeCatalog()` (generated); **`update, delete: if false`**.

**`apps/web/src/catalog`**
- `types.ts:3-13` — `SongSummary {id, title, titleNormalized, artistId, artistName, keys, handmadeKeys, bpm?}`. `:15-33` — `ArrangementBase`, `PdfArrangementSummary`, `TextArrangementSummary {writer:'text', text}`; `:35` união; `:38-42` `isPdfArrangement`; `:78-84` `NewTextArrangementInput {key, text, chordCount, lyrics}`; `:86-91` `NewSongWithTextInput`.
- `textArrangement.ts:4` `MAX_ARRANGEMENT_TEXT_CHARS = 20_000`; `:14-21` `prepareTextArrangement(raw) → {ok, text, chordCount, lyrics} | {ok:false, reason: 'empty'|'too-long'|'no-chords'}`.
- `catalogApi.ts:84-97` — `toSongSummary`; `:58-60` — `createSongWithTextArrangement`, `addTextArrangement`; `:61` — `replaceArrangement(...)` (PDF); `:164-170` — `textArrangementData`; `:286-` — `createSongWithTextArrangement` (batch com `songs`, `arrangements`, `songLyrics` condicional); `:315-` — `addTextArrangement`; `:342-343` — `replaceArrangement` via `call(...)`; `:407` — `api.replaceArrangement` no fluxo de PDF.
- `apps/web/src/test/fakeCatalogApi.ts` — fake que precisa acompanhar a interface.

**`apps/web/src/upload`**
- `UploadPage.tsx:36-38` `Badge` ("· lido do PDF"); `:83-108` lookup (`findSong` → `getArrangement` → `decideUpload`, com debounce de 300 ms, `:15`); `:304-473` formulário; `:381-430` campo Tom (`<select>` + Maior/Menor, `role="group"`); `:432-448` **banners a trocar** (D14); `:449-456` erro de verificação "Tentar de novo"; `:468-472` `sticky-bar`.
- `decideUpload.ts:1-11` — `decideUpload(existing) → 'new-song' | 'add-key' | 'replace-generated' | 'blocked'`. Reutilizável para texto.
- `UploadRoute.tsx` — `<UploadPage api readPdf={readPdfSuggestion} />`. Lazy entry (pdf.js).

**`apps/web/src/cifraclub`** (#212, em produção)
- `searchCifraClub.ts:20-42` — `searchCifraClub(query, {fetch, timeoutMs?}) → CifraClubCandidate[]`; erro `CifraClubError('unavailable', status?)`.
- `fetchPage.ts:22-47` — `fetchCifraClubFields(url, deps) → {tone, capo, body, source}`; `deps.fetch`, `deps.sources?`, `deps.timeoutMs?`.
- `importCifraClub.ts:6-13` — `importCifraClubPage(url, deps) → CifraClubText & {url, source}` (`fetchCifraClubFields` + `formatCifraClub`).
- `packages/chords/src/cifraclubErrors.ts` — `CifraClubErrorCode = 'invalid-url' | 'invalid-query' | 'blocked' | 'not-found' | 'unavailable' | 'not-a-chord-page'`.
- `packages/chords/src/cifraclubSearch.ts:4-8` — `CifraClubCandidate {title, artist, url}`.

**`apps/web/src/viewer`**
- `ViewerPage.tsx` (767 linhas): `:171-177` — `allArrangements` e `arrangements` (PDF-only, `isPdfArrangement`); `:183-188` seleção; `:196` e `:201` — `arrangementKeys` e `pickTransposeSource` (PDF); `:338-349` — `chordWriter` (overlay lazy); `:553` e `:605` — `savedKeys`/`allArrangements`.
- `useSongArrangements.ts:4-9` — `ArrangementView`, `PdfArrangementView`; `:21-42` — hook que lista todos os arranjos.
- `loadFonts.ts:6-16` — `FONT_URLS` (sem `CifrasSymbols-Regular.ttf`). O arquivo existe em `packages/overlay/fonts/CifrasSymbols-Regular.ttf`.
- `lazyOverlay.test.ts` — teste de bundle: nenhum arquivo em `apps/web/src` pode importar `@cifras/overlay` estaticamente (só `import type`).
- `sharePdf.ts:1-27` — `canSharePdf`, `pdfFile(bytes, name)`, `sharePdf(file)`. Reuso para compartilhar o PDF gerado.
- `packages/overlay/src/textWriter.ts:15-38` — `TextWriterLoaders {loadFont: FontBytesLoader, loadSymbolFont: () => Promise<Uint8Array>}`; `createTextWriter(loaders) → TextWriter {write(cifra: TextCifra) → {pdf, warnings}}`. `packages/overlay/src/textLayout.ts:4-12` — `TextCifra {title, tone, capo, lines: ClassifiedLine[]}`.

**Permissões (`apps/web/src/auth`)**
- `permissions.ts:4` — `canListSetlists = access === 'granted' && ministry !== null`; `:21` — `canUpload = s.canUploadSong`.
- `useAuth.ts` — `AuthState` com `access`, `ministry`, `canUploadSong`.

**Design**
- `apps/web/src/search/HomePage.tsx:155` — `<nav aria-label="Seções" className="tabs">` (padrão a reusar). CSS em `apps/web/src/ui/styles.css:319` e `apps/web/src/ui/redesign.css:136`.

---

## 4. Fluxos de tela (estados)

Texto do designer é a base; estados traduzidos para componentes e testes.

**Segmento (topo de "Nova cifra"):** `nav.tabs` com dois botões, "Enviar PDF" e "Buscar no Cifra Club" (só se `canSearchCifraClub`). Ambas as páginas montadas; a inativa com `hidden`.

**Aba Buscar:**
- `idle`: campo "Música" e botão "Buscar" (desabilitado com menos de 2 ou mais de 100 caracteres).
- `loading`: esqueleto de 3 linhas; botão "Buscando…".
- `empty`: "Nenhuma música encontrada para "{busca}"." (sem botão de repetir).
- `error`: "Não foi possível buscar agora." + "Tentar de novo" (repete a última busca).
- `ready`: lista de cartões clicáveis (nome + cantor), até 10. Clique → extração.

**Extração (da página escolhida):**
- `extracting`: esqueleto + "Buscando a cifra de {título}…".
- `error`: mensagem + "Tentar de novo" (tenta a mesma página) e "Voltar à lista" (preserva a busca e a lista). `CifraClubError` de qualquer código, ou `missing-body`, ou `chordCount < 1` → mensagem específica (D12).
- `partial` (warnings ≠ `missing-body`): banner de aviso "Algumas informações não vieram da página: confira título, cantor e tom." e **segue** para o formulário.
- `ready`: formulário (D5, D6) com badge "· lido do Cifra Club", linha de capotraste + toggle "Manter" / "Remover" (`role="group"`, `aria-pressed`) quando há capotraste, prévia de 3 linhas e "Editar texto completo".

**Formulário (aba Buscar):** título, cantor (como no PDF, `validateTitle`/`validateArtist` de `catalog/songText.ts`), tom (mesmo `<select>` + Maior/Menor de `UploadPage.tsx:381-430`), toggle de capotraste, prévia, "Editar texto completo", botão principal com o mesmo texto de UploadPage ("Salvar" / "Salvando…" / "Verificando…"). Banners de decisão (D14) via `decisionCopy.ts`. `blocked` → banner e botão desabilitado.

**Tela cheia (`26 Editar texto da cifra`, D7):** `role="dialog" aria-modal="true"` com `aria-labelledby`. Título "Editar texto da cifra". Textarea monoespaçada, `white-space: pre`, rolagem horizontal, altura fixa com rolagem interna (sem auto-grow), `aria-describedby` apontando para o texto do capotraste. Toggle de capotraste (mesmo do formulário, sincronizado). Texto explicativo dinâmico: manter → "acordes continuam como no Cifra Club (forma {shapeKey}); remover reescreve para o tom real ({key})". Remover → "remover reescreve os acordes para o tom real ({key}); o campo Tom muda". Sticky-bar "Usar este texto" (fecha e atualiza a prévia). Fechar sem alterar mantém o texto anterior.

**Salvar (aba Buscar):** `prepareTextArrangement(text)` → `decideUpload` (lookup como em `UploadPage.tsx:83-108`) → `new-song` cria; `add-key` adiciona; `replace-generated` troca por `replaceTextArrangement`; `blocked` não grava. Erros de gravação: "Esse tom acabou de ser salvo por outra pessoa." (`ArrangementExistsError`) e "Não foi possível salvar. Tente de novo."

---

## 5. Interfaces entre pacotes (explícitas)

### 5.1 `packages/chords` (dono: backend-dev)

Arquivos: `packages/chords/src/cifraclubCapo.ts` (acrescenta `resolveShapeKey`), `packages/chords/src/cifraclubImport.ts` (novo: `composeCifraText`), `packages/chords/src/index.ts` (exporta os dois).

```ts
// cifraclubCapo.ts
export interface ShapeKeyResult {
  /** Tom em que os acordes estão escritos (as formas). */
  shapeKey: Key;
  /** true: veio do tom do cabeçalho, sem "(com forma de X)". */
  assumed: boolean;
}
/** Com "(com forma de X)" no tom -> X (assumed false). Sem a expressão -> headerKey (assumed true). Nada -> null. */
export function resolveShapeKey(tone: string | null, headerKey: Key | null): ShapeKeyResult | null;
```

```ts
// cifraclubImport.ts (novo)
import type { ClassifiedLine } from './cifraclubLines';
import type { Key } from './keys';

export interface ComposeInput {
  /** CifraClubText.tone (cabeçalho como veio; null sem tom). */
  tone: string | null;
  /** CifraClubText.key (raiz do tom do cabeçalho). */
  key: Key | null;
  /** CifraClubText.capo (null sem linha de capotraste). */
  capo: string | null;
  /** Linhas do corpo, já com colapso: collapseRepeats(formatCifraClub(...).lines).lines. */
  lines: ClassifiedLine[];
  /** Toggle "manter" (true) ou "remover" (false). Ignorado quando não há como remover. */
  keepCapo: boolean;
}

export interface ComposeResult {
  /** Vai para o campo Tom: tom das formas (manter) ou soante (remover). null se não há como saber. */
  key: Key | null;
  /** Texto completo a gravar: cabeçalho + linha em branco + corpo (D6). */
  text: string;
  /** false: sem capotraste, capotraste não reconhecido ou sem tom das formas. O toggle fica desabilitado. */
  capoRemovable: boolean;
  /** true: o tom das formas veio do cabeçalho (resolveShapeKey.assumed). */
  shapeAssumed: boolean;
  /** Semitons aplicados (0 quando mantido ou sem capotraste). */
  semitones: number;
}

export function composeCifraText(input: ComposeInput): ComposeResult;
```

Regras de `composeCifraText` (ordem):
1. `capo === null` → `key = input.key`, `text = cabeçalho(tone, null) + corpo`, `capoRemovable = false`, `semitones = 0`.
2. `shape = resolveShapeKey(tone, key)`. `removed = shape && !keepCapo ? removeCapo({capo, shapeKey: shape.shapeKey, lines}) : null`.
3. `removed === null` (manter, ou não reconhecido, ou sem `shape`): `key = shape?.shapeKey ?? null`, `text = cabeçalho(tone, capo) + corpo`, `capoRemovable = shape !== null && removeCapo({capo, shapeKey: shape.shapeKey, lines}) !== null`, `shapeAssumed = shape?.assumed ?? false`, `semitones = 0`.
4. `removed !== null` (remover): `key = removed.key`, `text = "Tom: " + removed.key.name + "\n\n" + removed.text`, `capoRemovable = true`, `semitones = removed.semitones`, `shapeAssumed = shape.assumed`.

`cabeçalho(tone, capo)` segue o formato de `cifraclub.ts:57-60`: `Tom: ...` e `Capotraste: ...` por linha, sem linha vazia no fim; e `text` junta cabeçalho e corpo com uma linha em branco (`cifraclub.ts:60`). Corpo sem cabeçalho: `lines.map(l => l.text).join('\n')`.

### 5.2 `apps/functions` (dono: backend-dev)

**a) `summarizeArrangements` e trigger (D9).** Arquivo: `apps/functions/src/songs/keys.ts`.
```ts
export function summarizeArrangements(
  docs: Array<{ key: string; source: string; writer?: string }>,
): { keys: KeyName[]; handmadeKeys: KeyName[]; handmadePdfKeys: KeyName[] };
// handmadePdfKeys: source === 'handmade' && writer !== 'text' (inclui documentos antigos sem writer).
```
`onArrangementWritten` passa `writer: String(d.data().writer ?? '')` e grava `handmadePdfKeys` no mesmo `tx.update`.

**b) Callable nova `replaceArrangementText` (D10).** Arquivos: `apps/functions/src/songs/replaceArrangementText.ts` (novo), `apps/functions/src/songs/replaceArrangementText.test.ts` (novo), `apps/functions/src/index.ts` (exporta o `onCall`).
```ts
// Entrada (request.data): { songId: string; key: string; text: string; chordCount: number }
// Saída: { songId: string; key: KeyName }
// Guarda: requireUploader(guardDeps, uid) (mesma de replaceArrangement).
// Validação: songId [A-Za-z0-9_-]+; key canônico (parseKey(key).name === key); text string de 1 a 20_000 caracteres
//            (MAX_ARRANGEMENT_TEXT_CHARS, igual ao cliente); chordCount inteiro >= 1.
// Grava: deps.replaceIfGenerated(songId, slug, { key, source: 'handmade', derivedFromKey: null, writer: 'text',
//         text, chordCount, collisions: 0, createdBy: uid, createdAt: deps.now() })
// 'missing' -> not-found; 'handmade' e 'same-file' -> failed-precondition; {previousPath} -> deleteFile (best effort, como replaceArrangement.ts:79-83).
```
`ReplaceDeps` é reutilizado; o teste injeta fake. Arquivo `replaceArrangement.ts` **não muda**.

### 5.3 `apps/web/src/catalog` (dono: frontend-dev)

```ts
// types.ts
export interface SongSummary {
  // ...campos atuais
  /** Tons feitos à mão que são PDF (não texto). Ausente em música antiga: use handmadeKeys. */
  handmadePdfKeys?: KeyName[];
}

// catalogApi.ts (interface CatalogApi)
/** Troca um tom gerado (writer overlay) por um arranjo de texto feito à mão (callable replaceArrangementText). */
replaceTextArrangement(songId: string, input: Omit<NewTextArrangementInput, 'lyrics'>): Promise<void>;
```
Implementação: `await call('replaceArrangementText', { songId, key: input.key, text: input.text, chordCount: input.chordCount })`. `toSongSummary` lê `handmadePdfKeys` só quando existe (`...(data.handmadePdfKeys !== undefined ? {handmadePdfKeys: toKeys(data.handmadePdfKeys)} : {})`). `apps/web/src/test/fakeCatalogApi.ts` implementa o método novo.

### 5.4 `apps/web/src/auth` (dono: frontend-dev)

```ts
// permissions.ts
/** Busca no Cifra Club: só quem tem ministério (P-Q1, 30/12). Checagem de tela; sem servidor. */
export const canSearchCifraClub = (s: AuthState) => s.access === 'granted' && s.ministry !== null;
```

### 5.5 `apps/web/src/viewer` (dono: frontend-dev)

```ts
// textCifra.ts (novo)
import type { TextCifra } from '@cifras/overlay';   // import type: permitido pelo lazyOverlay.test
import type { ClassifiedLine } from '@cifras/chords';
/** Lê o texto gravado: Tom:/Capotraste: no início, depois corpo (classifyBody). */
export function parseStoredText(text: string): { tone: string | null; capo: string | null; lines: ClassifiedLine[] };
export function storedTextToCifra(title: string, text: string): TextCifra;

// textPdf.ts (novo)
/** Gera o PDF sob demanda. Import dinâmico de '@cifras/overlay' (lazy). Não persiste nada. */
export function exportTextPdf(cifra: TextCifra): Promise<{ pdf: Uint8Array; warnings: TextWarning[] }>;

// TextArrangementView.tsx (novo)
export function TextArrangementView(props: { text: string; title: string }): JSX.Element;   // <pre>, white-space: pre

// loadFonts.ts (acrescenta)
export function loadSymbolFontBytes(): Promise<Uint8Array>;   // CifrasSymbols-Regular.ttf, mesmo cache/retry de loadFontBytes
```

`ViewerPage.tsx` passa a listar também arranjos de texto em `savedKeys`/`arrangementKeys` de exibição (não em `pickTransposeSource`), e a renderizar `TextArrangementView` quando o tom selecionado é `TextArrangementSummary` (`!isPdfArrangement(selected)`).

### 5.6 `apps/web/src/upload` (dono: frontend-dev)

```ts
// decisionCopy.ts (novo; usado por UploadPage e CifraClubTab)
export function decisionBanner(decision: 'add-key' | 'replace-generated' | 'blocked', ctx: { keyLabel: string; blockedKey: string }): string | null;

// NovaCifraPage.tsx (novo)
export function NovaCifraPage(props: { api: CatalogApi; readPdf: ReadPdf; canSearch: boolean }): JSX.Element;
//   nav.tabs, ambas as páginas montadas, inativa com hidden.

// cifraclub/CifraClubTab.tsx (novo)
export interface CifraClubDeps {
  search(query: string): Promise<CifraClubCandidate[]>;            // searchCifraClub(q, {fetch})
  importPage(url: string): Promise<CifraClubText & { url: string; source: PageSourceName }>;  // importCifraClubPage(url, {fetch})
}
export function CifraClubTab(props: { api: CatalogApi; deps: CifraClubDeps }): JSX.Element;
```
Injeção por `deps` (como `CatalogApi`), para teste com `fetch` falso. `UploadRoute.tsx` monta as deps reais (`fetch` do navegador) e `canSearch = canSearchCifraClub(auth)`.

---

## 6. Tarefas (TDD)

**Setup (A0, antes de tudo):** `npm ci` na worktree (não existe `node_modules`). Node 22 (`.nvmrc`). Baseline verde antes de qualquer mudança: `npm test`, `npm run lint`, `npm run typecheck`, `npm run test:harness`. `npm run test:rules` só é exigido se Rules ou Functions mudarem (AGENTS, Definição de pronto); Functions muda (§5.2), então roda: no Windows sem Java 21, `docker compose run --rm --no-deps emulators npm run test:rules`.

**Pré-voo (antes da primeira tarefa de cada grupo):** cada dev lê suas tarefas e aponta lacunas sem escrever (dois agentes em paralelo, sem arquivo comum). O `tech-lead` corrige numa rodada.

**Grafo de dependências:**

```
A0 ─┬─ A1 (packages/chords) ──────────────────────────────┬─ B5 (aba Buscar) ─ B6 (NovaCifraPage + rota)
    ├─ A2 (trigger: handmadePdfKeys) ── independente       │
    └─ A3 (callable replaceArrangementText) ── independente │
A0 ─┬─ F1 (B1 permissão · B2 catálogo/setlist · B4 banners) ┘   (B5 depende de A1, B1, B2, B4)
    └─ F2 (B3 visualizador) ── independente
C (fechamento) depois de tudo.
```

Grupo A (`backend-dev`) e grupos F1/F2 (`frontend-dev`) rodam em paralelo. **B5** só começa depois de **A1** (importa `composeCifraText`) e de **F1** (`canSearchCifraClub`, `replaceTextArrangement`, `decisionBanner`). **B6** só depois de **B5**. Nenhum arquivo aparece em dois grupos.

### Grupo A (`backend-dev`)

#### A1. `composeCifraText` e `resolveShapeKey` em `packages/chords`
Arquivos: `packages/chords/src/cifraclubCapo.ts` (acrescenta `resolveShapeKey`), `packages/chords/src/cifraclubCapo.test.ts`, `packages/chords/src/cifraclubImport.ts` (novo), `packages/chords/src/cifraclubImport.test.ts` (novo), `packages/chords/src/index.ts`.

- [ ] Teste vermelho de `resolveShapeKey`: `('Bb (com forma de G)', Bb)` → `{shapeKey: G, assumed: false}`; `('G', G)` → `{shapeKey: G, assumed: true}`; `(null, null)` → `null`; `('Bb (com forma de G)', null)` → `{G, false}`.
- [ ] Teste vermelho de `composeCifraText`, usando a fixture de `packages/chords/src/__tests__/cifraclubCapoFixtures` (tom `Bb (com forma de G)`, capotraste `3ª casa`):
  - remover: `key.name === 'Bb'`, `text` começa com `Tom: Bb\n\n`, sem linha `Capotraste:`, corpo igual ao de `removeCapo(...).text`, `capoRemovable: true`, `semitones: 3`;
  - manter: `key.name === 'G'`, `text` começa com `Tom: Bb (com forma de G)\nCapotraste: 3ª casa\n\n`, corpo **igual** ao de `lines` (sem transposição);
  - tom `G` sem expressão + `2ª casa` + remover: `shapeAssumed: true`, `key.name === 'A'`, `text` começa com `Tom: A\n\n`;
  - capotraste `Capo 2` (não reconhecido): `capoRemovable: false`, `key.name === 'G'` (forma), `text` com `Capotraste: Capo 2`, mesmo com `keepCapo: false`;
  - sem capotraste (`capo: null`): `capoRemovable: false`, `key` = tom do cabeçalho, `text` = cabeçalho sem `Capotraste:` + corpo;
  - sem tom e sem capotraste: `key: null`, `text` só com o corpo.
- [ ] Implementar `resolveShapeKey` e `composeCifraText` (regras de §5.1). Usar `removeCapo`, `capoSemitones`, `shapeKeyFromTone` já existentes.
- [ ] Verde: `npm test -w packages/chords`; `npm run typecheck`.

#### A2. Trigger grava `handmadePdfKeys` (D9)
Arquivos: `apps/functions/src/songs/keys.ts`, `apps/functions/src/songs/keys.test.ts`.

- [ ] Teste vermelho: `summarizeArrangements` com `{key:'G', source:'handmade', writer:'upload'}`, `{key:'A', source:'handmade', writer:'text'}`, `{key:'D', source:'generated', writer:'overlay'}`, `{key:'C', source:'handmade'}` (sem writer, legado) → `handmadePdfKeys: ['C','G']`, `handmadeKeys: ['A','C','G']`, `keys: ['A','C','D','G']`.
- [ ] Implementar (§5.2.a); `onArrangementWritten` passa `writer` e grava `handmadePdfKeys` no `tx.update`.
- [ ] Verde: `npm test -w apps/functions`.

#### A3. Callable `replaceArrangementText` (D10)
Arquivos: `apps/functions/src/songs/replaceArrangementText.ts` (novo), `apps/functions/src/songs/replaceArrangementText.test.ts` (novo), `apps/functions/src/index.ts`.

- [ ] Antes do teste, pré-voo: ler a implementação de `replaceIfGenerated` em `apps/functions/src/index.ts` (o bloco que dá `'same-file'`) e confirmar que, para texto (sem `storagePath`), o resultado é `{previousPath}` ou `'missing'`/`'handmade'`, nunca `'same-file'` por engano. Se não for, corrigir na mesma tarefa, sem mudar o caminho de PDF.
- [ ] Teste vermelho: sucesso grava `writer: 'text'`, `text`, `chordCount`, sem `storagePath`, e chama `deleteFile(previousPath)`; `songId` inválido, `key` não canônico, `text` vazio ou de 20.001 caracteres, `chordCount` 0 → `invalid-argument`; `'missing'` → `not-found`; `'handmade'` → `failed-precondition`; `deleteFile` que falha não derruba a resposta (log).
- [ ] Implementar `replaceArrangementText` (§5.2.b) e o `onCall` em `index.ts` com `requireUploader`.
- [ ] Verde: `npm test -w apps/functions`; depois `npm run test:rules` (Docker, §6 Setup), porque Functions mudou.

### Grupo F1 (`frontend-dev`)

#### B1. Permissão de busca (P-Q1, D2)
Arquivos: `apps/web/src/auth/permissions.ts`, `apps/web/src/auth/permissions.test.ts` (já existe: acrescentar os casos).

- [ ] Teste vermelho: `canSearchCifraClub` é `true` só com `access === 'granted'` e `ministry !== null`; `false` para admin da app sem vínculo (`ministry: null`, `appAdmin: true`), para `blocked` e para `checking`.
- [ ] Implementar (§5.4). Verde.

#### B2. Catálogo: `handmadePdfKeys` e `replaceTextArrangement`; setlist prefere PDF (D9, D10, pendência 8)
Arquivos: `apps/web/src/catalog/types.ts`, `apps/web/src/catalog/catalogApi.ts`, `apps/web/src/catalog/catalogApi.test.ts`, `apps/web/src/test/fakeCatalogApi.ts`, `apps/web/src/setlists/items.ts`, `apps/web/src/setlists/items.test.ts` (novo).

- [ ] Teste vermelho de `defaultKeyFor`: música com `handmadePdfKeys: ['G']` e `handmadeKeys: ['A','G']` → `'G'`; `handmadePdfKeys: []` (só texto) → `'A'`; campo ausente (antiga) → `handmadeKeys[0]`; sem nada → `keys[0]` ou `null`.
- [ ] Teste vermelho de `toSongSummary`: lê `handmadePdfKeys` quando existe; omite quando ausente.
- [ ] Teste vermelho de `replaceTextArrangement` no `catalogApi` (mock de `call`): chama `replaceArrangementText` com `{songId, key, text, chordCount}`.
- [ ] Implementar (§5.3; `items.ts`: `song.handmadePdfKeys?.[0] ?? song.handmadeKeys[0] ?? song.keys[0] ?? null`). `fakeCatalogApi` ganha o método.
- [ ] Verde: `npm test -w apps/web`; `npm run typecheck`.

#### B4. Banners neutros (D14)
Arquivos: `apps/web/src/upload/decisionCopy.ts` (novo), `apps/web/src/upload/decisionCopy.test.ts` (novo), `apps/web/src/upload/UploadPage.tsx` (só os banners, linhas 437-448), `apps/web/src/upload/UploadPage.test.tsx` (textos antigos).

- [ ] Pré-voo: `git grep "PDF feito à mão" -- apps e2e` para achar testes e specs E2E com o texto antigo; atualizar todos no mesmo PR (AGENTS, Definição de pronto).
- [ ] Teste vermelho de `decisionBanner`: `replace-generated` → "O que você está enviando vai substituir o gerado."; `blocked` → "Essa música já tem um arranjo enviado à mão em {blockedKey}. Para trocar, peça a um admin para apagar o tom antes."; `add-key` → texto atual; `new-song` → `null`.
- [ ] Implementar; `UploadPage` usa `decisionBanner(...)`. Verde.

### Grupo F2 (`frontend-dev`, paralelo ao F1; sem arquivo em comum)

#### B3. Visualizador: arranjo de texto em HTML e PDF sob demanda (D11)
Arquivos: `apps/web/src/viewer/textCifra.ts` (novo), `apps/web/src/viewer/textCifra.test.ts` (novo), `apps/web/src/viewer/textPdf.ts` (novo), `apps/web/src/viewer/textPdf.test.ts` (novo), `apps/web/src/viewer/TextArrangementView.tsx` (novo), `apps/web/src/viewer/TextArrangementView.test.tsx` (novo), `apps/web/src/viewer/loadFonts.ts`, `apps/web/src/viewer/loadFonts.test.ts`, `apps/web/src/viewer/ViewerPage.tsx`, `apps/web/src/viewer/ViewerPage.text.test.tsx` (novo).

- [ ] Teste vermelho de `parseStoredText`: `Tom: Bb (com forma de G)\nCapotraste: 3ª casa\n\n[Intro] G  C9` → `tone`, `capo`, `lines` com `kind` (`section`, `chords`); texto sem cabeçalho → `tone: null`, `capo: null`.
- [ ] Teste vermelho de `storedTextToCifra`: título e linhas no formato de `TextCifra`.
- [ ] Teste vermelho de `exportTextPdf`: com `createTextWriter` mockado (`vi.mock('@cifras/overlay', ...)`), devolve `pdf` e `warnings`; chamado só sob demanda (não no render).
- [ ] Teste vermelho de `loadSymbolFontBytes`: usa o mesmo cache e retry de `loadFontBytes` (mesmo padrão de `loadFonts.test.ts`).
- [ ] Teste vermelho de `TextArrangementView`: `<pre>` com o texto exato, `aria-label`, sem quebra de linha (classe com `white-space: pre`).
- [ ] Teste vermelho de `ViewerPage` (novo arquivo `ViewerPage.text.test.tsx`): tom de texto selecionado renderiza `TextArrangementView` e **não** pede PDF; o tom de texto aparece na lista de tons; tom só de texto não oferece transposição (D11); botão de PDF chama `exportTextPdf` e nada é gravado (`api` sem chamada de escrita).
- [ ] Implementar. `ViewerPage.tsx`: `arrangements` continua PDF-only (`:177`); exibição de tons usa `allArrangements` (`:553`, `:605`); seleção de texto → `TextArrangementView`; import de `@cifras/overlay` **só** dinâmico (dentro de `exportTextPdf`).
- [ ] Verde: `npm test -w apps/web` (inclui `lazyOverlay.test.ts`); `npm run typecheck`.

### Grupo B (`frontend-dev`), depois de A1 e F1

#### B5. Aba "Buscar no Cifra Club" (D1, D4, D5, D6, D7, D12, D13, D14)
Arquivos (novos, todos em `apps/web/src/upload/cifraclub/`): `flow.ts` e `flow.test.ts`, `useCifraClubLookup.ts` e teste, `CifraClubResults.tsx` e teste, `CifraClubForm.tsx` e teste, `CifraEditorDialog.tsx` e teste, `CifraClubTab.tsx` e teste.

- [ ] Teste vermelho de `flow.ts` (puro): `canSearch(q)` (2 a 100 caracteres após trim); `isPartial(warnings)` (qualquer warning ≠ `missing-body`); `extractionError(err)` (`CifraClubError` → mensagem específica; `no-chords` e `missing-body` → "Não há cifra com acordes nessa página").
- [ ] Teste vermelho de `useCifraClubLookup` (mesmo fluxo de `UploadPage.tsx:83-108`, sem debounce na primeira leitura): `decideUpload` com `findSong`/`getArrangement` falsos.
- [ ] Teste vermelho de `CifraClubTab` (testes de componente com `deps` falsos): máquina de estados da §4 (busca `idle` → `loading` → `ready`/`empty`/`error`; "Tentar de novo" repete a última busca; clique em candidato → `extracting` → `ready` ou `error`; "Voltar à lista" mantém a busca); parcial mostra banner e segue; `canSearch` false desabilita o botão.
- [ ] Teste vermelho de `CifraClubForm`: badge "· lido do Cifra Club"; toggle com `role="group"` e `aria-pressed`; "Remover" desabilitado com `capoRemovable: false`; suposição `shapeAssumed` aparece como texto; prévia de 3 linhas; tom muda ao trocar o toggle (D5).
- [ ] Teste vermelho de `CifraEditorDialog`: `role="dialog"`, `aria-modal`, textarea com `white-space: pre`, `aria-describedby`; "Usar este texto" devolve o texto; fechar preserva o texto anterior; texto explicativo dinâmico (§4).
- [ ] Implementar. Salvar: `prepareTextArrangement` → `decideUpload` → `createSongWithTextArrangement` (com `newSongId()`), `addTextArrangement`, `replaceTextArrangement`. `blocked` não grava. Erros e banners conforme §4.
- [ ] Verde: `npm test -w apps/web`; `npm run typecheck`.

#### B6. Página "Nova cifra" com as duas abas e ligação da rota (D8)
Arquivos: `apps/web/src/upload/NovaCifraPage.tsx` (novo), `apps/web/src/upload/NovaCifraPage.test.tsx` (novo), `apps/web/src/upload/UploadRoute.tsx`.

- [ ] Teste vermelho: `nav.tabs` com "Enviar PDF" e "Buscar no Cifra Club" (o segundo só com `canSearch`); trocar de aba não desmonta a outra (estado preservado: digitar na busca, ir para PDF e voltar mantém o texto); `?origem=cifraclub` sem `canSearch` cai na aba PDF.
- [ ] Implementar. `UploadRoute.tsx`: lê `useAuth()`, monta as deps reais (`fetch` do navegador) e passa `canSearch = canSearchCifraClub(auth)`.
- [ ] Verde: `npm test -w apps/web`; `npm run build`.

### Grupo C (fechamento; sequencial; depois de A1–A3, F1, F2, B5 e B6)

#### C1. Verificação completa e revisão
- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:harness`, `npm run format:check` (CI roda o `prettier --check` primeiro; rodar local antes de empurrar), `npm run test:rules` verdes. E2E do CI verde no head.
- [ ] `git diff --stat origin/develop...HEAD`: só entram arquivos de §6 e este plano. Nenhum arquivo de `docs/sistema.md`, spec, `firestore.rules`, `.claude/`, `.github/`, `firebase.json`, `cors.json`, `AGENTS.md` ou `CLAUDE.md`.
- [ ] Revisão pelo `code-reviewer` (conferência por tarefa e revisão final), sem pendência crítica nem importante aberta.
- [ ] QA (`qa`): E2E com Playwright e **rede interceptada** (fixtures de `apps/web/src/cifraclub/__fixtures__`, nunca o Jina real, que é instável). Cobre: busca vazia, busca com erro, lista, extração com parcial, capotraste manter e remover, tela cheia, salvar novo, salvar com tom bloqueado, exportar PDF de texto, visualizador de texto; e que usuário sem ministério não vê a aba.
- [ ] `designer` compara 390 px no escuro e no claro (prints) com a especificação, já que o Paper está pendente.

---

## 7. Verificação e PR

- **Commits:** um por tarefa (A1..B6), feitos pelo orquestrador depois da conferência. Mensagens em inglês, Conventional Commits (ex.: `feat(chords): compose import text with capo choice`, `feat(functions): replace generated key with text`, `feat(upload): add Cifra Club search tab`). Cada commit termina com `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- **PR:** `gh pr create --base develop --draft --title "<título>" --body-file <arquivo>`, com o template de `.github/pull_request_template.md`: `Parte de #205` e `Resolve #215`; em pt-BR. O corpo traz: o que muda para a pessoa; o que conferir na produção (tela "Nova cifra" com a aba de busca; visualizador de texto; exportação de PDF); risco (dependência de Jina e de proxies públicos, R8); rollback (reverter o squash; arranjos de texto gravados continuam no banco e o visualizador antigo os ignora); a correção de §0; a decisão conhecida de D17 (spec e `sistema.md` sem atualização, por decisão da #213); "Paper pendente: telas 22f–22l e 26/26b"; o passo da pessoa antes do release (G3, D16); a leitura de P-Q1 (D2); e a espera de `teste-celular-ok`. O corpo termina com `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- **Ordem do PR:** atualizar com `origin/develop` (`git fetch origin` e `git merge origin/develop`, sem rebase e sem force push); CI verde no head (`gh pr checks <n> --watch`); `revisado` e `qa-ok` (só o orquestrador põe, conforme o relatório final); `gh pr ready <n>`; depois `teste-celular-ok` só com o "ok" explícito da pessoa, registrado na Análise com data.
- **Merge:** `gh pr merge <n> --squash --delete-branch` na `develop`, com as travas. Release `develop → main` separado, feito pelo orquestrador com `--merge` (AGENTS, PR de release), fora da janela do culto (quinta e domingo, 16h30 a 23h59, America/Sao_Paulo).

---

## 8. Teste no celular

- **Por que espera:** o PR toca `apps/web/src/viewer/` (AGENTS, Teste no celular). O hook exige `teste-celular-ok`.
- **Site de teste:** `https://louvor-hajaluz-teste.web.app`, com os dados de produção. Publicar a cada push que muda `apps/web/` ou `packages/` (fila pela etiqueta `no-site-teste`; roteiro, § Site de teste a cada mudança). Dispara-se sempre a partir da `main`: `gh workflow run site-teste.yml --ref main -f branch=feat/215-importacao-cifraclub -f issue=215`.
- **Roteiro que a pessoa recebe** (começa com a frase fixa do roteiro: "O site de teste usa os dados de produção: não crie, altere nem apague dados reais além do que o roteiro pede."):
  1. Em "Nova cifra", abrir "Buscar no Cifra Club", buscar uma música (ex.: "Sublime FHOP") e confirmar que aparece a lista. Escolher uma e ver a extração e o formulário com o badge "· lido do Cifra Club".
  2. Se houver capotraste, trocar "Manter" / "Remover" e conferir o campo Tom. Abrir "Editar texto completo", ver que a linha não quebra, rolar na horizontal, e clicar em "Usar este texto". **Não salvar** se for só para teste; cancelar.
  3. Abrir uma música que tenha arranjo de texto e confirmar que a cifra aparece em texto; tocar no botão de PDF e ver o download (sem gravar nada). Abrir uma música com PDF e confirmar que continua igual.

  Ponto de teste extra: o que só funciona no aparelho é o compartilhamento do PDF (`sharePdf`); se não houver compartilhamento no aparelho, o download basta.

---

## 9. Pendências e riscos (fora desta entrega)

**Pendências da Análise da #205 — situação:**

| # | Situação |
| --- | --- |
| 2 (A, B, A, B) | **Não estendida** (D3). Nova pendência **P-215-2**: colapso de blocos de N estrofes. Entrega própria, se a pessoa quiser. |
| 3 (tom das formas) | **Decidida** (D4, D5). Leitura e risco na tabela de decisões. A pessoa confere no texto completo. |
| 4 (G3, termos, `robots.txt`) | **Passo da pessoa antes do release.** Nenhuma tarefa de código depende. |
| 5 (P-Q1) | **Implementada** (D2), só tela. Leitura literal registrada. |
| 6 (spec e `sistema.md`) | **Não atualizado** (D17). Decisão conhecida, não pendência. |
| 8 (setlist) | **Resolvida** (D9), com limite: música antiga sem o campo segue com o comportamento atual até a próxima escrita de arranjo. Backfill não é feito (seria passo manual). |

**Pendências que não são desta entrega:**
- **P-215-1 (letra real em fixture de `cifraclubLines.test.ts`):** pendência da #209, decidida pela pessoa para depois (Análise da #205, item 1).
- **P-215-2 (colapso de blocos `A, B, A, B`):** ver D3.
- **P-215-3 (`♭`/`♯` em `CHORD_PATTERN`, `packages/chords/src/chord.ts`):** pendência 7 da Análise da #205 (achada na #213, confirmada na #214/D21). Linha com `F♯m` vira letra na importação. Entrega própria (D15). O orquestrador pode levar à pessoa se ela quiser antes.
- **Backfill de `handmadePdfKeys`:** fora (D9). Pode virar tarefa manual depois.
- **Transposição de texto:** fora (D11).
- **Botão "ver original" do colapso:** fora (D13).
- **Duplicação da lógica de lookup** entre `UploadPage.tsx` e `useCifraClubLookup.ts`: aceita para não mexer mais em `UploadPage.tsx` do que os banners; refatorar depois.

**Riscos:**
- **Jina e proxies públicos** (R8, #212): instabilidade, latência e mudança de formato. A UI mostra erro e "Tentar de novo"; a busca não é automática.
- **Suposição de tom das formas** (D4): se errada, "remover" desloca os acordes. Mitigação: suposição visível e conferência no texto.
- **Restrição de busca só de tela** (D2): quem chama as funções ou o Jina diretamente não passa pela checagem. Aceito pela pessoa (P-Q1, 30/12).
- **Letra de terceiros** (G3, termos do Cifra Club): passo da pessoa antes do release (D16).
- **Rules e dados:** nenhuma mudança de Rules; `replaceArrangementText` passa pela mesma guarda de `replaceArrangement`. O `handmadePdfKeys` é derivado e recalculado pelo trigger.
- **Bundle:** `@cifras/overlay` só dinâmico (`lazyOverlay.test.ts`); fontes `CifrasSymbols` só no clique de exportar.

---

## 10. Definição de pronto

- [ ] Testes novos escritos antes do código e passando; testes atuais continuam verdes.
- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:harness`, `npm run format:check` e `npm run test:rules` verdes.
- [ ] A aba "Buscar no Cifra Club" aparece só com `canSearchCifraClub`; o admin da app sem vínculo não a vê (teste de permissão e E2E).
- [ ] Busca, extração e formulário seguem os estados da §4; parcial segue sem travar; erro tem "Tentar de novo" e preserva a busca.
- [ ] Capotraste: "manter" usa o tom das formas; "remover" usa o tom soante e atualiza o campo Tom; sem tom das formas ou com capotraste não reconhecido, "remover" fica desabilitado (teste de `composeCifraText`).
- [ ] Texto gravado segue o formato de D6; `chordCount` e letra vêm de `prepareTextArrangement`.
- [ ] Tom gerado trocado por texto passa pela callable `replaceArrangementText`; PDF inalterado (`replaceArrangement` sem mudança).
- [ ] Setlist prefere tom PDF quando o campo existe (teste de `defaultKeyFor`).
- [ ] Visualizador mostra arranjo de texto em HTML; PDF gerado só na exportação, sem persistir; `lazyOverlay.test.ts` verde.
- [ ] Banners de troca de tom neutros para PDF e texto; textos antigos atualizados nos testes e E2E (`git grep "PDF feito à mão" -- apps e2e` vazio).
- [ ] Acessibilidade: `label` + `aria-describedby` no textarea; toggle com `role="group"` e `aria-pressed`; alvos de 44 px; foco visível sem auto-grow.
- [ ] `code-reviewer` sem pendência crítica nem importante; `revisado` e `qa-ok` no PR; `teste-celular-ok` só com o "ok" da pessoa, registrado na Análise com data.
- [ ] PR rascunho para `develop` com `Parte de #205` e `Resolve #215`, corpo em pt-BR, com a decisão D17 e o "Paper pendente" escritos.
- [ ] `docs/sistema.md`, o spec e `firestore.rules` **sem alteração** no diff.
