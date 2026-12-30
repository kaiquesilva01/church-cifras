# Buscar e extrair cifra do Cifra Club: plano de implementação (#212)

> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos (§6). Cada tarefa começa pelo teste (TDD). Passos com checkbox (`- [ ]`) para acompanhamento. **Nenhum passo deste plano faz deploy:** produção só muda pelo merge direto em `main`, feito pelo orquestrador com as travas. Os passos manuais da pessoa estão em §7.

**Goal:** dar à entrega de importação (#215) duas operações: (1) **buscar por nome** no Cifra Club e devolver candidatos (nome, artista, link); (2) **obter a página** de um candidato escolhido e devolver tom, capotraste e corpo, pelo mesmo `formatCifraClub` das #209 a #211. Esta entrega **não grava nada** (#214) e **não tem tela** (#215).

**Architecture:** três partes, sem nenhuma chamada do servidor ao Cifra Club:

- `packages/chords` (puro, sem I/O, compartilhado): `CifraClubError`; extração de HTML (`cifraclubPage.ts`, feita); extração de Markdown (`cifraclubMarkdown.ts`, nova); validação de URL (`isCifraClubPageUrl`). Nenhuma dependência nova.
- `apps/functions/src/cifraclub/` (Cloud Function leve, sem Chromium): a **busca** pede ao Gemini API, com `google_search`, a lista de links do Cifra Club em texto formatado. A chave é um secret do Firebase Functions. Nenhuma dependência nova.
- `apps/web/src/cifraclub/` (navegador, sem chave): a **extração** pede a página ao **Jina Reader** (fonte primária, Markdown) e, se ele falhar, a quatro proxies HTML em corrida (fallbacks). Cada resposta passa pelos dois extratores; fica com o primeiro resultado válido.

**Tech Stack:** TypeScript `strict` (`noUncheckedIndexedAccess`), Vitest 5 (`packages/chords`, `apps/functions`, `apps/web`), `firebase-functions/params` (`defineSecret`), Gemini API (endpoint, modelo e formato da resposta a confirmar em G0, §6.3).

**Issue:** #212, "Parte de #205". **Base e PR:** `origin/main`, PR direto para `main` (§3.2). **Donos:** `backend-dev` (`packages/chords`, `apps/functions`) e `frontend-dev` (`apps/web/src/cifraclub/`). Nenhuma tela: a extração é um módulo testável, chamado pela #215.

**Decisões registradas (não reabrir):**
1. Gemini + extração por leitor/proxy no lugar de Chromium. Chromium, Puppeteer, Gen 2, sonda e os gates antigos de Chromium estão descartados.
2. Busca: Cloud Function leve, secret `GEMINI_API_KEY`. Extração: no navegador, sem chave.
3. Guard de quem busca: `requireCatalogContributor`.
4. **Jina Reader volta para a cadeia, como fonte primária** (decisão da pessoa, após o G1). Reverte a decisão anterior de tirá-lo. Ele devolve Markdown, então existe um extrator de Markdown (Tarefa 1b).
5. **Gemini no plano gratuito** (decisão da pessoa, não o pago recomendado). Consequência em §3.1 e R-G5/R-G6.
6. **R8 aceito por agora** (decisão da pessoa). Verificar termos de uso e `robots.txt` do Cifra Club é passo antes do release, não bloqueia a implementação (§3.5, G3).
7. **Ordem da extração:** Jina **sozinho e primeiro**; só se ele falhar, os quatro proxies HTML em corrida. Motivo: os proxies falharam no G1 e não têm benefício em ser chamados quando o Jina funciona; chamar cinco terceiros por busca piora o R-P2 à toa. Decisão técnica desta etapa, registrada aqui para revisão.

---

## 1. Contexto e o que mudou

**Resultado do G1 (fechado pelo coordenador; testes da pessoa em rede residencial e do ambiente do agente):**

| Fonte | Resultado | Leitura |
| --- | --- | --- |
| Cifra Club direto, sem headers especiais | 403, de qualquer rede | Não é só IP de datacenter: o site recusa requisição que não parece de navegador (provável TLS ou Cloudflare). Confirma a observação da #205 |
| AllOrigins (`raw` e `get`) | 500/521 nos dois ambientes | Fora do ar ou com erro de origem; não é bloqueio por IP |
| CodeTabs | 500/521 nos dois ambientes | Idem |
| CorsProxy.io | fora da cadeia antes (exige chave de API) | Fora |
| **`r.jina.ai` (Jina Reader)** | **200, com conteúdo real, nos dois ambientes** | **Única fonte que funcionou** |

Consequências: R-P1 e R-P4 se confirmam (os proxies HTML não funcionam hoje). O Jina Reader é a aposta principal, e o plano passa a depender dele. A observação de que "o Jina nunca vence a corrida" (correção anterior) não vale mais: ele é a fonte primária, e o extrator de Markdown existe para isso.

**Já implementado nesta branch** (commit `e5f56d8`, de outro agente, depois do meu último push; confirmado no histórico):

- `packages/chords/src/cifraclubErrors.ts` (Tarefa 1): `CifraClubError`.
- `packages/chords/src/cifraclubPage.ts` (Tarefa 1): extração de HTML e `isCifraClubPageUrl`.
- `apps/functions/src/cifraclub/parseCandidates.ts` (Tarefa 2): parser das linhas do Gemini.

Esses três valem como estão, com uma verificação na §8 (conferir que o parser cumpre §4.3, incluindo a regra F13).

Reaproveitado de outras entregas: `classifyLine` e `classifyBody` (`cifraclubLines.ts`, #209), `formatCifraClub` (`cifraclub.ts`), `parseHeader` (via `formatCifraClub`), e o guard `requireCatalogContributor`.

## 2. Fluxo

1. **Busca (servidor).** O navegador chama `searchCifraClub({ query })` (a #215 fará a chamada). A função pede ao Gemini a lista de links do Cifra Club, lê as linhas em formato de tabela, descarta o que não passa na allowlist e devolve até 10 candidatos.
2. **Extração (navegador).**
   - **Passo 1:** `r.jina.ai` sozinho. A resposta passa por `extractCifraFromResponse` (HTML primeiro, depois Markdown). Se vier cifra, termina.
   - **Passo 2 (só se o passo 1 falhar, por erro, timeout ou resposta sem cifra):** os quatro proxies HTML em corrida. A primeira resposta válida vence; as outras são canceladas.
   - Nenhuma fonte válida: erro `unavailable`.
3. O texto final sai de `formatCifraClub`. Nada é gravado.

A validação por extração é o que decide "válido": uma página de erro de proxy, ou um Markdown sem cifra, não vence.

## 3. Gatilhos e riscos

### 3.1 Gatilho 3 (custo novo): reavaliado

| Item | O que é | Custo |
| --- | --- | --- |
| `searchCifraClub` | Cloud Function leve, memória e timeout padrão do v2 (timeout 60 s) | desprezível: sem binário, sem imagem grande |
| Chamada ao Gemini API | uma chamada por busca, com `google_search`, **plano gratuito** | zero dentro da cota gratuita, cobrada em conta própria (fora do compute do GCP). Limites da cota **não verificados**: conferir antes do release |
| Cota compartilhada | a cota é da chave, que é de todo o ministério | **Cota esgotada derruba a busca para todos ao mesmo tempo.** O Gemini responde 429, que vira `unavailable` (§4.4). Aceito e registrado: é o que a pessoa escolheu |
| Jina Reader | serviço gratuito, sem chave (G1: 200 sem autenticação) | zero custo de GCP. **Limites de uso e continuidade do serviço não verificados** (R-P3) |
| Proxies HTML (fallback) | sem custo de GCP | não funcionam hoje (G1); custo zero, mas sem utilidade até voltarem |
| Volume | estimativa: dezenas de buscas e extrações por semana (a confirmar pela pessoa) | dentro da cota, se a estimativa estiver certa |

Nenhuma API nova no GCP além das que o projeto já usa. O Secret Manager guarda o secret do Firebase; se a API não estiver ativa, o CLI pede a ativação (passo manual, §7).

### 3.2 Base e PR: sem estágio develop nesta entrega

**Decisão de origem:** Análise Agêntica da #205, lição "Fluxo Git fora do padrão aceito explicitamente pela pessoa (worktree/PR direto em `main`, sem passar por `develop`)", e o pedido explícito para esta entrega de partir de `origin/main`. Toda a #205 (#209 a #212) usa `origin/main` como base e PR direto para `main`, e já está em produção assim nas #209, #210 e #211.

Consequência: **não existe estágio `develop` nesta entrega inteira.** Quando este plano diz "antes do merge", quer dizer antes do merge direto em `main`, que é o único merge desta entrega. Pré-voos futuros não devem reabrir isso.

Observação de trava: o `git-guard` pode bloquear PR com base `main` fora do fluxo do release. Se bloquear, é trava (gatilho 7) e vai para a pessoa.

### 3.3 Gatilhos (demais)

- **Gatilho 2 (muda o que um papel faz): sim, decidido.** Quem tem ministério passa a poder buscar cifras pela Cloud Function (guard `requireCatalogContributor`). A extração no navegador **não passa pelo servidor**: qualquer usuário logado consegue rodá-la se a #215 não restringir a tela. A #215 precisa restringir (registrar no plano dela).
- **Gatilho 4 (passo manual da pessoa): sim, em §7.** A chave do Gemini, a API e o secret. O Jina **não** exige chave (G1), então não há passo manual para a extração. Garantir que o secret existe **antes do merge direto em `main`** da PR que traz o callable.
- **Gatilho 7 (trava): não.** `firebase.json`, `.github/workflows/deploy.yml` e `.claude/` ficam intactos.
- **Gatilho 1 e 6: não.** Nada é gravado. A busca manda ao Gemini só o nome da música. A extração manda a URL da página ao Jina e aos proxies (R8).
- **Gatilho 5: não.** `docs/sistema.md` ("Não-objetivos decididos") não proíbe importar de fonte externa.

### 3.4 Modelo e endpoint do Gemini: verificação

Verificado com a documentação oficial (lida por um resumidor, que redirecionou de `ai.google.dev` para `aistudio.google.com`):

- **`google_search` é a ferramenta atual.** `google_search_retrieval` é de modelos antigos.
- **Dois formatos de chamada aparecem:**
  - Forma A, `generateContent` (protótipo): `POST .../v1beta/models/<modelo>:generateContent`, com `"tools": [{"google_search": {}}]`. Resposta em `candidates[0].content.parts[*].text`.
  - Forma B, `interactions` (documentação lida): `POST .../v1beta/interactions`, com header `Api-Revision: 2026-05-20`, com `"tools": [{"type": "google_search"}]`. Resposta em `steps`, com o passo `type: "model_output"` e o texto em `content`. **A forma da resposta não é a da forma A.**
- **Modelo:** o protótipo usa `gemini-3-flash-preview`, que a documentação lida mostra como **Preview**, não descontinuado. A mesma página cita `gemini-3.5-flash-lite` e `gemini-helium` como recomendados. **Não confirmei os IDs na página bruta.**

**Pendência (bloqueia só a Tarefa 3, não a extração):** G0 (§6.3). A pessoa confirma endpoint, modelo e forma, e devolve o JSON bruto da resposta (sem a chave). Se G0 escolher a forma B, `readGeminiText` muda por inteiro.

### 3.5 Riscos

| # | Risco | Como lidar |
| --- | --- | --- |
| R1 | **Confirmado:** o Cifra Club recusa requisição que não parece de navegador (403 de qualquer rede, G1). Não é só IP de datacenter. | Nenhum acesso direto do servidor ou do navegador ao site. Busca no Gemini; página pelo Jina e, se preciso, pelos proxies. |
| R-P1 | **Confirmado:** AllOrigins (2 formas) e CodeTabs dão 500/521 (G1). | Ficam como fallback no código, sem custo extra de implementação. Não são a aposta principal. |
| R-P2 | Os leitores e proxies são serviços de terceiros: veem a URL, recebem o HTML ou o texto da página e podem registrar o acesso. | R8 aceito (decisão 6). Não há dado pessoal no caminho. |
| R-P3 | **Novo (consequência do G1): dependência de um único serviço gratuito.** O Jina é a única fonte que funcionou. Se ele cair, mudar o formato ou limitar o uso, a extração para (os fallbacks não funcionam hoje). | Registrado. Extração falha com `unavailable` e mensagem clara, sem travar a #215. Monitorar: se o Jina cair, a alternativa é um novo extrator ou um serviço pago, decisão da pessoa. |
| R-P4 | **Confirmado:** disponibilidade e limites dos proxies são ruins. | Timeout por fonte (15 s), cancelamento das demais ao vencer, `unavailable` quando todas falham. |
| R-P5 | **Formato do Markdown do Jina não verificado na resposta real.** O extrator (Tarefa 1b) foi desenhado sobre um exemplo sintético, inferido do uso típico de leitores de página. | **G4** (§6.3): a pessoa devolve a estrutura (não a letra) da resposta do Jina para a URL de teste. Se diferir, o extrator e a fixture mudam antes do merge. |
| R-P6 | **CORS não verificado a partir do navegador.** G1 mediu status e conteúdo, não o cabeçalho `Access-Control-Allow-Origin`. Sem ele, o navegador bloqueia a leitura. | **G5** (§6.3): spike no navegador local (Playwright, fora do repositório) antes do merge da Tarefa 8. |
| R-G1 | Endpoint, modelo e forma da resposta do Gemini podem não ser os do protótipo (§3.4). | G0 antes da Tarefa 3. Se G0 mudar a forma da resposta, muda `readGeminiText` (§4.4). |
| R-G2 | O Gemini pode inventar URLs ou responder fora do formato. | Cada linha é lida com regex, a URL passa na allowlist, o host é normalizado e linhas inválidas são descartadas. Texto sem nenhuma linha válida é lista vazia (F14). |
| R-G3 | Abuso de custo: qualquer catalog contributor pode fazer muitas buscas. | `maxInstances: 5` e o guard. Limite por usuário fica para depois (não pedido). |
| R-G4 | **Secret ausente no release:** o `firebase deploy` falha se `GEMINI_API_KEY` não existe no projeto de produção. Isso vira incidente. | Gate G2 (§6.3). |
| R-G5 | **Plano gratuito:** o Google pode usar os dados das requisições gratuitas para melhorar produtos (termos da API). | Decisão da pessoa (decisão 5). O prompt é só o nome da música. |
| R-G6 | **Cota compartilhada:** cota esgotada derruba a busca para todos (429 vira `unavailable`). | Aceito e registrado (§3.1). A mensagem ao usuário diz "busca indisponível agora", sem detalhe do Gemini. |
| R-G7 | Falha de configuração (modelo errado, chave errada) vira `unavailable` silencioso. | `generateSearchText` registra no log o status HTTP quando a chamada falha (F15). Nunca a query nem a chave. |
| R-S | Prompt injection pelo texto da busca. | A saída é lida em formato estrito e cada URL passa na allowlist. |
| R8 | Ler a página do Cifra Club por leitores e proxies de terceiros é uma forma explícita de contornar a proteção do site. Termos de uso e `robots.txt` **não foram verificados**. | **Aceito por agora** (decisão 6). Passo antes do release (G3): verificar os termos e o `robots.txt` e registrar na Análise da #212. Não bloqueia a implementação. |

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

### 4.2 `packages/chords/src/cifraclubPage.ts` (feito, `e5f56d8`): extração de HTML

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

### 4.2b `packages/chords/src/cifraclubMarkdown.ts` (nova, Tarefa 1b): extração de Markdown

```ts
export interface MarkdownCifraFields {
  /** Valor depois de `Tom:` (negrito e marcadores de lista tirados); null se não achou. */
  tone: string | null;
  /** Valor depois de `Capotraste:`; null se não achou. */
  capo: string | null;
  /**
   * Trecho da cifra, como texto puro, com uma linha por linha do Markdown (acordes e letra preservados).
   * Começa na primeira linha de seção (`[Intro]`) ou de acordes; termina antes do primeiro rodapé
   * (`Composição:`, `Cifra Club`, etc.) ou de título. Null se não há nenhuma linha de acordes.
   */
  body: string | null;
}

/** Extrator de Markdown. Reusa `classifyLine` (cifraclubLines.ts) para reconhecer acordes e seções. */
export function extractCifraFromMarkdown(markdown: string): MarkdownCifraFields;
```

### 4.2c `packages/chords/src/cifraclubSource.ts` (nova, Tarefa 1b): combinador

```ts
/**
 * Tenta os dois formatos na mesma resposta, sem precisar saber de antemão qual fonte devolve qual.
 * HTML primeiro (exige `<pre>` da página); se não achou, Markdown. Body null = resposta sem cifra.
 */
export function extractCifraFromResponse(text: string): CifraClubPageFields;
```

`cifraclubSource.ts` importa `extractCifraClubPage` (cifraclubPage.ts) e `extractCifraFromMarkdown` (cifraclubMarkdown.ts). Reexports em `packages/chords/src/index.ts` (Tarefa 1b): `extractCifraFromMarkdown`, `MarkdownCifraFields`, `extractCifraFromResponse`.

### 4.3 `apps/functions/src/cifraclub/parseCandidates.ts` (feito, `e5f56d8`)

```ts
export interface CifraClubCandidate {
  title: string;  // nome da música; nunca vazio
  artist: string; // artista; string vazia quando a linha não traz
  url: string;    // `https://www.cifraclub.com.br/<caminho>`, sempre passa isCifraClubPageUrl
}

export const MAX_CANDIDATES = 10;

/**
 * Lê o texto do modelo linha a linha, em formato de tabela: `ITEM | Nome | Artista | URL`.
 * - tira `*`, crases e os `|` das pontas da linha;
 * - acha a URL por regex (`https?://` até espaço, `)`, `]`, `>`, aspas ou crase), tirando pontuação final;
 * - nome e artista são os campos antes da URL, sem a coluna ITEM (texto ou número);
 * - host normalizado: `https://www.cifraclub.com.br/<caminho>`; dedupe pelo caminho.
 * Descarta linha sem URL, URL fora da allowlist, nome vazio, caminho repetido. Até MAX_CANDIDATES.
 */
export function parseGeminiCandidates(text: string): CifraClubCandidate[];
```

### 4.4 `apps/functions/src/cifraclub/gemini.ts` (I/O injetado)

```ts
import { CifraClubError } from '@cifras/chords';

/** Confirmado em G0 (§6.3). Placeholder até lá; nenhum teste depende do valor. */
export const GEMINI_MODEL: string;

/** Corpo da chamada com grounding, na forma confirmada em G0. */
export function buildSearchBody(query: string): unknown;

/**
 * Lê o texto da resposta, na forma confirmada em G0. **Pode mudar por inteiro:** forma A lê
 * `candidates[0].content.parts[*].text`; forma B lê os `content` dos passos `model_output`.
 * Sem nenhum texto na resposta -> CifraClubError('unavailable'). Texto sem linha válida não é erro (o parser devolve []).
 */
export function readGeminiText(json: unknown): string;

export interface GeminiDeps {
  fetch: typeof fetch;
  apiKey: string;
  timeoutMs?: number; // padrão 45_000
}

/**
 * POST com a chave no header `x-goog-api-key` (nunca na URL). Toda falha vira CifraClubError('unavailable'):
 * rede (sem status), HTTP não-2xx (com status), corpo que não é JSON ou sem texto (`res.json()` dentro do try).
 * Falha HTTP e de rede são registradas com `console.error` contendo só o status (nunca a query, a chave ou o corpo).
 */
export function generateSearchText(query: string, deps: GeminiDeps): Promise<string>;
```

### 4.5 `apps/functions/src/cifraclub/search.ts`

```ts
export const MAX_QUERY_LENGTH = 100;

/** Trim, colapsa espaços. Menos de 2 ou mais de 100 caracteres -> CifraClubError('invalid-query'). */
export function normalizeQuery(raw: string): string;

export interface SearchDeps {
  generate: (query: string) => Promise<string>; // em produção: (q) => generateSearchText(q, { fetch, apiKey })
}

/** Lista vazia é resultado válido. Erro do gerador sobe sem mudar. */
export function findCandidates(rawQuery: string, deps: SearchDeps): Promise<CifraClubCandidate[]>;
```

### 4.6 `apps/functions/src/index.ts`: callable

```ts
import { defineSecret } from 'firebase-functions/params';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

export const searchCifraClub = onCall(
  { region: REGION, secrets: [GEMINI_API_KEY], timeoutSeconds: 60, maxInstances: 5 },
  async (request) => {
    await requireCatalogContributor(guardDeps, request.auth?.uid);
    const data = (request.data ?? {}) as { query?: unknown };
    if (typeof data.query !== 'string') throw new HttpsError('invalid-argument', 'Informe o nome da música.');
    try {
      const candidates = await findCandidates(data.query, {
        generate: (q) => generateSearchText(q, { fetch, apiKey: GEMINI_API_KEY.value() }),
      });
      return { candidates };
    } catch (err) {
      throw toHttpsError(err);
    }
  },
);
```

`GEMINI_API_KEY.value()` só dentro do handler. `toHttpsError(err)`:

- `CifraClubError` com `invalid-query` ou `invalid-url` -> `invalid-argument`;
- `CifraClubError` com `unavailable` ou `blocked` -> `unavailable` ("Busca indisponível agora. Tente de novo."), sem detalhe do Gemini;
- qualquer outro erro -> `HttpsError('internal', 'Não foi possível buscar agora. Tente de novo.')`, com `console.error` contendo só o nome da classe do erro (F9).

### 4.7 `apps/web/src/cifraclub/pageSources.ts`

```ts
export type PageSourceName = 'jina' | 'allorigins-raw' | 'allorigins-get' | 'codetabs' | 'corsproxy';

export interface PageSource {
  readonly name: PageSourceName;
  /** `primary` é tentada sozinha e primeiro; `fallback` só depois, em corrida. */
  readonly tier: 'primary' | 'fallback';
  /** URL da fonte para a página-alvo (já validada). */
  buildUrl(target: string): string;
  /** Lê o corpo como texto. `allorigins-get` devolve JSON com `contents`; lança se não vier string. */
  readBody(res: Response): Promise<string>;
}

export const PAGE_SOURCES: readonly PageSource[];
```

| Fonte | Tier | `buildUrl(target)` | Corpo |
| --- | --- | --- | --- |
| `jina` | primary | `https://r.jina.ai/${target}` | texto (Markdown) |
| `allorigins-raw` | fallback | `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}` | HTML cru |
| `allorigins-get` | fallback | `https://api.allorigins.win/get?url=${encodeURIComponent(target)}` | JSON, campo `contents` |
| `codetabs` | fallback | `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(target)}` | HTML cru |
| `corsproxy` | fallback | `https://corsproxy.io/?${encodeURIComponent(target)}` | HTML cru |

Os fallbacks são mantidos no código, sem custo extra de implementação, para o caso de algum voltar a funcionar (G1). O alvo dos proxies HTML é `encodeURIComponent`, para o proxy não confundir a `?` da página com a própria query string. O Jina recebe a URL crua, como o G1 testou.

### 4.8 `apps/web/src/cifraclub/fetchPage.ts`

```ts
import { CifraClubError, extractCifraFromResponse, isCifraClubPageUrl } from '@cifras/chords';
import type { PageSource, PageSourceName } from './pageSources';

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
 * "Vencer" = a resposta tem cifra, por `extractCifraFromResponse` (HTML ou Markdown). URL fora da allowlist
 * -> invalid-url, sem chamada. Nenhuma fonte válida -> unavailable.
 */
export function fetchCifraClubFields(url: string, deps: FetchPageDeps): Promise<FetchedPage>;
```

### 4.9 `apps/web/src/cifraclub/importCifraClub.ts`

```ts
import type { CifraClubText } from '@cifras/chords';
import type { FetchPageDeps } from './fetchPage';
import type { PageSourceName } from './pageSources';

/** fetchCifraClubFields + formatCifraClub. Não grava nada e não tem UI. */
export function importCifraClubPage(
  url: string,
  deps: FetchPageDeps,
): Promise<CifraClubText & { url: string; source: PageSourceName }>;
```

## 5. Tarefas

Fluxo de cada tarefa: teste primeiro (vermelho), código, teste verde, commit em inglês (Conventional Commits). **Nenhum teste faz rede real:** todo `fetch` é mock tipado. Mocks que não leem os argumentos não declaram parâmetros nomeados (F6): `vi.fn<typeof fetch>(async () => ...)`.

Regra de fixtures (§6.2): sintéticas, sem letra real, sem frase das #209 a #211 nem da Análise da #205, sem frase de outro teste do repositório. Capotraste de exemplo: `4ª casa` (`1ª casa` já está em `cifraclubCapo.test.ts`, F5).

### Tarefa 0: pré-voo (sem código)

Arquivos: nenhum no repositório. Rascunhos fora dele.

- [x] **G1 (feito):** resultado em §1. Jina é a única fonte que funcionou.
- [ ] **G4 (pessoa, estrutura do Jina):** ver §6.3. Não bloqueia a Tarefa 1b; confirma ou corrige o extrator antes do merge.
- [ ] **G5 (agente, CORS):** ver §6.3. Antes do merge da Tarefa 8.
- [ ] **G0 (pessoa, Gemini):** ver §6.3. Só bloqueia a Tarefa 3.

### Tarefa 1: `packages/chords`: erro e extração de HTML (feita, `e5f56d8`)

Commit `e5f56d8`. Nada a fazer além da verificação da §8. Não alterar `cifraclubPage.ts`: continua sendo o extrator de HTML, agora um de dois.

### Tarefa 1b: extrator de Markdown e combinador (`backend-dev`)

Grupo A. **Não depende de G0 nem de G4** (a fixture é sintética). Depende de `classifyLine` (`cifraclubLines.ts`, #209) e de `cifraclubPage.ts` (Tarefa 1).

Arquivos:
- Criar: `packages/chords/src/__tests__/cifraclubMarkdownFixtures.ts`
- Criar: `packages/chords/src/cifraclubMarkdown.test.ts`
- Criar: `packages/chords/src/cifraclubMarkdown.ts`
- Criar: `packages/chords/src/cifraclubSource.test.ts`
- Criar: `packages/chords/src/cifraclubSource.ts`
- Modificar: `packages/chords/src/index.ts` (reexports, §4.2b e §4.2c)

- [ ] **Fixture sintética** (`cifraclubMarkdownFixtures.ts`). Texto inventado, no formato que um leitor de páginas costuma devolver (cabeçalho com `Title:`, `URL Source:`, `Markdown Content:`; `Tom:` e `Capotraste:` em negrito; cifra com colchetes escapados; rodapé de composição). **O formato é um palpite até G4**; o teste é atualizado se G4 mostrar outro.

```ts
// Texto inventado, no formato típico de um leitor de página (Markdown). Sem letra real.
export const MD_TONE = 'Ebm';
export const MD_CAPO = '4ª casa';

export const MD_PAGE = [
  'Title: Música Inventada - Banda Fictícia',
  '',
  'URL Source: https://www.cifraclub.com.br/banda-ficticia/musica-inventada/',
  '',
  'Markdown Content:',
  '# Música Inventada - Banda Fictícia',
  '',
  `**Tom:** ${MD_TONE}`,
  `**Capotraste:** ${MD_CAPO}`,
  '',
  '\\[Intro\\] Dm  Gm7  Bb',
  '',
  '\\[Primeira Parte\\]',
  '',
  '    Dm            Gm7',
  'Vento leve pela janela',
  '',
  'Composição: Autor Inventado',
  'Cifra Club PRO',
].join('\n');

// Página de erro em HTML: o combinador não pode tomá-la por cifra.
export const HTML_ERROR_PAGE = '<html><body><h1>Página indisponível</h1></body></html>';

// Markdown sem nenhuma linha de acordes: sem cifra.
export const MD_WITHOUT_CHORDS = 'Title: Outra coisa\n\nMarkdown Content:\nTexto solto sem acordes.';
```

- [ ] **Teste** (`cifraclubMarkdown.test.ts`):

```ts
import { describe, expect, it } from 'vitest';
import { extractCifraFromMarkdown } from './cifraclubMarkdown';
import { MD_CAPO, MD_PAGE, MD_TONE, MD_WITHOUT_CHORDS } from './__tests__/cifraclubMarkdownFixtures';

describe('extractCifraFromMarkdown', () => {
  it('lê tom e capotraste mesmo com negrito', () => {
    const f = extractCifraFromMarkdown(MD_PAGE);
    expect(f.tone).toBe(MD_TONE);
    expect(f.capo).toBe(MD_CAPO);
  });
  it('o corpo começa no [Intro], sem o cabeçalho, e inclui acordes e letra', () => {
    const f = extractCifraFromMarkdown(MD_PAGE);
    expect(f.body).not.toBeNull();
    expect(f.body!.startsWith('[Intro] Dm  Gm7  Bb')).toBe(true);
    expect(f.body).toContain('    Dm            Gm7');
    expect(f.body).toContain('Vento leve pela janela');
    expect(f.body).not.toContain('Title:');
    expect(f.body).not.toContain('Tom:');
  });
  it('para no rodapé de composição', () => {
    const f = extractCifraFromMarkdown(MD_PAGE);
    expect(f.body).not.toContain('Composição');
    expect(f.body).not.toContain('Cifra Club PRO');
  });
  it('sem linha de acordes, body é null', () => {
    expect(extractCifraFromMarkdown(MD_WITHOUT_CHORDS).body).toBeNull();
  });
  it('capotraste ausente vira null', () => {
    const semCapo = MD_PAGE.replace(/\*\*Capotraste:\*\*.*\n/, '');
    expect(extractCifraFromMarkdown(semCapo).capo).toBeNull();
  });
  it('tira escapes do Markdown dos colchetes', () => {
    expect(extractCifraFromMarkdown(MD_PAGE).body).toContain('[Intro]');
    expect(extractCifraFromMarkdown(MD_PAGE).body).not.toContain('\\[');
  });
});
```

- [ ] **Teste do combinador** (`cifraclubSource.test.ts`):

```ts
import { describe, expect, it } from 'vitest';
import { extractCifraFromResponse } from './cifraclubSource';
import { HTML_ERROR_PAGE, MD_PAGE, MD_WITHOUT_CHORDS } from './__tests__/cifraclubMarkdownFixtures';
import { PAGE_HTML, TONE_HTML } from './__tests__/cifraclubPageFixtures';

describe('extractCifraFromResponse', () => {
  it('HTML com a cifra vai pelo extrator de HTML', () => {
    expect(extractCifraFromResponse(PAGE_HTML)).toMatchObject({ tone: TONE_HTML });
  });
  // Nota: TONE_HTML é o tom já usado no fixture HTML (cifraclubPageFixtures.ts); o combinador só lê o valor.
  it('Markdown com a cifra vai pelo extrator de Markdown', () => {
    expect(extractCifraFromResponse(MD_PAGE).body).toContain('[Intro]');
  });
  it('página de erro em HTML não vira cifra', () => {
    expect(extractCifraFromResponse(HTML_ERROR_PAGE).body).toBeNull();
  });
  it('Markdown sem acordes não vira cifra', () => {
    expect(extractCifraFromResponse(MD_WITHOUT_CHORDS).body).toBeNull();
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código** (`cifraclubMarkdown.ts`):

```ts
import { classifyLine } from './cifraclubLines';

export interface MarkdownCifraFields {
  tone: string | null;
  capo: string | null;
  body: string | null;
}

const TONE = /^(?:[-*]\s+)?Tom:\s*(.+?)\s*$/i;
const CAPO = /^(?:[-*]\s+)?Capotraste:\s*(.+?)\s*$/i;
const PREAMBLE = /^(Title:|URL Source:|Markdown Content:)/i;
const FOOTER = /^(Composição|Compositor|Cifra Club|Enviada por|Veja também|Compartilhe|Tags?:|Confira)/i;

// Tira o que o Markdown acrescenta: negrito, títulos, citações e escapes (colchetes escapados pelo leitor).
function clean(raw: string): string {
  return raw
    .replace(/\*\*|__/g, '')
    .replace(/^#{1,6}\s+/, '')
    .replace(/^>\s?/, '')
    .replace(/\\([\[\]()*_`#\\-])/g, '$1');
}

export function extractCifraFromMarkdown(markdown: string): MarkdownCifraFields {
  const raw = markdown.split('\n').filter((l) => !/^\s*```/.test(l));
  const lines = raw.map(clean);

  const tone = lines.map((l) => TONE.exec(l)?.[1]).find((v) => v !== undefined) ?? null;
  const capo = lines.map((l) => CAPO.exec(l)?.[1]).find((v) => v !== undefined) ?? null;

  // Início: seção ou linha de acordes, sem ser cabeçalho. A ambígua (A/E sozinho) não inicia.
  const isHeader = (l: string) => TONE.test(l) || CAPO.test(l) || PREAMBLE.test(l.trim());
  const start = lines.findIndex((l) => !isHeader(l) && (classifyLine(l).kind === 'section' || classifyLine(l).kind === 'chords'));
  if (start === -1) return { tone, capo, body: null };

  // Fim: rodapé ou título markdown (linha que era `#` no original).
  let end = start + 1;
  while (end < lines.length && !FOOTER.test(lines[end]!.trim()) && !/^#{1,6}\s/.test(raw[end]!)) end++;

  const body = lines.slice(start, end).join('\n').trimEnd();
  return { tone, capo, body };
}
```

  (`cifraclubSource.ts`):

```ts
import { extractCifraClubPage, type CifraClubPageFields } from './cifraclubPage';
import { extractCifraFromMarkdown } from './cifraclubMarkdown';

export function extractCifraFromResponse(text: string): CifraClubPageFields {
  const html = extractCifraClubPage(text);
  if (html.body !== null) return html;
  const md = extractCifraFromMarkdown(text);
  return { tone: md.tone, capo: md.capo, body: md.body };
}
```

  Nota: `extractCifraClubPage` procura `<pre>` depois de `id="chordPage"`; numa página de erro em HTML, não acha, e o combinador cai no Markdown, que não acha acordes. Portanto `body` é null. Testado.

- [ ] Reexports em `packages/chords/src/index.ts` (§4.2b e §4.2c).
- [ ] `npm test -w @cifras/chords` verde; `npm run typecheck -w @cifras/chords`.
- [ ] Commit: `feat(212): add markdown cifra extractor and response combinator`.

### Tarefa 2: `parseGeminiCandidates` (feita, `e5f56d8`)

Commit `e5f56d8`. Verificação na §8: conferir que a implementação cumpre §4.3 (regex da URL, host normalizado, `|` das pontas, dedupe por caminho). Se não cumprir, correção em commit próprio.

### Tarefa 3: cliente do Gemini (`backend-dev`)

Grupo B1. **Depende de G0** (forma, modelo e JSON bruto) e da Tarefa 1 (`CifraClubError`).

Arquivos:
- Criar: `apps/functions/src/cifraclub/gemini.test.ts`
- Criar: `apps/functions/src/cifraclub/gemini.ts`

- [ ] **Teste** (mock tipado; a chave nunca aparece na URL nem nos logs). Resposta de exemplo sintética, na forma A. Trocar pela forma de G0 se a forma B for a escolhida.

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import { buildSearchBody, generateSearchText, readGeminiText } from './gemini';

const KEY = 'chave-inventada-para-teste';
const QUERY = 'Canção Inventada';

const OK_JSON = { candidates: [{ content: { parts: [{ text: 'ITEM | Canção Inventada | Banda Fictícia | https://www.cifraclub.com.br/banda/cancao/' }] } }] };

function fakeFetch(res: { ok?: boolean; status?: number; body?: unknown; jsonThrows?: boolean } = {}) {
  return vi.fn<typeof fetch>(async () => {
    const { ok = true, status = 200, body = OK_JSON, jsonThrows = false } = res;
    return {
      ok,
      status,
      json: async () => {
        if (jsonThrows) throw new SyntaxError('Unexpected token <');
        return body;
      },
    } as unknown as Response;
  });
}
const depsOf = (f: ReturnType<typeof fakeFetch>) => ({ fetch: f as unknown as typeof fetch, apiKey: KEY });

afterEach(() => vi.restoreAllMocks());

describe('buildSearchBody', () => {
  it('inclui a busca e a ferramenta de pesquisa do Google', () => {
    const body = JSON.stringify(buildSearchBody(QUERY));
    expect(body).toContain(QUERY);
    expect(body).toContain('google_search');
    expect(body).toContain('cifraclub.com.br');
  });
});

describe('readGeminiText', () => {
  it('junta as partes do primeiro candidato', () => {
    const json = { candidates: [{ content: { parts: [{ text: 'linha 1' }, { text: 'linha 2' }] } }] };
    expect(readGeminiText(json)).toBe('linha 1\nlinha 2');
  });
  it('resposta sem nenhum texto é unavailable', () => {
    let caught: unknown;
    try {
      readGeminiText({ candidates: [] });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(CifraClubError);
    expect(caught).toMatchObject({ code: 'unavailable' });
  });
});

describe('generateSearchText', () => {
  it('manda a chave no header, nunca na URL, e usa POST', async () => {
    const f = fakeFetch();
    await generateSearchText(QUERY, depsOf(f));
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).not.toContain(KEY);
    expect((init as RequestInit).headers).toMatchObject({ 'x-goog-api-key': KEY });
    expect((init as RequestInit).method).toBe('POST');
  });
  it('devolve o texto do modelo', async () => {
    await expect(generateSearchText(QUERY, depsOf(fakeFetch()))).resolves.toContain('cifraclub.com.br');
  });
  it.each([[400], [401], [403], [404], [429], [500]])('HTTP %i vira unavailable com status e registra só o status', async (status) => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(generateSearchText(QUERY, depsOf(fakeFetch({ ok: false, status }))))
      .rejects.toMatchObject({ code: 'unavailable', status });
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain(String(status));
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain(QUERY);
  });
  it('corpo que não é JSON vira unavailable, não SyntaxError', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(generateSearchText(QUERY, depsOf(fakeFetch({ jsonThrows: true }))))
      .rejects.toMatchObject({ code: 'unavailable', status: 200 });
  });
  it('erro de rede vira unavailable sem status e registra sem a query', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const f = vi.fn<typeof fetch>(async () => { throw new TypeError('fetch failed'); });
    await expect(generateSearchText(QUERY, { fetch: f, apiKey: KEY })).rejects.toMatchObject({ code: 'unavailable', status: undefined });
    expect(JSON.stringify(log.mock.calls)).not.toContain(QUERY);
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:**
  - `GEMINI_MODEL` e a URL interna: forma A `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`; forma B `https://generativelanguage.googleapis.com/v1beta/interactions`, com `Api-Revision: 2026-05-20`. Conforme G0.
  - `buildSearchBody(query)`: prompt em pt-BR que pede pesquisar no Google a música entre aspas, listar até 10 páginas de `cifraclub.com.br`, responder só com linhas `ITEM | Nome da música | Artista | URL`, sem texto antes nem depois.
  - `readGeminiText`: forma A lê `candidates[0].content.parts`; sem nenhum `text` string, lança `unavailable`. Forma B: mesma regra sobre os `model_output` de `steps`, a confirmar com o JSON de G0.
  - `generateSearchText`: `fetch` com `method: 'POST'`, headers `content-type` e `x-goog-api-key`, `body` em JSON, `signal: AbortSignal.timeout(timeoutMs ?? 45_000)` (aqui é Node 22, não jsdom: o F11 vale só para `apps/web`). Rede: `console.error('cifraclub: gemini network error')` e `unavailable`. HTTP não-2xx: `console.error('cifraclub: gemini http error', { status })` e `unavailable(status)`. `res.json()` **dentro do try** (F9): JSON inválido vira `unavailable(status)`.
- [ ] Testes verdes. Commit: `feat(212): add gemini grounded search client`.

### Tarefa 4: busca (`backend-dev`)

Grupo B1, depois da Tarefa 3.

Arquivos:
- Criar: `apps/functions/src/cifraclub/search.test.ts`
- Criar: `apps/functions/src/cifraclub/search.ts`

- [ ] **Teste:**

```ts
import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import { MAX_CANDIDATES } from './parseCandidates';
import { findCandidates, normalizeQuery } from './search';

describe('normalizeQuery', () => {
  it('tira espaços das pontas e colapsa o do meio', () => {
    expect(normalizeQuery('  Canção   inventada ')).toBe('Canção inventada');
  });
  it('menos de 2 caracteres é invalid-query', () => {
    let caught: unknown;
    try {
      normalizeQuery(' a ');
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(CifraClubError);
    expect(caught).toMatchObject({ code: 'invalid-query' });
  });
  it('mais de 100 caracteres é invalid-query', () => {
    let caught: unknown;
    try {
      normalizeQuery('x'.repeat(101));
    } catch (e) {
      caught = e;
    }
    expect(caught).toMatchObject({ code: 'invalid-query' });
  });
});

describe('findCandidates', () => {
  it('chama o gerador com a busca normalizada e devolve os candidatos do texto', async () => {
    const generate = vi.fn(async () => 'ITEM | Título | Banda | https://www.cifraclub.com.br/banda/titulo/');
    const out = await findCandidates('  Título  ', { generate });
    expect(generate).toHaveBeenCalledWith('Título');
    expect(out).toEqual([{ title: 'Título', artist: 'Banda', url: 'https://www.cifraclub.com.br/banda/titulo/' }]);
  });
  it('texto sem linha válida é lista vazia, resultado válido', async () => {
    await expect(findCandidates('abc', { generate: async () => 'nada aqui' })).resolves.toEqual([]);
  });
  it('limita a MAX_CANDIDATES', async () => {
    const many = Array.from({ length: MAX_CANDIDATES + 4 }, (_, i) =>
      `ITEM | M${i} | B | https://www.cifraclub.com.br/b/m${i}/`).join('\n');
    await expect(findCandidates('abc', { generate: async () => many })).resolves.toHaveLength(MAX_CANDIDATES);
  });
  it('erro do gerador sobe sem virar lista vazia', async () => {
    const generate = vi.fn(async (): Promise<string> => { throw new CifraClubError('unavailable', 429); });
    await expect(findCandidates('abc', { generate })).rejects.toMatchObject({ code: 'unavailable', status: 429 });
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:** `normalizeQuery` (trim, colapsa espaços, faixa 2–100, `invalid-query`); `findCandidates` (normaliza, `deps.generate(query)`, `parseGeminiCandidates(text)`, sem log da busca).
- [ ] Testes verdes. Commit: `feat(212): search cifraclub candidates through gemini`.

### Tarefa 5: callable e secret (`backend-dev`)

Grupo B1, depois da Tarefa 4. **Não mergear antes do gate G2** (§6.3).

Arquivos:
- Modificar: `apps/functions/src/index.ts` (`defineSecret`, `searchCifraClub`, `toHttpsError`)
- Modificar: `apps/functions/src/index.exports.test.ts` (asserts)

- [ ] **Teste primeiro** (recorte do bloco do callable, para não pegar outro):

```ts
function callableBlock(name: string): string {
  const start = src.indexOf(`export const ${name} = onCall(`);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = src.indexOf('\n);', start);
  expect(end).toBeGreaterThan(start);
  return src.slice(start, end);
}

  it('searchCifraClub usa o secret GEMINI_API_KEY e requireCatalogContributor', () => {
    const block = callableBlock('searchCifraClub');
    expect(block).toMatch(/secrets: \[GEMINI_API_KEY\]/);
    expect(block).toMatch(/requireCatalogContributor\(guardDeps/);
    expect(block).toMatch(/timeoutSeconds: 60/);
    expect(block).toMatch(/request\.data \?\? \{\}/);
  });
  it('o secret é declarado com defineSecret e lido só dentro do handler', () => {
    expect(src).toMatch(/defineSecret\('GEMINI_API_KEY'\)/);
    const beforeCallable = src.split('export const searchCifraClub')[0]!;
    expect(beforeCallable).not.toMatch(/GEMINI_API_KEY\.value\(\)/);
  });
```

- [ ] Rodar e ver as falhas.
- [ ] **Código:** o `defineSecret` e o `onCall` de §4.6; `requireCatalogContributor(guardDeps, uid)` antes de qualquer outra coisa; `data = (request.data ?? {})` como em `getStats` (F10); `toHttpsError` conforme §4.6.
- [ ] `npm test -w @cifras/functions`, `npm run typecheck -w @cifras/functions`, `npm run build -w @cifras/functions` verdes.
- [ ] Commit: `feat(212): expose searchCifraClub callable with gemini secret`.

### Tarefa 6: fontes de página no navegador (`frontend-dev`)

Grupo A. **Não depende de G0 nem de G4.** A lista é conferida contra G5 (CORS) antes do merge da Tarefa 8.

Arquivos:
- Criar: `apps/web/src/cifraclub/pageSources.test.ts`
- Criar: `apps/web/src/cifraclub/pageSources.ts`

- [ ] **Teste:**

```ts
import { describe, expect, it } from 'vitest';
import { PAGE_SOURCES, type PageSourceName } from './pageSources';

const TARGET = 'https://www.cifraclub.com.br/banda-inventada/musica-inventada/';
const byName = (name: PageSourceName) => PAGE_SOURCES.find((s) => s.name === name)!;

describe('PAGE_SOURCES', () => {
  it('tem as cinco fontes; o Jina é a única primária', () => {
    expect(PAGE_SOURCES.map((s) => s.name)).toEqual(['jina', 'allorigins-raw', 'allorigins-get', 'codetabs', 'corsproxy']);
    expect(PAGE_SOURCES.filter((s) => s.tier === 'primary').map((s) => s.name)).toEqual(['jina']);
  });
  it('cada buildUrl monta a URL da fonte, com o alvo escapado onde o proxy usa query string', () => {
    expect(byName('jina').buildUrl(TARGET)).toBe(`https://r.jina.ai/${TARGET}`);
    expect(byName('allorigins-raw').buildUrl(TARGET)).toBe(`https://api.allorigins.win/raw?url=${encodeURIComponent(TARGET)}`);
    expect(byName('allorigins-get').buildUrl(TARGET)).toBe(`https://api.allorigins.win/get?url=${encodeURIComponent(TARGET)}`);
    expect(byName('codetabs').buildUrl(TARGET)).toBe(`https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(TARGET)}`);
    expect(byName('corsproxy').buildUrl(TARGET)).toBe(`https://corsproxy.io/?${encodeURIComponent(TARGET)}`);
  });
  it('readBody de allorigins-get lê o JSON e devolve contents', async () => {
    const res = new Response(JSON.stringify({ contents: '<html>x</html>' }));
    await expect(byName('allorigins-get').readBody(res)).resolves.toBe('<html>x</html>');
  });
  it('readBody de allorigins-get lança se contents não é texto', async () => {
    const res = new Response(JSON.stringify({ contents: null }));
    await expect(byName('allorigins-get').readBody(res)).rejects.toThrow();
  });
  it('readBody do Jina e dos proxies HTML devolve o texto da resposta', async () => {
    await expect(byName('jina').readBody(new Response('Title: x'))).resolves.toBe('Title: x');
    await expect(byName('codetabs').readBody(new Response('<p>oi</p>'))).resolves.toBe('<p>oi</p>');
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:** `PAGE_SOURCES` com os cinco objetos de §4.7. `allorigins-get` faz `JSON.parse(await res.text())` e confere `typeof contents === 'string'`; as demais leem `res.text()`.
- [ ] Testes verdes; typecheck do `apps/web`.
- [ ] Commit: `feat(212): add cifraclub page sources with jina as primary`.

### Tarefa 7: corrida e fallback no navegador (`frontend-dev`)

Grupo B2. **Depende da Tarefa 1b, da Tarefa 6 e de G1 (feito).** Não depende de G0.

Arquivos:
- Criar: `apps/web/src/cifraclub/fetchPage.test.ts`
- Criar: `apps/web/src/cifraclub/fetchPage.ts`
- Criar: `apps/web/src/cifraclub/__fixtures__/jina.ts`
- Criar: `apps/web/src/cifraclub/__fixtures__/page.ts`

Sem `AbortSignal.any` nem `AbortSignal.timeout` (F11): o `apps/web` roda em jsdom 31.0.1 (`vite.config.ts`, `environment: 'jsdom'`), e esses métodos não estão garantidos ali. Usa-se `AbortController` e `setTimeout`, com limpeza em `finally`.

- [ ] **Fixtures próprias** (não importar de `packages`; sem letra real). Markdown no formato do leitor (mesmo palpite de §5, Tarefa 1b; ajustar com G4) e uma página HTML:

```ts
// __fixtures__/jina.ts: Markdown inventado, no formato do leitor. Sem letra real.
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
```

```ts
// __fixtures__/page.ts: página HTML inventada, com a estrutura do Cifra Club. Sem letra real.
export const PAGE = `<html><body>
  <button data-anchor="--chord-tone">Dm</button>
  <button data-anchor="--chord-capo">4ª casa</button>
  <main id="chordPage"><article><pre><div><b>Dm</b>   <b>Gm7</b></div><div>Vento leve pela janela</div></pre></article></main>
</body></html>`;
```

- [ ] **Teste** (fontes e fetch falsos, mock tipado, sem parâmetros não usados):

```ts
import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import type { PageSource, PageSourceName } from './pageSources';
import { fetchCifraClubFields } from './fetchPage';
import { JINA_MARKDOWN } from './__fixtures__/jina';
import { PAGE } from './__fixtures__/page';

const URL_OK = 'https://www.cifraclub.com.br/banda-x/musica-dois/';

// Fonte falsa: o nome vai no caminho do proxy, para o fakeFetch saber quem está chamando.
function source(name: PageSourceName, tier: PageSource['tier'], body: string | Error): PageSource {
  return {
    name,
    tier,
    buildUrl: (t: string) => `https://proxy.invalido/${name}?u=${encodeURIComponent(t)}`,
    readBody: async () => {
      if (body instanceof Error) throw body;
      return body;
    },
  };
}

// Atraso por fonte (ms). Quem recebe abort rejeita, como um fetch real cancelado.
function fakeFetch(delays: Partial<Record<PageSourceName, number>> = {}) {
  return vi.fn<typeof fetch>(async (input, init) => {
    const name = new URL(String(input)).pathname.slice(1) as PageSourceName;
    const delay = delays[name] ?? 0;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, delay);
      init?.signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(new Error('aborted'));
      });
    });
    return new Response('x', { status: 200 });
  });
}

describe('fetchCifraClubFields', () => {
  it('o Jina vence sozinho: não chama as fallbacks', async () => {
    const f = fakeFetch();
    const sources = [source('jina', 'primary', JINA_MARKDOWN), source('codetabs', 'fallback', PAGE)];
    const out = await fetchCifraClubFields(URL_OK, { fetch: f, sources });
    expect(out).toMatchObject({ source: 'jina', tone: 'Dm', capo: '4ª casa' });
    expect(out.body).toContain('[Intro] Dm  Gm7');
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('se o Jina falha, a corrida das fallbacks decide pela primeira válida', async () => {
    const sources = [source('jina', 'primary', 'página sem cifra'), source('codetabs', 'fallback', PAGE), source('corsproxy', 'fallback', '<html></html>')];
    await expect(fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources })).resolves.toMatchObject({ source: 'codetabs' });
  });
  it('cancela as fallbacks ao vencer uma', async () => {
    const f = fakeFetch({ 'allorigins-raw': 5000 });
    const sources = [source('jina', 'primary', 'sem cifra'), source('codetabs', 'fallback', PAGE), source('allorigins-raw', 'fallback', PAGE)];
    await fetchCifraClubFields(URL_OK, { fetch: f, sources });
    const slowCall = f.mock.calls.find(([input]) => String(input).includes('/allorigins-raw'));
    expect((slowCall?.[1] as RequestInit).signal?.aborted).toBe(true);
  });
  it('timeout do Jina cai para as fallbacks', async () => {
    const sources = [source('jina', 'primary', JINA_MARKDOWN), source('codetabs', 'fallback', PAGE)];
    const f = fakeFetch({ jina: 1000 });
    await expect(fetchCifraClubFields(URL_OK, { fetch: f, sources, timeoutMs: 10 })).resolves.toMatchObject({ source: 'codetabs' });
  });
  it('fonte que lança erro de leitura é ignorada', async () => {
    const sources = [source('jina', 'primary', new Error('falha de leitura')), source('corsproxy', 'fallback', PAGE)];
    await expect(fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources })).resolves.toMatchObject({ source: 'corsproxy' });
  });
  it('nenhuma fonte válida -> unavailable', async () => {
    const sources = [source('jina', 'primary', 'sem cifra'), source('codetabs', 'fallback', '<html></html>')];
    await expect(fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources })).rejects.toBeInstanceOf(CifraClubError);
  });
  it('URL fora da allowlist -> invalid-url, sem chamada', async () => {
    const f = fakeFetch();
    await expect(fetchCifraClubFields('https://evil.test/x/y/', { fetch: f, sources: [source('jina', 'primary', JINA_MARKDOWN)] }))
      .rejects.toMatchObject({ code: 'invalid-url' });
    expect(f).not.toHaveBeenCalled();
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:**

```ts
export async function fetchCifraClubFields(url: string, deps: FetchPageDeps): Promise<FetchedPage> {
  if (!isCifraClubPageUrl(url)) throw new CifraClubError('invalid-url');
  const sources = deps.sources ?? PAGE_SOURCES;
  const timeoutMs = deps.timeoutMs ?? 15_000;
  // 1. Primárias, uma a uma: só chama as fallbacks se nenhuma venceu.
  for (const src of sources.filter((s) => s.tier === 'primary')) {
    try {
      return await attempt(src, url, deps.fetch, undefined, timeoutMs);
    } catch {
      // segue para a próxima
    }
  }
  // 2. Fallbacks em corrida: a primeira válida vence; as demais são canceladas.
  const shared = new AbortController();
  try {
    return await Promise.any(
      sources.filter((s) => s.tier === 'fallback').map((s) => attempt(s, url, deps.fetch, shared.signal, timeoutMs)),
    );
  } catch {
    throw new CifraClubError('unavailable');
  } finally {
    shared.abort();
  }
}

async function attempt(
  src: PageSource,
  url: string,
  fetchFn: typeof fetch,
  cancel: AbortSignal | undefined,
  timeoutMs: number,
): Promise<FetchedPage> {
  const own = new AbortController();
  const timer = setTimeout(() => own.abort(), timeoutMs);
  const onCancel = () => own.abort();
  cancel?.addEventListener('abort', onCancel);
  try {
    const res = await fetchFn(src.buildUrl(url), { signal: own.signal });
    if (!res.ok) throw new Error(`http ${res.status}`);
    const page = extractCifraFromResponse(await src.readBody(res));
    if (page.body === null) throw new Error('no-cifra');
    return { tone: page.tone, capo: page.capo, body: page.body, source: src.name };
  } finally {
    clearTimeout(timer);
    cancel?.removeEventListener('abort', onCancel);
  }
}
```

- [ ] Testes verdes; typecheck do `apps/web`.
- [ ] Commit: `feat(212): fetch cifraclub page via jina then proxy fallbacks`.

### Tarefa 8: importação (`frontend-dev`)

Grupo B2, depois da Tarefa 7. **Não mergear antes de G5** (CORS a partir do navegador, §6.3).

Arquivos:
- Criar: `apps/web/src/cifraclub/importCifraClub.test.ts`
- Criar: `apps/web/src/cifraclub/importCifraClub.ts`

- [ ] **Teste** (duas fontes falsas, uma com Markdown e outra com HTML; sem parâmetros não usados):

```ts
import { describe, expect, it, vi } from 'vitest';
import type { PageSource } from './pageSources';
import { importCifraClubPage } from './importCifraClub';
import { JINA_MARKDOWN } from './__fixtures__/jina';
import { PAGE } from './__fixtures__/page';

const URL_OK = 'https://www.cifraclub.com.br/banda-x/musica-dois/';
const fixedSource = (name: PageSource['name'], tier: PageSource['tier'], html: string): PageSource => ({
  name,
  tier,
  buildUrl: (t: string) => `https://proxy.invalido/${name}?u=${encodeURIComponent(t)}`,
  readBody: async () => html,
});

