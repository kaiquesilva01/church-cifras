# Buscar e extrair cifra do Cifra Club: plano de implementação (#212)

> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos (§6). Cada tarefa começa pelo teste (TDD). Passos com checkbox (`- [ ]`) para acompanhamento. **Nenhum passo deste plano faz deploy:** produção só muda pelo merge do release, feito pelo orquestrador com as travas. Os passos manuais da pessoa estão todos em §7.

**Goal:** dar à entrega de importação (#215) duas operações: (1) **buscar por nome** no Cifra Club e devolver candidatos (nome, artista, link); (2) **obter a página** de um candidato escolhido e devolver tom, capotraste e corpo, pelo mesmo `formatCifraClub` das #209 a #211. Esta entrega **não grava nada** (#214) e **não tem tela** (#215).

**Architecture:** três partes, sem nenhuma chamada do servidor ao Cifra Club:

- `packages/chords` (puro, sem I/O, compartilhado): `CifraClubError`, extração dos três campos do HTML (`cifraclubPage.ts`) e validação da URL de destino (`isCifraClubPageUrl`). Nenhuma dependência nova.
- `apps/functions/src/cifraclub/` (Cloud Function leve, sem Chromium): a **busca** pede ao Gemini API, com a ferramenta `google_search`, a lista de links do Cifra Club em texto formatado. A chave é um secret do Firebase Functions. Nenhuma dependência nova: `fetch` é global no Node 22.
- `apps/web/src/cifraclub/` (navegador, sem chave): a **extração** pede a página a quatro proxies públicos em paralelo e fica com a primeira resposta que traz a cifra. Quem visita o Cifra Club é o servidor do proxy.

**Tech Stack:** TypeScript `strict` (`noUncheckedIndexedAccess`), Vitest 5 (`packages/chords`, `apps/functions`, `apps/web`), `firebase-functions/params` (`defineSecret`), Gemini API (endpoint, modelo e formato de resposta a confirmar em G0, §6.3).

**Issue:** #212, "Parte de #205". **Base e PR:** `origin/main`, PR direto para `main` (ver §3.2). **Donos:** `backend-dev` (`packages/chords`, `apps/functions`) e `frontend-dev` (`apps/web/src/cifraclub/`). Nenhuma tela: a extração é um módulo testável, chamado pela #215.

**Decisões registradas (não reabrir):**
1. Gemini + proxies no lugar de Chromium. Chromium, Puppeteer, Gen 2, sonda e os gates antigos de Chromium estão descartados.
2. Busca: Cloud Function leve, secret `GEMINI_API_KEY`. Extração: no navegador, sem chave.
3. Guard de quem busca: `requireCatalogContributor`.
4. **Jina Reader fora da cadeia** (decisão da pessoa): devolve Markdown, sem os campos de cifra.
5. **Gemini no plano gratuito** (decisão da pessoa, não o pago recomendado). Consequência em §3.1 e R-G5/R-G6.
6. **R8 aceito por agora** (decisão da pessoa). Verificar termos de uso e `robots.txt` do Cifra Club é passo antes do release, não bloqueia a implementação (§3.4, G3).

---

## 1. Contexto e o que mudou

O `curl` do Cloud Shell no IP do GCP deu **403 com corpo de 429 bytes** (captura da pessoa, com os headers da issue). O Cifra Club recusa IP de datacenter do Google Cloud. Por isso nada sai do servidor do Google para o site. A busca passa a ser feita pelo Gemini, cuja pesquisa no Google é infraestrutura do Gemini. A extração passa a ser feita no navegador, por proxies públicos.

Reaproveitado (existia só no plano anterior; reescrito aqui com a mesma interface, com fixtures e testes próprios):

- `cifraclubPage.ts`: `extractCifraClubPage` e `isCifraClubPageUrl`. É agnóstico de como o HTML foi obtido.
- O guard `requireCatalogContributor` (`apps/functions/src/auth/guards.ts`) e `guardDeps` (`apps/functions/src/index.ts`).
- `formatCifraClub` (`packages/chords/src/cifraclub.ts`), usado sem mudança.

Não reaproveitado: `cifraclubCapo.ts` (#211). Transpor é da #215.

## 2. Fluxo

1. **Busca (servidor).** O navegador chama `searchCifraClub({ query })` (a #215 fará a chamada). A função valida a busca, pede ao Gemini a lista de links do Cifra Club, lê as linhas em formato de tabela, descarta o que não passa na allowlist e devolve até 10 candidatos.
2. **Extração (navegador).** `importCifraClubPage(url)` tenta as **quatro fontes** em paralelo. Cada fonte só vence se o HTML que devolve **passa na extração** (`extractCifraClubPage(html).body !== null`). Vence a primeira válida; as outras são canceladas. Se nenhuma vence, erro `unavailable`.
3. O texto final sai de `formatCifraClub`. Nada é gravado.

A regra de validação por extração é a única mudança em relação à ideia original de "primeira resposta": sem ela, uma página de erro do proxy venceria sem trazer cifra.

## 3. Gatilhos e riscos

### 3.1 Gatilho 3 (custo novo): reavaliado

Antes (plano de Chromium): Gen 2, 2 GiB, Chromium, imagem de deploy com o binário. Agora:

| Item | O que é | Custo |
| --- | --- | --- |
| `searchCifraClub` | Cloud Function leve, memória e timeout padrão do v2 (timeout 60 s para a chamada ao Gemini) | desprezível: sem binário, sem imagem grande |
| Chamada ao Gemini API | uma chamada por busca, com `google_search` (grounding), **plano gratuito** | **custo zero dentro da cota gratuita**, que é cobrada em conta própria, fora do compute do GCP. Os limites da cota gratuita (requisições por minuto e por dia) **não foram verificados** nesta etapa: conferir na página de limites antes do release |
| Cota compartilhada | a cota do plano gratuito é da chave, e a chave é de todo o ministério | **Se a cota acabar, a busca cai para todas as pessoas ao mesmo tempo.** O Gemini responde 429, que vira `unavailable` (§4.4). É aceitável para o uso de um ministério, mas fica registrado: a pessoa precisa saber disso ao ver "busca indisponível" |
| Extração (quatro fontes) | no navegador | zero custo de GCP; custo e limites são dos proxies (não verificados) |
| Volume | estimativa: dezenas de buscas por semana (a confirmar pela pessoa) | dentro da cota, se a estimativa estiver certa |

Nenhuma API nova no GCP além das que o projeto já usa. O Secret Manager guarda o secret do Firebase; se a API não estiver ativa no projeto, o CLI pede a ativação (passo manual, §7).

### 3.2 Base e PR: sem estágio develop nesta entrega

**Decisão de origem:** Análise Agêntica da #205, lição "Fluxo Git fora do padrão aceito explicitamente pela pessoa (worktree/PR direto em `main`, sem passar por `develop`)", e o pedido explícito para esta entrega de partir de `origin/main`. Toda a #205 (#209 a #212) usa `origin/main` como base e PR direto para `main`, e já está em produção assim nas #209, #210 e #211.

Consequência: **não existe estágio `develop` nesta entrega inteira.** Quando este plano diz "antes do merge", quer dizer antes do merge direto em `main`, que é o único merge desta entrega. Pré-voos futuros não devem reabrir isso.

Observação de trava: o `git-guard` pode bloquear PR com base `main` fora do fluxo do release. Se bloquear, é trava (gatilho 7) e vai para a pessoa.

### 3.3 Gatilhos (demais)

- **Gatilho 2 (muda o que um papel faz): sim, decidido.** Quem tem ministério passa a poder buscar cifras pela Cloud Function (guard `requireCatalogContributor`). A extração no navegador **não passa pelo servidor**: qualquer usuário logado consegue rodá-la no próprio navegador se a #215 não restringir a tela. A #215 precisa restringir (registrar no plano dela).
- **Gatilho 4 (passo manual da pessoa): sim, em §7.** Criar a chave, ativar a API, guardar o secret no Firebase, e garantir que o secret existe **antes do merge direto em `main`** da PR que traz o callable. Sem o secret, o `firebase deploy` do release falha, e isso vira incidente.
- **Gatilho 7 (trava): não.** `firebase.json`, `.github/workflows/deploy.yml` e `.claude/` ficam intactos. O deploy usa o secret sem mudar o workflow.
- **Gatilho 1 e 6: não.** Nada é gravado. A busca manda ao Gemini só o nome da música (não é dado pessoal). A extração manda a URL da página aos proxies (R8).
- **Gatilho 5: não.** `docs/sistema.md` ("Não-objetivos decididos") não proíbe importar de fonte externa.

### 3.4 Modelo e endpoint do Gemini: verificação

Verificado com a documentação oficial (lida por um resumidor, que redirecionou de `ai.google.dev` para `aistudio.google.com`):

- **`google_search` é a ferramenta atual.** `google_search_retrieval` é de modelos antigos.
- **Dois formatos de chamada aparecem:**
  - Forma A, `generateContent` (protótipo): `POST .../v1beta/models/<modelo>:generateContent`, com `"tools": [{"google_search": {}}]`. Resposta em `candidates[0].content.parts[*].text`.
  - Forma B, `interactions` (documentação lida): `POST .../v1beta/interactions`, com header `Api-Revision: 2026-05-20`, com `"tools": [{"type": "google_search"}]`. Resposta em `steps`, com o passo `type: "model_output"` e o texto em `content`. **A forma da resposta não é a da forma A.**
- **Modelo:** o protótipo usa `gemini-3-flash-preview`, que a documentação lida mostra como **Preview**, não descontinuado. A mesma página cita `gemini-3.5-flash-lite` e `gemini-helium` como recomendados. **Não confirmei os IDs na página bruta.**

**Pendência explícita (bloqueia a Tarefa 3):** G0 (§6.3). A pessoa confirma endpoint, modelo e forma, e devolve o JSON bruto da resposta (sem a chave). Com o JSON bruto, o parser de `readGeminiText` é desenhado e testado contra a resposta real, e não contra o que se lembra da documentação. Se G0 escolher a forma B, `readGeminiText` muda por inteiro, não só a URL.

### 3.5 Riscos

| # | Risco | Como lidar |
| --- | --- | --- |
| R1 | O Cifra Club recusa o IP do GCP (**confirmado**, 403 com 429 bytes). | Nenhum acesso do servidor ao site. Busca no Gemini, página pelos proxies. |
| R-P1 | Os quatro proxies também podem ser bloqueados pelo Cifra Club (são IPs compartilhados e conhecidos). | G1: spike local (§5, Tarefa 0). Se nenhuma fonte passa, a #212 para e volta para a pessoa. Se só algumas passam, a cadeia final tem só essas. |
| R-P2 | Os proxies são serviços de terceiros: veem a URL, devolvem o HTML inteiro e podem registrar o acesso. | Assumido, com R8 aceito (§0, decisão 6). Não há dado pessoal no caminho. |
| R-P3 | Disponibilidade e limites de uso dos proxies são desconhecidos. | Timeout por fonte (15 s), cancelamento das demais ao vencer, erro `unavailable` quando todas falham. |
| R-G1 | Endpoint, modelo e forma da resposta do Gemini podem não ser os do protótipo (§3.4). | G0 antes da Tarefa 3. Se G0 mudar a forma da resposta, muda `readGeminiText` (§4.4). |
| R-G2 | O Gemini pode inventar URLs ou responder fora do formato. | Cada linha é lida com regex, a URL passa na allowlist, o host é normalizado e linhas inválidas são descartadas. Texto sem nenhuma linha válida é lista vazia (F14). |
| R-G3 | Abuso de custo: qualquer catalog contributor pode fazer muitas buscas. | `maxInstances: 5` e o guard. Limite por usuário fica para depois (não pedido). |
| R-G4 | **Secret ausente no release:** o `firebase deploy` das Functions falha se `GEMINI_API_KEY` não existe no projeto de produção. Isso vira incidente. | Gate G2 (§6.3): o secret existe antes do merge direto em `main`. |
| R-G5 | **Plano gratuito:** o Google pode usar os dados das requisições gratuitas para melhorar produtos (termos da própria API). | Decisão da pessoa (decisão 5). O prompt é só o nome da música. Registrado. |
| R-G6 | **Cota compartilhada:** cota esgotada derruba a busca para todas as pessoas ao mesmo tempo (429 vira `unavailable`). | Aceito e registrado (§3.1). A mensagem ao usuário diz "busca indisponível agora", sem detalhe do Gemini. |
| R-G7 | Falha de configuração (modelo errado, chave errada) vira `unavailable` silencioso. | `generateSearchText` registra no log o status HTTP quando a chamada falha (F15). Nunca a query nem a chave. |
| R-S | Prompt injection pelo texto da busca. | A saída é lida em formato estrito e cada URL passa na allowlist. Não há ação que dependa do texto além de montar candidatos. |
| R8 | Rotear a página do Cifra Club por proxies de terceiros é uma forma explícita de contornar a proteção do site. Termos de uso e `robots.txt` **não foram verificados**. | **Aceito por agora** (decisão 6). Passo antes do release, não bloqueia a implementação: a pessoa verifica os termos e o `robots.txt` e registra o resultado na Análise da #212 (G3). |

## 4. Interfaces TypeScript exatas

### 4.1 `packages/chords/src/cifraclubErrors.ts` (puro, compartilhado)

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

### 4.2 `packages/chords/src/cifraclubPage.ts` (puro, compartilhado)

```ts
export interface CifraClubPageFields {
  /** innerHTML do botão `data-anchor="--chord-tone"`; null se não existe. */
  tone: string | null;
  /** innerHTML do botão `data-anchor="--chord-capo"`; null se a página não tem a linha. */
  capo: string | null;
  /** innerHTML do primeiro `<pre>` depois de `id="chordPage"`; null se não achou. */
  body: string | null;
}

/** Lê os três campos. Não interpreta: quem interpreta é `formatCifraClub`. */
export function extractCifraClubPage(html: string): CifraClubPageFields;

/**
 * true só para `https`, host `www.cifraclub.com.br` ou `cifraclub.com.br`, sem usuário, senha
 * nem porta, e caminho com pelo menos dois segmentos (`/banda/musica/`). `/busca/?q=...` é recusado.
 */
export function isCifraClubPageUrl(url: string): boolean;
```

Reexports em `packages/chords/src/index.ts` (Tarefa 1): `CifraClubError`, `CifraClubErrorCode`, `extractCifraClubPage`, `isCifraClubPageUrl`, `CifraClubPageFields`. **Não** reexportar `htmlToText`: nenhuma tarefa desta entrega precisa dele (F7).

### 4.3 `apps/functions/src/cifraclub/parseCandidates.ts` (puro)

```ts
export interface CifraClubCandidate {
  title: string;  // nome da música; nunca vazio
  artist: string; // artista; string vazia quando a linha não traz
  url: string;    // `https://www.cifraclub.com.br/<caminho>`, sempre passa isCifraClubPageUrl
}

export const MAX_CANDIDATES = 10;

/**
 * Lê o texto do modelo linha a linha, em formato de tabela: `ITEM | Nome | Artista | URL`.
 * - tira `*`, crases e os `|` das pontas da linha (tabela markdown);
 * - acha a URL por regex (`https?://` até espaço, `)`, `]`, `>`, aspas ou crase), tirando pontuação final,
 *   então aceita URL dentro de link markdown ou seguida de `)`/`>`;
 * - nome e artista são os campos antes da URL, sem a coluna ITEM (texto ou número);
 * - host normalizado: a URL devolvida é sempre `https://www.cifraclub.com.br/<caminho>`, com ou sem `www.`
 *   na resposta, e o dedupe é pelo caminho;
 * - descarta linha sem URL, URL fora da allowlist, nome vazio, caminho repetido.
 * Devolve até MAX_CANDIDATES, na ordem do texto. Texto sem nenhuma linha válida devolve [] (válido).
 */
export function parseGeminiCandidates(text: string): CifraClubCandidate[];
```

### 4.4 `apps/functions/src/cifraclub/gemini.ts` (I/O injetado)

```ts
import { CifraClubError } from '@cifras/chords';

/** Confirmado em G0 (§6.3). Placeholder até lá; nenhum teste depende do valor. */
export const GEMINI_MODEL: string;

/** Corpo da chamada com grounding, na forma confirmada em G0 (A `generateContent` ou B `interactions`). */
export function buildSearchBody(query: string): unknown;

/**
 * Lê o texto da resposta, na forma confirmada em G0. **Pode mudar por inteiro** conforme G0:
 * forma A lê `candidates[0].content.parts[*].text`; forma B lê os `content` dos passos `model_output`.
 * Regra (F14): sem nenhum texto na resposta -> CifraClubError('unavailable'); texto sem linha válida
 * não é erro aqui (o parser devolve []).
 */
export function readGeminiText(json: unknown): string;

export interface GeminiDeps {
  fetch: typeof fetch;
  apiKey: string;
  timeoutMs?: number; // padrão 45_000
}

/**
 * POST com a chave no header `x-goog-api-key` (nunca na URL). Toda falha vira CifraClubError('unavailable'):
 * rede (sem status), HTTP não-2xx (com status), corpo que não é JSON ou sem texto. Falha HTTP e de
 * rede são registradas com `console.error` contendo só o status (nunca a query, nunca a chave, nunca o corpo).
 */
export function generateSearchText(query: string, deps: GeminiDeps): Promise<string>;
```

### 4.5 `apps/functions/src/cifraclub/search.ts` (puro com dependência injetada)

```ts
import { CifraClubError } from '@cifras/chords';
import type { CifraClubCandidate } from './parseCandidates';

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
- `CifraClubError` com `unavailable`, `blocked` -> `unavailable` (mensagem: "Busca indisponível agora. Tente de novo."), sem detalhe do Gemini;
- qualquer outro erro -> `HttpsError('internal', 'Não foi possível buscar agora. Tente de novo.')`, com `console.error` contendo só o nome da classe do erro (F9).

O resultado é `{ candidates: CifraClubCandidate[] }`.

### 4.7 `apps/web/src/cifraclub/pageSources.ts`

```ts
export type PageSourceName = 'allorigins-raw' | 'allorigins-get' | 'codetabs' | 'corsproxy';

export interface PageSource {
  readonly name: PageSourceName;
  /** URL do proxy para a página-alvo (já validada). */
  buildUrl(target: string): string;
  /** Lê o corpo como texto. `allorigins-get` devolve JSON com `contents`; lança se não vier string. */
  readBody(res: Response): Promise<string>;
}

/** Quatro fontes (Jina Reader fora, decisão 4 do §0). A lista final é conferida contra o resultado de G1 (F16). */
export const PAGE_SOURCES: readonly PageSource[];
```

| Fonte | `buildUrl(target)` | Corpo |
| --- | --- | --- |
| `allorigins-raw` | `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}` | HTML cru |
| `allorigins-get` | `https://api.allorigins.win/get?url=${encodeURIComponent(target)}` | JSON, campo `contents` |
| `codetabs` | `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(target)}` | HTML cru |
| `corsproxy` | `https://corsproxy.io/?${encodeURIComponent(target)}` | HTML cru |

Diferença em relação ao protótipo: o alvo é sempre `encodeURIComponent`, para o proxy não confundir a `?` da página com a sua própria query string.

### 4.8 `apps/web/src/cifraclub/fetchPage.ts`

```ts
import { CifraClubError, extractCifraClubPage } from '@cifras/chords';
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
 * Corrida entre as fontes: vence a primeira cujo HTML tem o `<pre>` da cifra. As demais são canceladas.
 * URL fora da allowlist -> invalid-url, sem chamada. Nenhuma fonte válida -> unavailable.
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

Fluxo de cada tarefa: teste primeiro (vermelho), código, teste verde, commit em inglês (Conventional Commits). **Nenhum teste faz rede real:** todo `fetch` é mock tipado, sem parâmetros nomeados que não são usados (F6): mocks que não leem os argumentos usam `vi.fn<typeof fetch>(async () => ...)` ou não declaram parâmetros.

Regra de fixtures (§6.2): sintéticas, sem letra real, sem frase das #209 a #211 nem da Análise da #205, sem frase de outro teste do repositório. Capotraste de exemplo: `4ª casa` (`1ª casa` já está em `cifraclubCapo.test.ts`, F5).

### Tarefa 0: pré-voo (sem código)

Arquivos: nenhum no repositório. Rascunhos fora dele.

- [ ] **G0 (pessoa, Gemini):** ver §6.3. Saída: a forma (A ou B), o `<MODELO>`, e o JSON bruto da resposta (sem a chave).
- [ ] **G1 (agente, spike local):** rodar as quatro fontes de §4.7 com a URL de teste `https://www.cifraclub.com.br/legiao-urbana/eduardo-e-monica/`, a partir da máquina de desenvolvimento (IP residencial), no máximo 2 requisições por fonte. Para cada uma: status HTTP, bytes, se o HTML tem `data-anchor="--chord-tone"` e `#chordPage` com `<pre>` (regex só para decidir), e se o cabeçalho `Access-Control-Allow-Origin` permite o navegador. **Sem HTML salvo no repositório** (tem letra real); se for salvar para estudo, fora do repositório, e apagar depois.
- [ ] Devolver ao orquestrador o resultado de G1: quais fontes passam. Se nenhuma passar, parar (gate G1).

### Tarefa 1: `packages/chords`: erro e extração (`backend-dev`)

Grupo A, primeiro passo (não depende de G0 nem de G1).

Arquivos:
- Criar: `packages/chords/src/cifraclubErrors.ts`
- Criar: `packages/chords/src/cifraclubPage.ts`
- Criar: `packages/chords/src/cifraclubPage.test.ts`
- Criar: `packages/chords/src/__tests__/cifraclubPageFixtures.ts`
- Modificar: `packages/chords/src/index.ts` (reexports, §4.2)

- [ ] **Fixture** (`cifraclubPageFixtures.ts`):

```ts
// Página inventada, com a estrutura do Cifra Club. Sem letra real.
export const TONE_HTML = 'Dm (com forma de F)';
export const CAPO_HTML = '4ª casa';

export const PAGE_HTML = `
<html><body>
  <div class="cabecalho">
    <button data-anchor="--chord-tone" class="btn">${TONE_HTML}</button>
    <button class="btn" data-anchor="--chord-capo">${CAPO_HTML}</button>
  </div>
  <div id="menu"><pre>NAO DEVE SER LIDO</pre></div>
  <main id="chordPage"><article>
    <pre><div><b>F</b>   <b>Bb</b></div><div>Janela sem nome ao vento</div></pre>
  </article></main>
</body></html>`;

export const PAGE_WITHOUT_CAPO = PAGE_HTML.replace(/<button class="btn" data-anchor="--chord-capo">.*?<\/button>/, '');

export const PAGE_WITHOUT_PRE = '<html><body><main id="chordPage"><article><p>Página sem bloco de acordes</p></article></main></body></html>';
```

- [ ] **Teste** (`cifraclubPage.test.ts`):

```ts
import { describe, expect, it } from 'vitest';
import { extractCifraClubPage, isCifraClubPageUrl } from './cifraclubPage';
import { CAPO_HTML, PAGE_HTML, PAGE_WITHOUT_CAPO, PAGE_WITHOUT_PRE, TONE_HTML } from './__tests__/cifraclubPageFixtures';

describe('extractCifraClubPage', () => {
  it('lê tom, capotraste e o primeiro pre depois de chordPage', () => {
    const f = extractCifraClubPage(PAGE_HTML);
    expect(f.tone).toBe(TONE_HTML);
    expect(f.capo).toBe(CAPO_HTML);
    expect(f.body).toContain('<div><b>F</b>');
    expect(f.body).not.toContain('NAO DEVE SER LIDO');
  });
  it('capotraste ausente vira null', () => {
    expect(extractCifraClubPage(PAGE_WITHOUT_CAPO).capo).toBeNull();
  });
  it('sem o pre da cifra, body é null', () => {
    expect(extractCifraClubPage(PAGE_WITHOUT_PRE).body).toBeNull();
  });
  it('aceita atributos em outra ordem e aspas simples', () => {
    const html = "<button class='x' data-anchor='--chord-tone'>G</button><main id='chordPage'><pre>a</pre></main>";
    expect(extractCifraClubPage(html)).toMatchObject({ tone: 'G', body: 'a' });
  });
  it('HTML vazio devolve tudo null', () => {
    expect(extractCifraClubPage('')).toEqual({ tone: null, capo: null, body: null });
  });
});

describe('isCifraClubPageUrl', () => {
  it.each([
    'https://www.cifraclub.com.br/banda/musica/',
    'https://cifraclub.com.br/banda/musica/',
  ])('aceita %s', (url) => expect(isCifraClubPageUrl(url)).toBe(true));

  it.each([
    'http://www.cifraclub.com.br/banda/musica/',
    'https://www.cifraclub.com.br.evil.test/x/y/',
    'https://user:pass@www.cifraclub.com.br/x/y/',
    'https://www.cifraclub.com.br:8443/x/y/',
    'https://www.cifraclub.com.br/',
    'https://www.cifraclub.com.br/banda/',
    'https://www.cifraclub.com.br/busca/?q=abc',
    'not a url',
    '',
  ])('recusa %s', (url) => expect(isCifraClubPageUrl(url)).toBe(false));
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código** (`cifraclubErrors.ts` como em §4.1; `cifraclubPage.ts`):

```ts
const HOSTS = new Set(['www.cifraclub.com.br', 'cifraclub.com.br']);
const TONE_BUTTON = /<button\b[^>]*\bdata-anchor=["']--chord-tone["'][^>]*>([\s\S]*?)<\/button>/i;
const CAPO_BUTTON = /<button\b[^>]*\bdata-anchor=["']--chord-capo["'][^>]*>([\s\S]*?)<\/button>/i;
const CHORD_PAGE = /id=["']chordPage["']/i;
const PRE = /<pre\b[^>]*>([\s\S]*?)<\/pre>/i;

export function extractCifraClubPage(html: string): CifraClubPageFields {
  const tone = TONE_BUTTON.exec(html)?.[1] ?? null;
  const capo = CAPO_BUTTON.exec(html)?.[1] ?? null;
  const anchor = CHORD_PAGE.exec(html);
  const body = anchor ? (PRE.exec(html.slice(anchor.index))?.[1] ?? null) : null;
  return { tone, capo, body };
}

export function isCifraClubPageUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    const segments = url.pathname.split('/').filter(Boolean);
    return (
      url.protocol === 'https:' &&
      HOSTS.has(url.hostname) &&
      url.username === '' &&
      url.password === '' &&
      url.port === '' &&
      segments.length >= 2
    );
  } catch {
    return false;
  }
}
```

- [ ] `npm test -w @cifras/chords` verde; `npm run typecheck -w @cifras/chords`.
- [ ] Commit: `feat(212): add cifraclub page extraction and shared error type`.

### Tarefa 2: `parseGeminiCandidates` (`backend-dev`)

Grupo A, segundo passo: **depende da Tarefa 1** (usa `isCifraClubPageUrl`). Não depende de G0.

Arquivos:
- Criar: `apps/functions/src/cifraclub/parseCandidates.test.ts`
- Criar: `apps/functions/src/cifraclub/parseCandidates.ts`

- [ ] **Teste** (sintético):

```ts
import { describe, expect, it } from 'vitest';
import { MAX_CANDIDATES, parseGeminiCandidates } from './parseCandidates';

const TEXT = [
  'ITEM | Nome | Artista | URL',
  'ITEM | Canção Inventada | Banda Fictícia | https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/',
  '**2** | **Outra Letra** | Grupo Teste | https://cifraclub.com.br/grupo-teste/outra-letra/.',
  'texto solto sem link',
  'ITEM | Fora | Ninguém | https://exemplo.invalido/x/y/',
  'ITEM | Canção Inventada | Banda Fictícia | https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/',
  'ITEM | Sem link | Alguém |',
  'ITEM |  | Alguém | https://www.cifraclub.com.br/alguem/sem-titulo/',
  '| ITEM | Tabela | Markdown | https://www.cifraclub.com.br/tabela/markdown/ |',
  '1. Link | [Título com link](https://www.cifraclub.com.br/banda-link/titulo-link/) | Artista Link',
  'ITEM | Entre aspas | Banda | <https://www.cifraclub.com.br/banda-aspas/entre-aspas/>',
].join('\n');

describe('parseGeminiCandidates', () => {
  it('lê só as linhas válidas, normaliza o host, sem duplicar', () => {
    expect(parseGeminiCandidates(TEXT)).toEqual([
      { title: 'Canção Inventada', artist: 'Banda Fictícia', url: 'https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/' },
      { title: 'Outra Letra', artist: 'Grupo Teste', url: 'https://www.cifraclub.com.br/grupo-teste/outra-letra/' },
      { title: 'Tabela', artist: 'Markdown', url: 'https://www.cifraclub.com.br/tabela/markdown/' },
      { title: 'Título com link', artist: 'Artista Link', url: 'https://www.cifraclub.com.br/banda-link/titulo-link/' },
      { title: 'Entre aspas', artist: 'Banda', url: 'https://www.cifraclub.com.br/banda-aspas/entre-aspas/' },
    ]);
  });
  it('a mesma música com e sem www é um candidato só', () => {
    const out = parseGeminiCandidates(
      'ITEM | A | B | https://cifraclub.com.br/x/y/\nITEM | A | B | https://www.cifraclub.com.br/x/y/',
    );
    expect(out).toHaveLength(1);
  });
  it('texto vazio ou sem linha válida devolve []', () => {
    expect(parseGeminiCandidates('')).toEqual([]);
    expect(parseGeminiCandidates('nenhum resultado encontrado')).toEqual([]);
  });
  it('limita a MAX_CANDIDATES e mantém a ordem', () => {
    const many = Array.from({ length: MAX_CANDIDATES + 3 }, (_, i) =>
      `ITEM | Faixa ${i} | Artista ${i} | https://www.cifraclub.com.br/artista-${i}/musica-${i}/`,
    ).join('\n');
    const out = parseGeminiCandidates(many);
    expect(out).toHaveLength(MAX_CANDIDATES);
    expect(out[0]!.title).toBe('Faixa 0');
  });
  it('artista vazio é aceito como string vazia', () => {
    expect(parseGeminiCandidates('ITEM | Título | | https://www.cifraclub.com.br/banda/titulo/')).toEqual([
      { title: 'Título', artist: '', url: 'https://www.cifraclub.com.br/banda/titulo/' },
    ]);
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:** por linha: remover `*`, crases e os `|` das pontas; achar a URL com `/https?:\/\/[^\s)\]>"'`]+/`; tirar pontuação final (`.,;:`); validar com `isCifraClubPageUrl` e normalizar para `https://www.cifraclub.com.br${new URL(u).pathname}`; a parte da linha sem a URL vira `fields` (`split('|')`, `trim`); se o primeiro campo é `ITEM` ou número, sai; título é o primeiro campo, artista o segundo (ou `''`). Título vazio descarta. Dedupe pelo caminho. Parar em `MAX_CANDIDATES`.
- [ ] Testes verdes. Commit: `feat(212): parse gemini search lines into cifraclub candidates`.

### Tarefa 3: cliente do Gemini (`backend-dev`)

Grupo B. **Depende de G0** (forma, modelo e JSON bruto) e da Tarefa 1 (`CifraClubError`). Não começa antes de G0.

Arquivos:
- Criar: `apps/functions/src/cifraclub/gemini.test.ts`
- Criar: `apps/functions/src/cifraclub/gemini.ts`

- [ ] **Teste** (mock tipado; a chave nunca aparece na URL nem nos logs). A resposta de exemplo é a do JSON bruto de G0, reescrita com texto sintético e sem a chave.

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import { buildSearchBody, generateSearchText, readGeminiText } from './gemini';

const KEY = 'chave-inventada-para-teste';
const QUERY = 'Canção Inventada';

// Resposta de exemplo na forma A. Trocar pela forma de G0 se a forma B for a escolhida.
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
  it('resposta sem nenhum texto é unavailable (falha do serviço, não lista vazia)', () => {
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
  it('corpo que não é JSON vira unavailable (F9), não SyntaxError', async () => {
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
  - `buildSearchBody(query)`: prompt em pt-BR que pede pesquisar no Google a música entre aspas, listar até 10 páginas de `cifraclub.com.br`, responder só com linhas `ITEM | Nome | Artista | URL`, sem texto antes nem depois. A ferramenta de pesquisa do Google no formato de G0.
  - `readGeminiText`: na forma A, lê `candidates[0].content.parts`; sem nenhum `text` string, lança `unavailable`. Na forma B, a regra é a mesma sobre os `model_output` de `steps` (a ser confirmado com o JSON de G0).
  - `generateSearchText`: `fetch` com `method: 'POST'`, `headers` com `content-type` e `x-goog-api-key`, `body` em JSON, `signal: AbortSignal.timeout(timeoutMs ?? 45_000)` (aqui é Node 22, não jsdom: o F11 vale só para `apps/web`). Rede: `console.error('cifraclub: gemini network error')` e `unavailable`. HTTP não-2xx: `console.error('cifraclub: gemini http error', { status })` e `unavailable(status)`. Depois, `res.json()` **dentro do try** (F9): JSON inválido vira `unavailable(status)`. Nenhuma query, chave ou corpo no log.
- [ ] Testes verdes. Commit: `feat(212): add gemini grounded search client`.

### Tarefa 4: busca (`backend-dev`)

Grupo: depois das Tarefas 2 e 3.

Arquivos:
- Criar: `apps/functions/src/cifraclub/search.test.ts`
- Criar: `apps/functions/src/cifraclub/search.ts`

- [ ] **Teste** (geradores como mock tipado, sem parâmetros não usados, F6):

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

Grupo: depois da Tarefa 4. **Não mergear antes do gate G2** (§6.3).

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
- [ ] **Código:** o `defineSecret` e o `onCall` de §4.6; `requireCatalogContributor(guardDeps, uid)` antes de qualquer outra coisa; `data = (request.data ?? {})` como em `getStats` (F10); `toHttpsError` conforme §4.6, com `console.error` só do nome da classe do erro.
- [ ] `npm test -w @cifras/functions`, `npm run typecheck -w @cifras/functions`, `npm run build -w @cifras/functions` verdes.
- [ ] Commit: `feat(212): expose searchCifraClub callable with gemini secret`.

### Tarefa 6: fontes de página no navegador (`frontend-dev`)

Grupo A, paralelo à cadeia T1→T2. **Não depende de G0.** A lista final de fontes é conferida contra o resultado de G1 antes do commit (F16): se G1 tirar alguma fonte, a lista e os testes mudam juntos.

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
  it('tem as quatro fontes, sem Jina Reader', () => {
    expect(PAGE_SOURCES.map((s) => s.name)).toEqual(['allorigins-raw', 'allorigins-get', 'codetabs', 'corsproxy']);
  });
  it('cada buildUrl monta a URL da fonte, com o alvo escapado', () => {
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
  it('readBody das fontes de HTML cru devolve o texto da resposta', async () => {
    await expect(byName('codetabs').readBody(new Response('<p>oi</p>'))).resolves.toBe('<p>oi</p>');
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:** `PAGE_SOURCES` com os quatro objetos de §4.7. `allorigins-get` faz `JSON.parse(await res.text())` e confere `typeof contents === 'string'`; as demais leem `res.text()`.
- [ ] Testes verdes; typecheck do `apps/web`.
- [ ] Commit: `feat(212): add cifraclub page proxy sources`.

### Tarefa 7: corrida entre fontes (`frontend-dev`)

Grupo: **depende de G1** (lista final de fontes), da Tarefa 1 (`CifraClubError`, `extractCifraClubPage`) e da Tarefa 6.

Arquivos:
- Criar: `apps/web/src/cifraclub/fetchPage.test.ts`
- Criar: `apps/web/src/cifraclub/fetchPage.ts`
- Criar: `apps/web/src/cifraclub/__fixtures__/page.ts`

Sem `AbortSignal.any` nem `AbortSignal.timeout` (F11): o `apps/web` roda em jsdom 31.0.1 (`vite.config.ts`, `environment: 'jsdom'`), e esses métodos não estão garantidos ali. Usa-se `AbortController` e `setTimeout` com limpeza em `finally`.

- [ ] **Fixture própria** (não importar de `packages`; sem letra real):

```ts
// Página inventada. Sem letra real.
export const PAGE = `<html><body>
  <button data-anchor="--chord-tone">Dm</button>
  <button data-anchor="--chord-capo">4ª casa</button>
  <main id="chordPage"><article><pre><div><b>Dm</b>   <b>Gm7</b></div><div>Vento leve pela janela</div><div><b>Dm</b>   <b>Gm7</b></div></pre></article></main>
</body></html>`;
```

- [ ] **Teste** (fontes e fetch falsos, mock tipado, sem parâmetros não usados):

```ts
import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import type { PageSource, PageSourceName } from './pageSources';
import { fetchCifraClubFields } from './fetchPage';
import { PAGE } from './__fixtures__/page';

const URL_OK = 'https://www.cifraclub.com.br/banda-x/musica-dois/';

// Fonte falsa: o nome vai no caminho do proxy, para o fakeFetch saber quem está chamando.
function source(name: PageSourceName, body: string | Error): PageSource {
  return {
    name,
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
  it('vence a primeira fonte cujo HTML tem a cifra', async () => {
    const sources = [source('allorigins-get', 'texto sem cifra'), source('codetabs', PAGE)];
    const out = await fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources });
    expect(out.source).toBe('codetabs');
    expect(out.tone).toBe('Dm');
    expect(out.capo).toBe('4ª casa');
    expect(out.body).toContain('<div><b>Dm</b>');
  });
  it('cancela as demais ao vencer', async () => {
    const f = fakeFetch({ 'allorigins-raw': 5000 });
    const sources = [source('codetabs', PAGE), source('allorigins-raw', PAGE)];
    await fetchCifraClubFields(URL_OK, { fetch: f, sources });
    const slowCall = f.mock.calls.find(([input]) => String(input).includes('/allorigins-raw'));
    expect((slowCall?.[1] as RequestInit).signal?.aborted).toBe(true);
  });
  it('ignora fonte que lança erro de leitura', async () => {
    const sources = [source('allorigins-get', new Error('json inválido')), source('corsproxy', PAGE)];
    await expect(fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources })).resolves.toMatchObject({ source: 'corsproxy' });
  });
  it('timeout por fonte sem resposta -> unavailable', async () => {
    const sources = [source('codetabs', PAGE)];
    await expect(fetchCifraClubFields(URL_OK, { fetch: fakeFetch({ codetabs: 1000 }), sources, timeoutMs: 10 }))
      .rejects.toMatchObject({ code: 'unavailable' });
  });
  it('nenhuma fonte válida -> unavailable', async () => {
    const sources = [source('allorigins-raw', 'sem cifra'), source('corsproxy', '<html></html>')];
    await expect(fetchCifraClubFields(URL_OK, { fetch: fakeFetch(), sources })).rejects.toBeInstanceOf(CifraClubError);
  });
  it('URL fora da allowlist -> invalid-url, sem chamada', async () => {
    const f = fakeFetch();
    await expect(fetchCifraClubFields('https://evil.test/x/y/', { fetch: f, sources: [source('codetabs', PAGE)] }))
      .rejects.toMatchObject({ code: 'invalid-url' });
    expect(f).not.toHaveBeenCalled();
  });
});
```

Nota: o `fakeFetch` acima devolve `Response` com status 200, então `res.ok` é verdadeiro. Testes de HTTP não-2xx por fonte (`ok: false`) entram se G1 mostrar algum caso real.

- [ ] Rodar e ver a falha.
- [ ] **Código:**

```ts
export async function fetchCifraClubFields(url: string, deps: FetchPageDeps): Promise<FetchedPage> {
  if (!isCifraClubPageUrl(url)) throw new CifraClubError('invalid-url');
  const sources = deps.sources ?? PAGE_SOURCES;
  const timeoutMs = deps.timeoutMs ?? 15_000;
  const shared = new AbortController();
  try {
    return await Promise.any(sources.map((src) => attempt(src, url, deps.fetch, shared.signal, timeoutMs)));
  } catch {
    throw new CifraClubError('unavailable');
  } finally {
    shared.abort(); // cancela as demais: vencedora ou todas falharam
  }
}

async function attempt(
  src: PageSource,
  url: string,
  fetchFn: typeof fetch,
  cancel: AbortSignal,
  timeoutMs: number,
): Promise<FetchedPage> {
  const own = new AbortController();
  const timer = setTimeout(() => own.abort(), timeoutMs);
  const onCancel = () => own.abort();
  cancel.addEventListener('abort', onCancel);
  try {
    const res = await fetchFn(src.buildUrl(url), { signal: own.signal });
    if (!res.ok) throw new Error(`http ${res.status}`);
    const page = extractCifraClubPage(await src.readBody(res));
    if (page.body === null) throw new Error('no-body');
    return { tone: page.tone, capo: page.capo, body: page.body, source: src.name };
  } finally {
    clearTimeout(timer);
    cancel.removeEventListener('abort', onCancel);
  }
}
```

- [ ] Testes verdes; typecheck do `apps/web`.
- [ ] Commit: `feat(212): race cifraclub page sources and keep first valid extraction`.

### Tarefa 8: importação (`frontend-dev`)

Grupo: depois da Tarefa 7 (que depende de G1).

Arquivos:
- Criar: `apps/web/src/cifraclub/importCifraClub.test.ts`
- Criar: `apps/web/src/cifraclub/importCifraClub.ts`

- [ ] **Teste** (fonte única com HTML de fixture, sem parâmetros não usados):

```ts
import { describe, expect, it, vi } from 'vitest';
import type { PageSource } from './pageSources';
import { importCifraClubPage } from './importCifraClub';
import { PAGE } from './__fixtures__/page';

const URL_OK = 'https://www.cifraclub.com.br/banda-x/musica-dois/';
const onlySource = (html: string): PageSource => ({
  name: 'codetabs',
  buildUrl: (t: string) => `https://proxy.invalido/?u=${encodeURIComponent(t)}`,
  readBody: async () => html,
});

describe('importCifraClubPage', () => {
  it('devolve o texto da cifra com tom, capotraste e fonte, sem avisos', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => new Response('x'));
    const out = await importCifraClubPage(URL_OK, { fetch: fetchFn, sources: [onlySource(PAGE)] });
    expect(out.url).toBe(URL_OK);
    expect(out.source).toBe('codetabs');
    expect(out.tone).toBe('Dm');
    expect(out.text).toContain('Tom: Dm\nCapotraste: 4ª casa');
    expect(out.warnings).toEqual([]);
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:** `fetchCifraClubFields(url, deps)` e `formatCifraClub({ tone, capo, body })`, devolvendo `{ ...formatted, url, source }`. Sem gravação, sem UI.
- [ ] Testes verdes. Commit: `feat(212): import cifraclub page into formatted text`.

### Tarefa 9: documentação (`backend-dev`)

Grupo: depois das Tarefas 5 e 8.

Arquivos: `docs/sistema.md`.

Estado de partida: **300 linhas em `origin/main`**, o alvo do arquivo ("até cerca de 300"). F17.

- [ ] Antes de escrever, escolher no próprio `docs/sistema.md` uma ou mais seções com texto redundante ou desatualizado, e enxugar **pelo menos o mesmo número de linhas** que a Tarefa 9 acrescenta. Isso fica no mesmo PR.
- [ ] Se não houver corte limpo, aceitar o excesso e escrever a justificativa no corpo do PR (tamanho, motivo, e que o arquivo volta ao alvo na próxima entrega que o mexer).
- [ ] Acrescentar em "Functions e jobs": `searchCifraClub` (papel: quem tem ministério, pelo guard; faz: busca candidatos no Gemini, sem gravar; secret `GEMINI_API_KEY`).
- [ ] Em "Limites conhecidos e pendências": a extração roda no navegador, por quatro proxies de terceiros (fontes instáveis, podem falhar a qualquer momento, não verificados); a busca depende do Gemini API no plano gratuito (cota compartilhada); R8, termos de uso e `robots.txt` do Cifra Club, não verificados.
- [ ] Commit: `docs(212): document cifraclub search and browser extraction`.

## 6. Ordem, paralelismo e gates

### 6.1 Grupos

| Grupo | Tarefas | Quem | Depende de | Arquivos | Pode começar? |
| --- | --- | --- | --- | --- | --- |
| 0 | G0 (pessoa), G1 (spike) | pessoa / `backend-dev` | nada | nenhum no repo | sim, em paralelo entre si |
| A1 | T1 (`packages/chords`) → T2 (`parseCandidates`) | `backend-dev` | nada (T2 depende de T1) | `packages/chords/*`, `parseCandidates*` | **sim, sem esperar G0** |
| A2 | T6 (`pageSources`) | `frontend-dev` | nada | `apps/web/src/cifraclub/pageSources*` | **sim, sem esperar G0**; a lista final confere com G1 antes do commit |
| B1 | T3 (`gemini.ts`) → T4 (`search.ts`) → T5 (`index.ts`) | `backend-dev` | **G0** (T3), T1, T2; T5 também **G2** para merge | `gemini*`, `search*`, `index.ts` | **não antes de G0** |
| B2 | T7 (`fetchPage`) → T8 (`importCifraClub`) | `frontend-dev` | **G1** (lista final de fontes), T1, T6 | `apps/web/src/cifraclub/*` | **não antes de G1** |
| F | T9 (`docs/sistema.md`) | `backend-dev` | T5 e T8 | `docs/sistema.md` | por último |

Conflito de arquivo: `packages/chords/src/index.ts` é tocado só na T1. `backend-dev` (chords, functions) e `frontend-dev` (`apps/web`) não compartilham arquivo. `apps/web` não recebe tela nem rota.

Resumo: **Grupo A (T1→T2, T6) começa já.** T7 e T8 esperam G1. T3→T4→T5 esperam G0.

### 6.2 Fixtures e direitos autorais

- Todas as fixtures são **sintéticas**: nomes inventados e acordes de exemplo. Nada copiado de cifra real.
- Capotraste de exemplo: `4ª casa` (sem ocorrência em `origin/main`; `1ª casa` já existe em `cifraclubCapo.test.ts`, F5).
- Antes de cada commit de teste, rodar `git grep -n -i -F "<trecho>" origin/main -- packages apps e2e` para cada frase nova. Se aparecer em outro lugar, trocar a frase. (Caso já tratado: "Música 0" existe como rótulo em `SortableItems.test.tsx`; a fixture usa "Faixa N".)
- Pendência 1 da Análise da #205 (letra real em `cifraclubLines.test.ts`): não é corrigida aqui; esta entrega não a agrava.
- Nenhum HTML de página real é salvo no repositório, nem na spike (G1). Nenhuma resposta real do Gemini é salva no repositório: a de G0 vira exemplo sintético.

### 6.3 Gates

- **G0 (pessoa): endpoint, modelo, forma e JSON bruto do Gemini.** A pessoa roda **uma** chamada real com a própria chave, do terminal dela, sem colar a chave no chat. Templates (troque `<MODELO>` e exporte `GEMINI_API_KEY` no terminal):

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

  **O que a pessoa devolve:** (a) a forma que funcionou, A ou B; (b) o `<MODELO>` que funcionou; (c) o **JSON bruto completo da resposta**, sem a chave (e sem outros dados pessoais). O JSON bruto é o que desenha `readGeminiText`. Se nenhum modelo funcionar, parar: a Tarefa 3 não começa.

  Candidatos a `<MODELO>`, a confirmar (não verificados na página bruta): `gemini-3-flash-preview` (protótipo, preview), `gemini-3.5-flash-lite` e `gemini-helium` (citados como recomendados pela documentação lida).

- **G1 (agente): proxies.** Resultado da Tarefa 0. Se nenhuma das quatro fontes devolve a cifra, parar a #212 e voltar à pessoa. Se só algumas passam, a lista de `PAGE_SOURCES` muda junto com os testes da Tarefa 6 e 7 (F16). G1 **não** depende de G0.
- **G2 (pessoa): secret existe antes do merge direto em `main`.** Ver §7 (P3 e P4). Sem ele, a PR com a Tarefa 5 não é mergeada, porque o release falharia. Único merge desta entrega (§3.2).
- **G3 (pessoa): verificação de R8 antes do release.** Não bloqueia a implementação. A pessoa verifica os termos de uso e o `robots.txt` do Cifra Club e registra o resultado na Análise da #212 antes do release (decisão 6).

## 7. Passos manuais da pessoa (gatilho 4)

Todos manuais. O agente não cria chave, não mexe em console e não roda `secrets:set`.

- **P1. Criar a chave do Gemini, no plano gratuito.** Pelo Google AI Studio (aistudio.google.com, "Get API key"), escolhendo o projeto do Firebase de produção (o `FIREBASE_PROJECT_ID` do GitHub, **não** o projeto do Cloud Shell da captura, `cifras-louvor-5dd50`, que pode ser outro). Plano **gratuito**, como decidido. Lembrar: cota gratuita é compartilhada por todo o ministério, e cota esgotada derruba a busca para todos (R-G6). Os termos do plano gratuito permitem que o Google use os dados das requisições para melhorar produtos (R-G5); o prompt é só o nome da música.
- **P2. Ativar a API e restringir a chave.** Ativar "Generative Language API" no projeto. Restringir a chave só a essa API. **Sem restrição de IP**: a Cloud Function tem IP variável, e a chave ficaria bloqueada.
- **P3. Guardar o secret.** No terminal da pessoa, na raiz do repositório, com a sessão do Firebase já logada:

  ```bash
  npx firebase functions:secrets:set GEMINI_API_KEY --project <FIREBASE_PROJECT_ID>
  ```

  O CLI pede o valor; a chave não vai para o chat nem para arquivo versionado. Se o CLI pedir para ativar a API do Secret Manager, aceitar (passo manual). Hipótese a confirmar: o CLI concede ao service account da função o acesso ao secret; se não conceder, é mais um passo de IAM da pessoa.
- **P4. Conferir antes do merge.** Confirmar que o secret existe no projeto, pelo subcomando de metadados do CLI instalado (sem imprimir o valor). Só então a PR da Tarefa 5 pode ser mergeada.
- **P5. Emulador local (opcional, para o smoke do desenvolvedor).** Criar `apps/functions/.secret.local` com `GEMINI_API_KEY=...`. Já está no `.gitignore` (`.secret.local`), mas conferir antes de criar.

Por que a ordem importa: o `deploy.yml` roda `firebase deploy --only functions` com `--force` e não passa nenhum secret. Se o secret não existir, o deploy falha, o release vira incidente e a checagem nem roda.

## 8. Verificação antes do PR final

- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` verdes na raiz. (O lint cobra argumento não usado: mocks sem parâmetros nomeados não usados, F6.)
- [ ] `npm run test:harness` verde (não mexe em `.claude/`, mas o hook exige).
- [ ] Nenhuma Rule muda: `git diff --stat origin/main -- firestore.rules storage.rules` vazio.
- [ ] Nenhuma trava mexida: `git diff --stat origin/main -- firebase.json .github AGENTS.md CLAUDE.md .claude` vazio.
- [ ] Nenhum arquivo com letra real ou frase de outro teste (§6.2).
- [ ] Nenhuma chave no código: `git grep -n -i "AIza\|x-goog-api-key: [A-Za-z0-9]"` sem resultado com valor real.
- [ ] G0, G1, G2 registrados na Análise da #212 antes do PR. G3 registrado antes do release.
- [ ] PR direto para `main` (§3.2) com o corpo em pt-BR: `Parte de #205`, `Resolve #212`, o que muda (busca por Gemini em Cloud Function, extração no navegador por proxies, sem gravação, sem tela), o que a pessoa deve conferir (P1 a P4 feitos; G3 registrado), e o aviso de cota compartilhada.

## 9. Decisões registradas (sem perguntas em aberto)

Todas as perguntas da rodada anterior foram respondidas pela pessoa. Ficam registradas aqui, sem reabrir:

| # | Tema | Decisão | Consequência no plano |
| --- | --- | --- | --- |
| 6 | R8 (termos de uso e `robots.txt`) | **Aceito por agora.** A verificação dos termos e do `robots.txt` é passo antes do release, registrado na Análise da #212. | §3.5 (R8), G3 |
| 4 | Jina Reader na cadeia | **Fora da cadeia.** Devolve Markdown, sem os campos de cifra. | §4.7 (quatro fontes), Tarefas 6 a 8, G1 |
| 5 | Plano do Gemini API | **Gratuito**, não o pago recomendado. Cota compartilhada. | §3.1, P1, R-G5, R-G6 |

## 10. Registro das mudanças

| Item | Situação |
| --- | --- |
| `browser.ts`, `@sparticuz/chromium`, `puppeteer-core`, Gen 2, 2 GiB | Descartados (primeira rodada de Chromium) |
| Sonda (`cifraclubProbe`), `PROBE_KEY_SHA256`, Gates A e B antigos | Descartados |
| R2, R3, R4 (riscos do Chromium) | Descartados |
| Jina Reader | Fora da cadeia (decisão 4) |
| Plano pago do Gemini | Não usado: plano gratuito (decisão 5) |
| R8 como pergunta bloqueante | Aceito por agora, verificação antes do release (decisão 6) |
| `CifraClubError` | Mantido, movido para `packages/chords` |
| `cifraclubPage.ts` | Mantido, com fixtures e testes próprios |
| `search.ts` com regex de HTML renderizado | Substituído por `parseCandidates.ts` (texto do Gemini, formato de tabela, host normalizado) |
| `readGeminiText` | Desenhado só para a forma A no plano anterior; agora depende de G0 e do JSON bruto (F8) |
| `htmlToText` reexportado | Removido: nenhuma tarefa precisa dele (F7) |
| Dono: só `backend-dev` | `backend-dev` (chords, functions) e `frontend-dev` (`apps/web`) |
| Gatilho 4: só o `curl` manual | Chave, API, secret e ordem do deploy (§7) |
| Base e PR | Direto para `main`, sem estágio `develop`, por decisão registrada na Análise da #205 (§3.2) |
| `docs/sistema.md` | Enxugar pelo menos o mesmo número de linhas acrescentadas, ou justificar o excesso no PR (F17) |
