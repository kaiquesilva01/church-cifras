# Formulário de importação do Cifra Club, UI completa (#215): plano de implementação

> **Revisão 2 (01/01/2027):** correções do pré-voo de `frontend-dev` e `backend-dev` aplicadas (lista em §11). Pré-voo já feito; não repetir.
>
> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos (§6). Cada tarefa começa pelo teste (TDD), com o teste vermelho antes do código. Passos com checkbox (`- [ ]`) para acompanhamento. **Nenhum passo deste plano faz deploy, push, merge nem mexe em `docs/sistema.md` ou no spec.** Agentes não commitam: o orquestrador commita por tarefa, depois da conferência.

**Goal:** a tela "Nova cifra" ganha o segmento "Enviar PDF" / "Buscar no Cifra Club". No modo novo: busca por nome (#212), lista de candidatos, extração da página escolhida, formulário com capotraste (toggle manter/remover, #211), edição do texto em tela cheia própria (limitada a esta importação), gravação como arranjo de texto (#214) e exportação de PDF sob demanda no visualizador (#213).

**Architecture:** a busca e a extração rodam **no navegador** (`fetch` direto contra o Jina Reader e, se falhar, proxies CORS públicos; ver §0). A transformação do texto (cabeçalho, capotraste, colapso) é função pura em `packages/chords`, testada sem UI. Gravação usa os métodos de `CatalogApi` que a #214 já entregou, mais **uma** callable nova para trocar um tom gerado por texto. O visualizador ganha um caminho de renderização em HTML para arranjo de texto; o PDF é gerado no cliente só na exportação, sem persistir, pelo mesmo botão de compartilhar que já existe.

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

Decisões numeradas. Quando uma decisão fecha uma pendência da Análise da #205, a pendência é citada. D20 a D28 são as decisões tomadas na revisão 2 (pré-voo).

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | Busca e extração no navegador, sem Function (ver §0). Botão "Buscar" explícito, sem debounce. Mínimo 2 e máximo 100 caracteres: validação pela própria `normalizeQuery` (`packages/chords/src/cifraclubSearch.ts:20-26`, exportada), sem régua nova; botão desabilitado quando ela lança. Máximo de 10 candidatos (`MAX_CANDIDATES`). | O designer pediu ação explícita. A razão mudou para latência e instabilidade de proxy público. Reusar `normalizeQuery` evita duplicar a régua (pré-voo, item 14). |
| D2 | **Pendência 5 (P-Q1):** `canSearchCifraClub(s) = s.access === 'granted' && s.ministry !== null` em `apps/web/src/auth/permissions.ts`, mesmo critério de `canListSetlists` (linha 4). A aba "Buscar no Cifra Club" só aparece com esse predicado. Checagem **só de tela**, sem servidor. | A pessoa decidiu "só quem tem ministério" (30/12) e o servidor não checa mais a busca. Interpretação literal: na prática, combinada com `canUpload` (rota), só vê a aba o **admin de ministério**; o admin da app sem vínculo não vê. Registrar na Análise que é essa a leitura. O parâmetro `?origem=cifraclub` foi removido (D28). |
| D3 | **Pendência 2 (A, B, A, B):** **não** estender `collapseRepeats` (`packages/chords/src/cifraclubCollapse.ts`). Usa-se o colapso atual (período 1, estrofe igual seguida). Vira **nova pendência P-215-2**. | Estender pede definir fronteira de bloco de estrofes (seção, linha em branco, `(2x)` de bloco) e colapsar sem trocar letra; é algoritmo novo com risco de apagar verso real. Fora do que a #215 precisa para fechar. Se a pessoa quiser, é entrega própria. |
| D4 | **Pendência 3 (tom das formas sem `(com forma de X)`):** função `resolveShapeKey(tone, headerKey)` em `cifraclubCapo.ts`. Com a expressão: tom das formas = X (`shapeKeyFromTone`, linha 23). Sem ela: tom das formas = **tom do cabeçalho**, marcado como `assumed: true`. A tela mostra a suposição ("o tom das formas veio do cabeçalho: X"). Se `removeCapo` não reconhecer o capotraste (`null`, linha 99), o toggle "remover" fica desabilitado. | Convenção do Cifra Club: `Tom: X` sem a expressão é o tom escrito nas formas (o exemplo do designer, "acordes como no Cifra Club (forma G); remover reescreve para o tom real (A)", e o teste de #211 `cifraclubCapo.test.ts:116`, usam essa leitura). **Risco aceito:** se a leitura estiver errada, "remover" desloca os acordes pelo número de casas. Mitigação: a suposição aparece na tela e a pessoa confere no texto completo antes de salvar. |
| D5 | **Tom do formulário** (campo `key`): "manter" → tom das formas (`shapeKey`, o que está escrito nos acordes); "remover" → tom soante (`removeCapo(...).key`); sem capotraste → tom do cabeçalho (D23). | Cumpre "campo Tom coerente com a decisão do toggle" (issue #215). Ao remover, o tom que o músico toca sem capotraste é o que o arranjo representa. |
| D6 | **Texto gravado** = cabeçalho + corpo no formato do exemplo da #205 (`Tom:`, `Capotraste:`, linha em branco, corpo), montado como `formatCifraClub` (`cifraclub.ts:57-60`): `[cabeçalho, corpo].filter((p) => p !== '').join('\n\n')`, sem linha em branco no fim quando o corpo está vazio. "Manter": cabeçalho inalterado. "Remover": cabeçalho vira `Tom: <tom soante>` (sem a expressão) e **some** a linha `Capotraste:`. **Pendência 9 (capo de texto fora do schema): resolvida sem campo novo**: o capotraste mora no próprio texto, como na #205 (Rules e schema inalterados). | Sem campo novo não há Rules nova, nem `test:rules` para ela. O texto já carrega a informação do capo para quem lê. |
| D7 | **Tela cheia (`26 Editar texto da cifra`)** é uma camada `role="dialog" aria-modal` dentro da página "Nova cifra", **não** uma rota. Estado (busca, candidato, texto, formulário) fica no componente pai. Usa o `Dialog` existente (D25). | Não perde o texto ao sair e não exige nova rota no roteador nem passar estado por URL. |
| D8 | **Abas "Enviar PDF" / "Buscar no Cifra Club"**: as duas páginas ficam **montadas**; a inativa recebe `hidden`. Estado preservado ao trocar (exigência do designer). São `<button>` com `aria-pressed` (D22), com a classe visual `.tab` do padrão `.tabs` de `apps/web/src/search/HomePage.tsx:155`. | Desmontar perderia busca, candidato e texto. Não são rotas, então não usam `aria-current` nem `<Link>` (D22). |
| D9 | **Pendência 8 (setlist escolhe tom de texto):** o trigger `summarizeArrangements` (`apps/functions/src/songs/keys.ts`) passa a gravar `handmadePdfKeys` na música: os tons `handmade` que **não** são `writer: 'text'`. O cliente (`defaultKeyFor`, `apps/web/src/setlists/items.ts:13-15`) usa `handmadePdfKeys[0] ?? handmadeKeys[0] ?? keys[0]`. Campo **opcional** no `SongSummary` (não quebra fixtures). Música antiga sem o campo segue com o comportamento de hoje até a próxima escrita de arranjo (sem backfill). **Rules não mudam:** o cliente nunca grava esse campo (o trigger grava com Admin SDK, que passa por cima das Rules). | O `SongSummary` não diz qual tom é PDF. Sem campo derivado, não há como preferir PDF. O campo é derivado e reversível; backfill seria passo manual (gatilho 4) e não é necessário. |
| D10 | **Trocar tom gerado por texto** (`replace-generated` com texto): callable **nova** `replaceArrangementText`, ao lado de `replaceArrangement` (PDF, intacta). Usa o mesmo `replaceIfGenerated` transacional (só troca se o tom existe e é gerado; `handmade` → `failed-precondition`). Arranjo de texto **não grava letra** nesse caminho (`songLyrics` é create-only e a música já existe). | As Rules negam `update` em arranjo (`firestore.rules:314`), então `addTextArrangement` (create) não substitui um gerado. A callable nova não mexe no caminho de PDF que está em produção. |
| D11 | **Visualizador com arranjo de texto:** `TextArrangementView` renderiza o texto em HTML (`<pre>`, `white-space: pre`, rolagem horizontal). A exportação gera PDF com `createTextWriter` de `@cifras/overlay`, **importado dinamicamente** (o teste `apps/web/src/viewer/lazyOverlay.test.ts` proíbe import estático do pacote completo), e é compartilhada sem persistir (D21). **Transposição de texto fica fora:** o transpose atual (`pickTransposeSource`, `apps/web/src/viewer/transposeSource.ts`) só usa PDF; um tom de texto é mostrado no tom salvo, sem botão "Mudar tom" (D20). Tom só de texto **não** vira fonte de transposição. | O issue pede exibir texto em HTML e exportar PDF sob demanda. Transpor texto é outro escopo, sem pedido. |
| D12 | **Estado "parcial":** `warnings` de `formatCifraClub` (`packages/chords/src/cifraclub.ts:14`) com algum item **diferente de `missing-body`** (`missing-tone`, `unknown-key`, `ambiguous-line`). Banner de aviso, segue com texto disponível. `missing-body` ou `chordCount < 1` (`prepareTextArrangement`, `apps/web/src/catalog/textArrangement.ts:19`) → erro "Não há cifra com acordes nessa página". | O designer pediu "segue com texto bruto, sem travar"; sem corpo não há o que seguir. |
| D13 | **Repetição de estrofe** (#210): aplicada por padrão na importação (`collapseRepeats`, `cifraclubCollapse.ts:61`), sem toggle novo. O texto completo é editável, então a pessoa desfaz um colapso à mão. Sem botão "ver original" (não está no designer). | A issue pede o texto "sem as repetições de estrofes duplicadas seguidas (caso ocorra, adicionar o x2 ou x3)". Botão novo seria UI não especificada. |
| D14 | **Banners de troca de tom** (`replace-generated` e `blocked`) em `apps/web/src/upload/UploadPage.tsx:437-448` migram para `decisionCopy.ts` (novo), usados pelas duas abas. Textos: `replace-generated` → "Essa música já existe. O tom {keyLabel} foi gerado pelo sistema. O que você está enviando vai substituir o gerado."; `blocked` → "Essa música já tem um arranjo enviado à mão em {blockedKey}. Para trocar, peça a um admin para apagar o tom antes."; `add-key` → texto atual, sem mudança. | Designer pediu versão válida para PDF e texto. O texto de `replace-generated` preserva a informação de que o tom já existia e era gerado (revisão 2, item 13). |
| D15 | **Pendência 7 (`♭`/`♯` não reconhecidos em `CHORD_PATTERN`, `packages/chords/src/chord.ts`):** **fora desta entrega**, registrada em §9. Linha `F♯m` vira letra na importação; a pessoa corrige no texto completo. | É mudança na gramática de acordes de `packages/chords` que afeta toda a leitura, não só a importação. Precisa de entrega própria (o plano da #214, D21, já dizia isso). |
| D16 | **Pendência 4 (G3, termos, `robots.txt`):** passo da pessoa **antes do release**, marcado como tal. Nenhuma tarefa de código depende. | Pedido explícito da Análise da #205. |
| D17 | **`docs/sistema.md` e o spec não são atualizados nesta entrega** (decisão D18 da #213/#214, pendência 6). O PR diz isso no corpo. O `code-reviewer` não deve cobrar por isso. | Decisão já registrada, aguardando validação no site de teste. |
| D18 | **Paper:** telas 22f–22l e 26/26b **pendentes** (MCP indisponível na sessão). O PR escreve "Paper pendente: telas 22f–22l (busca, lista, extração) e 26/26b (edição em tela cheia, toggle de capotraste)". | `AGENTS.md` (Design e Paper). A especificação textual do designer é a base. |
| D19 | **Fluxo Git padrão:** worktree a partir de `origin/develop` (feito), PR rascunho com `--base develop`, squash na `develop`, release `develop → main` feito pelo orquestrador. | Pedido da pessoa para esta entrega (Análise da #205, decisão de 01/01). |
| D20 | **Seleção do tom no visualizador** (`ViewerPage.tsx:180-188`): `selected` é calculado sobre `allArrangements` (PDF **e** texto), não sobre `arrangements` (só PDF). Ordem: (1) tom da URL; (2) PDF feito à mão; (3) texto feito à mão; (4) primeiro da lista. `arrangements` (só PDF) continua sendo a fonte de `pickTransposeSource`, do pipeline de PDF e de `readLines`. Com `selected` de texto: sem transposição (`source` = `null`, sem botão "Mudar tom"), pipeline de PDF ocioso (`path` = `null`) e `usePadViewerSync` com `ready: false` (D24). `arrangementKeys` (`:196`) e `KeyChips` (~`:601-608`) usam `allArrangements`. | Achado bloqueante do pré-voo: com `selected` só sobre PDF, um tom de texto nunca é selecionado e `TextArrangementView` fica inalcançável; e `arrangementKeys` faria a setlist (`useViewerSetlist.ts:67`) tratar o tom de texto como inexistente. **Consequência escolhida:** uma música com texto feito à mão e PDF gerado passa a abrir no texto (ordem 3 antes de 4), porque "feito à mão" já é a prioridade do PDF. Se a pessoa preferir o PDF gerado, é trocar a ordem (3) e (4); não muda mais nada. |
| D21 | **Exportar PDF sob demanda sem botão novo:** o pill de compartilhar que já existe (`ViewerPage.tsx:665-674`, `WhatsAppIcon`, `canSharePdf`/`pdfFile`/`sharePdf` de `sharePdf.ts`) passa a servir também ao tom de texto. No clique, o handler `share()` (`:431-443`) gera os bytes com `exportTextPdf(storedTextToCifra(title, text), loadFontBytes)` e depois chama `pdfFile`/`sharePdf` como já faz para PDF. Nada é persistido. O pill segue escondido quando `canSharePdf()` é `false` (igual a hoje para PDF): **sem** fallback de download. **Limite:** os `warnings` do writer não são mostrados nesta entrega (§9). | `docs/design-system.md:102` diz explicitamente: "Sem download (⬇) e sem ícone de nota musical". A folha de compartilhar do aparelho oferece salvar; confirmar no aparelho (§8). Sem botão, sem ícone, sem decisão nova do `designer`, sem mudar `docs/design-system.md`. |
| D22 | **Abas como `<button>` com `aria-pressed`**, não `<Link>` com `aria-current`. O estado ativo usa o mesmo visual de `.tab[aria-current='page']`, acrescentando o seletor `.tab[aria-pressed='true']` nos dois CSS que já definem o estado (`apps/web/src/ui/styles.css:341` e `apps/web/src/ui/redesign.css:151`). Sem token novo. | `aria-current="page"` é só para a página atual de verdade (`docs/design-system.md:177`, regra de acessibilidade). As duas abas não são rotas (D8). Trocar só o atributo sem o seletor deixaria a aba ativa sem destaque visual. |
| D23 | **Capotraste ausente (`capo === null`) com expressão "(com forma de X)" no tom.** Regra: o tom do campo é o **tom do cabeçalho** (raiz), o texto é gravado **como veio** (a expressão não é reescrita), `capoRemovable = false`, `shapeAssumed = false`. | Sem capotraste o tom soante e o tom das formas deveriam ser o mesmo. Com a expressão apontando outro tom, a entrada é **internamente inconsistente** e o texto não diz qual dos dois o site quis dizer. Escolhemos o cabeçalho porque é o que o site mostra como "Tom", e não inventamos uma correção: o texto gravado fica igual ao exibido. **Precisão:** para todas as entradas **consistentes** (sem expressão, ou expressão igual à raiz) `resolveShapeKey` e o cabeçalho dão o mesmo tom, então a regra não faz diferença; o caso inconsistente **faz** diferença, e é por isso que ele tem teste próprio (A1). Mitigação: a pessoa confere no texto completo (mesma de D4). Risco registrado em §9. |
| D24 | **Pad não sincroniza com tom de texto.** `usePadViewerSync` (`ViewerPage.tsx:281`) recebe `ready: readyDoc !== null`; para tom de texto `readyDoc` nunca é preenchido, então `ready` fica `false`. **Limitação aceita**, fora desta entrega (§9). | O pad depende do pipeline de PDF. Não é pendência de decisão: é consequência de não montar o pipeline de PDF para texto. Sincronizar o pad com texto é entrega própria. |
| D25 | **Tela cheia reusa o `Dialog` existente** (`apps/web/src/viewer/Dialog.tsx`): `role="dialog"`, `aria-modal`, `aria-labelledby` (via `titleId`), `useFocusTrap` (Esc, foco inicial, Tab preso, retorno ao `opener`). Variação: `align="top"`, para a janela ficar acima do teclado do celular. O botão × usa `.dialog-close` com `aria-label="Fechar"` (`docs/design-system.md:136`). `aria-describedby` vai no próprio textarea (o `Dialog` não tem essa prop, e não precisa). **Textarea:** `.input` com a pilha mono documentada para acordes (`docs/design-system.md:60`). Não existe classe mono genérica (a pilha aparece só em seletores específicos, p.ex. `.key-tile-value`, `apps/web/src/ui/redesign.css:615`), então a implementação acrescenta um **modificador** `.input--mono` com a mesma pilha, em `redesign-forms.css`. | Pré-voo, item 16: o `Dialog` serve, sem variação de casca. O modificador não é padrão novo (o documento já define mono para acordes e o textarea guarda acordes), então **não pede linha nova** na tabela do design system. Se o `designer` ou o `code-reviewer` discordar, essa é a única linha nova possível; o orquestrador decide se chama o `designer`. |
| D26 | **Erros da busca e da extração**, sem códigos mortos. Fontes reais: `fetchCifraClubFields` lança só `CifraClubError('invalid-url' \| 'unavailable')` (`fetchPage.ts:23,43`; o corpo vence sempre com conteúdo); `searchCifraClub` lança `unavailable`. **`not-a-chord-page` sai do mapeamento** (não é lançado em lugar nenhum). Mapeamento: `unavailable` → "Não foi possível buscar a cifra agora."; `invalid-url` → "Essa página não é do Cifra Club."; warning `missing-body` e `prepareTextArrangement` `no-chords` → "Não há cifra com acordes nessa página."; `empty` → "A página veio sem letra nem acordes."; `too-long` (só no **salvar**, nunca na extração) → "O texto importado passou de 20.000 caracteres; edite antes de salvar." | Pré-voo, itens 14 e 15. Verificado: `not-a-chord-page` só existe no tipo (`cifraclubErrors.ts:2`). |
| D27 | **Lookup extraído** para `apps/web/src/upload/lookupUpload.ts` (feito em B4, dentro da própria tarefa que já mexe em `UploadPage.tsx`). A parte pura: `findSong(normalizeText(title), artistIdFromName(artist))` → `getArrangement(song.id, key)` → `decideUpload`. Recebe título e artista já aparados e **lança** em erro de API; quem chama traduz em estado `error`. `UploadPage` mantém o debounce de 300 ms e o `try/catch`; `useCifraClubLookup` (B5b) usa a mesma função sem debounce. | Pré-voo, item 12: o trecho puro estava só em `UploadPage.tsx:83-108`. Extrair evita duas cópias do mesmo encadeamento de decisão. |
| D28 | **Sem `?origem=cifraclub`.** Nenhum lugar do app produz esse parâmetro (`grep` de `origem=` em `apps/web/src` vazio) e não há motivo real para prever o deep link agora. Sai de D2 e de B6. Se surgir um produtor, é tarefa nova. | Pré-voo, item 17. |
| D29 | **Diretório novo `apps/web/src/upload/cifraclub-tab/`** (não `cifraclub/`), para não confundir com o pacote existente `apps/web/src/cifraclub/` (#212). | Pré-voo, item 18. |
| D30 | **`Exportar` e `carregar fonte`.** `exportTextPdf(cifra, loadFont = loadFontBytes)` recebe o mesmo `loadFont` que `ViewerPage.tsx:152` já injeta (testável sem mock de fonte). A geração de `loadSymbolFontBytes` reusa o cache e o retry de `loadFontBytes` (`loadFonts.ts`, generalizado por chave). | Pré-voo, itens de `loadSymbolFontBytes` e `exportTextPdf`. |

---

## 3. Contexto verificado (lido no código)

Lido nesta sessão; conferir de novo antes de cada tarefa (pré-voo).

**`packages/chords`**
- `cifraclub.ts:48-65` — `formatCifraClub({tone, capo, body})` → `CifraClubText` com `text` (cabeçalho `Tom:`/`Capotraste:` + corpo), `tone`, `key` (raiz do tom, `parseHeader`), `capo`, `lines: ClassifiedLine[]`, `warnings`. Montagem do cabeçalho e do texto em `cifraclub.ts:57-60`: `head.join('\n')` e `[head, bodyText].filter((p) => p !== '').join('\n\n')`. `body` é **HTML**.
- `cifraclubHeader.ts:29-36` — `parseHeader`: `key` é a raiz de `tone` (`Bb (com forma de G)` → `Bb`); `warnings`: `missing-tone`, `unknown-key`.
- `cifraclubCapo.ts:14-20` — `capoSemitones(capo)`: `null` → 0; `"Nª casa"` → N (máx. 12); outro texto → `null`.
- `cifraclubCapo.ts:23-26` — `shapeKeyFromTone(tone)`: só lê `(com forma de X)`; sem ela → `null`.
- `cifraclubCapo.ts:42` — `transposeChordText(text, semitones, target)`; **não exportado** em `index.ts`.
- `cifraclubCapo.ts:99-108` — `removeCapo({capo, shapeKey, lines}) → {key, semitones, lines, text} | null`. Corpo sem cabeçalho.
- `cifraclubCollapse.ts:61-104` — `collapseRepeats(lines) → {lines, text, original, originalText, collapses}`; só período 1 (`nextRepeat`, linha 53).
- `cifraclubLines.ts:22` — `stripBrackets`; `:56` — `classifyBody(rawLines)` resolve `A`/`E` sozinho pela linha de baixo.
- `cifraText.ts:12` — `cifraTextStats(text) → {chordCount, lyrics}`.
- `cifraclubSearch.ts:11,20-26` — `MAX_QUERY_LENGTH = 100` (exportado); `MIN_QUERY_LENGTH = 2` **não** é exportado; `normalizeQuery(raw)` (exportado) aplica trim, colapsa espaços e lança `CifraClubError('invalid-query')` fora de 2–100.
- `cifraclubErrors.ts:2` — `CifraClubErrorCode = 'invalid-url' | 'invalid-query' | 'blocked' | 'not-found' | 'unavailable' | 'not-a-chord-page'`. Só `invalid-url`, `unavailable` e `invalid-query` são lançados no caminho de busca e extração (ver D26).
- `index.ts:25-56` — exports atuais. Hoje exportam `formatCifraClub`, `CifraClubInput`/`CifraClubText`/`CifraClubWarning`, `capoSemitones`, `removeCapo`, `shapeKeyFromTone` (e seus tipos), `CifraClubError`, `normalizeQuery`, `MAX_QUERY_LENGTH`, `MAX_CANDIDATES`, `CifraClubCandidate`. `transposeChordText` **não** está exportado (não é necessário nesta entrega).
- `__tests__/cifraclubFixtures.ts` — fixture certa para esta entrega: `TONE = 'Bb (com forma de G)'`, `CAPO = '3ª casa'`, `BODY_HTML`, `BODY_LINES`. (`cifraclubCapoFixtures.ts` tem outros valores, `E (com forma de D)` e `2ª casa`; não usar para estes casos.)
- `keys.ts:5` — `Key {tonicPc, minor, name}`; `KeyName = string`.

**`apps/functions`**
- `songs/keys.ts:5-22` — `summarizeArrangements(docs: {key, source}[]) → {keys, handmadeKeys}`; `:24-40` — `onArrangementWritten` (trigger em `songs/{songId}/arrangements/{slug}`, região `southamerica-east1`) mapeia só `key` e `source` (`:31-34`) e faz `tx.update` no song.
- `songs/keys.test.ts:13` e `:24` — expectativas `toEqual({keys, handmadeKeys})` que precisam ganhar `handmadePdfKeys` (A2).
- `songs/replaceArrangement.ts:4-16` — `ReplaceResult`, e `ReplaceDeps` (`replaceIfGenerated`, `deleteFile`, `fileExists`, `getFileOwner`, `now`). `:28-90` — callable de PDF (`storagePath`), valida, chama `deps.replaceIfGenerated(songId, slug, data)` e depois `deps.deleteFile(previousPath)`. `index.ts:128-139` — wrapper `onCall` com `requireUploader(guardDeps, uid)`.
- `index.ts:104-115` — `replaceDeps.replaceIfGenerated` (**inline**, sem teste próprio). Transação: `missing` → `'missing'`; `source === 'handmade'` → `'handmade'`; `current.storagePath === data.storagePath` → `'same-file'`; senão `tx.set(ref, data)` e `{previousPath: String(current.storagePath)}`. Para texto, `data.storagePath` é `undefined` e `current` é o tom gerado, que sempre tem `storagePath` (Rules de overlay); por isso o caminho de texto nunca cai em `'same-file'`. Pré-voo do `backend-dev` confirmou; ver §9 (lacuna de cobertura).
- `auth/guards.ts:48` — `requireCatalogContributor`; `index.ts:156` usa para `discardUpload`.

**`firestore.rules`** (não muda nesta entrega)
- `:134-143` — `validSong` com `hasOnly`/`hasAll` de 9 campos em `songs` (create do cliente).
- `:303-306` — `songs`: create com `canUploadSong()`, update/delete fechados.
- `:308-315` — `arrangements`: create com `canUploadSong()` (handmade) ou `canContributeCatalog()` (generated); **`update, delete: if false`**. Arranjo `writer: 'overlay'` exige `storagePath` string.

**`apps/web/src/catalog`**
- `types.ts:3-13` — `SongSummary {id, title, titleNormalized, artistId, artistName, keys, handmadeKeys, bpm?}`. `:15-33` — `ArrangementBase`, `PdfArrangementSummary`, `TextArrangementSummary {writer:'text', text}`; `:35` união; `:38-42` `isPdfArrangement`; `:78-84` `NewTextArrangementInput {key, text, chordCount, lyrics}`; `:86-91` `NewSongWithTextInput`.
- `textArrangement.ts:4` `MAX_ARRANGEMENT_TEXT_CHARS = 20_000`; `:14-21` `prepareTextArrangement(raw) → {ok, text, chordCount, lyrics} | {ok:false, reason: 'empty'|'too-long'|'no-chords'}`.
- `catalogApi.ts:84-97` — `toSongSummary`; `:58-61` — `createSongWithTextArrangement`, `addTextArrangement`, `replaceArrangement`; `:164-170` — `textArrangementData`; `:286-` — `createSongWithTextArrangement`; `:315-` — `addTextArrangement`; `:342-343` — `replaceArrangement` via `call(...)`; `:407` — `api.replaceArrangement` no fluxo de PDF.
- `apps/web/src/test/fakeCatalogApi.ts` — fake de `CatalogApi`. `catalogApi.test.ts:26` — **outro** `fakeApi()` local, que também precisa do método novo. `catalogApi.test.ts:13` mocka só `firebase/firestore` hoje.

**`apps/web/src/upload`**
- `UploadPage.tsx:15` — `DEBOUNCE_MS` (300 ms). `:36-38` `Badge` ("· lido do PDF"). `:55-56` estados do lookup. `:83-108` lookup: `findSong(normalizeText(titleTrim), artistIdFromName(artistTrim))` (`:89`) → `getArrangement(song.id, key)` (`:90`) → `decideUpload` (`:93`); erro → `status: 'error'` (`:96-97`); `:304-473` formulário; `:381-430` campo Tom (`<select>` + Maior/Menor, `role="group"`); `:403-423` toggle-padrão `role="group"` com `.btn`/`aria-pressed`; `:437-448` **banners a trocar** (D14); `:449-456` erro de verificação "Tentar de novo"; `:468-472` `sticky-bar`.
- `decideUpload.ts:1-11` — `decideUpload(existing) → 'new-song' | 'add-key' | 'replace-generated' | 'blocked'`. Reutilizável para texto.
- `UploadRoute.tsx` — `<UploadPage api readPdf={readPdfSuggestion} />`. Lazy entry (pdf.js).

**`apps/web/src/cifraclub`** (#212, em produção)
- `searchCifraClub.ts:20-42` — `searchCifraClub(query, {fetch, timeoutMs?}) → CifraClubCandidate[]`; lança `CifraClubError('unavailable', status?)` (`:32`, `:34`, `:38`).
- `fetchPage.ts:22-47` — `fetchCifraClubFields(url, deps) → {tone, capo, body, source}`; lança `invalid-url` (`:23`) e `unavailable` (`:43`). `attempt` (`:49-70`) engole falhas de fonte (`http`, `no-cifra`), por isso o corpo que vence é sempre não vazio. `deps.fetch`, `deps.sources?`, `deps.timeoutMs?`.
- `importCifraClub.ts:6-13` — `importCifraClubPage(url, deps) → CifraClubText & {url, source}` (`fetchCifraClubFields` + `formatCifraClub`).
- `packages/chords/src/cifraclubSearch.ts:4-8` — `CifraClubCandidate {title, artist, url}`.

**`apps/web/src/viewer`**
- `ViewerPage.tsx` (767 linhas): `:171-177` — `allArrangements` (`useSongArrangements`) e `arrangements` (PDF-only, `isPdfArrangement`); `:180-188` — `selected` (hoje só sobre `arrangements`; D20); `:190-198` — `useViewerSetlist` com `arrangementKeys` (`:196`); `:200-203` — `source` via `pickTransposeSource` (PDF); `:206` — `displayed`; `:208` — `path`; `:261` — `readyDoc`; `:281` — `usePadViewerSync` (D24); `:334` — `canShare` (`useState(canSharePdf)`); `:341` — `chordWriter` (overlay lazy); `:431-443` — `share()` (usa `current.bytes` e `pdfFile`/`sharePdf`; guarda `current?.status !== 'ready'`; erro com `setShareError(path)`); `:601-608` — `KeyChips`; `:640` — "Esta música ainda não tem PDF."; `:665-674` — pill de compartilhar com `WhatsAppIcon` (`:673`).
- `useSongArrangements.ts:4-9` — `ArrangementView`, `PdfArrangementView`; `:21-42` — hook que lista todos os arranjos.
- `loadFonts.ts:4-36` — `FONT_URLS: Record<FontId, () => Promise<{default: string}>>` (importações `@cifras/overlay/fonts/*.ttf?url`); `cache: Map<FontId, Promise<Uint8Array>>`; `download(id)`; `loadFontBytes(id)` com retry (`:24-36`); `resetFontCache()`. **Sem** `CifrasSymbols-Regular.ttf` (o arquivo existe em `packages/overlay/fonts/`). Confirmar que o subcaminho `@cifras/overlay/fonts/CifrasSymbols-Regular.ttf` é resolvido como os demais.
- `Dialog.tsx` (`:4-43`) — casca modal: props `titleId`, `onClose`, `busy?`, `opener?`, `align?: 'center' | 'top'`; `role="dialog"`, `aria-modal`, `aria-labelledby`; `useFocusTrap` (Esc, foco, retorno). Sem botão de fechar (o × é do conteúdo).
- `lazyOverlay.test.ts` — teste de bundle: nenhum arquivo em `apps/web/src` pode importar `@cifras/overlay` estaticamente (só `import type`).
- `sharePdf.ts:1-27` — `canSharePdf`, `pdfFile(bytes, name)`, `sharePdf(file)`. Reuso para compartilhar o PDF gerado (D21).
- `packages/overlay/src/textWriter.ts:15-38` — `TextWriterLoaders {loadFont: FontBytesLoader, loadSymbolFont: () => Promise<Uint8Array>}`; `createTextWriter(loaders) → TextWriter {write(cifra: TextCifra) → {pdf, warnings}}`. `packages/overlay/src/textLayout.ts:4-12` — `TextCifra {title, tone, capo, lines: ClassifiedLine[]}`.

**Permissões (`apps/web/src/auth`)**
- `permissions.ts:4` — `canListSetlists = access === 'granted' && ministry !== null`; `:21` — `canUpload = s.canUploadSong`.
- `useAuth.ts` — `AuthState` com `access`, `ministry`, `canUploadSong`.

**Design**
- `apps/web/src/search/HomePage.tsx:155-167` — `<nav aria-label="Seções" className="tabs">` com `<Link aria-current>` e `className="tab"` (padrão visual a reusar; aqui sem `Link`, D22).
- `apps/web/src/ui/styles.css:341` e `apps/web/src/ui/redesign.css:151` — `.tab[aria-current='page']` (os dois seletores de estado ativo; D22 acrescenta `aria-pressed`).
- `docs/design-system.md:60` — pilha mono para **tons e acordes**. `:98` — segmento em pílula (`.tabs`). `:102` — barra da cifra: "Sem download (⬇) e sem ícone de nota musical". `:136` — botão × (`.dialog-close`). `:153` — folha e `role="dialog"`. `:154` — esqueleto (`.skeleton`, `aria-busy`). `:155` — estados de bloco (`.empty-card`, `.error-box`, "Tentar de novo" em `.btn-primary`). `:177` — `aria-current="page"` só para página atual.
- Classes confirmadas em `ui/`: `.error-box`, `.empty-card`, `.skeleton`/`.skeleton-line` (`redesign-ministries.css`), `.badge`, `.btn-primary`, `.input`, `.sticky-bar`, `.dialog-close` (`redesign-forms.css`, importado em `main.tsx:13`).

---

## 4. Fluxos de tela (estados)

Texto do designer é a base; estados traduzidos para componentes e testes.

**Segmento (topo de "Nova cifra"):** `nav.tabs` com dois `<button class="tab" aria-pressed>`, "Enviar PDF" e "Buscar no Cifra Club" (só se `canSearchCifraClub`). Ambas as páginas montadas; a inativa com `hidden`. A aba ativa tem `aria-pressed="true"` (D22).

**Aba Buscar:**
- `idle`: campo "Música" e botão "Buscar" (desabilitado quando `normalizeQuery` lança, isto é, com menos de 2 ou mais de 100 caracteres; D1).
- `loading`: container com `aria-busy="true"`, esqueleto de 3 linhas (`.skeleton`, `.skeleton-line`); botão "Buscando…".
- `empty`: "Nenhuma música encontrada para "{busca}"." em `.empty-card` (sem botão de repetir).
- `error`: "Não foi possível buscar agora." em `.error-box`, com "Tentar de novo" (`.btn-primary`) que repete a última busca.
- `ready`: lista de cartões clicáveis (nome + cantor), até 10. Clique → extração.

**Extração (da página escolhida):**
- `extracting`: esqueleto + "Buscando a cifra de {título}…".
- `error`: mensagem de D26 em `.error-box`, com "Tentar de novo" (tenta a mesma página) e "Voltar à lista" (preserva a busca e a lista).
- `partial` (warnings ≠ `missing-body`): banner de aviso "Algumas informações não vieram da página: confira título, cantor e tom." e **segue** para o formulário.
- `ready`: formulário (D5, D6) com selo `.badge` "· lido do Cifra Club" (igual a "· lido do PDF"), linha de capotraste + toggle "Manter" / "Remover" (grupo com `role="group"`, botões `.btn` com `aria-pressed`, como `UploadPage.tsx:403-423`) quando há capotraste, prévia de 3 linhas e "Editar texto completo".

**Formulário (aba Buscar):** título, cantor (como no PDF, `validateTitle`/`validateArtist` de `catalog/songText.ts`), tom (mesmo `<select>` + Maior/Menor de `UploadPage.tsx:381-430`), toggle de capotraste, prévia, "Editar texto completo", botão principal com o mesmo texto de UploadPage ("Salvar" / "Salvando…" / "Verificando…"). Banners de decisão (D14) via `decisionCopy.ts`. `blocked` → banner e botão desabilitado.

**Tela cheia (`26 Editar texto da cifra`, D7, D25):** `Dialog` com `align="top"`, título "Editar texto da cifra" (`titleId`), × `.dialog-close` com `aria-label="Fechar"`. Textarea `.input.input--mono` (D25), `white-space: pre`, rolagem horizontal, altura fixa com rolagem interna (sem auto-grow), `aria-describedby` apontando para o texto do capotraste. Toggle de capotraste (mesmo do formulário, sincronizado). Texto explicativo dinâmico: manter → "acordes continuam como no Cifra Club (forma {shapeKey}); remover reescreve para o tom real ({key})". Remover → "remover reescreve os acordes para o tom real ({key}); o campo Tom muda". Sticky-bar "Usar este texto" (fecha e atualiza a prévia). Fechar sem alterar mantém o texto anterior.

**Salvar (aba Buscar):** `prepareTextArrangement(text)` → `lookupUpload` → `decideUpload` → `new-song` cria; `add-key` adiciona; `replace-generated` troca por `replaceTextArrangement`; `blocked` não grava. Erros de gravação: `too-long` (D26); "Esse tom acabou de ser salvo por outra pessoa." (`ArrangementExistsError`); "Não foi possível salvar. Tente de novo."

---

## 5. Interfaces entre pacotes (explícitas)

### 5.1 `packages/chords` (dono: backend-dev)

Arquivos: `packages/chords/src/cifraclubCapo.ts` (acrescenta `resolveShapeKey`), `packages/chords/src/cifraclubImport.ts` (novo: `composeCifraText`), `packages/chords/src/index.ts` (exporta `resolveShapeKey`, `composeCifraText` **e os tipos** `ShapeKeyResult`, `ComposeInput`, `ComposeResult`; a tarefa B5b do frontend importa esses tipos).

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
  /** Texto completo a gravar (D6). */
  text: string;
  /** false: sem capotraste, capotraste não reconhecido ou sem tom das formas. O toggle fica desabilitado. */
  capoRemovable: boolean;
  /** true: o tom das formas veio do cabeçalho (resolveShapeKey.assumed). false também sem capotraste (D23). */
  shapeAssumed: boolean;
  /** Semitons aplicados (0 quando mantido ou sem capotraste). */
  semitones: number;
}

export function composeCifraText(input: ComposeInput): ComposeResult;
```

Regras de `composeCifraText` (ordem):
1. `capo === null` → `key = input.key`, `text = juntar(cabeçalho(tone, null), corpo)`, `capoRemovable = false`, `shapeAssumed = false`, `semitones = 0`. A expressão "(com forma de X)", se existir, fica no cabeçalho sem reescrita (D23).
2. `shape = resolveShapeKey(tone, key)`. `removed = shape && !keepCapo ? removeCapo({capo, shapeKey: shape.shapeKey, lines}) : null`.
3. `removed === null` (manter, ou não reconhecido, ou sem `shape`): `key = shape?.shapeKey ?? null`, `text = juntar(cabeçalho(tone, capo), corpo)`, `capoRemovable = shape !== null && removeCapo({capo, shapeKey: shape.shapeKey, lines}) !== null`, `shapeAssumed = shape?.assumed ?? false`, `semitones = 0`.
4. `removed !== null` (remover): `key = removed.key`, `text = juntar("Tom: " + removed.key.name, removed.text)`, `capoRemovable = true`, `semitones = removed.semitones`, `shapeAssumed = shape.assumed`.

Definições: `cabeçalho(tone, capo)` = linha `Tom: {tone}` (se `tone != null`) e linha `Capotraste: {capo}` (se `capo != null`), unidas por `\n`; vazio se nenhuma. `corpo` = `lines.map(l => l.text).join('\n')`. `juntar(a, b) = [a, b].filter((p) => p !== '').join('\n\n')`, igual a `cifraclub.ts:60`. Assim não sobra linha em branco no fim quando o corpo está vazio.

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
`replaceArrangement.ts` **não muda**. O teste injeta fake de `Pick<ReplaceDeps, 'replaceIfGenerated' | 'deleteFile' | 'now'>` (os outros campos de `ReplaceDeps` não são usados pelo caminho de texto; `index.ts` continua passando o `replaceDeps` completo).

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
Implementação: `await call('replaceArrangementText', { songId, key: input.key, text: input.text, chordCount: input.chordCount })`. `toSongSummary` lê `handmadePdfKeys` só quando existe (`...(data.handmadePdfKeys !== undefined ? {handmadePdfKeys: toKeys(data.handmadePdfKeys)} : {})`). Fakes que implementam `CatalogApi`: `apps/web/src/test/fakeCatalogApi.ts` e `fakeApi()` em `catalogApi.test.ts:26`.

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
export function exportTextPdf(
  cifra: TextCifra,
  loadFont: FontBytesLoader = loadFontBytes,
): Promise<{ pdf: Uint8Array; warnings: TextWarning[] }>;
// createTextWriter({ loadFont, loadSymbolFont: loadSymbolFontBytes }).write(cifra)

// TextArrangementView.tsx (novo)
export function TextArrangementView(props: { text: string; title: string }): JSX.Element;   // <pre>, white-space: pre

// loadFonts.ts (generalizado, D30)
// Um cache e um retry por chave de string: loadAsset(key, importUrl). FONT_URLS vira loadAsset(id, FONT_URLS[id]).
export function loadFontBytes(id: FontId): Promise<Uint8Array>;          // inalterada na assinatura
export function loadSymbolFontBytes(): Promise<Uint8Array>;             // chave 'symbols:CifrasSymbols-Regular', mesmo cache e retry
export function resetFontCache(): void;                                  // limpa as duas
```

`ViewerPage.tsx` (regras completas em D20 e D21): `selected` sobre `allArrangements`; `arrangements` só para transposição, PDF e `readLines`; `selected` de texto → `TextArrangementView`, sem transposição, pipeline de PDF ocioso, pad com `ready: false`; `arrangementKeys` e `KeyChips` sobre `allArrangements`; pill de compartilhar gera o PDF de texto no clique.

### 5.6 `apps/web/src/upload` (dono: frontend-dev)

```ts
// decisionCopy.ts (novo; usado por UploadPage e cifraclub-tab/CifraClubTab)
export function decisionBanner(decision: 'add-key' | 'replace-generated' | 'blocked', ctx: { keyLabel: string; blockedKey: string }): string | null;

// lookupUpload.ts (novo em B4; D27)
// Parte pura do lookup de UploadPage.tsx:83-108, sem debounce. Lança em erro de API.
export function lookupUpload(
  api: Pick<CatalogApi, 'findSong' | 'getArrangement'>,
  input: { title: string; artist: string; key: string },   // já aparados
): Promise<{ decision: ReturnType<typeof decideUpload>; songId: string | null }>;

// NovaCifraPage.tsx (novo)
export function NovaCifraPage(props: { api: CatalogApi; readPdf: ReadPdf; canSearch: boolean }): JSX.Element;
//   nav.tabs com dois <button class="tab" aria-pressed>; ambas as páginas montadas; inativa com hidden.

// cifraclub-tab/flow.ts (novo, puro; B5a)
export function canSearch(query: string): boolean;        // normalizeQuery sem lançar
export function isPartial(warnings: CifraClubWarning[]): boolean;   // algum warning ≠ 'missing-body'
export function extractionMessage(err: unknown): string;  // mapeamento de D26

// cifraclub-tab/useCifraClubSearch.ts (novo; B5a): máquina de busca e extração (§4), sem formulário.
// cifraclub-tab/CifraClubResults.tsx (novo; B5a): lista de candidatos, esqueleto, vazio, erro.

// cifraclub-tab/useCifraClubLookup.ts (novo; B5b): usa lookupUpload sem debounce.
// cifraclub-tab/CifraClubForm.tsx (novo; B5b), CifraEditorDialog.tsx (novo; B5b), CifraClubTab.tsx (novo; B5b).

export interface CifraClubDeps {
  search(query: string): Promise<CifraClubCandidate[]>;            // searchCifraClub(q, {fetch})
  importPage(url: string): Promise<CifraClubText & { url: string; source: PageSourceName }>;  // importCifraClubPage(url, {fetch})
}
export function CifraClubTab(props: { api: CatalogApi; deps: CifraClubDeps }): JSX.Element;
```
Injeção por `deps` (como `CatalogApi`), para teste com `fetch` falso. `UploadRoute.tsx` monta as deps reais (`fetch` do navegador) e `canSearch = canSearchCifraClub(auth)`.

---

## 6. Tarefas (TDD)

**Setup (A0, antes de tudo):** `npm ci` na worktree (não existe `node_modules`). Node 22 (`.nvmrc`). Baseline verde antes de qualquer mudança: `npm test`, `npm run lint`, `npm run typecheck`, `npm run test:harness`. `npm run test:rules` é o gate geral de Functions (AGENTS, Definição de pronto); roda em C1, no Windows sem Java 21 via `docker compose run --rm --no-deps emulators npm run test:rules`.

**Pré-voo:** feito na revisão 2 (frontend-dev e backend-dev, em paralelo, sem escrever código). As correções estão em §11.

**Grafo de dependências:**

```
A0 ─┬─ A1 (packages/chords) ─────────────────────────────────────────┐
    ├─ A2 (trigger: handmadePdfKeys) ── independente                  │
    └─ A3 (callable replaceArrangementText) ── independente           │
A0 ─┬─ F1: B1 → B2 → B4 (banners + lookupUpload) → B5a ─→ B5b ←──────┘ (B5b também depende de A1)
    │                                                     ↓
    │                                                    B6
    └─ F2: B3a (independente) → B3b (depois de B3a, B1, B2)
C (fechamento) depois de tudo.
```

Grupo A (`backend-dev`) e grupos F1/F2 (`frontend-dev`) rodam em paralelo. **B5a** não depende de A1. **B5b** depende de **A1** (`composeCifraText` e tipos), **B2** (`replaceTextArrangement`), **B4** (`decisionBanner`, `lookupUpload`) e **B5a** (máquina de busca). **B6** só depois de **B5b**. Nenhum arquivo aparece em dois grupos.

### Grupo A (`backend-dev`)

#### A1. `composeCifraText` e `resolveShapeKey` em `packages/chords`
Arquivos: `packages/chords/src/cifraclubCapo.ts` (acrescenta `resolveShapeKey`), `packages/chords/src/cifraclubCapo.test.ts`, `packages/chords/src/cifraclubImport.ts` (novo), `packages/chords/src/cifraclubImport.test.ts` (novo), `packages/chords/src/index.ts`.

Fixture: `packages/chords/src/__tests__/cifraclubFixtures.ts` (`TONE`, `CAPO`, `BODY_HTML`). `lines` de teste: `formatCifraClub({ tone: TONE, capo: CAPO, body: BODY_HTML }).lines` (sem colapso, que é independente da composição).

- [ ] Teste vermelho de `resolveShapeKey`: `('Bb (com forma de G)', Bb)` → `{shapeKey: G, assumed: false}`; `('G', G)` → `{shapeKey: G, assumed: true}`; `(null, null)` → `null`; `('Bb (com forma de G)', null)` → `{G, false}`.
- [ ] Teste vermelho de `composeCifraText`:
  - **remover** (`TONE`, `CAPO`, `keepCapo: false`): `key.name === 'Bb'`; `text` começa com `Tom: Bb\n\n`; sem linha `Capotraste:`; corpo igual a `removeCapo({capo: CAPO, shapeKey: G, lines}).text`; `capoRemovable: true`; `semitones: 3`.
  - **manter** (`TONE`, `CAPO`, `keepCapo: true`): `key.name === 'G'`; `text` começa com `Tom: Bb (com forma de G)\nCapotraste: 3ª casa\n\n`; corpo **igual** ao de `lines` (sem transposição); `semitones: 0`.
  - **tom `G` sem expressão + `2ª casa` + remover** (entrada literal `tone: 'G'`, `capo: '2ª casa'`): `shapeAssumed: true`; `key.name === 'A'`; `text` começa com `Tom: A\n\n`.
  - **capotraste `Capo 2`** (não reconhecido, `keepCapo: false`): `capoRemovable: false`; `key.name === 'G'` (forma); `text` com `Capotraste: Capo 2`.
  - **sem capotraste, expressão consistente** (`tone: 'G'`, `key: G`, `capo: null`): `key.name === 'G'`; `text` começa com `Tom: G\n\n`; `capoRemovable: false`; `shapeAssumed: false`.
  - **sem capotraste, expressão inconsistente (D23)** (`TONE`, `key: Bb`, `capo: null`): `key.name === 'Bb'` (cabeçalho, não a forma G); `text` começa com `Tom: Bb (com forma de G)\n\n` (expressão mantida, sem linha `Capotraste:`); `capoRemovable: false`; `shapeAssumed: false`; `semitones: 0`. Este teste fixa a escolha de D23.
  - **sem tom e sem capotraste**: `key: null`; `text` só com o corpo, sem linha em branco no início.
  - **corpo vazio** (`lines: []`, `TONE`, `CAPO`, `keepCapo: true`): `text === 'Tom: Bb (com forma de G)\nCapotraste: 3ª casa'`, sem `\n\n` no fim (prova a montagem por `juntar`, pré-voo item 4).
- [ ] Implementar `resolveShapeKey` e `composeCifraText` (regras de §5.1). Usar `removeCapo`, `capoSemitones`, `shapeKeyFromTone` já existentes.
- [ ] Exportar em `packages/chords/src/index.ts`: `resolveShapeKey`, `composeCifraText` e os tipos `ShapeKeyResult`, `ComposeInput`, `ComposeResult`.
- [ ] Verde: `npm test -w packages/chords`; `npm run typecheck`.

#### A2. Trigger grava `handmadePdfKeys` (D9)
Arquivos: `apps/functions/src/songs/keys.ts`, `apps/functions/src/songs/keys.test.ts`.

- [ ] Teste vermelho: `summarizeArrangements` com `{key:'G', source:'handmade', writer:'upload'}`, `{key:'A', source:'handmade', writer:'text'}`, `{key:'D', source:'generated', writer:'overlay'}`, `{key:'C', source:'handmade'}` (sem writer, legado) → `handmadePdfKeys: ['C','G']`, `handmadeKeys: ['A','C','G']`, `keys: ['A','C','D','G']`.
- [ ] **Atualizar as expectativas existentes** (pré-voo, item 5): `keys.test.ts:13` vira `toEqual({keys: ['C','G','F#m','Am'], handmadeKeys: ['C','Am'], handmadePdfKeys: ['C','Am']})` (documentos sem `writer` contam como PDF); `keys.test.ts:24` vira `toEqual({keys: ['C'], handmadeKeys: [], handmadePdfKeys: []})`.
- [ ] Implementar (§5.2.a); `onArrangementWritten` passa `writer` e grava `handmadePdfKeys` no `tx.update`.
- [ ] Verde: `npm test -w apps/functions`.

#### A3. Callable `replaceArrangementText` (D10)
Arquivos: `apps/functions/src/songs/replaceArrangementText.ts` (novo), `apps/functions/src/songs/replaceArrangementText.test.ts` (novo), `apps/functions/src/index.ts`.

- [ ] Teste vermelho com fake de `Pick<ReplaceDeps, 'replaceIfGenerated' | 'deleteFile' | 'now'>` (pré-voo, item 6; `index.ts` continua com o `replaceDeps` completo): sucesso grava `writer: 'text'`, `text`, `chordCount`, sem `storagePath`, e chama `deleteFile(previousPath)`; `songId` inválido, `key` não canônico, `text` vazio ou de 20.001 caracteres, `chordCount` 0 → `invalid-argument`; `'missing'` → `not-found`; `'handmade'` → `failed-precondition`; `deleteFile` que falha não derruba a resposta (log).
- [ ] Implementar `replaceArrangementText` (§5.2.b) e o `onCall` em `index.ts` com `requireUploader`.
- [ ] Verde: `npm test -w apps/functions`. Não exige `test:rules` nesta tarefa: ver C1 (o gate de Functions é de C1, e não cobre esta callable).

**Nota de cobertura (pré-voo, item 8):** `replaceIfGenerated` (`index.ts:104-115`) é inline e sem teste próprio. O teste de A3 exercita só o fake. A função já trata texto corretamente (ver §3); não é refatorada aqui. Lacuna registrada em §9.

### Grupo F1 (`frontend-dev`)

#### B1. Permissão de busca (P-Q1, D2)
Arquivos: `apps/web/src/auth/permissions.ts`, `apps/web/src/auth/permissions.test.ts` (já existe: acrescentar os casos).

- [ ] Teste vermelho: `canSearchCifraClub` é `true` só com `access === 'granted'` e `ministry !== null`; `false` para admin da app sem vínculo (`ministry: null`, `appAdmin: true`), para `blocked` e para `checking`.
- [ ] Implementar (§5.4). Verde.

#### B2. Catálogo: `handmadePdfKeys` e `replaceTextArrangement`; setlist prefere PDF (D9, D10, pendência 8)
Arquivos: `apps/web/src/catalog/types.ts`, `apps/web/src/catalog/catalogApi.ts`, `apps/web/src/catalog/catalogApi.test.ts` (já existe), `apps/web/src/test/fakeCatalogApi.ts`, `apps/web/src/setlists/items.ts`, `apps/web/src/setlists/items.test.ts` (**já existe** — pré-voo, item 11: acrescentar os casos de `defaultKeyFor`, não criar).

- [ ] Teste vermelho de `defaultKeyFor` (em `items.test.ts`): música com `handmadePdfKeys: ['G']` e `handmadeKeys: ['A','G']` → `'G'`; `handmadePdfKeys: []` (só texto) → `'A'`; campo ausente (antiga) → `handmadeKeys[0]`; sem nada → `keys[0]` ou `null`.
- [ ] Teste vermelho de `toSongSummary` (em `catalogApi.test.ts`): lê `handmadePdfKeys` quando existe; omite quando ausente.
- [ ] Teste vermelho de `replaceTextArrangement` (em `catalogApi.test.ts`): **pré-voo, item 10**: o arquivo hoje mocka só `firebase/firestore` (`:13`). Acrescentar `vi.mock('firebase/functions', ...)` e injetar `loadFunctions`/`call` falsos, pelo mesmo mecanismo que `replaceArrangement` já usa (`catalogApi.ts:342-343`). Asserção: chama `replaceArrangementText` com `{songId, key, text, chordCount}`.
- [ ] **Pré-voo, item 9:** o `typecheck` quebra até que **dois** fakes ganhem o método novo: `apps/web/src/test/fakeCatalogApi.ts` **e** o `fakeApi()` local de `catalogApi.test.ts:26`.
- [ ] Implementar (§5.3; `items.ts`: `song.handmadePdfKeys?.[0] ?? song.handmadeKeys[0] ?? song.keys[0] ?? null`).
- [ ] Verde: `npm test -w apps/web`; `npm run typecheck`.

#### B4. Banners neutros (D14) e extração de `lookupUpload` (D27)
Arquivos: `apps/web/src/upload/decisionCopy.ts` (novo), `apps/web/src/upload/decisionCopy.test.ts` (novo), `apps/web/src/upload/lookupUpload.ts` (novo), `apps/web/src/upload/lookupUpload.test.ts` (novo), `apps/web/src/upload/UploadPage.tsx` (banners, linhas 437-448, e o trecho de lookup, 83-108), `apps/web/src/upload/UploadPage.test.tsx` (textos antigos).

- [ ] Pré-voo: `git grep "PDF feito à mão" -- apps e2e` para achar testes e specs E2E com o texto antigo; atualizar todos no mesmo PR (AGENTS, Definição de pronto).
- [ ] Teste vermelho de `decisionBanner`: `replace-generated` → "Essa música já existe. O tom {keyLabel} foi gerado pelo sistema. O que você está enviando vai substituir o gerado."; `blocked` → "Essa música já tem um arranjo enviado à mão em {blockedKey}. Para trocar, peça a um admin para apagar o tom antes."; `add-key` → texto atual; `new-song` → `null`.
- [ ] Teste vermelho de `lookupUpload` (com `findSong`/`getArrangement` falsos): música não encontrada → `decision: 'new-song'`, `songId: null`; música com tom gerado → `replace-generated`; com tom à mão → `blocked`; erro de API → **lança** (o chamador traduz em `error`).
- [ ] Implementar `lookupUpload`; `UploadPage` chama-o dentro do seu debounce e `try/catch` (mesmo comportamento de hoje). `UploadPage` usa `decisionBanner(...)`. Verde.

### Grupo F2 (`frontend-dev`, paralelo ao F1; sem arquivo em comum)

#### B3a. Funções puras do visualizador de texto e fontes (D11, D21, D30)
Arquivos: `apps/web/src/viewer/textCifra.ts` (novo), `apps/web/src/viewer/textCifra.test.ts` (novo), `apps/web/src/viewer/textPdf.ts` (novo), `apps/web/src/viewer/textPdf.test.ts` (novo), `apps/web/src/viewer/loadFonts.ts`, `apps/web/src/viewer/loadFonts.test.ts`.
Sem dependência: pode começar já, em paralelo com o Grupo A e F1.

- [ ] Teste vermelho de `parseStoredText`: `Tom: Bb (com forma de G)\nCapotraste: 3ª casa\n\n[Intro] G  C9` → `tone`, `capo`, `lines` com `kind` (`section`, `chords`); texto sem cabeçalho → `tone: null`, `capo: null`.
- [ ] Teste vermelho de `storedTextToCifra`: título e linhas no formato de `TextCifra`.
- [ ] Teste vermelho de `exportTextPdf`: com `createTextWriter` mockado (`vi.mock('@cifras/overlay', ...)`) e `loadFont` **injetado** (fake, sem mock de fonte), devolve `pdf` e `warnings`.
- [ ] Teste vermelho de `loadFonts` (generalizado, D30): `loadSymbolFontBytes` usa o mesmo cache e retry de `loadFontBytes`; download que falha não fica no cache (próxima chamada tenta de novo); `resetFontCache` limpa as duas.
- [ ] Implementar. `loadFonts.ts`: cache `Map<string, Promise<Uint8Array>>` e `loadAsset(key, importUrl)`; `loadFontBytes(id)` vira `loadAsset(id, FONT_URLS[id])`; `loadSymbolFontBytes()` vira `loadAsset('symbols:CifrasSymbols-Regular', () => import('@cifras/overlay/fonts/CifrasSymbols-Regular.ttf?url'))`. Confirmar que o subcaminho é resolvido como os demais.
- [ ] Verde: `npm test -w apps/web`; `npm run typecheck`.

#### B3b. Visualizador: tom de texto em HTML, seleção corrigida e compartilhar (D20, D21, D24)
Depende de B3a, B1 e B2. Arquivos: `apps/web/src/viewer/TextArrangementView.tsx` (novo), `apps/web/src/viewer/TextArrangementView.test.tsx` (novo), `apps/web/src/viewer/ViewerPage.tsx`, `apps/web/src/viewer/ViewerPage.text.test.tsx` (novo), `apps/web/src/viewer/ViewerPage.test.tsx` (3 casos da #214 que contradiziam a ordem de D20 precisam ser reescritos, não é arquivo novo mas entra no diff), `apps/web/src/ui/redesign-cifra.css` (regra `.text-arrangement`, achada na conferência por tarefa — sem ela `white-space: pre` não valeria no navegador).

- [ ] Teste vermelho de `TextArrangementView`: `<pre>` com o texto exato, `aria-label`, sem quebra de linha (classe com `white-space: pre`).
- [ ] Teste vermelho de `ViewerPage` (`ViewerPage.text.test.tsx`), **pré-voo, achado bloqueante**:
  - um arranjo de texto é escolhido como `selected` quando é o único (ou o tom da URL) e **renderiza `TextArrangementView`**; não pede PDF;
  - ordem de D20: URL > PDF feito à mão > texto feito à mão > primeiro (com dois casos: PDF gerado + texto à mão abre no texto; PDF à mão + texto à mão abre no PDF);
  - o tom de texto aparece em `KeyChips` e em `arrangementKeys` (a setlist o vê);
  - tom só de texto **não oferece** "Mudar tom" e não vira fonte de transposição (`source` = `null`);
  - pad: `usePadViewerSync` recebe `ready: false` com tom de texto (D24);
  - pill de compartilhar com tom de texto: no clique chama `exportTextPdf` (com `storedTextToCifra`), depois `pdfFile`/`sharePdf`; **nada é gravado** (`api` sem chamada de escrita); o guarda de `share()` (`:432`) não exige `current.status === 'ready'` para texto;
  - erro ao compartilhar usa um identificador não nulo do arranjo (não `path`, que é `null` para texto).
- [ ] Implementar. `ViewerPage.tsx`:
  - `selected` sobre `allArrangements`, com a ordem de D20 (`:180-188`);
  - `arrangements` (PDF-only) continua para `pickTransposeSource` (`:200-203`), para o pipeline de PDF (`path`, `readyDoc`) e para `readLines`;
  - com `selected` de texto: `source = null`, sem botão "Mudar tom", pipeline de PDF ocioso, `usePadViewerSync` com `ready: false` (`:281`);
  - `arrangementKeys` (`:196`) e `KeyChips` (`~:601-608`) sobre `allArrangements`;
  - render: `selected` de texto → `TextArrangementView`; o aviso "Esta música ainda não tem PDF." (`:640`) só quando não há PDF **nem** texto selecionado;
  - `share()` (`:431-443`): ramo de texto gera os bytes no clique (`exportTextPdf(storedTextToCifra(song.title, text), loadFontBytes)`) e segue com `pdfFile`/`sharePdf`; o ramo de PDF fica igual;
  - os `warnings` do writer não são exibidos nesta entrega (D21, §9);
  - import de `@cifras/overlay` **só** dinâmico (dentro de `exportTextPdf`).
- [ ] Verde: `npm test -w apps/web` (inclui `lazyOverlay.test.ts`); `npm run typecheck`.

### Grupo B (`frontend-dev`), depois de A1, B1, B2 e B4

#### B5a. Busca e extração até a lista pronta (D1, D26)
Depende de B4 (para `lookupUpload`, só em B5b). **Não depende de A1.** Arquivos (novos, em `apps/web/src/upload/cifraclub-tab/`): `flow.ts` e `flow.test.ts`, `useCifraClubSearch.ts` e `useCifraClubSearch.test.ts`, `CifraClubResults.tsx` e `CifraClubResults.test.tsx`.

- [ ] Teste vermelho de `flow.ts` (puro): `canSearch(q)` é `true` só com `normalizeQuery` sem erro (2 a 100 caracteres após trim); `isPartial(warnings)` (qualquer warning ≠ `missing-body`); `extractionMessage(err)` (D26): `unavailable` → "Não foi possível buscar a cifra agora."; `invalid-url` → "Essa página não é do Cifra Club.".
- [ ] Teste vermelho de `useCifraClubSearch` (máquina de §4 sem formulário): `idle` → `loading` → `ready`/`empty`/`error`; "Tentar de novo" repete a última busca; clique em candidato → `extracting` → `ready` ou `error`; "Voltar à lista" mantém a busca e a lista; `partial` segue para `ready` com o flag.
- [ ] Teste vermelho de `CifraClubResults`: esqueleto com `aria-busy="true"` e `.skeleton`/`.skeleton-line`; `.empty-card`; `.error-box` com `.btn-primary` "Tentar de novo"; cartões clicáveis (nome + cantor).
- [ ] Implementar. Verde: `npm test -w apps/web`; `npm run typecheck`.
- **Nomenclatura real (achado da revisão):** `§4`/este item usam "ready" tanto para a lista pronta quanto para a página extraída. O `useCifraClubSearch.ts` implementado usa `results` para a lista e reserva `ready` só para a página extraída (com `page`/`partial`), para não colidir os dois sentidos no mesmo nome de estado. B5b deve seguir esse nome (`results`, não "lista pronta"/"ready").

#### B5b. Formulário, tela cheia, gravação e aba (D4, D5, D6, D23, D25, D26, D27)
Depende de A1, B2, B4 e B5a. Arquivos (em `apps/web/src/upload/cifraclub-tab/`): `useCifraClubLookup.ts` e teste, `CifraClubForm.tsx` e teste, `CifraEditorDialog.tsx` e teste, `CifraClubTab.tsx` e teste. Em `apps/web/src/ui/redesign-forms.css`: modificador `.input--mono` (D25).

- [ ] Teste vermelho de `useCifraClubLookup`: usa `lookupUpload` **sem debounce** na primeira leitura; erro de API vira `error`.
- [ ] Teste vermelho de `CifraClubForm`: selo `.badge` "· lido do Cifra Club"; toggle com `role="group"` e `aria-pressed` (botões `.btn`); "Remover" desabilitado com `capoRemovable: false`; suposição `shapeAssumed` aparece como texto; prévia de 3 linhas; tom muda ao trocar o toggle (D5); `shapeAssumed: false` sem suposição (D23).
- [ ] Teste vermelho de `CifraEditorDialog`: usa `Dialog` (`viewer/Dialog.tsx`) com `align="top"`, `role="dialog"`, `aria-modal`; × `.dialog-close` com `aria-label="Fechar"`; textarea `.input.input--mono` com `white-space: pre` e `aria-describedby`; "Usar este texto" devolve o texto; fechar preserva o texto anterior; texto explicativo dinâmico (§4).
- [ ] Teste vermelho de `CifraClubTab` (com `deps` falsos): assembla as etapas de B5a e o formulário; banners conforme §4; `blocked` não grava; erros de gravação (§4).
- [ ] Implementar. Salvar: `prepareTextArrangement` (`too-long` e `empty` viram mensagem de D26) → `lookupUpload` → `decideUpload` → `createSongWithTextArrangement` (com `newSongId()`), `addTextArrangement` ou `replaceTextArrangement`. `blocked` não grava.
- [ ] Verde: `npm test -w apps/web`; `npm run typecheck`.

#### B6. Página "Nova cifra" com as duas abas e ligação da rota (D8, D22, D28)
Arquivos: `apps/web/src/upload/NovaCifraPage.tsx` (novo), `apps/web/src/upload/NovaCifraPage.test.tsx` (novo), `apps/web/src/upload/UploadRoute.tsx`, `apps/web/src/ui/styles.css` (seletor `.tab[aria-pressed='true']`, D22), `apps/web/src/ui/redesign.css` (idem).

- [ ] Teste vermelho: `nav.tabs` com dois `<button class="tab" aria-pressed>`, "Enviar PDF" e "Buscar no Cifra Club" (o segundo só com `canSearch`); trocar de aba não desmonta a outra (estado preservado: digitar na busca, ir para PDF e voltar mantém o texto); aba ativa tem `aria-pressed="true"`; sem `aria-current` nas abas (D22).
- [ ] Implementar. `UploadRoute.tsx`: lê `useAuth()`, monta as deps reais (`fetch` do navegador) e passa `canSearch = canSearchCifraClub(auth)`. Acrescentar `.tab[aria-pressed='true']` aos dois seletores de estado ativo (`styles.css:341` e `redesign.css:151`), com o mesmo visual de `[aria-current='page']`.
- [ ] Verde: `npm test -w apps/web`; `npm run build`.

### Grupo C (fechamento; sequencial; depois de A1–A3, F1, F2, B5a, B5b e B6)

#### C1. Verificação completa e revisão
- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:harness`, `npm run format:check` (CI roda o `prettier --check` primeiro; rodar local antes de empurrar), `npm run test:rules` verdes. E2E do CI verde no head.
- [ ] `npm run test:rules` é o **gate geral** de Functions (AGENTS): roda porque Functions mudou. **Não é cobertura específica de `replaceArrangementText`** (a suíte de `tests/rules/` não importa nada de `songs/`); a cobertura da callable é o teste unitário de A3.
- [ ] `git diff --stat origin/develop...HEAD`: só entram arquivos de §6 e este plano. Nenhum arquivo de `docs/sistema.md`, spec, `firestore.rules`, `.claude/`, `.github/`, `firebase.json`, `cors.json`, `AGENTS.md` ou `CLAUDE.md`. `docs/design-system.md` ganhou a linha "Arranjo de texto" (decisão do orquestrador na conferência por tarefa de B3b) e pode ganhar a de D25 (`.input--mono`) se o orquestrador decidir o mesmo em B5b.
- [ ] Revisão pelo `code-reviewer` (conferência por tarefa e revisão final), sem pendência crítica nem importante aberta.
- [ ] QA (`qa`): E2E com Playwright e **rede interceptada** (fixtures de `apps/web/src/cifraclub/__fixtures__`, nunca o Jina real, que é instável). Cobre: busca vazia, busca com erro, lista, extração com parcial, capotraste manter e remover, tela cheia, salvar novo, salvar com tom bloqueado, compartilhar PDF de texto (pill), visualizador de texto; e que usuário sem ministério não vê a aba.
- [ ] `designer` compara 390 px no escuro e no claro (prints) com a especificação textual do designer (o Paper não é mais usado neste projeto).

---

## 7. Verificação e PR

- **Commits:** um por tarefa (A1, A2, A3, B1, B2, B3a, B3b, B4, B5a, B5b, B6), feitos pelo orquestrador depois da conferência. Mensagens em inglês, Conventional Commits (ex.: `feat(chords): compose import text with capo choice`, `feat(functions): replace generated key with text`, `feat(upload): add Cifra Club search tab`). Cada commit termina com `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- **PR:** `gh pr create --base develop --draft --title "<título>" --body-file <arquivo>`, com o template de `.github/pull_request_template.md`: `Parte de #205` e `Resolve #215`; em pt-BR. O corpo traz: o que muda para a pessoa; o que conferir na produção (tela "Nova cifra" com a aba de busca; visualizador de texto; compartilhamento do PDF de texto); risco (dependência de Jina e de proxies públicos, R8); rollback (reverter o squash; arranjos de texto gravados continuam no banco e o visualizador antigo os ignora); a correção de §0; a decisão conhecida de D17 (spec e `sistema.md` sem atualização, por decisão da #213); "Paper pendente: telas 22f–22l e 26/26b"; o passo da pessoa antes do release (G3, D16); a leitura de P-Q1 (D2); a escolha de D20 (texto à mão abre antes de PDF gerado) e a de D23; e a espera de `teste-celular-ok`. O corpo termina com `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- **Ordem do PR:** atualizar com `origin/develop` (`git fetch origin` e `git merge origin/develop`, sem rebase e sem force push); CI verde no head (`gh pr checks <n> --watch`); `revisado` e `qa-ok` (só o orquestrador põe, conforme o relatório final); `gh pr ready <n>`; depois `teste-celular-ok` só com o "ok" explícito da pessoa, registrado na Análise com data.
- **Merge:** `gh pr merge <n> --squash --delete-branch` na `develop`, com as travas. Release `develop → main` separado, feito pelo orquestrador com `--merge` (AGENTS, PR de release), fora da janela do culto (quinta e domingo, 16h30 a 23h59, America/Sao_Paulo).

---

## 8. Teste no celular

- **Por que espera:** o PR toca `apps/web/src/viewer/` (AGENTS, Teste no celular). O hook exige `teste-celular-ok`.
- **Site de teste:** `https://louvor-hajaluz-teste.web.app`, com os dados de produção. Publicar a cada push que muda `apps/web/` ou `packages/` (fila pela etiqueta `no-site-teste`; roteiro, § Site de teste a cada mudança). Dispara-se sempre a partir da `main`: `gh workflow run site-teste.yml --ref main -f branch=feat/215-importacao-cifraclub -f issue=215`.
- **Roteiro que a pessoa recebe** (começa com a frase fixa do roteiro: "O site de teste usa os dados de produção: não crie, altere nem apague dados reais além do que o roteiro pede."):
  1. Em "Nova cifra", abrir "Buscar no Cifra Club" e buscar uma música (ex.: "Sublime FHOP") e confirmar que aparece a lista. Escolher uma e ver a extração e o formulário com o selo "· lido do Cifra Club".
  2. Se houver capotraste, trocar "Manter" / "Remover" e conferir o campo Tom. Abrir "Editar texto completo", ver que a linha não quebra, rolar na horizontal, e clicar em "Usar este texto". **Não salvar** se for só para teste; cancelar.
  3. Abrir uma música que tenha arranjo de texto e confirmar que a cifra aparece em texto, sem botão "Mudar tom". Tocar no botão de compartilhar (ícone do WhatsApp, na barra da cifra): a folha do aparelho abre com o PDF; confirmar que ela oferece salvar (no Android e no iOS o nome da opção varia). Abrir uma música com PDF e confirmar que continua igual.

  Ponto de teste extra: o que só funciona no aparelho é o compartilhamento do PDF (`sharePdf`). Se o aparelho não compartilha arquivo, o botão não aparece: é o comportamento de hoje para PDF, não defeito desta entrega. Não há download alternativo (D21).

---

## 9. Pendências, limites e riscos (fora desta entrega)

**Pendências da Análise da #205 — situação:**

| # | Situação |
| --- | --- |
| 2 (A, B, A, B) | **Não estendida** (D3). Nova pendência **P-215-2**: colapso de blocos de N estrofes. Entrega própria, se a pessoa quiser. |
| 3 (tom das formas) | **Decidida** (D4, D5, D23). Leitura e risco na tabela de decisões. A pessoa confere no texto completo. |
| 4 (G3, termos, `robots.txt`) | **Passo da pessoa antes do release.** Nenhuma tarefa de código depende. |
| 5 (P-Q1) | **Implementada** (D2), só tela. Leitura literal registrada. |
| 6 (spec e `sistema.md`) | **Não atualizado** (D17). Decisão conhecida, não pendência. |
| 8 (setlist) | **Resolvida** (D9), com limite: música antiga sem o campo segue com o comportamento atual até a próxima escrita de arranjo. Backfill não é feito (seria passo manual). |

**Pendências que não são desta entrega:**
- **P-215-1 (letra real em fixture de `cifraclubLines.test.ts`):** pendência da #209, decidida pela pessoa para depois (Análise da #205, item 1).
- **P-215-2 (colapso de blocos `A, B, A, B`):** ver D3.
- **P-215-3 (`♭`/`♯` em `CHORD_PATTERN`, `packages/chords/src/chord.ts`):** pendência 7 da Análise da #205 (achada na #213, confirmada na #214/D21). Linha com `F♯m` vira letra na importação. Entrega própria (D15). O orquestrador pode levar à pessoa se ela quiser antes.
- **Pad com tom de texto (D24):** o pad não sincroniza com tom de texto. Limitação aceita; sincronizar é entrega própria.
- **Warnings do PDF de texto (D21):** `exportTextPdf` devolve `warnings`, mas o compartilhamento não os mostra nesta entrega.
- **Backfill de `handmadePdfKeys`:** fora (D9). Pode virar tarefa manual depois.
- **Transposição de texto:** fora (D11, D20).
- **Botão "ver original" do colapso:** fora (D13).
- **Ordem de preferência do visualizador (D20):** se a pessoa preferir PDF gerado a texto à mão, a mudança é só a ordem de `selected`.

**Riscos:**
- **Jina e proxies públicos** (R8, #212): instabilidade, latência e mudança de formato. A UI mostra erro e "Tentar de novo"; a busca não é automática.
- **Suposição de tom das formas** (D4): se errada, "remover" desloca os acordes. Mitigação: suposição visível e conferência no texto.
- **Expressão "(com forma de X)" sem capotraste** (D23): o tom do campo fica na raiz do cabeçalho e o texto não é reescrito. Se o site usar a expressão nesse caso para indicar a forma, o campo Tom fica errado; a pessoa confere no texto completo.
- **Restrição de busca só de tela** (D2): quem chama as funções ou o Jina diretamente não passa pela checagem. Aceito pela pessoa (P-Q1, 30/12).
- **Letra de terceiros** (G3, termos do Cifra Club): passo da pessoa antes do release (D16).
- **Rules e dados:** nenhuma mudança de Rules; `replaceArrangementText` passa pela mesma guarda de `replaceArrangement`. O `handmadePdfKeys` é derivado e recalculado pelo trigger.
- **Lacuna de cobertura pré-existente (`replaceIfGenerated`, `apps/functions/src/index.ts:104-115`):** função inline, sem teste próprio. A nova callable é testada com fake (A3). O caminho de texto está correto (ver §3), mas nenhum teste real cobre a transação. Não é refatorada nesta entrega; registrar como dívida.
- **Bundle:** `@cifras/overlay` só dinâmico (`lazyOverlay.test.ts`); fontes `CifrasSymbols` só no clique de exportar.
- **Design system (D25):** o `.input--mono` é a única possível linha nova do design system (pilha mono para acordes em campo de texto). Não é padrão novo pelo documento atual (`design-system.md:60`); o orquestrador decide se chama o `designer` para acrescentar a linha.

---

## 10. Definição de pronto

- [ ] Testes novos escritos antes do código e passando; testes atuais continuam verdes (inclui `keys.test.ts:13` e `:24` atualizados).
- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:harness`, `npm run format:check` e `npm run test:rules` verdes.
- [ ] A aba "Buscar no Cifra Club" aparece só com `canSearchCifraClub`; o admin da app sem vínculo não a vê (teste de permissão e E2E).
- [ ] Busca, extração e formulário seguem os estados da §4; parcial segue sem travar; erro tem "Tentar de novo" e preserva a busca.
- [ ] Capotraste: "manter" usa o tom das formas; "remover" usa o tom soante e atualiza o campo Tom; sem tom das formas ou com capotraste não reconhecido, "remover" fica desabilitado; sem capotraste, o tom é o do cabeçalho (D23, com teste do caso inconsistente).
- [ ] Texto gravado segue o formato de D6; `chordCount` e letra vêm de `prepareTextArrangement`; sem linha em branco no fim (teste do corpo vazio).
- [ ] Tom gerado trocado por texto passa pela callable `replaceArrangementText`; PDF inalterado (`replaceArrangement` sem mudança).
- [ ] Setlist prefere tom PDF quando o campo existe (teste de `defaultKeyFor`).
- [ ] Visualizador mostra arranjo de texto em HTML, escolhido pela ordem de D20; sem transposição de texto; pad com `ready: false` para texto; PDF gerado só no compartilhar, sem persistir; `lazyOverlay.test.ts` verde.
- [ ] Nenhum botão novo no visualizador: o compartilhar existente serve ao texto (D21).
- [ ] Abas com `aria-pressed` (não `aria-current`), destaque visual pelo seletor de D22.
- [ ] Banners de troca de tom neutros para PDF e texto; textos antigos atualizados nos testes e E2E (`git grep "PDF feito à mão" -- apps e2e` vazio).
- [ ] Acessibilidade: `label` + `aria-describedby` no textarea; toggle com `role="group"` e `aria-pressed`; alvos de 44 px (× de 40 px, exceção documentada); foco visível sem auto-grow.
- [ ] `code-reviewer` sem pendência crítica nem importante; `revisado` e `qa-ok` no PR; `teste-celular-ok` só com o "ok" da pessoa, registrado na Análise com data.
- [ ] PR rascunho para `develop` com `Parte de #205` e `Resolve #215`, corpo em pt-BR, com a decisão D17 escrita (Paper não é mais usado neste projeto).
- [ ] `docs/sistema.md`, o spec e `firestore.rules` **sem alteração** no diff. `docs/design-system.md` ganhou a linha "Arranjo de texto" (B3b) e, possivelmente, a de D25 (`.input--mono`, B5b).

---

## 11. Correções do pré-voo (revisão 2)

| Item | Onde foi corrigido |
| --- | --- |
| Bloqueante: `selected` sobre PDF | D20; §5.5; B3b |
| Pill de compartilhar, sem botão novo | D21; B3b; §8; §10 |
| Abas `<button>` com `aria-pressed` | D8, D22; §4; §5.6; B6 (inclui seletor CSS) |
| 1. Fixture errada | §3 (`cifraclubFixtures.ts`); A1 |
| 2. Exports e tipos | §5.1; A1 |
| 3. Regra 1 sem capotraste | D23; §5.1 regra 1; A1 (dois testes); §9 |
| 4. Montagem do texto | D6; §5.1 (`juntar`); A1 (corpo vazio) |
| 5. `keys.test.ts` 13 e 24 | §3; A2 |
| 6. Tipo `Pick` do fake | §5.2.b; A3 |
| 7. `test:rules` fora de A3 | §6 (setup, A3, C1) |
| 8. Lacuna de `replaceIfGenerated` | §3; A3 (nota); §9 |
| 9. Dois fakes de `CatalogApi` | B2 |
| 10. Mock de `firebase/functions` | B2 |
| 11. `items.test.ts` existe | B2 |
| 12. `lookupUpload.ts` | D27; §5.6; B4; B5b |
| 13. Texto do banner | D14; B4 |
| 14. Validação via `normalizeQuery` | D1; B5a (`canSearch`) |
| 15. Erros: `empty`, `too-long`, sem `not-a-chord-page` | D26; B5a; B5b |
| 16. Classes e `Dialog` | D25; §4; §3 (Design); B5b; §9 (linha possível de design system) |
| 17. Sem `?origem=cifraclub` | D2, D28; B6 |
| 18. Diretório `cifraclub-tab/` | D29; §5.6; §6 |
| Reordenação B3a/B3b e B5a/B5b | §6 (grafo, tarefas) |
| `loadSymbolFontBytes` generalizado | D30; §5.5; B3a |
| `exportTextPdf(cifra, loadFont)` | D30; §5.5; B3a |