describe('importCifraClubPage', () => {
  it('pelo Markdown do Jina: texto da cifra com tom, capotraste e fonte, sem avisos', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response('x'));
    const out = await importCifraClubPage(URL_OK, { fetch: fetchFn, sources: [fixedSource('jina', 'primary', JINA_MARKDOWN)] });
    expect(out.url).toBe(URL_OK);
    expect(out.source).toBe('jina');
    expect(out.text).toContain('Tom: Dm\nCapotraste: 4ª casa');
    expect(out.text).toContain('[Intro] Dm  Gm7');
    expect(out.warnings).toEqual([]);
  });
  it('pelo HTML de uma fallback: mesmo formato de saída', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response('x'));
    const out = await importCifraClubPage(URL_OK, { fetch: fetchFn, sources: [fixedSource('jina', 'primary', 'sem cifra'), fixedSource('codetabs', 'fallback', PAGE)] });
    expect(out.source).toBe('codetabs');
    expect(out.text).toContain('Tom: Dm\nCapotraste: 4ª casa');
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:** `fetchCifraClubFields(url, deps)` e `formatCifraClub({ tone, capo, body })`, devolvendo `{ ...formatted, url, source }`. Sem gravação, sem UI. O corpo do Markdown é texto puro: `formatCifraClub` o passa por `htmlToText`, que não mexe em texto sem tags.
- [ ] Testes verdes. Commit: `feat(212): import cifraclub page into formatted text`.

