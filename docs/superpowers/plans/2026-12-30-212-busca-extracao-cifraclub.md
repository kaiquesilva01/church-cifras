# Buscar e extrair cifra do Cifra Club: plano de implementação (#212)

> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos (§6.1). Cada tarefa começa pelo teste (TDD). Passos com checkbox (`- [ ]`) para acompanhamento. **Nenhum passo deste plano faz deploy e nenhuma Cloud Function nova existe nesta entrega.** Produção só muda pelo merge direto em `main`, feito pelo orquestrador com as travas. Os passos manuais da pessoa estão em §7.

**Goal:** dar à entrega de importação (#215) duas operações, ambas no navegador, sem servidor e sem chave de API: (1) **buscar por nome** no Cifra Club e devolver candidatos (nome, artista, link); (2) **obter a página** de um candidato escolhido e devolver tom, capotraste e corpo, pelo mesmo `formatCifraClub` das #209 a #211. Esta entrega **não grava nada** (#214) e **não tem tela** (#215).

**Architecture:** duas partes, sem nenhuma Cloud Function e sem nenhum secret:

- `packages/chords` (puro, sem I/O, compartilhado): `CifraClubError`; extração de HTML (`cifraclubPage.ts`, feita, é a extração principal); extração de Markdown (`cifraclubMarkdown.ts`, feita, só reserva); combinador (`cifraclubSource.ts`); aviso de erro do Jina (`cifraclubJina.ts`, nova); busca: `normalizeQuery`, `cifraClubSearchTarget` e `parseCifraClubSearch` (`cifraclubSearch.ts`, nova); `isCifraClubPageUrl`. Nenhuma dependência nova.
- `apps/web/src/cifraclub/` (navegador, sem chave): a **busca** (`searchCifraClub`) e a **extração** (`fetchCifraClubFields`) pedem ao **Jina Reader em modo HTML** (header `X-Return-Format: html`). A extração tem, como reserva, os quatro proxies HTML em corrida. A busca **não** tem proxies: só o Jina.

**Tech Stack:** TypeScript `strict` (`noUncheckedIndexedAccess`), Vitest 5 (`packages/chords`, `apps/web`). Nenhuma dependência nova. Sem Gemini, sem `firebase-functions/params`, sem `defineSecret`. No navegador, timeout com `AbortController` e `setTimeout`, nunca `AbortSignal.timeout` nem `AbortSignal.any` (F11: o `apps/web` roda em jsdom).

**Issue:** #212, "Parte de #205". **Base e PR:** `origin/main` (já mesclada na branch, `d1be1eb`), PR direto para `main` (§3.2). **Donos:** `backend-dev` (`packages/chords`; remoção de código morto em `apps/functions`) e `frontend-dev` (`apps/web/src/cifraclub/`). Nenhuma tela: a busca e a extração são módulos testáveis, chamados pela #215.

**Decisões registradas (não reabrir):** lista completa, com situação de cada uma, em §9. As decisões de 2026-12-30 são **8** (Jina em modo HTML como fonte principal) e **9** (Gemini abandonado de vez). Elas substituem as decisões 2, 3 e 5 da versão anterior do plano.

---

## 1. Contexto e o que mudou

### 1.1 Resultado do G1 (2026-12-29/30, fechado)

| Fonte | Resultado | Leitura |
| --- | --- | --- |
| Cifra Club direto, sem headers especiais | 403, de qualquer rede | O site recusa requisição que não parece de navegador. Confirma a observação da #205 |
| AllOrigins (`raw` e `get`) | 500/521 nos dois ambientes | Fora do ar ou com erro de origem |
| CodeTabs | 500/521 nos dois ambientes | Idem |
| CorsProxy.io | fora da cadeia antes (exige chave de API) | Fora |
| **`r.jina.ai` (Jina Reader)** | **200, com conteúdo real, nos dois ambientes** | **Única fonte que funcionou** |

Consequências: R-P1 e R-P4 se confirmam. O Jina Reader é a base da entrega.

### 1.2 Resultado do G4 (2026-12-30): fechado pela pessoa, com ressalva

Com `X-Return-Format: html`, o Jina devolve o **HTML real da página** (não Markdown). Na prova do orquestrador (trecho de abertura instrumental, sem letra):

- o corpo da cifra está em um `<pre>` com atributo `data-chord-content="true"`, com um `<div>` por linha e um `<b data-chord-name="...">` por acorde, espaçamento preservado;
- o tom está em `<button ... data-anchor="--chord-tone">`;
- as classes CSS são aleatórias (`class="kvMV"`, `class="eVroG"`). O extrator não depende delas: depende de tags e de atributos `data-*`.

**Ressalva (não reabre G4, vira G4b, §6.3):** `extractCifraClubPage` só acha o `<pre>` **depois de `id="chordPage"`**. O trecho da prova não mostrou esse atributo (ele pode estar num elemento pai que o trecho não cobre). Também não apareceu `data-anchor="--chord-capo"`: a página pode não ter a linha de capotraste, e isso não foi conferido. Ambos se conferem com um comando que imprime só o atributo (§6.3, G4b), antes do merge da Tarefa 7.

### 1.3 Resultado da busca (2026-12-30): URL de busca do Cifra Club pelo Jina

- Alvo: `https://www.cifraclub.com.br/?q=<busca>` (query string direto na raiz do domínio), lido pelo Jina em modo HTML. Título devolvido: "Resultados da busca: <busca> - Cifra Club", sem aviso de erro do Jina.
- A página é Next.js. Dentro de um payload RSC (`self.__next_f.push([1, "..."])`), a string tem o array `songs` escapado: `\"songs\":[{\"id\":...,\"name\":...,\"url\":...,\"artist\":{\"id\":...,\"name\":...,\"url\":...}}, ...]`.
- Campos observados em cada item: `id` (number), `name` (nome da música), `url` (slug da música), `artist.id`, `artist.name`, `artist.url` (slug do artista).
- URL da página da cifra: `https://www.cifraclub.com.br/<artist.url>/<song.url>/` (confere com `isCifraClubPageUrl`).
- **Não verificado:** busca sem resultado (esperado `songs` vazio); se o Cifra Club algum dia devolve o array sem escape; comportamento do modo HTML quando o próprio Cifra Club dá erro (aviso do Jina na resposta, ver R-B2).

### 1.4 Gemini: abandonado (2026-12-30)

A cota gratuita do `google_search` do Gemini deu 429 em 7 modelos testados com a chave da pessoa. A pessoa decidiu abandonar o Gemini de vez para a busca (decisão 9). Saem desta entrega: Cloud Function `searchCifraClub`, secret `GEMINI_API_KEY`, cliente do Gemini, verificação de endpoint e modelo, gates G0 e G2, riscos R-G1 a R-G7 e passos P1 a P5.

### 1.5 Já implementado nesta branch

- `packages/chords/src/cifraclubErrors.ts` (Tarefa 1, `e5f56d8`): `CifraClubError`. Vale como está.
- `packages/chords/src/cifraclubPage.ts` (Tarefa 1, `e5f56d8`): extração de HTML e `isCifraClubPageUrl`. Vale como está; agora é a **extração principal**.
- `packages/chords/src/cifraclubMarkdown.ts` e `cifraclubSource.ts` (Tarefa 1b, `8cef9c6`, correção `469cfce`): extração de Markdown e combinador. Continuam, mas são **reserva**. O aviso de erro do Jina (`Warning: Target URL returned error`) já é detectado no extrator de Markdown (`469cfce`), mas **ainda não no combinador**: `cifraclubSource.ts` chama o extrator de HTML sem checar o aviso antes. Isso é a Tarefa 1c (pendente), que cria `cifraclubJina.ts` com `isJinaTargetError` e põe o guard no topo de `extractCifraFromResponse`.
- `apps/functions/src/cifraclub/parseCandidates.ts` (Tarefa 2, `e5f56d8`): parser das linhas do Gemini. **Código morto a partir de agora**; sai na Tarefa 2 (§5).
- `apps/web/src/cifraclub/` (Tarefas 6 a 8, commit `5f1aacf`): `pageSources.ts` (fontes; hoje o Jina é pedido **sem** header), `fetchPage.ts` (corrida), `importCifraClub.ts`, `__fixtures__/` e testes. Hoje testam o Jina em Markdown (modo padrão), que não é mais o formato pedido ao Jina. Ajustados na §5.

Reaproveitado de outras entregas: `classifyLine` e `classifyBody` (`cifraclubLines.ts`, #209), `formatCifraClub` (`cifraclub.ts`), `parseHeader` (via `formatCifraClub`), e o guard `requireCatalogContributor` (continua em uso por `discardUpload`; **deixa de guardar a busca**, ver §3.3).

## 2. Fluxo

1. **Busca (navegador, sem servidor).** A #215 chama `searchCifraClub(query, { fetch })`:
   - `normalizeQuery` (trim, colapsa espaço, faixa 2 a 100 caracteres); fora da faixa, `invalid-query` antes de qualquer chamada;
   - monta o alvo `https://www.cifraclub.com.br/?q=<query codificada>` e pede ao **Jina, modo HTML, sozinho** (sem proxies);
   - resposta com erro HTTP, erro de rede, timeout ou aviso de erro do Jina: `unavailable`;
   - resposta sem resultado ou com formato que não reconhece: **lista vazia** (válido);
   - texto com resultados: `parseCifraClubSearch` devolve até 10 candidatos `{ title, artist, url }`.
2. **Extração (navegador).**
   - **Passo 1:** Jina em modo HTML, sozinho, com `X-Return-Format: html`. A resposta passa por `extractCifraFromResponse` (HTML primeiro; Markdown só como reserva). Se vier cifra, termina.
   - **Passo 2 (só se o passo 1 falhar: erro, timeout ou resposta sem cifra):** os quatro proxies HTML em corrida. A primeira resposta válida vence; as outras são canceladas.
   - Nenhuma fonte válida: `unavailable`.
3. O texto final sai de `formatCifraClub`. Nada é gravado.

A validação por extração é o que decide "válido" na extração: uma página de erro de proxy, ou um Markdown sem cifra, não vence.

## 3. Gatilhos e riscos

### 3.1 Custo

| Item | O que é | Custo |
| --- | --- | --- |
| Busca | uma chamada ao Jina por busca, sem chave | zero de GCP. **Limites de uso do Jina não verificados** (R-P3) |
| Extração | uma chamada ao Jina por página (fallback: proxies) | idem |
| Cloud Function | **nenhuma** nesta entrega | zero |
| Gemini | **fora** (decisão 9) | zero: nenhuma cota, nenhuma chave |

**Gatilho 3 (custo novo): não.** Nenhuma API nova no GCP, nenhum secret.

### 3.2 Base e PR: sem estágio develop nesta entrega

**Decisão de origem:** Análise Agêntica da #205, lição "Fluxo Git fora do padrão aceito explicitamente pela pessoa (worktree/PR direto em `main`, sem passar por `develop`)", e o pedido explícito para esta entrega de partir de `origin/main`. Toda a #205 (#209 a #212) usa `origin/main` como base e PR direto para `main`.

Consequência: **não existe estágio `develop` nesta entrega.** Quando este plano diz "antes do merge", quer dizer antes do merge direto em `main`, que é o único merge desta entrega. Pré-voos futuros não devem reabrir isso.

Precedente: a decisão vem da Análise Agêntica da #205 (decisão explícita da pessoa, não desvio de processo), e já foi aplicada nas entregas anteriores da mesma #205: #209, #210 e #211 foram mescladas direto em `main` e estão em produção. Um pré-voo sem esse contexto não deve reabrir isso; se houver dúvida, o caminho é perguntar à pessoa, não mudar a base.

Observação de trava: o `git-guard` pode bloquear PR com base `main` fora do fluxo do release. Se bloquear, é trava (gatilho 7) e vai para a pessoa.

### 3.3 Gatilhos

- **Gatilho 2 (quem pode fazer o quê): reaberto e respondido (P-Q1, abaixo).** Antes, a busca passava pela Cloud Function, que exigia `requireCatalogContributor` (quem tem ministério). Agora a busca roda no navegador, e não há checagem de papel no servidor. A pessoa decidiu (2026-12-30): **só quem tem ministério**, com a checagem na tela da #215. A extração **já** era assim antes desta entrega, sem checagem. Esta entrega (#212) não tem tela e segue; **a #215 implementa a checagem na tela.**
- **Gatilho 1 e 6 (dado que sai para terceiro): não, com uma mudança de terceiro.** A busca manda ao Jina só o nome da música (texto de busca) e ao Cifra Club a URL de busca; antes o nome ia ao Google pelo Gemini. Nenhum dado pessoal no caminho; nada é gravado. Registrado em R-P2 e R-B4.
- **Gatilho 4 (passo manual da pessoa com credencial): não.** Nenhuma chave, nenhum secret, nenhuma API para ativar. Há duas verificações da pessoa (G4b e G3), listadas em §7; não são credenciais.
- **Gatilho 5: não.** `docs/sistema.md` ("Não-objetivos decididos") não proíbe importar de fonte externa.
- **Gatilho 7 (trava): não.** `firebase.json`, `.github/workflows/deploy.yml` e `.claude/` ficam intactos.

**P-Q1 (pergunta para a pessoa, gatilho 2): respondida em 2026-12-30.** Quem pode buscar cifra no app?
**Decisão: (a) só quem tem ministério**, com a checagem na tela da #215, já que o servidor não checa mais. A #215 deve restringir a tela (ou a ação de buscar/importar) a esse papel; não há checagem no servidor para a busca, só para gravar (#214).

### 3.4 Jina em modo HTML: o que já se sabe e o que falta

- **Forma:** `GET https://r.jina.ai/<URL-alvo>` com o header `X-Return-Format: html`. Confirmado por `curl` do orquestrador (2026-12-30), para uma página de cifra (G4) e para a busca (§1.3). Sem o header, o Jina devolve Markdown com acordes colados na linha da letra, formato que o extrator de Markdown não cobre bem (R-P7).
- **O header não é "simples"**: no navegador, a requisição vira **CORS com preflight** (`OPTIONS`). O `curl` não mostra isso. O Jina precisa responder ao preflight com `Access-Control-Allow-Origin` e `Access-Control-Allow-Headers` que incluam `x-return-format`. **Não testado.** Vira G5 (ampliado, §6.3; dono: `frontend-dev`), e bloqueia o merge das Tarefas 7, 8 e 8b (a 7 já manda o header ao `fetch`).
- **Alvo da busca:** `https://www.cifraclub.com.br/?q=${encodeURIComponent(query)}`. O alvo entra no caminho do Jina sem codificar mais; o `encodeURIComponent` já cuida do `&`, `#` e espaços.

### 3.5 Riscos

| # | Risco | Como lidar |
| --- | --- | --- |
| R1 | **Confirmado:** o Cifra Club recusa requisição que não parece de navegador (403 de qualquer rede, G1). | Nenhum acesso direto do navegador ao site. Busca e extração pelo Jina; proxies só de reserva na extração. |
| R-P1 | **Confirmado:** AllOrigins (2 formas) e CodeTabs dão 500/521 (G1). | Ficam como reserva da extração, sem custo extra de implementação. Não são a aposta principal. |
| R-P2 | Os leitores e proxies são serviços de terceiros: veem a URL, o texto de busca e o HTML ou texto da página, e podem registrar o acesso. | R8 aceito (decisão 6). Nenhum dado pessoal no caminho. |
| R-P3 | **Dependência de um único serviço gratuito.** O Jina é a única fonte que funcionou, e agora serve busca e extração. Se ele cair, mudar o formato, deixar de aceitar o header ou limitar o uso, as duas operações param. | Busca: `unavailable` com mensagem clara. Extração: `unavailable`. Sem travar a #215. Alternativa, se o Jina cair: decisão da pessoa (outro leitor ou serviço pago). |
| R-P4 | **Confirmado:** disponibilidade e limites dos proxies são ruins. | Timeout por fonte (15 s), cancelamento das demais ao vencer, `unavailable` quando todas falham. |
| R-P5 | Formato do HTML do Jina em modo HTML. **Fechado (G4b, 2026-12-30):** `id="chordPage"` e `data-anchor="--chord-capo"` confirmados com dado real (músicas reais do catálogo, sem letra); `cifraclubPage.ts` não muda. | Nenhuma ação pendente. |
| R-P6 | **CORS a partir do navegador, incluindo o preflight do header `X-Return-Format`.** O G1 mediu status e conteúdo, não cabeçalhos de CORS. | **G5** (§6.3, ampliado; dono `frontend-dev`): spike no navegador local, com preflight. Bloqueia o merge das Tarefas 7, 8 e 8b. Se falhar, para e volta à pessoa. |
| R-P7 | **Header ignorado pelo Jina** (ou removido um dia): a resposta volta em Markdown, com acordes colados na linha da letra. O extrator de Markdown foi desenhado para acordes em linha própria; com acordes colados, pode devolver cifra com a linha de acordes misturada à letra. | Reserva, não principal. A Tarefa 7 tem um teste com a fixture de Markdown colado (sintética) que **afirma** a separação: uma linha só de acordes e outra só de letra (critério concreto em §5, Tarefa 7). Se falhar, a Tarefa 7 para e a decisão volta à pessoa: aceitar a degradação ou trocar o extrator. Não é verificação manual. |
| R8 | Ler a página do Cifra Club por leitores e proxies de terceiros é uma forma explícita de contornar a proteção do site. Termos de uso e `robots.txt` **não foram verificados**. | **Aceito por agora** (decisão 6). Passo antes do release (G3, §6.3), que cobre busca e extração. Não bloqueia a implementação. |
| R-B1 | **O formato da página de busca pode mudar** (o array `songs` renomeado, sem escape, ou dentro de outro payload). O parser devolve lista vazia, que se confunde com "nenhum resultado". | Parser nunca lança. A #215 mostra "nenhum resultado" como texto neutro. Aceito: o Cifra Club não avisa de mudança. Fixtures sintéticas cobrem a forma atual; a forma sem escape não é suportada (§4.2e). |
| R-B2 | **G4b conferido (2026-12-30): no modo HTML, o aviso "Warning: Target URL returned error" não aparece** (testado contra URL inexistente: corpo sem `id="chordPage"` nem o texto do aviso, cabeçalhos sem sinal equivalente). Não há como distinguir, só pela resposta, "a busca deu zero resultados" de "o Cifra Club falhou ao responder a busca": as duas viram ausência do array `songs`. | Aceito: `searchCifraClub` trata ausência de `songs` como lista vazia (não `unavailable`) em ambos os casos — mensagem ao usuário já cobre isso ("nenhuma cifra encontrada"), sem alegar erro técnico quando pode ser só zero resultados. Documentado, não bloqueia. |
| R-B3 | Slug de artista ou música fora do padrão esperado: o candidato seria descartado em silêncio. | Slug aceito por `^[a-z0-9._-]+$` (sem distinção de caixa); candidato fora disso é descartado, e o resto da lista segue. Conferido na fixture. |
| R-B4 | Abuso de volume: mesmo restrito a quem tem ministério (P-Q1), qualquer um desse papel pode disparar muitas buscas, cada uma uma chamada ao Jina. | Resolvida por P-Q1 (só ministério, não qualquer logado). Limite por usuário fica para depois (não pedido). |
| R-B5 | **Não testado com dado real:** o Next.js pode dividir o payload RSC em vários `self.__next_f.push(...)`, e o array `songs` pode ficar partido entre dois. A prova de busca teve um `push` só. | Aceito por ora, não bloqueia. Se acontecer, nenhuma ocorrência de `push` fecha o array (§4.2e), o resultado é `[]` e não há aviso: o mesmo efeito de R-B1. Revisar se aparecer em uso. |

## 4. Interfaces TypeScript exatas

### 4.1 `packages/chords/src/cifraclubErrors.ts` (feito, `e5f56d8`)

```ts
export type CifraClubErrorCode =
  | 'invalid-url'
  | 'invalid-query'
  | 'blocked'
  | 'not-found'
  | 'unavailable'
  | 'not-a-chord-page';

export class CifraClubError extends Error {
  /** Código HTTP quando a resposta chegou; ausente em rede, timeout ou falha de proxy. */
  constructor(
    readonly code: CifraClubErrorCode,
    readonly status?: number,
  ) {
    super(code);
    this.name = 'CifraClubError';
  }
}
```

### 4.2 `packages/chords/src/cifraclubPage.ts` (feito, `e5f56d8`): extração de HTML (principal)

```ts
export interface CifraClubPageFields {
  /** innerHTML do botão `data-anchor="--chord-tone"`; null se não existe. */
  tone: string | null;
  /** innerHTML do botão `data-anchor="--chord-capo"`; null se a página não tem a linha. */
  capo: string | null;
  /** innerHTML do primeiro `<pre>` depois de `id="chordPage"`; null se não achou. */
  body: string | null;
}

export function extractCifraClubPage(html: string): CifraClubPageFields;

/** true só para `https`, host `www.cifraclub.com.br` ou `cifraclub.com.br`, sem usuário, senha nem porta, e caminho com pelo menos dois segmentos. */
export function isCifraClubPageUrl(url: string): boolean;
```

Ressalva G4b (§1.2): a dependência de `id="chordPage"` é o que se confere antes do merge da Tarefa 7.

### 4.2b `packages/chords/src/cifraclubMarkdown.ts` (feito, `8cef9c6`, correção `469cfce`): extração de Markdown (reserva)

```ts
export interface MarkdownCifraFields {
  /** Valor depois de `Tom:` (negrito e marcadores de lista tirados); null se não achou. */
  tone: string | null;
  /** Valor depois de `Capotraste:`; null se não achou. */
  capo: string | null;
  /** Trecho da cifra, como texto puro. Null se não há nenhuma linha de acordes. */
  body: string | null;
}

export function extractCifraFromMarkdown(markdown: string): MarkdownCifraFields;
```

Mudança na Tarefa 1c: a constante local `JINA_TARGET_ERROR` sai e o extrator passa a usar `isJinaTargetError` (§4.2d). Comportamento igual.

### 4.2c `packages/chords/src/cifraclubSource.ts` (feito, `8cef9c6`; guard na Tarefa 1c): combinador

```ts
/**
 * Resposta do Jina em modo HTML (principal) ou, como reserva, em Markdown.
 * 1) aviso de erro do Jina -> tudo null (a página de erro não é cifra);
 * 2) HTML com `<pre>` depois de `id="chordPage"` -> extrator de HTML;
 * 3) senão, Markdown (reserva).
 * Body null = resposta sem cifra.
 */
export function extractCifraFromResponse(text: string): CifraClubPageFields;
```

### 4.2d `packages/chords/src/cifraclubJina.ts` (nova, Tarefa 1c)

```ts
/** true quando o Jina devolveu o aviso de erro do alvo (HTTP 200 com a página de erro embutida). */
export function isJinaTargetError(text: string): boolean;
```

Regex: `/^Warning: Target URL returned error \d+/im` (a mesma de `cifraclubMarkdown.ts` hoje).

### 4.2e `packages/chords/src/cifraclubSearch.ts` (nova, Tarefa 4)

```ts
export interface CifraClubCandidate {
  title: string;  // nome da música; nunca vazio
  artist: string; // nome do artista; nunca vazio
  url: string;    // `https://www.cifraclub.com.br/<artist>/<song>/`, sempre passa isCifraClubPageUrl
}

export const MAX_CANDIDATES = 10;
export const MAX_QUERY_LENGTH = 100;

/** Trim, colapsa espaços. Menos de 2 ou mais de MAX_QUERY_LENGTH caracteres -> CifraClubError('invalid-query'). */
export function normalizeQuery(raw: string): string;

/** `https://www.cifraclub.com.br/?q=<query codificada>`. A query já deve estar normalizada. */
export function cifraClubSearchTarget(query: string): string;

/**
 * Lê o texto cru da resposta do Jina em modo HTML da página de busca. Nunca lança.
 *
 * O payload RSC aparece como `self.__next_f.push([1,"<literal JS>"])`, com dois níveis de escape:
 * o literal JS (externo) e o JSON dentro dele, onde está `"songs":[...]`. As duas passagens desfazem
 * um nível cada vez. (A versão anterior, que pulava o caractere depois de `\` e também alternava
 * estado de string em `\"`, perdia a contagem com aspa interna no nome: ver teste de aspa ímpar.)
 *
 * PSEUDOCÓDIGO. Para cada ocorrência de PREFIXO = `self.__next_f.push([1,"`, em ordem do texto.
 * Cada passo em try: falha num push -> passa à próxima ocorrência.
 *
 *   PASSAGEM 1 (literal externo, ainda escapado):
 *     i = posição logo depois do `"` do PREFIXO.
 *     enquanto i < fim:
 *       se texto[i] == `\`: i += 2            // pula o caractere escapado seguinte
 *       senão se texto[i] == `"`: fecha; literal = texto[início..i)
 *       senão: i += 1
 *     sem fechamento -> próxima ocorrência.
 *
 *   DECODIFICAÇÃO (um nível):
 *     decodificado = JSON.parse('"' + literal + '"')   // \" vira ", \\ vira \, \uXXXX vira o caractere
 *     erro de parse -> próxima ocorrência.
 *
 *   PASSAGEM 2 (array dentro do texto decodificado; agora as aspas são as do JSON):
 *     k = primeira ocorrência de `"songs":[` em decodificado   // com a aspa antes de songs: `topsongs":[` não casa
 *     sem ocorrência -> próxima ocorrência.
 *     a partir de `[` (em k + len), profundidade = 0, dentroString = falso:
 *       se dentroString:
 *         se char == `\`: pula o próximo char
 *         senão se char == `"`: dentroString = falso
 *       senão:
 *         se char == `"`: dentroString = verdadeiro
 *         senão se char em `[{`: profundidade += 1
 *         senão se char em `]}`: profundidade -= 1; se profundidade == 0: fecha aqui (inclusive)
 *     sem fechamento -> próxima ocorrência.
 *
 *   PARSE E NORMALIZAÇÃO:
 *     arr = JSON.parse(trecho); se não for array -> próxima ocorrência.
 *     cada item exige `name` (string não vazia), `url` (slug) e `artist` com `name` (string não vazia) e `url` (slug).
 *     slug fora de `^[a-z0-9._-]+$` (sem distinção de caixa), ou URL montada que não passa em isCifraClubPageUrl:
 *       o item é descartado e a lista segue.
 *     dedupe pela URL; até MAX_CANDIDATES, na ordem do array. Devolve.
 *
 * Nenhuma ocorrência válida -> [].
 * Limites conhecidos: forma sem o wrapper `self.__next_f.push` ou sem escape não é suportada, cai em [] (R-B1);
 * array partido entre dois `push` também cai em [] (R-B5).
 */
export function parseCifraClubSearch(text: string): CifraClubCandidate[];
```

### 4.3 `apps/web/src/cifraclub/pageSources.ts` (ajustada na Tarefa 6)

```ts
export type PageSourceName = 'jina' | 'allorigins-raw' | 'allorigins-get' | 'codetabs' | 'corsproxy';

export interface PageSource {
  readonly name: PageSourceName;
  /** `primary` é tentada sozinha e primeiro; `fallback` só depois, em corrida. */
  readonly tier: 'primary' | 'fallback';
  /** Cabeçalhos extras da requisição. Só o Jina usa: `X-Return-Format: html`. */
  readonly headers?: Readonly<Record<string, string>>;
  /** URL da fonte para o alvo (já validado). */
  buildUrl(target: string): string;
  /** Lê o corpo como texto. `allorigins-get` devolve JSON com `contents`; lança se não vier string. */
  readBody(res: Response): Promise<string>;
}

/** Jina em modo HTML: fonte principal da busca e da extração. */
export const JINA_SOURCE: PageSource;

/** `[JINA_SOURCE, ...fallbacks]`. */
export const PAGE_SOURCES: readonly PageSource[];
```

| Fonte | Tier | `headers` | `buildUrl(target)` | Corpo |
| --- | --- | --- | --- | --- |
| `jina` | primary | `{ 'X-Return-Format': 'html' }` | `https://r.jina.ai/${target}` | texto (HTML) |
| `allorigins-raw` | fallback | — | `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}` | HTML cru |
| `allorigins-get` | fallback | — | `https://api.allorigins.win/get?url=${encodeURIComponent(target)}` | JSON, campo `contents` |
| `codetabs` | fallback | — | `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(target)}` | HTML cru |
| `corsproxy` | fallback | — | `https://corsproxy.io/?${encodeURIComponent(target)}` | HTML cru |

Os fallbacks são mantidos no código, sem custo extra de implementação, para o caso de algum voltar a funcionar (G1). Os proxies recebem o alvo com `encodeURIComponent`; o Jina recebe a URL crua, como o G1 e a prova testaram.

### 4.4 `apps/web/src/cifraclub/fetchPage.ts` (ajustada na Tarefa 7)

```ts
import { CifraClubError, extractCifraFromResponse, isCifraClubPageUrl } from '@cifras/chords';
import { PAGE_SOURCES, type PageSource, type PageSourceName } from './pageSources';

export interface FetchedPage {
  tone: string | null;
  capo: string | null;
  body: string;            // sempre presente: uma fonte só vence com corpo
  source: PageSourceName;  // quem venceu
}

export interface FetchPageDeps {
  fetch: typeof fetch;
  sources?: readonly PageSource[]; // padrão PAGE_SOURCES
  timeoutMs?: number;              // por fonte; padrão 15_000
}

/**
 * Ordem: (1) fontes `primary`, uma a uma; (2) só se nenhuma venceu, fontes `fallback` em corrida.
 * "Vencer" = a resposta tem cifra, por `extractCifraFromResponse`. URL fora da allowlist -> invalid-url,
 * sem chamada. Nenhuma fonte válida -> unavailable.
 */
export function fetchCifraClubFields(url: string, deps: FetchPageDeps): Promise<FetchedPage>;
```

A única mudança de código em `attempt()`: a requisição passa `headers: src.headers` junto com o `signal`.

### 4.5 `apps/web/src/cifraclub/importCifraClub.ts` (feita, `5f1aacf`; sem mudança de interface)

```ts
/** fetchCifraClubFields + formatCifraClub. Não grava nada e não tem UI. */
export function importCifraClubPage(
  url: string,
  deps: FetchPageDeps,
): Promise<CifraClubText & { url: string; source: PageSourceName }>;
```

### 4.6 `apps/web/src/cifraclub/searchCifraClub.ts` (nova, Tarefa 8b)

```ts
import {
  CifraClubError,
  cifraClubSearchTarget,
  isJinaTargetError,
  normalizeQuery,
  parseCifraClubSearch,
  type CifraClubCandidate,
} from '@cifras/chords';
import { JINA_SOURCE } from './pageSources';

export interface SearchDeps {
  fetch: typeof fetch;
  timeoutMs?: number; // padrão 15_000
}

/**
 * Busca por nome. Esta função não tem fallback: só o Jina, em modo HTML, sozinho.
 * - `normalizeQuery` antes de qualquer chamada (invalid-query);
 * - resposta HTTP não-2xx, erro de rede ou timeout -> `CifraClubError('unavailable', status?)`;
 * - texto com o aviso de erro do Jina (`isJinaTargetError`) -> `unavailable` (R-B2);
 * - resposta sem resultado, ou em formato não reconhecido -> lista vazia (válido, R-B1);
 * - resultados -> `parseCifraClubSearch`.
 * Nada é gravado. Nunca loga a query.
 */
export function searchCifraClub(rawQuery: string, deps: SearchDeps): Promise<CifraClubCandidate[]>;
```

### 4.7 Removidos nesta entrega

- `apps/functions/src/cifraclub/parseCandidates.ts` e `parseCandidates.test.ts` (Tarefa 2): código do Gemini.
- `apps/functions/src/cifraclub/gemini.ts` e `search.ts` (Tarefas 3 e 4 da versão anterior): não são criados.
- `searchCifraClub` como callable em `apps/functions/src/index.ts` e `defineSecret('GEMINI_API_KEY')` (Tarefa 5 da versão anterior): não são criados. `apps/functions` não ganha nenhuma linha nesta entrega.

## 5. Tarefas

Fluxo de cada tarefa: teste primeiro (vermelho), código, teste verde, commit em inglês (Conventional Commits). **Nenhum teste faz rede real:** todo `fetch` é mock tipado. Mocks que não leem os argumentos não declaram parâmetros nomeados (F6): `vi.fn<typeof fetch>(async () => ...)`.

Regra de fixtures (§6.2): sintéticas, sem letra real, sem frase das #209 a #211 nem da Análise da #205, sem frase de outro teste do repositório, sem os nomes reais que apareceram na prova de busca. Capotraste de exemplo: `4ª casa`.

### Tarefa 0: pré-voo (sem código)

Arquivos: nenhum no repositório.

- [x] **G1 (feito):** §1.1. Jina é a única fonte que funcionou.
- [x] **G4 (fechado pela pessoa, 2026-12-30):** §1.2.
- [x] **G4b (fechado pelo orquestrador, 2026-12-30, com dados reais):** `id="chordPage"` existe (confirmado em `legiao-urbana/tempo-perdido/`); `data-anchor="--chord-capo"` existe com valor real (`2ª casa`, confirmado em `isaias-saad/bondade-de-deus/`, música que usa capo); o aviso de erro do Jina **não aparece no modo HTML** contra URL inexistente (corpo sem `id="chordPage"`, sem o texto do aviso, cabeçalhos sem sinal equivalente — ver R-B2 atualizado). Nenhuma letra salva; só nomes de música/artista e atributos HTML.
- [x] **G5 (fechado pelo `frontend-dev`, 2026-12-30, spike real com Playwright):** preflight `OPTIONS` 200 nos dois alvos (cifra e busca), `Access-Control-Allow-Origin` ecoa a origem da página, `Access-Control-Allow-Headers` inclui `x-return-format`; `fetch` resolveu com 200 e corpo legível (`chordPage` presente) nos dois. CORS não bloqueia.
- [ ] **G3 (pessoa, ToS e `robots.txt`):** antes do release (§6.3). Cobre busca e extração.
- G0 e G2 (Gemini e secret): **removidos**, com o Gemini (decisão 9).

### Tarefa 1: `packages/chords`: erro e extração de HTML (feita, `e5f56d8`)

Commit `e5f56d8`. Nada a fazer além da verificação da §8. `cifraclubPage.ts` continua igual; agora é o **extrator principal**.

### Tarefa 1b: extrator de Markdown e combinador (feita, `8cef9c6` e `469cfce`)

Commits `8cef9c6` e `469cfce`. Continua como **reserva** (decisão 8). Sem mudança nesta rodada além da Tarefa 1c.

### Tarefa 1c: guard do aviso do Jina no combinador (`backend-dev`)

Grupo A (backend, serial: T2 → T1c → T4, ordem de §6.1). Depende de 1 e 1b (feitas). **Ainda não implementada:** o `469cfce` só mexeu em `cifraclubMarkdown.ts`.

Arquivos:
- Criar: `packages/chords/src/cifraclubJina.ts`
- Criar: `packages/chords/src/cifraclubJina.test.ts`
- Modificar: `packages/chords/src/cifraclubMarkdown.ts` (importa `isJinaTargetError`; sai a constante local `JINA_TARGET_ERROR`)
- Modificar: `packages/chords/src/cifraclubSource.ts` (guard no topo de `extractCifraFromResponse`)
- Modificar: `packages/chords/src/cifraclubSource.test.ts`
- Modificar: `packages/chords/src/index.ts` (reexport de `isJinaTargetError`)

- [ ] **Teste** (`cifraclubJina.test.ts`):

```ts
import { describe, expect, it } from 'vitest';
import { isJinaTargetError } from './cifraclubJina';

describe('isJinaTargetError', () => {
  it('detecta o aviso no início de uma linha', () => {
    expect(isJinaTargetError('Title: x\nWarning: Target URL returned error 404: Not Found\n')).toBe(true);
  });
  it('não detecta texto comum nem a palavra solta', () => {
    expect(isJinaTargetError('Title: x\n\nUma frase sobre erro e Target URL.')).toBe(false);
  });
});
```

- [ ] **Teste do combinador** (em `cifraclubSource.test.ts`). **Não usar `MD_JINA_TARGET_404`** de `cifraclubMarkdownFixtures.ts`: tem o aviso, mas não tem `chordPage` nem `<pre>`, então não prova nada sobre o guard (o extrator de HTML não acharia cifra nela de qualquer forma). A fixture é local ao teste, sintética, e tem o aviso **seguido de um bloco HTML válido com cifra**, para provar que o guard vence o extrator de HTML:

```ts
const JINA_ERROR_WITH_HTML_CHORDS = [
  'Title: Página Inventada',
  'Warning: Target URL returned error 404: Not Found',
  '<html><body>',
  '  <button type="button" data-anchor="--chord-tone">Dm</button>',
  '  <main id="chordPage"><article>',
  '    <pre><div>[Intro] <b data-chord-name="Dm">Dm</b></div><div>Vento leve pela janela</div></pre>',
  '  </article></main>',
  '</body></html>',
].join('\n');

it('aviso do Jina vence o HTML com cifra: tudo null', () => {
  expect(extractCifraFromResponse(JINA_ERROR_WITH_HTML_CHORDS)).toEqual({ tone: null, capo: null, body: null });
});
```

  Pré-condição do teste: sem o guard, `extractCifraClubPage` acharia o `<pre>` e `tone: 'Dm'`. Se o teste passar sem o guard, a fixture está errada.
- [ ] Rodar e ver a falha.
- [ ] **Código:** `cifraclubJina.ts` com `isJinaTargetError`; `cifraclubMarkdown.ts` passa a importar essa função (comportamento igual, testes existentes continuam verdes); `extractCifraFromResponse` começa com `if (isJinaTargetError(text)) return { tone: null, capo: null, body: null };`.
- [ ] `index.ts`: `export { isJinaTargetError } from './cifraclubJina';`.
- [ ] `npm test -w @cifras/chords` e `npm run typecheck -w @cifras/chords` verdes.
- [ ] Commit: `fix(212): guard jina target-error wrapper in the response combinator`.

### Tarefa 2: remover o parser do Gemini (`backend-dev`)

Grupo A, primeiro na fila do backend. Sem dependência. Substitui a antiga Tarefa 2 (`parseGeminiCandidates`, feita em `e5f56d8`). **Decisão desta rodada:** o parser é específico do formato de resposta do Gemini (`ITEM | Nome | Artista | URL`), que não existe mais. Não é utilitário genérico: nada mais o importa (conferido). Sai.

Arquivos:
- Remover: `apps/functions/src/cifraclub/parseCandidates.ts`
- Remover: `apps/functions/src/cifraclub/parseCandidates.test.ts`

- [ ] Conferir que ninguém mais importa o parser: `git grep -n "parseCandidates\|parseGeminiCandidates" -- apps packages` deve mostrar só os dois arquivos acima.
- [ ] Remover com o comando explícito: `git rm apps/functions/src/cifraclub/parseCandidates.ts apps/functions/src/cifraclub/parseCandidates.test.ts`.
- [ ] Conferir que a pasta `apps/functions/src/cifraclub/` não existe mais.
- [ ] `npm test -w @cifras/functions` e `npm run typecheck -w @cifras/functions` verdes (sem mudança de contagem nos outros testes).
- [ ] Commit: `refactor(212): remove gemini candidate parser`.

### Tarefa 3 e Tarefa 5 (versão anterior): removidas

Cliente do Gemini (`gemini.ts`) e callable `searchCifraClub` com `defineSecret`. Não são criadas. Motivo: decisão 9. `apps/functions/src/index.ts` e `index.exports.test.ts` ficam como estão.

### Tarefa 4: parser da busca (`backend-dev`)

Grupo A, depois da Tarefa 1c (ordem de §6.1). Tecnicamente não depende da 1c (arquivos sem import entre si), mas roda depois dela no mesmo agente porque as duas mexem em `packages/chords/src/index.ts`. Não depende de nenhuma outra tarefa.

Arquivos:
- Criar: `packages/chords/src/__tests__/cifraclubSearchFixtures.ts`
- Criar: `packages/chords/src/cifraclubSearch.test.ts`
- Criar: `packages/chords/src/cifraclubSearch.ts`
- Modificar: `packages/chords/src/index.ts`, com:

```ts
export {
  cifraClubSearchTarget,
  MAX_CANDIDATES,
  MAX_QUERY_LENGTH,
  normalizeQuery,
  parseCifraClubSearch,
} from './cifraclubSearch';
export type { CifraClubCandidate } from './cifraclubSearch';
```

  `CifraClubError` continua reexportado (Tarefa 1); conferir que ainda está lá, porque `searchCifraClub.ts` (Tarefa 8b) importa dele.

- [ ] **Fixture sintética** (`cifraclubSearchFixtures.ts`). O payload é montado pelo próprio teste, na mesma escapagem do Next.js (JSON dentro de string JS), para não depender de texto colado à mão:

```ts
// Payload RSC sintético, na escapagem real (o array `songs` dentro de uma string JS). Nomes inventados.
export function rscSearchPage(songs: unknown[]): string {
  const inner = JSON.stringify({ songs });            // {"songs":[...]}
  const escaped = JSON.stringify(inner).slice(1, -1); // {\"songs\":[...]} (corpo de string JS)
  return `<html><body><script>self.__next_f.push([1,"${escaped}"])</script></body></html>`;
}

export const SONG_A = {
  id: 1,
  name: 'Canção Inventada',
  url: 'cancao-inventada',
  artist: { id: 10, name: 'Banda Fictícia', url: 'banda-ficticia' },
};
export const SONG_B = {
  id: 2,
  name: 'Outra Faixa',
  url: 'outra-faixa',
  artist: { id: 11, name: 'Grupo Imaginário', url: 'grupo-imaginario' },
};
export const SONG_BAD_SLUG = {
  id: 3,
  name: 'Faixa Torta',
  url: 'faixa torta', // espaço: fora do padrão de slug, descartada
  artist: { id: 12, name: 'Banda Fictícia', url: 'banda-ficticia' },
};
```

- [ ] **Teste** (`cifraclubSearch.test.ts`), o essencial:

```ts
import { describe, expect, it } from 'vitest';
import { parseCifraClubSearch, normalizeQuery, cifraClubSearchTarget, MAX_CANDIDATES } from './cifraclubSearch';
import { CifraClubError } from './cifraclubErrors';
import { SONG_A, SONG_B, SONG_BAD_SLUG, rscSearchPage } from './__tests__/cifraclubSearchFixtures';

describe('parseCifraClubSearch', () => {
  it('lê o array songs e monta a URL da página com artista/música', () => {
    expect(parseCifraClubSearch(rscSearchPage([SONG_A, SONG_B]))).toEqual([
      { title: 'Canção Inventada', artist: 'Banda Fictícia', url: 'https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/' },
      { title: 'Outra Faixa', artist: 'Grupo Imaginário', url: 'https://www.cifraclub.com.br/grupo-imaginario/outra-faixa/' },
    ]);
  });
  it('descarta o item com slug fora do padrão e segue com os outros', () => {
    expect(parseCifraClubSearch(rscSearchPage([SONG_BAD_SLUG, SONG_A]))).toHaveLength(1);
  });
  it('colchete balanceado dentro de nome não quebra a leitura', () => {
    const tricky = { ...SONG_A, id: 4, name: 'Canção [ao vivo] Inventada', url: 'cancao-ao-vivo' };
    expect(parseCifraClubSearch(rscSearchPage([tricky]))[0]?.title).toBe('Canção [ao vivo] Inventada');
  });
  it('aspa ímpar dentro do nome não derruba a leitura (contraexemplo da versão anterior)', () => {
    const odd = { ...SONG_A, id: 5, name: 'Ela disse "oi [ao vivo]', url: 'ela-disse-oi' };
    const out = parseCifraClubSearch(rscSearchPage([odd, SONG_B]));
    expect(out.map((c) => c.title)).toEqual(['Ela disse "oi [ao vivo]', 'Outra Faixa']);
  });
  it('colchete e chave desbalanceados dentro de string são ignorados pelo recorte', () => {
    const unbalanced = { ...SONG_A, id: 6, name: 'Faixa } com [ aberta {', url: 'faixa-aberta' };
    const out = parseCifraClubSearch(rscSearchPage([unbalanced, SONG_B]));
    expect(out.map((c) => c.title)).toEqual(['Faixa } com [ aberta {', 'Outra Faixa']);
  });
  it('sem o array songs, lista vazia (válido)', () => {
    expect(parseCifraClubSearch('<html>sem nada</html>')).toEqual([]);
  });
  it('array vazio é lista vazia', () => {
    expect(parseCifraClubSearch(rscSearchPage([]))).toEqual([]);
  });
  it('payload truncado não lança e devolve lista vazia', () => {
    const truncated = 'self.__next_f.push([1,"{\\"songs\\":[{\\"id\\":1,\\"na';
    expect(() => parseCifraClubSearch(truncated)).not.toThrow();
    expect(parseCifraClubSearch(truncated)).toEqual([]);
  });
  it('chave que termina em songs não casa (topsongs)', () => {
    const decoy = rscSearchPage([SONG_A]).replace('songs', 'topsongs');
    expect(parseCifraClubSearch(decoy)).toEqual([]);
  });
  it('dedupe pela URL: [SONG_A, SONG_A, SONG_B] dá 2 itens', () => {
    expect(parseCifraClubSearch(rscSearchPage([SONG_A, SONG_A, SONG_B]))).toHaveLength(2);
  });
  it('limite de MAX_CANDIDATES: mais itens distintos que o máximo são cortados', () => {
    const many = Array.from({ length: MAX_CANDIDATES + 5 }, (_, i) => ({ ...SONG_A, id: 100 + i, url: `m-${i}` }));
    expect(parseCifraClubSearch(rscSearchPage(many))).toHaveLength(MAX_CANDIDATES);
  });
});

describe('normalizeQuery', () => {
  it('tira espaços das pontas e colapsa o do meio', () => {
    expect(normalizeQuery('  Canção   inventada ')).toBe('Canção inventada');
  });
  it('menos de 2 caracteres é invalid-query', () => {
    expect(() => normalizeQuery(' a ')).toThrow(CifraClubError);
  });
  it('mais de 100 caracteres é invalid-query', () => {
    expect(() => normalizeQuery('x'.repeat(101))).toThrow(CifraClubError);
    try {
      normalizeQuery('x'.repeat(101));
    } catch (e) {
      expect(e).toMatchObject({ code: 'invalid-query' });
    }
  });
});

describe('cifraClubSearchTarget', () => {
  it('codifica a query no parâmetro q da raiz do domínio', () => {
    expect(cifraClubSearchTarget('A & B')).toBe('https://www.cifraclub.com.br/?q=A%20%26%20B');
  });
});
```


- [ ] Rodar e ver a falha.
- [ ] **Código:** `cifraclubSearch.ts` conforme §4.2e, com as duas passagens (literal do `push`, depois `"songs":[` no texto decodificado) e o `try` em cada passo. `normalizeQuery` é o mesmo código da antiga Tarefa 4 (trim, colapsa, faixa 2–100), agora em `packages/chords`. O parser não usa `classifyLine` nem regex sobre o HTML inteiro: só o recorte do `songs`.
- [ ] Os testes de aspa ímpar e de colchete desbalanceado precisam passar **com o código novo**. Se algum falhar, o problema é no algoritmo de §4.2e, não no teste: parar e avisar o orquestrador.
- [ ] `npm test -w @cifras/chords` e `npm run typecheck -w @cifras/chords` verdes.
- [ ] Commit: `feat(212): parse cifraclub search results from the rsc payload`.

### Tarefa 6: fontes de página no navegador (`frontend-dev`)

Grupo A-web. Não depende de nada. Ajusta código que já existe (`5f1aacf`).

Arquivos:
- Modificar: `apps/web/src/cifraclub/pageSources.ts`
- Modificar: `apps/web/src/cifraclub/pageSources.test.ts`

- [ ] **Teste** (ajustar `pageSources.test.ts`):
  - `PAGE_SOURCES` tem as cinco fontes, com o Jina primeiro e como única primária;
  - `JINA_SOURCE.headers` é exatamente `{ 'X-Return-Format': 'html' }`;
  - as quatro fallbacks **não** têm `headers`;
  - `buildUrl` de cada fonte, como antes (o Jina recebe o alvo cru);
  - `readBody` de `allorigins-get` e dos demais, como antes.
- [ ] Rodar e ver a falha.
- [ ] **Código:** extrair `JINA_SOURCE` (com `headers`); `PAGE_SOURCES = [JINA_SOURCE, ...fallbacks]`.
- [ ] Testes verdes; typecheck do `apps/web`.
- [ ] Commit: `feat(212): request jina html mode through a source header`.

### Tarefa 7: corrida e fallback no navegador (`frontend-dev`)

Grupo B-web (serial, depois da Tarefa 6 e da Tarefa 1c). Depende de 1c e 6. **Primeira tarefa que manda o header `X-Return-Format` numa chamada real** (a T6 só declara o dado da fonte). Por isso **não mergear antes de G4b e G5** (G5 = CORS com preflight, dono `frontend-dev`, §6.3).

Arquivos:
- Modificar: `apps/web/src/cifraclub/fetchPage.ts` (passa `headers` ao `fetch`)
- Modificar: `apps/web/src/cifraclub/fetchPage.test.ts`
- Substituir: `apps/web/src/cifraclub/__fixtures__/jina.ts` (HTML sintético; Markdown fica como reserva)
- **Não** mexer em `apps/web/src/cifraclub/__fixtures__/page.ts`. Decisão: o atributo `data-chord-content="true"` no `<pre>` só aparece na fixture do Jina (`JINA_HTML`), que espelha a saída observada em G4. O extrator (`cifraclubPage.ts`) não lê esse atributo (usa `id="chordPage"` e o primeiro `<pre>` depois dele), então não é critério de teste. Fica como está.

Sem `AbortSignal.any` nem `AbortSignal.timeout` (F11).

- [ ] **Fixtures** (sintéticas, sem letra real; a estrutura copia a prova de §1.2 e não traz texto da prova):

```ts
// __fixtures__/jina.ts: HTML inventado, no formato do Jina em modo HTML. Sem letra real.
export const JINA_HTML = `<html><body>
  <button type="button" data-anchor="--chord-tone">Dm</button>
  <button type="button" data-anchor="--chord-capo">4ª casa</button>
  <main id="chordPage"><article>
    <pre data-chord-content="true"><div>[Intro] <b data-chord-name="Dm">Dm</b>  <b data-chord-name="Gm7">Gm7</b></div><div>Vento leve pela janela</div></pre>
  </article></main>
</body></html>`;

// Reserva (Markdown do Jina, quando o header é ignorado). Sem letra real.
export const JINA_MARKDOWN = [
  'Title: Música Inventada - Banda Fictícia',
  '',
  'Markdown Content:',
  '**Tom:** Dm',
  '**Capotraste:** 4ª casa',
  '',
  '\\[Intro\\] Dm  Gm7',
  '',
  '    Dm            Gm7',
  'Vento leve pela janela',
  '',
  'Composição: Autor Inventado',
].join('\n');

// R-P7: Markdown com acordes colados na linha da letra (formato sem o header). Documentar, não aprovar.
export const JINA_MARKDOWN_GLUED = [
  'Title: Música Inventada - Banda Fictícia',
  '',
  'Markdown Content:',
  '\\[Intro\\] Dm  Gm7 Vento leve pela janela',
].join('\n');
```

- [ ] **Teste** (`fetchPage.test.ts`, mock tipado, sem parâmetros não usados):
  - o Jina vence sozinho com `JINA_HTML`: `source: 'jina'`, `tone: 'Dm'`, `capo: '4ª casa'`, `body` com `[Intro]`; `fetch` chamado uma vez;
  - **asserção que muda:** a checagem de `'[Intro] Dm  Gm7'` (hoje no `body` cru, por volta da linha 48) vira `'[Intro]'`. Motivo: com o Jina em modo HTML, o `body` cru é innerHTML (`[Intro] <b data-chord-name="Dm">Dm</b>…`), e a string de texto puro não aparece mais. A checagem do texto final fica com `formatCifraClub`, em `importCifraClub.test.ts` (Tarefa 8);
  - **header (sem mudar o helper `source(...)`):** o teste usa `PAGE_SOURCES` real, sem `sources` no `deps`, com `fetch` injetado que devolve `JINA_HTML` na primeira chamada. Asserção: `(f.mock.calls[0]![1] as RequestInit).headers` é `toEqual({ 'X-Return-Format': 'html' })`. O helper `source(name, tier, body)` continua sem `headers`, porque só serve às fontes falsas dos testes de corrida, que não precisam do header;
  - reserva: Jina devolve `JINA_MARKDOWN` (sem o header, simulado pelo fonte falso): ainda vence, `source: 'jina'`;
  - **R-P7 (gate com critério concreto):** com `JINA_MARKDOWN_GLUED`, o teste **afirma** a separação, sobre `FetchedPage.body` (o corpo extraído, antes de `formatCifraClub`):
    - existe uma linha que tem `Dm` e `Gm7` e **não** tem `Vento`;
    - existe uma linha que tem `Vento leve` e **não** tem `Dm` nem `Gm7`.
    Passa: a degradação não acontece com esse texto. Falha: a linha de acordes ficou colada na letra, que é o R-P7 de verdade. Nesse caso a Tarefa 7 **para** e a decisão volta à pessoa (aceitar a degradação ou trocar o extrator). A tarefa não decide sozinha.
    Por que não "body não é `null`": `classifyLine` trata `[Intro]` como linha de seção, então o body nunca sai `null` com esse fixture, e o gate não discriminaria nada;
  - corrida das fallbacks, cancelamento, timeout do Jina, erro de leitura, `unavailable` e `invalid-url`: como antes, trocando `JINA_MARKDOWN` por `JINA_HTML` onde o teste pedia o Jina válido.
- [ ] Rodar e ver a falha.
- [ ] **Código:** em `attempt()`, a chamada vira `fetchFn(src.buildUrl(url), { signal: own.signal, headers: src.headers })`. O resto segue o código de §4.4, que já existe.
- [ ] Testes verdes; typecheck do `apps/web`.
- [ ] Commit: `feat(212): send jina html header in the page fetch`.

### Tarefa 8: importação (`frontend-dev`)

Grupo B-web, depois da Tarefa 7. **Não mergear antes de G5** (CORS com preflight do header, §6.3).

Arquivos:
- Modificar: `apps/web/src/cifraclub/importCifraClub.test.ts`
- Modificar (se preciso): `apps/web/src/cifraclub/importCifraClub.ts` (sem mudança de interface)

- [ ] **Teste:** o caso "pelo Markdown do Jina" vira "pelo HTML do Jina" (fixture `JINA_HTML`); manter o caso da fallback (`codetabs`, HTML). Mesmas asserções: `out.url`, `out.source`, `out.text` com `Tom: Dm\nCapotraste: 4ª casa`, `[Intro]`, `warnings` vazio.
- [ ] Rodar e ver a falha (se a fixture mudou o texto de saída) e depois verde.
- [ ] Commit: `test(212): cover jina html import through the formatted output`.

### Tarefa 8b: busca no navegador (`frontend-dev`)

Grupo B-web, depois da Tarefa 8. Depende da Tarefa 1c (`isJinaTargetError`), da Tarefa 4 (parser em `@cifras/chords`) e da Tarefa 6 (`JINA_SOURCE`). **Não mergear antes de G5** (mesmo preflight, agora na página de busca). O parser é o do pacote (§4.2e): não há parser próprio no navegador, então a correção do algoritmo vale aqui sem nada a mais.

Arquivos:
- Criar: `apps/web/src/cifraclub/searchCifraClub.test.ts`
- Criar: `apps/web/src/cifraclub/searchCifraClub.ts`

- [ ] **Teste** (mock tipado de `fetch`, sem rede):

```ts
import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import { searchCifraClub } from './searchCifraClub';

// Payload sintético, na mesma escapagem do Next.js (ver fixture da Tarefa 4).
const PAGE_WITH_ONE = '<script>self.__next_f.push([1,"{\\"songs\\":[{\\"id\\":1,\\"name\\":\\"Canção Inventada\\",\\"url\\":\\"cancao-inventada\\",\\"artist\\":{\\"id\\":10,\\"name\\":\\"Banda Fictícia\\",\\"url\\":\\"banda-ficticia\\"}}]}"])</script>';

function fakeFetch(res: { ok?: boolean; status?: number; text?: string } = {}) {
  return vi.fn<typeof fetch>(async () => ({
    ok: res.ok ?? true,
    status: res.status ?? 200,
    text: async () => res.text ?? PAGE_WITH_ONE,
  }) as unknown as Response);
}

describe('searchCifraClub', () => {
  it('pede o alvo de busca ao Jina com X-Return-Format: html e devolve os candidatos', async () => {
    const f = fakeFetch();
    const out = await searchCifraClub('  Canção   Inventada ', { fetch: f });
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe(`https://r.jina.ai/https://www.cifraclub.com.br/?q=${encodeURIComponent('Canção Inventada')}`);
    expect((init as RequestInit).headers).toMatchObject({ 'X-Return-Format': 'html' });
    expect(out).toEqual([{ title: 'Canção Inventada', artist: 'Banda Fictícia', url: 'https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/' }]);
  });
  it('query inválida não chama o fetch', async () => {
    const f = fakeFetch();
    await expect(searchCifraClub(' a ', { fetch: f })).rejects.toMatchObject({ code: 'invalid-query' });
    expect(f).not.toHaveBeenCalled();
  });
  it('HTTP não-2xx vira unavailable com status', async () => {
    await expect(searchCifraClub('abc', { fetch: fakeFetch({ ok: false, status: 503 }) }))
      .rejects.toMatchObject({ code: 'unavailable', status: 503 });
  });
  it('aviso de erro do Jina vira unavailable, não lista vazia (R-B2)', async () => {
    const warn = 'Title: x\nWarning: Target URL returned error 403: Forbidden\n' + PAGE_WITH_ONE;
    await expect(searchCifraClub('abc', { fetch: fakeFetch({ text: warn }) })).rejects.toBeInstanceOf(CifraClubError);
  });
  it('página sem resultado é lista vazia', async () => {
    await expect(searchCifraClub('abc', { fetch: fakeFetch({ text: '<html></html>' }) })).resolves.toEqual([]);
  });
  it('erro de rede vira unavailable sem status', async () => {
    const f = vi.fn<typeof fetch>(async () => { throw new TypeError('fetch failed'); });
    await expect(searchCifraClub('abc', { fetch: f })).rejects.toMatchObject({ code: 'unavailable', status: undefined });
  });
});
```

- [ ] **Código:**
  - `normalizeQuery` antes de qualquer chamada;
  - `AbortController` + `setTimeout(timeoutMs ?? 15_000)`, com `clearTimeout` em `finally`;
  - `fetch(JINA_SOURCE.buildUrl(cifraClubSearchTarget(query)), { signal, headers: JINA_SOURCE.headers })`;
  - `!res.ok` -> `CifraClubError('unavailable', res.status)`; erro de rede ou abort -> `CifraClubError('unavailable')`;
  - `isJinaTargetError(text)` -> `unavailable`; senão `parseCifraClubSearch(text)`.
- [ ] Testes verdes; typecheck do `apps/web`.
- [ ] Commit: `feat(212): search cifraclub by name through the jina html source`.

### Tarefa 9: documentação (`backend-dev`)

Grupo F. Depois das Tarefas 4, 8 e 8b.

Arquivos: `docs/sistema.md`.

Estado de partida: **300 linhas**, o alvo do arquivo (F17). **Reconferido em 2026-12-30** contra a base atual da branch (HEAD `d1be1eb`, com `origin/main` mesclada) e contra `origin/main`: 300 linhas nas duas, e nenhuma menção a Gemini, secret ou cifraclub. Antes de escrever, o `backend-dev` reconfere de novo (`git show HEAD:docs/sistema.md | wc -l`), porque a base pode ter andado.

- [ ] Antes de escrever, escolher no próprio `docs/sistema.md` seções com texto redundante ou desatualizado, e enxugar **pelo menos o mesmo número de linhas** que a Tarefa 9 acrescenta. Mesmo PR.
- [ ] Se não houver corte limpo, aceitar o excesso e justificar no corpo do PR.
- [ ] Em "Functions e jobs": **nada novo** (não há Cloud Function nesta entrega). Não citar `searchCifraClub` como Function.
- [ ] Em "Limites conhecidos e pendências": a busca e a extração rodam no navegador, pelo Jina Reader em modo HTML (serviço gratuito de terceiros, sem contrato, sem chave; ponto único de falha hoje); os proxies de reserva da extração hoje falham; a busca depende do formato da página do Cifra Club (sem aviso de mudança); R8, termos de uso e `robots.txt` do Cifra Club, não verificados.
- [ ] Commit: `docs(212): document browser-side cifraclub search and extraction`.

## 6. Ordem, paralelismo e gates

### 6.1 Grupos

| Grupo | Tarefas | Quem | Depende de | Pode começar? |
| --- | --- | --- | --- | --- |
| 0 | G4b (pessoa), G5 (`frontend-dev`, ampliado), G3 (pessoa) | pessoa / `frontend-dev` | nada | **sim, agora** |
| A (backend, em série) | T2 (remover parser do Gemini) → T1c (guard do Jina) → T4 (parser da busca) | `backend-dev` | T1 e T1b (feitas) | **sim, agora** |
| A-web | T6 (`pageSources`, header do Jina) | `frontend-dev` | nada | **sim, agora** |
| B-web (em série) | T7 (`fetchPage`) → T8 (importação) → T8b (busca) | `frontend-dev` | T1c e T6 (T7); T1c, T4 e T6 (T8b) | depois de A e A-web |
| F | T9 (docs) | `backend-dev` | T4, T8, T8b | por último |

**Ordem da trilha backend (decisão desta rodada):** T2 → T1c → T4. A ordem é a da tabela e vale nas duas seções (a Tarefa 1c e a Tarefa 4 dizem o mesmo). A T4 não depende tecnicamente da T1c (arquivos sem import entre si), mas roda depois dela porque as duas mexem em `packages/chords/src/index.ts`. A T8b depende das duas (T1c para `isJinaTargetError`, T4 para o parser), por isso ambas têm de estar prontas antes dela.

Resumo: o backend não espera a web e a web não espera o backend para começar. T8b depende de T1c, T4 e T6. G4b e G5 não bloqueiam a implementação; bloqueiam o merge de **T7, T8 e T8b** (G4b e G5 na T7; G5 na T8 e na T8b).

Conflito de arquivo: `packages/chords/src/index.ts` é tocado pela Tarefa 1c e pela Tarefa 4. Mesmo agente, em série. `apps/web` não recebe tela nem rota. `apps/functions` só perde o parser (T2): nenhuma linha nova.

### 6.2 Fixtures e direitos autorais

- Todas as fixtures são **sintéticas**: nomes inventados, acordes de exemplo, payload de busca montado pelo teste. Nada copiado de cifra real.
- **Nenhuma resposta real do Jina, do Cifra Club ou do Gemini é salva no repositório.** A prova de §1 e a saída do G4b não entram em arquivo versionado.
- Os nomes reais que apareceram na prova de busca (nome de música e artista de catálogo público) **não entram em fixture**: o padrão do projeto é nome inventado (§6.2 da versão anterior).
- Capotraste de exemplo: `4ª casa` (sem ocorrência em `origin/main`; `1ª casa` já existe em `cifraclubCapo.test.ts`, F5).
- Antes de cada commit de teste, rodar `git grep -n -i -F "<trecho>" origin/main -- packages apps e2e` para cada frase nova. Se aparecer em outro lugar, trocar a frase.
- Pendência 1 da Análise da #205 (letra real em `cifraclubLines.test.ts`): não é corrigida aqui.

### 6.3 Gates

- **G1 (feito):** §1.1. Jina é a única fonte que funcionou; os proxies HTML falharam.

- **G4 (fechado pela pessoa, 2026-12-30):** estrutura do HTML do Jina em modo HTML, com a prova de §1.2. Não reabre.

- **G4b (fechado pelo orquestrador, 2026-12-30, com dados reais — não com a #205-eduardo-e-monica, que 404):** os três comandos, contra URLs reais (`id="chordPage"` e `data-anchor="--chord-capo"` testados em músicas reais do catálogo público, sem letra salva; o terceiro contra uma URL inexistente):

  ```
  id="chordPage"                         (confirmado: legiao-urbana/tempo-perdido/)
  data-anchor="--chord-capo" ...>2ª casa (confirmado: isaias-saad/bondade-de-deus/, música com capo real)
  (vazio: o aviso "Warning: Target URL returned error" não aparece no modo HTML)
  ```

  Resultado: `extractCifraClubPage` não muda — a estrutura bate exatamente. O aviso de erro não aparece no modo HTML (diferente do Markdown): o guard da Tarefa 1c fica como defensivo, e R-B2 foi atualizado (§3.5) para refletir que "zero resultados" e "Cifra Club não respondeu bem" ficam indistinguíveis na busca, por ora — aceito, não bloqueia.

- **G5 (fechado pelo `frontend-dev`, 2026-12-30): CORS com preflight, a partir do navegador.** Spike real com Chromium headless (Playwright do projeto), página servida numa origem própria (`http://127.0.0.1:<porta>/`), script fora do repositório, removido ao final. Dois alvos: (a) a página de cifra `legiao-urbana/tempo-perdido/`; (b) a busca `?q=tempo+perdido`. **Resultado:** preflight `OPTIONS` 200 nos dois, `Access-Control-Allow-Origin` ecoa a origem da página, `Access-Control-Allow-Headers` inclui `x-return-format`; o `fetch` (um `GET` por alvo) resolveu com status 200 e corpo legível (~399 mil e ~335 mil caracteres, `chordPage` presente nos dois) — não houve rejeição por CORS. **Não reabre.** Checklist original, para referência:
  - o preflight `OPTIONS`: status (200 ou 204), `Access-Control-Allow-Origin` (cobre a origem da página), `Access-Control-Allow-Headers` (inclui `x-return-format`);
  - se o corpo da resposta `GET` é legível pelo `fetch` (não bloqueado por CORS) e se contém a estrutura esperada;
  - no máximo 2 requisições `GET` por alvo (o preflight conta à parte).
  **Critério:** preflight e leitura ok nos dois alvos. Se o preflight falhar, **parar** as Tarefas 7, 8 e 8b e voltar à pessoa: o header não pode ser enviado pelo navegador, e a alternativa (Markdown sem header, com R-P7) muda a decisão 8. Antes do merge das Tarefas 7, 8 e 8b.
  **Resultado:** o `frontend-dev` devolve o resultado observado (status do preflight, headers de CORS, leitura do corpo, por alvo) no relatório dele, ao orquestrador. O agente **não escreve na issue**: quem registra na Análise da #212 é o orquestrador, como toda etapa (AGENTS.md, "Análise Agêntica").

