# Buscar e extrair cifra do Cifra Club: plano de implementação (#212)

> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos (§6). Cada tarefa começa pelo teste (TDD). Passos com checkbox (`- [ ]`) para acompanhamento. **Nenhum passo deste plano faz deploy:** produção só muda pelo merge do release, feito pelo orquestrador com as travas. Os passos manuais da pessoa estão todos em §7.

**Goal:** dar à entrega de importação (#215) duas operações: (1) **buscar por nome** no Cifra Club e devolver candidatos (nome, artista, link); (2) **obter a página** de um candidato escolhido e devolver tom, capotraste e corpo, pelo mesmo `formatCifraClub` das #209 a #211. Esta entrega **não grava nada** (#214) e **não tem tela** (#215).

**Architecture:** três partes, cada uma num lugar, sem nenhuma chamada do servidor ao Cifra Club:

- `packages/chords` (puro, sem I/O, compartilhado): extrai os três campos do HTML (`cifraclubPage.ts`), valida a URL de destino (`isCifraClubPageUrl`) e define `CifraClubError`. Nenhuma dependência nova.
- `apps/functions/src/cifraclub/` (Cloud Function leve, sem Chromium): a **busca** pede ao Gemini API, com a ferramenta `google_search`, a lista de links do Cifra Club em texto formatado. A chave do Gemini é um secret do Firebase Functions. Nenhuma dependência nova: `fetch` é global no Node 22.
- `apps/web/src/cifraclub/` (navegador, sem chave): a **extração** pede a página por uma cadeia de proxies públicos em paralelo e fica com a primeira resposta que traz a cifra. Quem visita o Cifra Club é o servidor do proxy, não o nosso.

**Tech Stack:** TypeScript `strict` (`noUncheckedIndexedAccess`), Vitest 5 (`packages/chords`, `apps/functions`, `apps/web`), `firebase-functions/params` (`defineSecret`), Gemini API (endpoint e modelo a confirmar em G0, §6.3).

**Issue:** #212, "Parte de #205". Base: `origin/main` (`9582a5f`), já com #209, #210 e #211. **Donos:** `backend-dev` (`packages/chords`, `apps/functions`) e `frontend-dev` (`apps/web/src/cifraclub/`). O `frontend-dev` entra nesta entrega porque parte da extração mora no navegador. Nenhuma tela: a extração é um módulo testável, chamado pela #215.

**Decisões da pessoa (não repergunta):**
1. Gemini + proxies no lugar de Chromium. Chromium, Puppeteer, Gen 2, sonda e Gate A/B antigos ficam descartados.
2. Busca: Cloud Function leve, chave do Gemini como secret do Firebase Functions. Extração: no navegador, sem chave.
3. `requireCatalogContributor` é o guard de quem busca.

---

## 1. Contexto e o que mudou

O `curl` do Cloud Shell no IP do GCP deu **403 com corpo de 429 bytes** (captura da pessoa, com os headers da issue). Isso confirma o R1: o Cifra Club recusa IP de datacenter do Google Cloud. Por isso nada mais sai do servidor do Google para o site. A busca passa a ser feita pelo Gemini, cuja chamada ao Google Search é infraestrutura do Gemini. A extração passa a ser feita no navegador, por proxies públicos.

Reaproveitado (existe só no plano anterior, não no código; por isso é reescrito aqui com a mesma interface):

- `cifraclubPage.ts` com `extractCifraClubPage` e `isCifraClubPageUrl`. É agnóstico de como o HTML foi obtido. Os testes dele foram reescritos com fixtures próprias (§5, Tarefa 1).
- O guard `requireCatalogContributor` (`apps/functions/src/auth/guards.ts`) e `guardDeps` (`apps/functions/src/index.ts`).
- `formatCifraClub` (`packages/chords/src/cifraclub.ts`), usado sem mudança.

Não reaproveitado: `cifraclubCapo.ts` (#211). Transpor é da #215.

## 2. Fluxo

1. **Busca (servidor).** O navegador chama o callable `searchCifraClub({ query })` (#215 fará a chamada). A função valida a busca, pede ao Gemini a lista de links do Cifra Club, lê as linhas `ITEM | Nome | Artista | URL`, descarta o que não passa na allowlist e devolve até 10 candidatos.
2. **Extração (navegador).** `importCifraClubPage(url)` tenta as cinco fontes em paralelo. Cada fonte só "vence" se o HTML que devolve **passa na extração** (`extractCifraClubPage(html).body !== null`). Vence a primeira válida; as outras são canceladas. Se nenhuma vence, erro `unavailable`.
3. O texto final sai de `formatCifraClub`. Nada é gravado.

Validação por extração, e não "a primeira resposta" literal: o protótipo da pessoa pega a primeira resposta qualquer. Com isso, uma página de erro do proxy ou o Markdown do Jina venceriam sem trazer cifra. A regra de validação é a única mudança em relação à decisão da pessoa.

## 3. Gatilhos e riscos

### 3.1 Gatilho 3 (custo novo): reavaliado

Antes (plano anterior): Gen 2, 2 GiB, Chromium, imagem de deploy com o binário. Agora:

| Item | O que é | Custo |
| --- | --- | --- |
| `searchCifraClub` | Cloud Function leve (memória e timeout padrão do v2, timeout 60 s para a chamada ao Gemini) | desprezível: poucos ms de CPU por busca; sem binário, sem imagem grande |
| Chamada ao Gemini API | uma chamada por busca, com `google_search` (grounding) | **novo**. Cobrança do Gemini API, fora da conta de compute do GCP, mas na mesma conta de faturamento se a chave vier do projeto. Preço por token e por consulta com grounding: **não verificado nesta etapa**, conferir na tabela de preços do Gemini API antes do release |
| Extração (cinco fontes) | no navegador | zero custo de GCP; custo é dos proxies, de graça ou com limite de uso (não verificado) |
| Volume | estimativa: dezenas de buscas por semana (a confirmar pela pessoa) | baixo |

Nenhuma API nova no GCP além do que o projeto já tem. O Secret Manager é usado pelo Firebase para guardar o secret; se o projeto não tiver a API ativa, o CLI pede a ativação (passo manual, §7).

### 3.2 Gatilhos (demais)

- **Gatilho 2 (muda o que um papel faz): sim, respondido.** Quem tem ministério passa a poder buscar cifras pela Cloud Function (guard `requireCatalogContributor`). A extração no navegador **não passa pelo servidor**: qualquer usuário logado pode rodá-la no próprio navegador se a #215 não restringir a tela. Isso é responsabilidade da #215 (registrar no plano dela).
- **Gatilho 4 (passo manual da pessoa): sim, declarado em §7.** Criar a chave do Gemini, ativar a API, guardar o secret no Firebase, e garantir que o secret existe **antes** do merge da PR que traz o callable (senão o `firebase deploy` do release falha, e isso vira incidente).
- **Gatilho 7 (trava): não.** `firebase.json`, `.github/workflows/deploy.yml` e `.claude/` ficam intactos. O deploy usa o secret sem mudar o workflow.
- **Gatilho 1 e 6: não.** Nada é gravado. A busca manda ao Gemini só o nome da música, que não é dado pessoal. A extração manda a URL da página aos proxies (ver R8).
- **Gatilho 5: não.** `docs/sistema.md` ("Não-objetivos decididos") não proíbe importar de fonte externa.

### 3.3 Modelo e endpoint do Gemini: verificação

Verificado com a documentação oficial (lida por um resumidor, que redirecionou de `ai.google.dev` para `aistudio.google.com`):

- **`google_search` é a ferramenta atual.** `google_search_retrieval` é de modelos antigos. Corpo: `"tools": [{"type": "google_search"}]` na forma `interactions` (documentação atual); o protótipo usa `"tools": [{"google_search": {}}]` no `generateContent`. **Divergem.** O documento lido não mostra o `generateContent` com esse campo.
- **Endpoint atual de grounding (documentação lida):** `POST https://generativelanguage.googleapis.com/v1beta/interactions`, com `x-goog-api-key` e header `Api-Revision: 2026-05-20`. O protótipo usa `POST .../v1beta/models/<modelo>:generateContent`.
- **Modelo:** o protótipo usa `gemini-3-flash-preview`. A documentação lida diz que ele continua listado como **Preview**, não descontinuado. A mesma página recomenda modelos mais novos e estáveis, e cita `gemini-3.5-flash-lite` e `gemini-helium` como exemplos. **Não consegui confirmar** os IDs na página bruta (o resumidor pode ter errado nomes).

**Pendência explícita (bloqueia a Tarefa 3):** G0 (§6.3). Antes de escrever o cliente, a pessoa roda uma chamada real com a chave e confirma: endpoint, modelo e formato da resposta. A interface de `gemini.ts` (§4.2) não muda com isso: só a constante de URL e o corpo de `buildSearchBody`.

### 3.4 Riscos

| # | Risco | Como lidar |
| --- | --- | --- |
| R1 | O Cifra Club recusa o IP do GCP (**confirmado**, 403/429 bytes). | Nenhum acesso do servidor ao site. Busca no Gemini, página pelos proxies. |
| R-P1 | Os proxies também podem ser bloqueados pelo Cifra Club (são IPs compartilhados e conhecidos). | G1: spike local com as cinco fontes (§5, Tarefa 0). Se nenhuma fonte passa, a #212 para e volta para a pergunta da pessoa. |
| R-P2 | **Jina Reader devolve Markdown**, sem `data-anchor` nem `<pre>`. Pela regra de validação, ele nunca vence. | Mantido na lista, como a pessoa decidiu, mas inútil para extração. Pergunta 2 (§9): tirar da cadeia ou escrever extrator de Markdown (fora desta entrega). |
| R-P3 | Os proxies são serviços de terceiros: veem a URL, devolvem o HTML inteiro e podem registrar o acesso. | Assumido e documentado (R8). Não há dado pessoal no caminho. |
| R-P4 | Disponibilidade e limites de uso dos proxies são desconhecidos. | Timeout por fonte (15 s), cancelamento das demais ao vencer, erro `unavailable` quando todas falham. |
| R-G1 | Endpoint e modelo do Gemini podem não ser os do protótipo (§3.3). | G0 antes da Tarefa 3. A interface não muda. |
| R-G2 | O Gemini pode inventar URLs ou responder fora do formato. | Validação de cada linha (formato e allowlist), descarte silencioso das inválidas, limite de 10. Lista vazia é resultado válido. |
| R-G3 | Abuso de custo: qualquer catalog contributor pode fazer muitas buscas. | `maxInstances: 5` e o guard. Limite por usuário fica para depois (não pedido). |
| R-G4 | **Secret ausente no release:** o `firebase deploy` das Functions falha se o secret `GEMINI_API_KEY` não existe no projeto de produção. Isso vira incidente. | Gate G2 (§6.3): o secret existe antes do merge. |
| R-G5 | Plano gratuito do Gemini API pode usar os dados das requisições para melhorar produtos do Google (termos da própria API). | O prompt é só o nome da música. Pergunta 3 (§9): plano pago ou gratuito. |
| R-S | Prompt injection pelo texto da busca. | Saída do modelo é lida em formato estrito e cada URL passa na allowlist. Não há ação que dependa do texto além de montar candidatos. |
| R8 | **Mais relevante agora:** rotear a página do Cifra Club por proxies de terceiros é uma forma explícita de contornar a proteção do site, e os termos de uso e o `robots.txt` **não foram verificados**. | Pendência não-bloqueante: a pessoa decide antes do release (§9, nota). Não é decisão técnica desta etapa. |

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

Reexports em `packages/chords/src/index.ts` (Tarefa 1): `CifraClubError`, `CifraClubErrorCode`, `extractCifraClubPage`, `isCifraClubPageUrl`, `CifraClubPageFields`, e `htmlToText` (a Tarefa 2 precisa dele).

### 4.3 `apps/functions/src/cifraclub/parseCandidates.ts` (puro)

```ts
export interface CifraClubCandidate {
  title: string;  // nome da música; nunca vazio
  artist: string; // artista; string vazia quando a linha não traz
  url: string;    // link de cifraclub.com.br que passa isCifraClubPageUrl
}

export const MAX_CANDIDATES = 10;

/**
 * Lê o texto do modelo linha a linha. Formato esperado: `ITEM | Nome | Artista | URL`
 * (a coluna ITEM e o número são opcionais). Limpa `*`, crases e espaços. Descarta: linha sem
 * 3 campos depois de tirar ITEM, título vazio, URL fora da allowlist, URL repetida.
 * Devolve até MAX_CANDIDATES, na ordem do texto.
 */
export function parseGeminiCandidates(text: string): CifraClubCandidate[];
```

### 4.4 `apps/functions/src/cifraclub/gemini.ts` (I/O injetado)

```ts
import { CifraClubError } from '@cifras/chords';

/** Confirmado em G0 (§6.3). Placeholder até lá; nenhum teste depende do valor. */
export const GEMINI_MODEL: string;

/** Corpo da chamada com grounding. Formato em G0: `generateContent` (`tools: [{google_search: {}}]`) ou `interactions`. */
export function buildSearchBody(query: string): unknown;

/** Junta o texto de `candidates[0].content.parts[*].text`. Sem texto -> CifraClubError('unavailable'). */
export function readGeminiText(json: unknown): string;

export interface GeminiDeps {
  fetch: typeof fetch;
  apiKey: string;
  timeoutMs?: number; // padrão 45_000
}

/** POST com a chave no header `x-goog-api-key` (nunca na URL). Erro HTTP ou de rede -> CifraClubError('unavailable', status?). */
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

/** Lista vazia é resultado válido. Limita a MAX_CANDIDATES (via parseGeminiCandidates). */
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
    // query validada como string; findCandidates(query, { generate: (q) => generateSearchText(q, { fetch, apiKey: GEMINI_API_KEY.value() }) })
  },
);
```

`GEMINI_API_KEY.value()` só dentro do handler (nunca na carga do módulo). Erros: `invalid-query` -> `invalid-argument`; `unavailable` -> `unavailable` (mensagem em pt-BR, sem detalhe do Gemini); o resultado é `{ candidates: CifraClubCandidate[] }`.

### 4.7 `apps/web/src/cifraclub/pageSources.ts`

```ts
export type PageSourceName = 'jina' | 'allorigins-raw' | 'allorigins-get' | 'codetabs' | 'corsproxy';

export interface PageSource {
  readonly name: PageSourceName;
  /** URL do proxy para a página-alvo (já validada). */
  buildUrl(target: string): string;
  /** Lê o corpo como texto. `allorigins-get` devolve JSON com `contents`; lança se não vier string. */
  readBody(res: Response): Promise<string>;
}

/** Ordem da decisão da pessoa. */
export const PAGE_SOURCES: readonly PageSource[];
```

URLs (diferenças do protótipo, todas por escapar o alvo com `encodeURIComponent`):

| Fonte | `buildUrl(target)` | Corpo |
| --- | --- | --- |
| `jina` | `https://r.jina.ai/${target}` | texto (Markdown) |
| `allorigins-raw` | `https://api.allorigins.win/raw?url=${encodeURIComponent(target)}` | HTML cru |
| `allorigins-get` | `https://api.allorigins.win/get?url=${encodeURIComponent(target)}` | JSON `.contents` |
| `codetabs` | `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(target)}` | HTML cru |
| `corsproxy` | `https://corsproxy.io/?${encodeURIComponent(target)}` | HTML cru |

### 4.8 `apps/web/src/cifraclub/fetchPage.ts`

```ts
import type { CifraClubPageFields } from '@cifras/chords';
import type { PageSource, PageSourceName } from './pageSources';

export interface FetchedPage {
  tone: string | null;
  capo: string | null;
  body: string;            // sempre presente: a fonte só vence com corpo
  source: PageSourceName;  // quem venceu
}

export interface FetchPageDeps {
  fetch: typeof fetch;
  sources?: readonly PageSource[]; // padrão PAGE_SOURCES
  timeoutMs?: number;              // por fonte; padrão 15_000
}

/**
 * Corrida entre as fontes: vence a primeira cujo HTML passa em `extractCifraClubPage` (body não nulo).
 * As demais são canceladas. URL fora da allowlist -> invalid-url, sem chamada. Nenhuma fonte válida -> unavailable.
 */
export function fetchCifraClubFields(url: string, deps: FetchPageDeps): Promise<FetchedPage>;
```

### 4.9 `apps/web/src/cifraclub/importCifraClub.ts`

```ts
import type { CifraClubText } from '@cifras/chords';

export type ImportCifraClubDeps = FetchPageDeps;

/** fetchCifraClubFields + formatCifraClub. Não grava nada e não tem UI. */
export function importCifraClubPage(
  url: string,
  deps: ImportCifraClubDeps,
): Promise<CifraClubText & { url: string; source: PageSourceName }>;
```

## 5. Tarefas

Fluxo de cada tarefa: teste primeiro (vermelho), código, teste verde, commit em inglês (Conventional Commits). **Nenhum teste faz rede real:** todo `fetch` é mock tipado.

Regra de fixtures (§6.2): sintéticas, sem letra real, sem frase das #209 a #211 nem da Análise da #205, e sem frase já usada em outro teste do repositório.

### Tarefa 0: pré-voo (sem código)

Arquivos: nenhum no repositório. Rascunhos fora dele.

- [ ] **G0 (pessoa, Gemini):** ver §6.3. A saída define `GEMINI_MODEL` e o formato de `buildSearchBody`.
- [ ] **G1 (agente, spike local):** rodar as cinco fontes de §4.7 com a URL de teste `https://www.cifraclub.com.br/legiao-urbana/eduardo-e-monica/` a partir da máquina de desenvolvimento (IP residencial), no máximo 2 requisições por fonte. Para cada uma, registrar: status HTTP, bytes, e se o HTML tem `data-anchor="--chord-tone"` e `#chordPage` com `<pre>` (regex de rascunho, só para decidir). Confirmar também que o `Access-Control-Allow-Origin` permite o navegador. **Sem HTML salvo no repositório** (tem letra real); se for salvar para estudo, fora do repositório e apagar depois.
- [ ] Devolver o resultado ao orquestrador: quais fontes passam. Se nenhuma passar, parar (gate G1).

### Tarefa 1: `packages/chords`: erro, extração e URL (`backend-dev`)

Grupo A (paralelo à Tarefa 2 e à Tarefa 6: arquivos disjuntos).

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
export const CAPO_HTML = '1ª casa';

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

Grupo A (paralelo à Tarefa 1 e à Tarefa 6). Não depende de nada.

Arquivos:
- Criar: `apps/functions/src/cifraclub/parseCandidates.test.ts`
- Criar: `apps/functions/src/cifraclub/parseCandidates.ts`

Dependência: `isCifraClubPageUrl` de `@cifras/chords` (Tarefa 1). Escrever o teste já; rodar o código depois que a Tarefa 1 estiver no branch.

- [ ] **Teste** (sintético, sem nada real):

```ts
import { describe, expect, it } from 'vitest';
import { MAX_CANDIDATES, parseGeminiCandidates } from './parseCandidates';

const TEXT = [
  'ITEM | Nome | Artista | URL',
  'ITEM | Canção Inventada | Banda Fictícia | https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/',
  '**2** | **Outra Letra** | Grupo Teste | https://cifraclub.com.br/grupo-teste/outra-letra/.',
  'texto solto sem separador',
  'ITEM | Fora | Ninguém | https://exemplo.invalido/x/y/',
  'ITEM | Canção Inventada | Banda Fictícia | https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/',
  'ITEM | Sem link | Alguém |',
  'ITEM |  | Alguém | https://www.cifraclub.com.br/alguem/sem-titulo/',
].join('\n');

describe('parseGeminiCandidates', () => {
  it('lê só as linhas válidas, sem duplicar, tirando markdown e ponto final', () => {
    expect(parseGeminiCandidates(TEXT)).toEqual([
      { title: 'Canção Inventada', artist: 'Banda Fictícia', url: 'https://www.cifraclub.com.br/banda-ficticia/cancao-inventada/' },
      { title: 'Outra Letra', artist: 'Grupo Teste', url: 'https://cifraclub.com.br/grupo-teste/outra-letra/' },
    ]);
  });
  it('texto vazio devolve []', () => {
    expect(parseGeminiCandidates('')).toEqual([]);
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
- [ ] **Código:** `split('|')`, `trim`, remover `*` e crases de cada campo. Se tem 4 campos e o primeiro é `ITEM` ou número, tirar o primeiro. Exigir exatamente 3 campos: nome, artista, URL. Nome vazio descarta. URL: tirar pontuação final (`.`, `,`, `;`), depois `isCifraClubPageUrl`. Dedupe por URL. Parar em `MAX_CANDIDATES`.
- [ ] Testes verdes. Commit: `feat(212): parse gemini search lines into cifraclub candidates`.

### Tarefa 3: cliente do Gemini (`backend-dev`)

Grupo B (depois de G0 e da Tarefa 1, porque usa `CifraClubError`).

Arquivos:
- Criar: `apps/functions/src/cifraclub/gemini.test.ts`
- Criar: `apps/functions/src/cifraclub/gemini.ts`

- [ ] **Teste** (mock tipado; a chave nunca aparece na URL):

```ts
import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import { buildSearchBody, generateSearchText, readGeminiText } from './gemini';

const KEY = 'chave-inventada-para-teste';

function fakeFetch(res: { ok?: boolean; status?: number; json?: unknown } = {}) {
  return vi.fn(async (_url: string, _init?: RequestInit): Promise<Response> => {
    const { ok = true, status = 200, json = { candidates: [{ content: { parts: [{ text: 'ok' }] } }] } } = res;
    return { ok, status, json: async () => json, text: async () => JSON.stringify(json) } as unknown as Response;
  });
}
const depsOf = (f: ReturnType<typeof fakeFetch>) => ({ fetch: f as unknown as typeof fetch, apiKey: KEY });

describe('buildSearchBody', () => {
  it('inclui a busca e a ferramenta de pesquisa do Google', () => {
    const body = JSON.stringify(buildSearchBody('Canção Inventada'));
    expect(body).toContain('Canção Inventada');
    expect(body).toContain('google_search');
    expect(body).toContain('cifraclub.com.br');
  });
});

describe('readGeminiText', () => {
  it('junta as partes do primeiro candidato', () => {
    const json = { candidates: [{ content: { parts: [{ text: 'linha 1' }, { text: 'linha 2' }] } }] };
    expect(readGeminiText(json)).toBe('linha 1\nlinha 2');
  });
  it('sem texto lança unavailable', () => {
    expect(() => readGeminiText({})).toThrow(CifraClubError);
  });
});

describe('generateSearchText', () => {
  it('manda a chave no header, nunca na URL', async () => {
    const f = fakeFetch();
    await generateSearchText('Canção Inventada', depsOf(f));
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).not.toContain(KEY);
    expect((init as RequestInit).headers).toMatchObject({ 'x-goog-api-key': KEY });
    expect((init as RequestInit).method).toBe('POST');
  });
  it('devolve o texto do modelo', async () => {
    await expect(generateSearchText('abc', depsOf(fakeFetch()))).resolves.toBe('ok');
  });
  it.each([[401], [403], [429], [500]])('HTTP %i vira unavailable com status', async (status) => {
    await expect(generateSearchText('abc', depsOf(fakeFetch({ ok: false, status }))))
      .rejects.toMatchObject({ code: 'unavailable', status });
  });
  it('erro de rede vira unavailable sem status', async () => {
    const f = vi.fn(async (_u: string, _i?: RequestInit): Promise<Response> => { throw new TypeError('fetch failed'); });
    await expect(generateSearchText('abc', depsOf(f as unknown as ReturnType<typeof fakeFetch>)))
      .rejects.toMatchObject({ code: 'unavailable', status: undefined });
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:**
  - `GEMINI_MODEL`: valor confirmado em G0. Até lá, o teste não depende dele.
  - `GEMINI_URL` (interno): `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, ou `.../v1beta/interactions` com header `Api-Revision: 2026-05-20`, conforme G0. Só esta constante e `buildSearchBody` mudam se o formato for outro.
  - `buildSearchBody(query)`: prompt em pt-BR que pede: pesquisar no Google a música entre aspas, listar até 10 páginas de `cifraclub.com.br`, responder só com linhas `ITEM | Nome da música | Artista | URL`, sem texto antes nem depois. Ferramenta de pesquisa do Google no formato confirmado em G0.
  - `generateSearchText`: `fetch` com `method: 'POST'`, `headers` com `content-type` e `x-goog-api-key`, `body` em JSON, `signal: AbortSignal.timeout(timeoutMs ?? 45_000)`. Erro de rede ou HTTP não-2xx → `CifraClubError('unavailable', status?)`. Corpo lido com `res.json()` e passado a `readGeminiText`.
- [ ] Testes verdes. Commit: `feat(212): add gemini grounded search client`.

### Tarefa 4: busca (`backend-dev`)

Grupo: depois das Tarefas 2 e 3.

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
});

describe('findCandidates', () => {
  it('chama o gerador com a busca normalizada e devolve os candidatos do texto', async () => {
    const generate = vi.fn(async (_q: string) => 'ITEM | Título | Banda | https://www.cifraclub.com.br/banda/titulo/');
    const out = await findCandidates('  Título  ', { generate });
    expect(generate).toHaveBeenCalledWith('Título');
    expect(out).toEqual([{ title: 'Título', artist: 'Banda', url: 'https://www.cifraclub.com.br/banda/titulo/' }]);
  });
  it('lista vazia é resultado válido', async () => {
    await expect(findCandidates('abc', { generate: async (_q: string) => 'nada aqui' })).resolves.toEqual([]);
  });
  it('limita a MAX_CANDIDATES', async () => {
    const many = Array.from({ length: MAX_CANDIDATES + 4 }, (_, i) =>
      `ITEM | M${i} | B | https://www.cifraclub.com.br/b/m${i}/`).join('\n');
    await expect(findCandidates('abc', { generate: async (_q: string) => many })).resolves.toHaveLength(MAX_CANDIDATES);
  });
  it('erro do gerador sobe sem virar lista vazia', async () => {
    const generate = vi.fn(async (_q: string): Promise<string> => { throw new CifraClubError('unavailable', 429); });
    await expect(findCandidates('abc', { generate })).rejects.toMatchObject({ code: 'unavailable', status: 429 });
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:** `normalizeQuery` (trim, colapsa espaços, faixa 2–100, `invalid-query`); `findCandidates` (normaliza, `deps.generate(query)`, `parseGeminiCandidates(text)`, sem `console.log` da busca).
- [ ] Testes verdes. Commit: `feat(212): search cifraclub candidates through gemini`.

### Tarefa 5: callable e secret (`backend-dev`)

Grupo: depois da Tarefa 4. **Não mergear antes do gate G2** (§6.3).

Arquivos:
- Modificar: `apps/functions/src/index.ts` (`defineSecret`, `searchCifraClub`)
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
  });
  it('o secret é declarado com defineSecret e lido só dentro do handler', () => {
    expect(src).toMatch(/defineSecret\('GEMINI_API_KEY'\)/);
    const beforeCallable = src.split('export const searchCifraClub')[0]!;
    expect(beforeCallable).not.toMatch(/GEMINI_API_KEY\.value\(\)/);
  });
```

- [ ] Rodar e ver as falhas.
- [ ] **Código:** o `defineSecret` e o `onCall` de §4.6; `request.auth?.uid` com `requireCatalogContributor(guardDeps, uid)` antes de qualquer outra coisa; `query` validado como string; erros de `CifraClubError` mapeados para `HttpsError` (§4.6).
- [ ] `npm test -w @cifras/functions`, `npm run typecheck -w @cifras/functions`, `npm run build -w @cifras/functions` verdes.
- [ ] Commit: `feat(212): expose searchCifraClub callable with gemini secret`.

### Tarefa 6: fontes de página no navegador (`frontend-dev`)

Grupo A (paralelo às Tarefas 1 e 2: arquivos de `apps/web`, sem tocar em `packages/chords`). Usa `CifraClubError` e `isCifraClubPageUrl` só na Tarefa 7; esta tarefa não os importa.

Arquivos:
- Criar: `apps/web/src/cifraclub/pageSources.test.ts`
- Criar: `apps/web/src/cifraclub/pageSources.ts`

- [ ] **Teste:**

```ts
import { describe, expect, it } from 'vitest';
import { PAGE_SOURCES } from './pageSources';

const TARGET = 'https://www.cifraclub.com.br/banda-inventada/musica-inventada/';
const byName = (name: string) => PAGE_SOURCES.find((s) => s.name === name)!;

describe('PAGE_SOURCES', () => {
  it('tem as cinco fontes, na ordem da decisão', () => {
    expect(PAGE_SOURCES.map((s) => s.name)).toEqual(['jina', 'allorigins-raw', 'allorigins-get', 'codetabs', 'corsproxy']);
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
  it('readBody das fontes de HTML cru devolve o texto da resposta', async () => {
    await expect(byName('codetabs').readBody(new Response('<p>oi</p>'))).resolves.toBe('<p>oi</p>');
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:** `PAGE_SOURCES` com os cinco objetos de §4.7; `readBody` de `allorigins-get` faz `JSON.parse(await res.text())` e confere `typeof contents === 'string'`; as demais leem `res.text()`.
- [ ] Testes verdes; `npm run typecheck -w @cifras/web` (ou o nome do workspace, conferido no `apps/web/package.json`).
- [ ] Commit: `feat(212): add cifraclub page proxy sources`.

### Tarefa 7: corrida entre fontes (`frontend-dev`)

Grupo: depois das Tarefas 1 e 6 (usa `CifraClubError`, `extractCifraClubPage` e `PAGE_SOURCES`).

Arquivos:
- Criar: `apps/web/src/cifraclub/fetchPage.test.ts`
- Criar: `apps/web/src/cifraclub/fetchPage.ts`
- Criar: `apps/web/src/cifraclub/__fixtures__/page.ts`

- [ ] **Fixture própria** (não importar de `packages`; sem letra real):

```ts
// Página inventada. Sem letra real.
export const PAGE = `<html><body>
  <button data-anchor="--chord-tone">Dm</button>
  <button data-anchor="--chord-capo">1ª casa</button>
  <main id="chordPage"><article><pre><div><b>Dm</b>   <b>Gm7</b></div><div>Vento leve pela janela</div><div><b>Dm</b>   <b>Gm7</b></div></pre></article></main>
</body></html>`;
```

- [ ] **Teste** (fontes falsas, mock tipado):

```ts
import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from '@cifras/chords';
import type { PageSource, PageSourceName } from './pageSources';
import { fetchCifraClubFields } from './fetchPage';
import { PAGE } from './__fixtures__/page';

const URL_OK = 'https://www.cifraclub.com.br/banda-x/musica-dois/';

// Fonte falsa: o proxy é o primeiro segmento do caminho, para o fakeFetch saber quem está chamando.
function source(name: PageSourceName, body: string | Error): PageSource {
  return {
    name,
    buildUrl: (t: string) => `https://proxy.invalido/${name}?u=${encodeURIComponent(t)}`,
    readBody: async (_res: Response) => {
      if (body instanceof Error) throw body;
      return body;
    },
  };
}
// Atraso por fonte (ms). Quem recebe abort rejeita, como um fetch real cancelado.
function fakeFetch(delays: Partial<Record<PageSourceName, number>> = {}) {
  return vi.fn(async (url: string, init?: RequestInit): Promise<Response> => {
    const name = new URL(url).pathname.slice(1) as PageSourceName;
    const d = delays[name] ?? 0;
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(resolve, d);
      init?.signal?.addEventListener('abort', () => { clearTimeout(t); reject(new Error('aborted')); });
    });
    return new Response('x', { status: 200 });
  });
}

describe('fetchCifraClubFields', () => {
  it('vence a primeira fonte cujo HTML tem a cifra', async () => {
    const sources = [source('jina', 'texto markdown sem cifra'), source('codetabs', PAGE)];
    const out = await fetchCifraClubFields(URL_OK, { fetch: fakeFetch() as unknown as typeof fetch, sources });
    expect(out.source).toBe('codetabs');
    expect(out.tone).toBe('Dm');
    expect(out.capo).toBe('1ª casa');
    expect(out.body).toContain('<div><b>Dm</b>');
  });
  it('cancela as demais ao vencer', async () => {
    const f = fakeFetch({ jina: 5000 });
    const sources = [source('codetabs', PAGE), source('jina', PAGE)];
    await fetchCifraClubFields(URL_OK, { fetch: f as unknown as typeof fetch, sources });
    const slowCall = f.mock.calls.find(([u]) => String(u).includes('/jina'));
    expect((slowCall?.[1] as RequestInit).signal?.aborted).toBe(true);
  });
  it('ignora fonte que responde com erro de leitura', async () => {
    const sources = [source('allorigins-get', new Error('json inválido')), source('corsproxy', PAGE)];
    await expect(fetchCifraClubFields(URL_OK, { fetch: fakeFetch() as unknown as typeof fetch, sources })).resolves.toMatchObject({ source: 'corsproxy' });
  });
  it('nenhuma fonte válida -> unavailable', async () => {
    const sources = [source('jina', 'sem cifra'), source('corsproxy', '<html></html>')];
    await expect(fetchCifraClubFields(URL_OK, { fetch: fakeFetch() as unknown as typeof fetch, sources }))
      .rejects.toMatchObject({ code: 'unavailable' });
  });
  it('URL fora da allowlist -> invalid-url, sem chamada', async () => {
    const f = fakeFetch();
    await expect(fetchCifraClubFields('https://evil.test/x/y/', { fetch: f as unknown as typeof fetch, sources: [source('codetabs', PAGE)] }))
      .rejects.toMatchObject({ code: 'invalid-url' });
    expect(f).not.toHaveBeenCalled();
  });
});
```

Conferir no pré-voo que `AbortSignal.any` está tipado na lib do `apps/web` (ES2022 + DOM); se não estiver, usar um `AbortController` manual que é abortado pelo sinal global e pelo timeout.

- [ ] Rodar e ver a falha.
- [ ] **Código:** `isCifraClubPageUrl` (de `@cifras/chords`), senão `CifraClubError('invalid-url')`. Para cada fonte: `deps.fetch(src.buildUrl(url), { signal })`, com `signal = AbortSignal.any([controller.signal, AbortSignal.timeout(timeoutMs ?? 15_000)])`; `!res.ok` lança; `html = await src.readBody(res)`; `f = extractCifraClubPage(html)`; `body === null` lança; retorna `{ ...f, body: f.body, source: src.name }`. `Promise.any(tentativas)`: ao vencer, `controller.abort()`. Falha total (`AggregateError`) → `CifraClubError('unavailable')`.
- [ ] Testes verdes; typecheck do `apps/web`.
- [ ] Commit: `feat(212): race cifraclub page sources and keep first valid extraction`.

### Tarefa 8: importação (`frontend-dev`)

Grupo: depois da Tarefa 7.

Arquivos:
- Criar: `apps/web/src/cifraclub/importCifraClub.test.ts`
- Criar: `apps/web/src/cifraclub/importCifraClub.ts`

- [ ] **Teste:**

```ts
import { describe, expect, it, vi } from 'vitest';
import type { PageSource } from './pageSources';
import { importCifraClubPage } from './importCifraClub';
import { PAGE } from './__fixtures__/page';

const URL_OK = 'https://www.cifraclub.com.br/banda-x/musica-dois/';
const onlySource = (html: string): PageSource => ({
  name: 'codetabs',
  buildUrl: (t: string) => `https://proxy.invalido/?u=${t}`,
  readBody: async (_res: Response) => html,
});

describe('importCifraClubPage', () => {
  it('devolve o texto da cifra com tom, capotraste e fonte, sem avisos', async () => {
    const f = vi.fn(async (_u: string, _i?: RequestInit): Promise<Response> => new Response('x'));
    const out = await importCifraClubPage(URL_OK, { fetch: f as unknown as typeof fetch, sources: [onlySource(PAGE)] });
    expect(out.url).toBe(URL_OK);
    expect(out.source).toBe('codetabs');
    expect(out.tone).toBe('Dm');
    expect(out.text).toContain('Tom: Dm\nCapotraste: 1ª casa');
    expect(out.warnings).toEqual([]);
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código:** `fetchCifraClubFields(url, deps)` e `formatCifraClub({ tone, capo, body })`, devolvendo `{ ...formatted, url, source }`. Sem gravação, sem UI.
- [ ] Testes verdes. Commit: `feat(212): import cifraclub page into formatted text`.

### Tarefa 9: documentação (`backend-dev`)

Grupo: depois das Tarefas 5 e 8.

- [ ] `docs/sistema.md`: "Functions e jobs" ganha `searchCifraClub` (papel: quem tem ministério, pelo guard; faz: busca candidatos no Gemini, sem gravar; secret `GEMINI_API_KEY`). Em "Limites conhecidos e pendências": a extração roda no navegador por proxies de terceiros (fontes instáveis, pode falhar a qualquer momento); a busca depende do Gemini API e do grounding; R8 (termos e robots.txt não verificados).
- [ ] Commit: `docs(212): document cifraclub search and browser extraction`.

## 6. Ordem, paralelismo e gates

### 6.1 Grupos

| Grupo | Tarefas | Quem | Arquivos | Paralelo? |
| --- | --- | --- | --- | --- |
| 0 | G0 (pessoa, Gemini), G1 (spike de proxies) | pessoa / `backend-dev` | nenhum no repo | sim, entre si |
| A | T1 (`packages/chords`) ∥ T2 (`parseCandidates`) ∥ T6 (`pageSources`) | `backend-dev` / `frontend-dev` | arquivos disjuntos | sim |
| B | T3 (`gemini.ts`, depende de G0 e T1) ∥ T7 (`fetchPage`, depende de T1 e T6) | idem | disjuntos | sim |
| C | T4 (`search.ts`, depende de T2 e T3) | `backend-dev` | `search*` | sequencial |
| D | T5 (`index.ts`, depende de T4 e G2) | `backend-dev` | `index.ts` | sequencial |
| E | T8 (`importCifraClub`, depende de T7) | `frontend-dev` | `importCifraClub*` | sequencial |
| F | T9 (`docs/sistema.md`) | `backend-dev` | docs | por último |

Conflito de arquivo: `packages/chords/src/index.ts` é tocado só na T1. Nenhum outro arquivo é compartilhado entre `backend-dev` e `frontend-dev`. `apps/web` não recebe tela nem rota.

### 6.2 Fixtures e direitos autorais

- Todas as fixtures são **sintéticas**: nomes inventados e acordes de exemplo. Nada copiado de cifra real.
- Antes de cada commit de teste, rodar `git grep -n -i -F "<trecho>" origin/main -- packages apps e2e` para cada frase nova. Se aparecer em outro lugar (inclusive títulos de teste em `e2e/`, como o caso "sem cifra" do pré-voo anterior), trocar a frase.
- Pendência 1 da Análise da #205 (letra real em `cifraclubLines.test.ts`): não é corrigida aqui; esta entrega não a agrava.
- Nenhum HTML de página real é salvo no repositório, nem na spike (G1).

### 6.3 Gates

- **G0 (pessoa): endpoint e modelo do Gemini.** A pessoa roda **uma** chamada real com a própria chave, do terminal dela, sem colar a chave no chat. Templates (troque `<MODELO>` pelo ID escolhido e exporte `GEMINI_API_KEY` no terminal):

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

  Resultado esperado: HTTP 200 e texto com linhas de `cifraclub.com.br`. O que a pessoa devolve: a forma que funcionou (A ou B), o `<MODELO>` que funcionou, e se o campo de grounding aparece na resposta. Se nenhum modelo funcionar, parar: a Tarefa 3 não começa.

  Candidatos a `<MODELO>`, a confirmar (não verificados na página bruta): `gemini-3-flash-preview` (protótipo, preview), `gemini-3.5-flash-lite` e `gemini-helium` (citados como recomendados pela documentação lida).

- **G1 (agente): proxies.** Resultado da Tarefa 0 (G1). Se nenhuma das cinco fontes devolve a cifra, parar a #212 e voltar à pessoa. Se só algumas passam, a cadeia passa a ter só as que passam, com a decisão registrada.
- **G2 (pessoa): secret existe antes do merge.** Ver §7 (P3 e P4). Sem ele, a PR com a Tarefa 5 não é mergeada, porque o release falharia.
- **G3 (pessoa): R8 reconhecido.** Antes do release, a pessoa confirma que aceita a extração por proxies de terceiros (§9, pergunta 1).

## 7. Passos manuais da pessoa (gatilho 4)

Todos manuais. O agente não cria chave, não mexe em console e não roda `secrets:set`.

- **P1. Criar a chave do Gemini.** Pelo Google AI Studio (aistudio.google.com, "Get API key"), escolhendo o projeto do Firebase de produção (o `FIREBASE_PROJECT_ID` do GitHub, **não** o projeto do Cloud Shell da captura, `cifras-louvor-5dd50`, que pode ser outro). Se preferir o console: Cloud Console, APIs e serviços, Credenciais.
- **P2. Ativar a API e restringir a chave.** Ativar "Generative Language API" no projeto. Restringir a chave só a essa API. **Sem restrição de IP**: a Cloud Function tem IP variável e a chave ficaria bloqueada.
- **P3. Guardar o secret.** No terminal da pessoa, na raiz do repositório, com a sessão do Firebase já logada:

  ```bash
  npx firebase functions:secrets:set GEMINI_API_KEY --project <FIREBASE_PROJECT_ID>
  ```

  O CLI pede o valor; a chave não vai para o chat nem para arquivo versionado. Se o CLI pedir para ativar a API do Secret Manager, aceitar (passo manual). Hipótese a confirmar: o CLI concede ao service account da função o acesso ao secret; se não conceder, é mais um passo de IAM da pessoa.
- **P4. Conferir antes do merge.** Confirmar que o secret existe no projeto (subcomando de metadados do CLI instalado, sem imprimir o valor). Só então a PR da Tarefa 5 pode ser mergeada.
- **P5. Emulador local (opcional, para o smoke do desenvolvedor).** Criar `apps/functions/.secret.local` com `GEMINI_API_KEY=...`. Já está no `.gitignore` (`.secret.local`), mas conferir antes de criar.

Por que a ordem importa: o `deploy.yml` roda `firebase deploy --only functions` com `--force` e não passa nenhum secret. Se o secret não existir, o deploy falha, o release vira incidente e a checagem nem roda.

## 8. Verificação antes do PR final

- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` verdes na raiz.
- [ ] `npm run test:harness` verde (não mexe em `.claude/`, mas o hook exige).
- [ ] Nenhuma Rule muda: `git diff --stat origin/main -- firestore.rules storage.rules` vazio.
- [ ] Nenhuma trava mexida: `git diff --stat origin/main -- firebase.json .github AGENTS.md CLAUDE.md .claude` vazio.
- [ ] Nenhum arquivo com letra real ou frase de outro teste (§6.2).
- [ ] Nenhuma chave no código: `git grep -n -i "AIza\|x-goog-api-key: [A-Za-z0-9]"` sem resultado com valor real.
- [ ] G0, G1, G2 registrados na Análise da #212 antes do PR.
- [ ] PR para `main` (exceção da Análise, §3.2) com o corpo em pt-BR: `Parte de #205`, `Resolve #212`, o que muda (busca por Gemini em Cloud Function, extração no navegador por proxies, sem gravação, sem tela), e o que a pessoa deve conferir (P1 a P4 feitos; R8 aceito).

## 9. Perguntas para a pessoa

Até 3. Cada uma com opções, implicação e recomendação.

1. **Aceita a extração por proxies de terceiros, com o risco de R8?** Os termos de uso e o `robots.txt` do Cifra Club não foram verificados, e o proxy é uma forma explícita de contornar a proteção do site.
   - **A:** aceita, com R8 como pendência para decidir antes do release (recomendada para esta etapa, porque nada é gravado).
   - **B:** só aceita depois de verificar os termos e o `robots.txt`, que a pessoa lê. Implica: a entrega espera.
   - **Recomendação:** A, com a verificação dos termos antes do release.
2. **O Jina Reader fica na cadeia?** Ele devolve Markdown, que não traz os campos de cifra. Na regra de validação, ele nunca vence, e cada extração gera uma requisição a mais para um terceiro.
   - **A:** tirar da cadeia (recomendada).
   - **B:** manter, como decidido. Implica: uma requisição inútil por extração.
   - **C:** escrever um extrator de Markdown. Implica: fora desta entrega, e os campos de tom e capotraste podem não existir no texto.
   - **Recomendação:** A. A decisão original da pessoa fica registrada aqui como a alternativa B.
3. **Plano do Gemini API: pago ou gratuito?** No gratuito, o Google pode usar os dados das requisições para melhorar produtos (termos da API). O prompt é só o nome da música, mas o plano é uma escolha da pessoa.
   - **A (recomendada):** plano pago, na mesma conta de faturamento do projeto.
   - **B:** gratuito. Implica: o nome da música pode ser usado pelo Google nos termos da API.
   - **Recomendação:** A.

## 10. Registro das mudanças em relação ao plano anterior

| Item anterior | Situação agora |
| --- | --- |
| `browser.ts`, `@sparticuz/chromium`, `puppeteer-core`, Gen 2, 2 GiB, timeout 90 s | Descartados |
| Sonda (`cifraclubProbe`), `PROBE_KEY_SHA256`, Gate A e Gate B antigos | Descartados |
| R2, R3, R4 (riscos do Chromium) | Descartados |
| `CifraClubError` com `status` | Mantido, movido para `packages/chords` |
| `cifraclubPage.ts` (extração e `isCifraClubPageUrl`) | Mantido, com fixtures e testes próprios |
| `fetchPage.ts` (fetch com headers de navegador) | Substituído pela corrida de fontes no navegador (`fetchPage.ts` em `apps/web`) |
| `search.ts` com regex de HTML renderizado | Substituído por `parseCandidates.ts` (texto do Gemini) |
| Dono: só `backend-dev` | `backend-dev` (chords e functions) e `frontend-dev` (`apps/web`) |
| Gatilho 4: só o `curl` manual | Chave, API, secret e ordem do deploy (§7) |
| R8: risco não bloqueante | Mais relevante; pergunta 1 e G3 |