### Tarefa 9: documentação (`backend-dev`)

Grupo F. Depois das Tarefas 5 e 8.

Arquivos: `docs/sistema.md`.

Estado de partida: **300 linhas em `origin/main`**, o alvo do arquivo (F17).

- [ ] Antes de escrever, escolher no próprio `docs/sistema.md` seções com texto redundante ou desatualizado, e enxugar **pelo menos o mesmo número de linhas** que a Tarefa 9 acrescenta. Mesmo PR.
- [ ] Se não houver corte limpo, aceitar o excesso e justificar no corpo do PR.
- [ ] Em "Functions e jobs": `searchCifraClub` (papel: quem tem ministério, pelo guard; faz: busca candidatos no Gemini, sem gravar; secret `GEMINI_API_KEY`).
- [ ] Em "Limites conhecidos e pendências": a extração roda no navegador, pelo Jina Reader (serviço gratuito de terceiros, sem contrato, único caminho que funciona hoje) e por proxies de fallback (hoje falham); a busca depende do Gemini API no plano gratuito (cota compartilhada); R8, termos de uso e `robots.txt` do Cifra Club, não verificados.
- [ ] Commit: `docs(212): document cifraclub search and browser extraction`.

## 6. Ordem, paralelismo e gates

### 6.1 Grupos