- **G3 (pessoa): ToS e `robots.txt` do Cifra Club, antes do release.** A pessoa verifica os termos de uso e o `robots.txt` do Cifra Club, que cobrem **busca e extração** (as duas usam o Jina contra o Cifra Club). Registra o resultado na Análise da #212. Não bloqueia a implementação. Não bloqueia o PR direto para `main`, mas bloqueia o release.

## 7. Passos manuais da pessoa

**Sem chave, sem secret, sem API para ativar.** O Gemini saiu, e o Jina não exige chave. O agente não mexe em console, não roda `secrets:set` e não cria credencial.

- ~~P1. Conferir G4b~~ — **feito pelo orquestrador (§6.3), com dados reais.**
- **P1 (era P2). Verificar G3 (§6.3):** termos de uso e `robots.txt` do Cifra Club; registrar o resultado na Análise da #212. Único passo manual pendente.
- ~~Pergunta P-Q1, gatilho 2~~ — **respondida: só quem tem ministério, checagem na tela da #215.**

## 8. Verificação antes do PR final

- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` verdes na raiz. (O lint cobra argumento não usado: mocks sem parâmetros nomeados não usados, F6.)
- [ ] `npm run test:harness` verde (não mexe em `.claude/`, mas o hook exige).
- [ ] Nenhuma Rule muda: `git diff --stat origin/main -- firestore.rules storage.rules` vazio.
- [ ] Nenhuma trava mexida: `git diff --stat origin/main -- firebase.json .github AGENTS.md CLAUDE.md .claude` vazio.
- [ ] Sem Gemini nem secret no código: `git grep -n -i "gemini\|GEMINI_API_KEY\|defineSecret" -- apps packages` sem resultado. `apps/functions/src/cifraclub/` não existe mais.
- [ ] Nenhuma chave no código (nenhuma chave de API nova, em lugar nenhum).
- [ ] Nenhum arquivo com letra real, resposta real salva ou frase de outro teste (§6.2).
- [ ] **Tarefas já feitas (`e5f56d8`, `8cef9c6`, `469cfce`, `5f1aacf`):** conferir que `cifraclubPage.ts` cumpre §4.2 e que o combinador cumpre §4.2c com o guard da Tarefa 1c.
- [x] G4b fechado e registrado na Análise da #212 (§6.3).
- [x] G5 (`frontend-dev`, 2026-12-30): preflight e leitura ok nos dois alvos. Fechado; registrado pelo orquestrador na Análise da #212.
- [ ] G3 (pessoa): registrado antes do release (não bloqueia o PR).
- [x] P-Q1 respondida (2026-12-30: só quem tem ministério) — registrar na Análise para a #215 aplicar.
- [ ] PR direto para `main` (§3.2) com o corpo em pt-BR: `Parte de #205`, `Resolve #212`. O que muda: busca e extração no navegador, pelo Jina em modo HTML; sem Cloud Function, sem chave, sem secret; parser da busca; remoção do parser do Gemini. O que a pessoa deve conferir: G3 registrado antes do release. Avisos: Jina como ponto único de falha, R8, R-B1 (formato da busca), R-P7 (header do Jina) e a restrição de acesso da busca (P-Q1) a implementar na #215.

## 9. Decisões registradas

Todas as decisões desta rodada estão registradas. A pergunta em aberto é P-Q1 (gatilho 2), que não bloqueia esta entrega.

| # | Tema | Decisão | Situação | Consequência no plano |
| --- | --- | --- | --- | --- |
| 1 | Chromium | Descartado. | Vigente | Histórico da versão anterior (sem Chromium em nenhuma tarefa) |
| 2 | Busca por Cloud Function e secret `GEMINI_API_KEY` | Substituída pela 9. | **Substituída** (2026-12-30) | §4.7, Tarefas 3 e 5 removidas |
| 3 | Guard `requireCatalogContributor` na busca | Não há mais guard na busca. Continua em uso por `discardUpload`. | **Substituída** (2026-12-30); reabre gatilho 2 | §3.3, P-Q1 |
| 4 | Jina Reader como fonte | Volta para a cadeia, agora em **modo HTML** (decisão 8). | Vigente, com mudança | §4.3, §3.4 |
| 5 | Plano do Gemini API (gratuito ou pago) | Gemini abandonado. | **Substituída** pela 9 | §1.4, sem P1 a P5 |
| 6 | R8 (ler o Cifra Club por terceiros) | Aceito por agora. Verificação de termos e `robots.txt` antes do release (G3), cobre busca e extração. | Vigente | §3.5, G3 |
| 7 | Ordem da extração | Jina sozinho e primeiro; proxies em corrida só se ele falhar. | Vigente (a busca não usa proxies, decisão 10) | §2, §4.4, Tarefa 7 |
| 8 | **Jina em modo HTML como fonte principal** | `X-Return-Format: html` no Jina, extrator de HTML primeiro; Markdown e proxies viram reserva. Fecha G4 (com ressalva G4b). **Decisão da pessoa, em 2026-12-30, confirmada por pergunta direta ("Recomendado").** | Vigente | §1.2, §3.4, Tarefas 6 e 7, G4b, G5 |
| 9 | **Gemini abandonado de vez para a busca** | Cota gratuita deu 429 em 7 modelos testados com a chave da pessoa. Busca passa a ser a URL de busca do Cifra Club pelo Jina em modo HTML. Fecha G0 e G2 (deixam de existir). Remove R-G1 a R-G7 e P1 a P5. **Decisão da pessoa, em 2026-12-30, confirmada por pergunta direta ("Recomendado").** | Vigente | §1.4, §3.5, §4.6, Tarefas 2, 4 e 8b |
| 10 | Busca sem proxies | A busca usa só o Jina. Os proxies não renderizam a busca e não foram testados para isso. **Decisão técnica desta etapa, registrada para revisão.** | Vigente | §2, §4.6 |
| 11 | Parser da busca lê o array `songs` do payload RSC, na forma escapada | Forma sem escape não é suportada (cai em lista vazia). Scanner em duas passagens (§4.2e), após bug de aspa interna confirmado por teste real. **Decisão técnica desta etapa, registrada para revisão.** | Vigente (algoritmo corrigido em 2026-12-30) | §4.2e, R-B1, R-B5 |
| 12 | `parseCandidates.ts` (parser do Gemini) | Removido (Tarefa 2). É específico do formato do Gemini e não tem outro uso. **Decisão técnica desta etapa, registrada para revisão.** | Vigente | Tarefa 2 |
| 13 | Aviso de erro do Jina na busca | **G4b conferido (2026-12-30): o aviso não aparece no modo HTML.** O guard continua no código, defensivo (se o Jina voltar a emitir o aviso em HTML, vira `unavailable`); mas o caminho esperado para "Cifra Club não respondeu bem" na busca é a lista vazia de R-B1, não `unavailable` — não há hoje como distinguir os dois casos. Parser continua sem lançar. | Vigente, com a ressalva acima | §4.6, R-B2 |
| 14 | Gatilho 2 (quem pode buscar) | **Respondida (2026-12-30): só quem tem ministério**, checagem na tela da #215. | Fechado (P-Q1) | §3.3 |