| Grupo | Tarefas | Quem | Depende de | Pode começar? |
| --- | --- | --- | --- | --- |
| 0 | G4 (pessoa, estrutura do Jina), G5 (agente, CORS), G0 (pessoa, Gemini) | pessoa / agente | nada | **sim, agora**; G1 já está feito |
| A | T1 (feita), T2 (feita), **T1b (Markdown)**, **T6 (pageSources)** | `backend-dev` / `frontend-dev` | T1b depende de T1 | **sim, agora, sem esperar G0 nem G4** |
| B1 | T3 (gemini, depende de **G0**) → T4 (search) → T5 (callable, depende de **G2** para merge) | `backend-dev` | G0, T1, T2 | **não antes de G0** |
| B2 | **T7 (fetchPage)**, depois T8 (importCifraClub, depende de **G5** para merge) | `frontend-dev` | T1b, T6 | **sim, agora** (G1 feito); G4 e G5 antes do merge |
| F | T9 (docs) | `backend-dev` | T5, T8 | por último |

Resumo: **Grupo A (T1b e T6) e T7 começam já.** T3→T4→T5 esperam G0. G4 e G5 não bloqueiam a implementação; bloqueiam o merge de T8 e a conferência de T1b com o formato real.

Conflito de arquivo: `packages/chords/src/index.ts` é tocado pela Tarefa 1b (reexports). `backend-dev` (chords, functions) e `frontend-dev` (`apps/web`) não compartilham arquivo. `apps/web` não recebe tela nem rota.

### 6.2 Fixtures e direitos autorais

- Todas as fixtures são **sintéticas**: nomes inventados e acordes de exemplo, incluindo o Markdown do leitor. Nada copiado de cifra real.
- Capotraste de exemplo: `4ª casa` (sem ocorrência em `origin/main`; `1ª casa` já existe em `cifraclubCapo.test.ts`, F5).
- Antes de cada commit de teste, rodar `git grep -n -i -F "<trecho>" origin/main -- packages apps e2e` para cada frase nova. Se aparecer em outro lugar, trocar a frase. (Caso já tratado: "Música 0" é rótulo em `SortableItems.test.tsx`; as fixtures usam "Faixa N" ou nomes inventados.)
- Pendência 1 da Análise da #205 (letra real em `cifraclubLines.test.ts`): não é corrigida aqui.
- **G4 não pode trazer letra.** A pessoa devolve a estrutura da resposta do Jina, com as letras trocadas por `xxxx`. Nenhuma resposta real do Jina ou do Gemini é salva no repositório.

### 6.3 Gates

- **G0 (pessoa): endpoint, modelo, forma e JSON bruto do Gemini.** Bloqueia **só a Tarefa 3** e o que depende dela. A pessoa roda **uma** chamada real com a própria chave, do terminal dela, sem colar a chave no chat:

  ```bash
  # Forma A: generateContent (como no protótipo)
  curl -sS -X POST "https://generativelanguage.googleapis.com/v1beta/models/<MODELO>:generateContent" \
    -H "x-goog-api-key: $GEMINI_API_KEY" -H "Content-Type: application/json" \
    -d '{"contents":[{"parts":[{"text":"Pesquise no Google a música Canção Inventada e liste 2 páginas do cifraclub.com.br. Formato: ITEM | Nome | Artista | URL"}]}],"tools":[{"google_search":{}}]}'

  # Forma B: interactions (caminho da documentação lida)
  curl -sS -X POST "https://generativelanguage.googleapis.com/v1beta/interactions" \
    -H "x-goog-api-key: $GEMINI_API_KEY" -H "Api-Revision: 2026-05-20" -H "Content-Type: application/json" \
    -d '{"model":"<MODELO>","input":"Pesquise no Google a música Canção Inventada e liste 2 páginas do cifraclub.com.br. Formato: ITEM | Nome | Artista | URL","tools":[{"type":"google_search"}]}'
  ```

  **O que a pessoa devolve:** (a) a forma que funcionou, A ou B; (b) o `<MODELO>`; (c) o **JSON bruto completo da resposta**, sem a chave. Candidatos a `<MODELO>`, a confirmar: `gemini-3-flash-preview`, `gemini-3.5-flash-lite`, `gemini-helium`. Se nenhum funcionar, a Tarefa 3 não começa.