## 10. Registro das mudanças

Esta versão substitui a de 2026-12-30 da mesma manhã (que previa Gemini e Cloud Function).

| Item | Situação |
| --- | --- |
| Gemini (cliente, grounding, endpoint, modelo) | **Removido** (decisão 9). G0 removido |
| Cloud Function `searchCifraClub`, `defineSecret`, `requireCatalogContributor` na busca | **Removidos** (decisão 9). Guard continua em `discardUpload` |
| Secret `GEMINI_API_KEY`, passos P1 a P5 | **Removidos** (decisão 9). G2 removido |
| R-G1 a R-G7 (riscos do Gemini) | **Removidos.** Substituídos por R-B1 a R-B4 (busca), para não reaproveitar números |
| R-S (injeção de prompt) | **Removido**: não há mais LLM no caminho |
| `parseCandidates.ts` (parser do Gemini) | **Removido** (Tarefa 2, decisão 12) |
| Busca por nome | **Nova**: `cifraclubSearch.ts` (parser e normalização em `packages/chords`), `searchCifraClub.ts` (navegador, Jina em modo HTML) |
| Jina Reader (extração) | Passa a pedir **modo HTML** (`X-Return-Format: html`), decisão 8 |
| Extrator de Markdown e combinador | **Viram reserva.** Combinador ganha o guard do aviso do Jina (Tarefa 1c) |
| `pageSources.ts` | Ganha `headers` por fonte e `JINA_SOURCE`; `fetchPage.ts` passa o header |
| G4 | **Fechado** com a prova de 2026-12-30; **G4b também fechado** (mesmo dia, pelo orquestrador, com dado real) |
| G5 (CORS) | **Ampliado**: inclui preflight do header `X-Return-Format` e a página de busca |
| G3 (R8, ToS e `robots.txt`) | Continua pendente antes do release; cobre busca e extração |
| R-P5 (formato do Jina) | **Fechado** (estrutura, decisão 8, e G4b, com dado real) |
| R-P6 (CORS) | Ampliado: preflight do header |
| R-P7 (header ignorado pelo Jina) | **Novo.** Gate da Tarefa 7 virou asserção concreta (linha de acordes separada da letra), não "body não é null" |
| R-B5 (`songs` partido entre dois `push`) | **Novo**, aceito, não bloqueia |
| Scanner de `songs` (§4.2e) | **Reescrito** em duas passagens: decodifica o literal do `push`, depois varre `"songs":[` no texto decodificado. Versão anterior tinha bug com aspa interna |
| Tarefa 1c | Ainda não implementada no código. Teste do combinador com fixture própria (aviso + HTML com cifra), não `MD_JINA_TARGET_404` |
| Ordem da trilha backend | T2 → T1c → T4 (§6.1), e T8b depende de T1c, T4 e T6 |
| G5 | Dono `frontend-dev`; bloqueia 7, 8 e 8b; resultado registrado pelo orquestrador |
| `docs/sistema.md` (Tarefa 9) | Reconferido: 300 linhas, sem menção a Gemini, secret ou cifraclub (2026-12-30) |
| Gatilho 2 | **Reaberto e respondido**: só quem tem ministério (P-Q1) |
| Gatilho 3 (custo) | Não há custo de GCP novo nesta entrega |
| `docs/sistema.md` (Tarefa 9) | Não cita Gemini nem secret; sem entrada de Function |
| Base e PR | Direto para `main`, sem estágio `develop` (§3.2) |