- **G1 (feito):** resultado em §1. Jina é a única fonte que funcionou; os proxies HTML falharam.

- **G4 (pessoa): estrutura da resposta do Jina para a URL de teste** `https://www.cifraclub.com.br/legiao-urbana/eduardo-e-monica/`. A pessoa roda, do terminal dela:

  ```bash
  curl -sS "https://r.jina.ai/https://www.cifraclub.com.br/legiao-urbana/eduardo-e-monica/" | head -n 60
  ```

  **O que a pessoa devolve:** as primeiras 60 linhas da resposta, **com cada letra trocada por `xxxx`** (acordes, colchetes, `Tom:`, `Capotraste:`, linhas em branco, cercas de código e o rodapé ficam como estão). Pergunta que G4 responde: (a) o cabeçalho do Jina (`Title:`, `URL Source:`, `Markdown Content:`) tem esse formato? (b) `Tom:` e `Capotraste:` aparecem como texto, em negrito, em lista ou em outra forma? (c) os acordes vêm em cerca de código (` ``` `), em recuo de 4 espaços, ou em texto puro? (d) os colchetes de seção vêm escapados (`\[Intro\]`)? (e) qual linha marca o rodapé? Se a resposta diferir do exemplo de §5 (Tarefa 1b), o extrator e as fixtures mudam, com teste novo, antes do merge. G4 **não** bloqueia a implementação da Tarefa 1b.

- **G5 (agente): CORS a partir do navegador.** Spike local, fora do repositório, com o Playwright que já existe em `e2e/` (Chromium local). Uma página local abre no navegador e faz `fetch` para `https://r.jina.ai/<URL de teste>` e, para cada fallback, para o alvo dela. Registra: se a leitura da resposta é permitida (cabeçalho `Access-Control-Allow-Origin`), e se o `fetch` chega ao corpo. No máximo 2 requisições por fonte. Se o Jina bloquear a leitura pelo navegador, parar a Tarefa 8 e voltar à pessoa: sem isso, nenhuma extração funciona no app. Antes do merge da Tarefa 8.

- **G2 (pessoa): secret existe antes do merge direto em `main`.** Ver §7 (P3 e P4). Sem ele, a PR com a Tarefa 5 não é mergeada.

- **G3 (pessoa): verificação de R8 antes do release.** Não bloqueia a implementação. A pessoa verifica os termos de uso e o `robots.txt` do Cifra Club e registra o resultado na Análise da #212.

## 7. Passos manuais da pessoa (gatilho 4)

Todos manuais. O agente não cria chave, não mexe em console e não roda `secrets:set`. O Jina **não** exige chave (G1), então não há passo manual para ele.

- **P1. Criar a chave do Gemini, no plano gratuito.** Pelo Google AI Studio (aistudio.google.com, "Get API key"), escolhendo o projeto do Firebase de produção (o `FIREBASE_PROJECT_ID` do GitHub, **não** o projeto do Cloud Shell da captura, `cifras-louvor-5dd50`, que pode ser outro). Plano **gratuito**, como decidido. Cota gratuita compartilhada por todo o ministério; cota esgotada derruba a busca para todos (R-G6). Pelos termos do plano gratuito, o Google pode usar os dados para melhorar produtos (R-G5); o prompt é só o nome da música.
- **P2. Ativar a API e restringir a chave.** Ativar "Generative Language API" no projeto. Restringir a chave só a essa API. **Sem restrição de IP**: a Cloud Function tem IP variável.
- **P3. Guardar o secret.** No terminal da pessoa, na raiz do repositório, com a sessão do Firebase já logada:

  ```bash
  npx firebase functions:secrets:set GEMINI_API_KEY --project <FIREBASE_PROJECT_ID>
  ```

  O CLI pede o valor; a chave não vai para o chat nem para arquivo versionado. Se o CLI pedir para ativar a API do Secret Manager, aceitar. Hipótese a confirmar: o CLI concede ao service account da função o acesso ao secret; se não conceder, é mais um passo de IAM da pessoa.
- **P4. Conferir antes do merge.** Confirmar que o secret existe no projeto, pelo subcomando de metadados do CLI instalado (sem imprimir o valor). Só então a PR da Tarefa 5 pode ser mergeada.
- **P5. Emulador local (opcional).** Criar `apps/functions/.secret.local` com `GEMINI_API_KEY=...`. Já está no `.gitignore` (`.secret.local`), mas conferir antes de criar.

Por que a ordem importa: o `deploy.yml` roda `firebase deploy --only functions` com `--force` e não passa nenhum secret. Se o secret não existir, o deploy falha, o release vira incidente e a checagem nem roda.

## 8. Verificação antes do PR final

- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` verdes na raiz. (O lint cobra argumento não usado: mocks sem parâmetros nomeados não usados, F6.)
- [ ] `npm run test:harness` verde (não mexe em `.claude/`, mas o hook exige).
- [ ] Nenhuma Rule muda: `git diff --stat origin/main -- firestore.rules storage.rules` vazio.
- [ ] Nenhuma trava mexida: `git diff --stat origin/main -- firebase.json .github AGENTS.md CLAUDE.md .claude` vazio.
- [ ] Nenhum arquivo com letra real ou frase de outro teste (§6.2).
- [ ] Nenhuma chave no código: `git grep -n -i "AIza\|x-goog-api-key: [A-Za-z0-9]"` sem resultado com valor real.
- [ ] **Verificação das tarefas já feitas (`e5f56d8`):** conferir que `parseGeminiCandidates` cumpre §4.3 (regex da URL, host normalizado, `|` das pontas, dedupe pelo caminho) e que `cifraclubPage.ts` cumpre §4.2. Se não cumprir, correção em commit próprio.
- [ ] G4 conferido: o extrator de Markdown e a fixture batem com a estrutura real (ou o ajuste está feito e testado).
- [ ] G5 registrado: CORS do Jina a partir do navegador.
- [ ] G0, G2 registrados na Análise da #212 antes do PR. G3 registrado antes do release.
- [ ] PR direto para `main` (§3.2) com o corpo em pt-BR: `Parte de #205`, `Resolve #212`, o que muda (busca por Gemini em Cloud Function; extração no navegador pelo Jina, com proxies de fallback; sem gravação; sem tela), o que a pessoa deve conferir (P1 a P4 feitos; G3 registrado), e os avisos: cota compartilhada do Gemini, dependência do Jina, e R8.

## 9. Decisões registradas (sem perguntas em aberto)

Todas as decisões desta rodada estão registradas. Não há pergunta em aberto para a pessoa neste plano; G0, G2, G3, G4 e G5 são passos de execução, não de decisão.

| # | Tema | Decisão | Consequência no plano |
| --- | --- | --- | --- |
| 1 | Chromium | Descartado. Gemini para a busca, leitor e proxies para a página. | §0, §1 |
| 2 | Chave do Gemini | Secret do Firebase, só no servidor. Extração no navegador, sem chave. | §3.3, §7 |
| 3 | Guard da busca | `requireCatalogContributor` | §4.6 |
| 4 | Jina Reader | **Volta para a cadeia, como fonte primária** (reverte a correção anterior). Usa o extrator de Markdown. | §4.7, Tarefas 1b e 7, G4 |
| 5 | Plano do Gemini API | **Gratuito**, não o pago recomendado. Cota compartilhada. | §3.1, P1, R-G5, R-G6 |
| 6 | R8 | **Aceito por agora.** Verificação de termos e `robots.txt` antes do release (G3). | §3.5, G3 |
| 7 | Ordem da extração | Jina sozinho e primeiro; fallbacks HTML em corrida só se ele falhar. | §2, §4.8, Tarefa 7 |

## 10. Registro das mudanças

| Item | Situação |
| --- | --- |
| `browser.ts`, `@sparticuz/chromium`, `puppeteer-core`, Gen 2, 2 GiB | Descartados |
| Sonda (`cifraclubProbe`), `PROBE_KEY_SHA256`, gates antigos de Chromium | Descartados |
| R2, R3, R4 (riscos do Chromium) | Descartados |
| Jina Reader | **Volta** como fonte primária (decisão 4). Na correção anterior estava fora da cadeia; "nunca vence a corrida" não vale mais |
| Quatro proxies HTML | Ficam como fallback no código, sem custo extra. R-P1 e R-P4 **confirmados** pelo G1 (500/521, 403) |
| Extração por HTML (`cifraclubPage.ts`) | Mantida (Tarefa 1, `e5f56d8`). Agora é um de dois extratores |
| Extrator de Markdown | **Novo** (Tarefa 1b): `cifraclubMarkdown.ts`, reusa `classifyLine`. Desenhado sobre um exemplo sintético até G4 |
| Combinador de formatos | **Novo** (Tarefa 1b): `cifraclubSource.ts`, tenta HTML e depois Markdown na mesma resposta |
| Ordem da extração | Sequencial para o Jina, depois corrida das fallbacks (decisão 7) |
| R-P5 (formato do Jina) | Novo: validado pelo G4 |
| R-P6 (CORS a partir do navegador) | Novo: validado pelo G5 |
| R-P3 (dependência de um serviço gratuito) | Novo: consequência do G1 |
| R1 (bloqueio do Cifra Club) | Ampliado: não é só IP de datacenter; o site recusa requisição que não parece de navegador (G1) |
| `CifraClubError`, `parseGeminiCandidates` | Feitos (`e5f56d8`); verificação na §8 |
| `readGeminiText` | Depende de G0 e do JSON bruto (forma A ou B) |
| Gemini no plano pago | Não usado: plano gratuito (decisão 5) |
| R8 como pergunta bloqueante | Aceito por agora, verificação antes do release (decisão 6) |
| Base e PR | Direto para `main`, sem estágio `develop` (§3.2) |
| `docs/sistema.md` | Enxugar pelo menos o mesmo número de linhas acrescentadas, ou justificar no PR |
