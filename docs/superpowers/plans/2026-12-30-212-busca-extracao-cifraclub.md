# Buscar e extrair cifra do Cifra Club: plano de implementação (#212)

> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos (§6). Cada tarefa começa pelo teste (TDD). Passos com checkbox (`- [ ]`) para acompanhamento. **Nenhum passo desta lista faz deploy:** produção só muda pelo merge do release, feito pelo orquestrador com as travas.

**Goal:** dar à entrega de importação (#215) duas operações de backend: (1) **buscar por nome** no Cifra Club e devolver candidatos (nome, artista, link), com um navegador headless numa Cloud Function; (2) **obter a página** do candidato escolhido com `fetch` e headers de navegador, extrair tom, capotraste e o bloco da cifra, e passar isso ao `formatCifraClub` já existente. Esta entrega **não reformata** o texto: o parsing é o da #209/#211.

**Architecture:** três camadas, separadas para testar sem rede:

- `packages/chords` (puro, sem I/O): extrai os três campos do HTML da página (`cifraclubPage.ts`) e valida a URL de destino (allowlist do host). Sem dependência nova.
- `apps/functions/src/cifraclub/` (I/O injetado por `deps`): `fetchPage.ts` (fetch com headers, mapeia erros), `search.ts` (normaliza a busca e lê os candidatos do HTML renderizado), `extract.ts` (compõe fetch + extração + `formatCifraClub`), `browser.ts` (único arquivo que fala com o Chromium; sem teste unitário, coberto por smoke).
- `apps/functions/src/index.ts`: dois `onCall` novos, com o guard de catálogo; o de busca tem memória para o Chromium; o de extração não precisa de Chromium.

**Tech Stack:** TypeScript `strict` (`noUncheckedIndexedAccess`), Vitest 5 (`packages/chords` e `apps/functions`), `puppeteer-core` e `@sparticuz/chromium` (só o de busca), Firebase Functions Gen 2 (`firebase-functions/v2/https`).

**Issue:** #212, "Parte de #205". Base: `origin/main` (`9582a5f`), já com #209, #210 e #211, conforme a decisão registrada para esta entrega. Dono: `backend-dev` (todo o trabalho é de backend). Nenhum arquivo de `apps/web` é tocado: `frontend-dev` não entra nesta entrega.

**Decisões da pessoa (§7):** A/A/A. Validar o IP por Cloud Shell e sonda; buscar com `requireCatalogContributor`; manter o headless.

---

## 1. Contexto e reuso

A #205 quer que a pessoa pesquise uma música no Cifra Club, escolha o resultado e receba a cifra no formato do app. A #212 cuida só do lado de dados: achar os candidatos e obter a página. Gravar nada (#214) e mostrar nada (#215) ficam de fora.

Reaproveitado, sem cópia:

- `formatCifraClub` (`cifraclub.ts`): recebe `{ tone, capo, body }` (HTML) e devolve texto, tom, `key`, capotraste, linhas classificadas e avisos. Já limpa `\u200B`, trata `<div>`/`<b>` e colapsa linhas em branco.
- `parseHeader` (`cifraclubHeader.ts`) e `htmlToText` (`cifraclubText.ts`) são chamados por dentro do `formatCifraClub`. A extração de título de resultado (Tarefa 4) também usa `htmlToText`, reexportado na Tarefa 2.
- `isCifraClubPageUrl` é novo, mas fica em `cifraclubPage.ts`, ao lado do extrator (§4.1).
- `requireCatalogContributor` (`apps/functions/src/auth/guards.ts`) e `guardDeps` (`index.ts`).

Não reaproveitado: `packages/chords/src/cifraclubCapo.ts` (#211). Transpor é a próxima etapa (#215 decide o tom), não esta.

## 2. Abordagem

1. **Busca com navegador headless (escolha da pessoa, Análise da #205).** Chromium via `@sparticuz/chromium` + `puppeteer-core`, numa função **Gen 2** (`onCall`, região `southamerica-east1`). A configuração (memória, timeout, instâncias) fica no código, então **`firebase.json` não muda**.
2. **Extração sem navegador.** `fetch` com os headers de navegador da issue, na função `extractCifraClub` (256 MiB, sem Chromium). Só a busca paga o custo do Chromium.
3. **Antes de implementar a busca, validar o IP** (bloqueante da issue), com o menor custo: primeiro um `curl` no Cloud Shell (sem deploy), depois a **sonda** (§3.3). Se o Cifra Club recusar o IP do GCP, a #212 para antes de qualquer código de busca.
4. **Antes da busca, uma spike local** (sem GCP, sem commit, fora do repositório): descobrir a URL de busca, os seletores dos resultados e se a SPA chama algum endpoint JSON. Se houver endpoint JSON, a pessoa decide (pergunta 3, já respondida como headless; reabre só se o Chromium falhar, R2).

Sem superengenharia: sem Cloud Run separado, sem container próprio, sem fila, sem cache, sem persistência.

## 3. Riscos e gatilhos

### 3.1 Gatilhos do `AGENTS.md`

**Gatilho 3 (custo novo no Firebase/GCP): atingido, já confirmado pela pessoa na Análise da #205.** Não reabrir. O que esta entrega acrescenta, em ordem de grandeza (estimativas a confirmar no pré-voo; preço e cota conferidos na tabela pública do Google Cloud, não de memória):

| Item | O que é | Custo |
| --- | --- | --- |
| `searchCifraClub` | Gen 2, 2 GiB, timeout 90 s, até 2 instâncias, concorrência 1 | ~2 GiB × tempo de execução por busca (estimativa 5 a 15 s, a medir) ≈ 10 a 30 GB-s por busca |
| `extractCifraClub` | Gen 2, 256 MiB, timeout 30 s | ~0,25 GB-s por extração |
| sonda (`cifraclubProbe`) | Gen 2, 256 MiB, removida na release seguinte | desprezível: poucas chamadas |
| Artifact Registry | a imagem do deploy passa a levar o Chromium (dezenas de MB por release) | pequeno, mas cresce a cada release; conferir a política de limpeza de versões antigas que o Firebase CLI aplica, no primeiro deploy |
| Cota | uso esperado: poucas dezenas de buscas por semana (estimativa, a confirmar pela pessoa) | dentro do nível gratuito mensal de Functions, se a cota for a que se conhece (conferir) |

Nenhuma API nova: `docs/deploy.md` já lista Cloud Functions, Cloud Build, Artifact Registry, Cloud Run, Eventarc e Pub/Sub como ativas para o projeto que já publica Functions.

**Gatilho 4 (depende de passo manual da pessoa): sim, em dois pontos, ambos leves:**

- **Teste do IP com `curl` no Cloud Shell** (§3.3, passo 1): a pessoa roda um comando no console do GCP. Sem deploy, sem custo.
- **Uso da chave da sonda**: a sonda é `onRequest`. Hipótese a confirmar no smoke ou no primeiro release: no Gen 2, o Firebase cria o invocador `allUsers` automaticamente para `onRequest`. O repositório não tem nenhuma referência a isso (conferido), então não é fato verificado. Se confirmado, é mudança de IAM feita pelo deploy, não passo manual, mas a pessoa precisa saber. A proteção é a chave na header `x-probe-key` (guardada no código só como SHA-256, sem passo manual de secret). A pessoa recebe a chave em texto pelo orquestrador e a usa no `curl`.

Nenhuma configuração no console além disso.

**Gatilho 2 (muda o que um papel faz): sim, em forma leve, respondido pela pessoa (§7, pergunta 2: `requireCatalogContributor`).** Quem tem ministério passa a poder buscar e extrair cifra de fonte externa para o catálogo.

**Gatilho 7 (altera as travas): não previsto.** `firebase.json`, `.github/workflows/`, `.claude/`, `AGENTS.md` e `CLAUDE.md` ficam intactos. Se o pré-voo mostrar que o deploy precisa de mudança ali, o texto exato entra como pergunta e a pessoa faz o merge. Observação de fluxo, não de trava: a base é `origin/main`, como a Análise da #205 registra para esta entrega. Se o `git-guard` bloquear o PR com base `main`, é trava e vai para a pessoa.

**Gatilho 5 (contraria não-objetivo): não.** Conferido em `docs/sistema.md` ("Não-objetivos decididos"): nenhum item proíbe importar de fonte externa. A decisão de produto já está na #205.

**Gatilho 1 e 6: não.** Esta entrega não grava nada (a busca e a página não são persistidas; a gravação é #214), e não cria dado sobre pessoas. A consulta do usuário não é registrada com identificação.

### 3.2 Riscos técnicos

| # | Risco | Como lidar |
| --- | --- | --- |
| R1 | **Bloqueante:** o Cifra Club recusa o IP de datacenter do GCP. O teste manual da issue foi de IP residencial. | `curl` no Cloud Shell (§3.3, passo 1) e sonda (passo 2). 403/429 para o IP do GCP → a #212 para (gate A). |
| R2 | O Chromium do `@sparticuz/chromium` pode não rodar no ambiente da Gen 2 (é um build para outro runtime). | Smoke no contêiner Linux do emulador (`docker compose`) antes do release da busca. Se falhar, a alternativa é o endpoint JSON da SPA (spike), decisão da pessoa, ou um Cloud Run separado (gatilhos 7 e 4). |
| R3 | Memória e tempo: o Chromium consome memória (o `/tmp` da Gen 2 também conta) e o cold start é longo. | 2 GiB e 90 s no ponto de partida. Orçamento: launch (até 15 s, a medir) + `goto` (≤ 30 s) + espera do resultado (≤ 15 s) + fechar o navegador, com folga até 90 s. Medir no smoke e ajustar o timeout da callable, nunca os limites internos sem reavaliar. `concurrency: 1` evita duas buscas dividindo a memória. |
| R4 | Seletores da lista de resultados são desconhecidos (a issue só traz os da página da cifra). | Spike (Tarefa 1). Os seletores e as regex de `search.ts` entram quando a spike fechar; a forma da interface já está fixada. |
| R5 | **SSRF e abuso:** a extração recebe uma URL do cliente. A busca consome CPU. | `isCifraClubPageUrl` (`https`, host do Cifra Club, caminho com pelo menos dois segmentos), validação de `res.url` depois do redirect (§5, Tarefa 3), `requireCatalogContributor`, limite de 100 caracteres na busca, máximo de 10 candidatos, `maxInstances: 2`. |
| R6 | O Cloud Build instala só o `apps/functions/package.json`, sem lockfile (`.npmrc` com `legacy-peer-deps`). Versão solta vira outra versão no deploy. **Engines:** `puppeteer-core` 26.3.0 exige Node ≥ 22.12; `@sparticuz/chromium` 158.0.1 exige `^22.17.0` (na linha 22). | Versões **exatas**. Para o `@sparticuz/chromium`, o runtime `nodejs22` da Cloud Function precisa ter Node ≥ 22.17: conferir a versão do runtime na documentação do Google Cloud no pré-voo. Se não bater, fixar a última versão do pacote compatível com o runtime (`npm view @sparticuz/chromium@<v> engines`). |
| R7 | O site muda a marcação. Sem `<pre>` a extração devolve `null`. | Erro claro `not-a-chord-page`, não texto vazio. Fixtures sintéticas com a estrutura confirmada pela spike. |
| R8 | **Não verificado nesta etapa:** termos de uso e `robots.txt` do Cifra Club. | Não checado. Entra como risco para a pessoa decidir antes do release da busca (§7, nota). |
| R9 | A sonda fica pública em produção (sem login), por um release. | Chave por SHA-256 em tempo constante. Resposta só com `status`, `bytes`, `hasBody` e o código de erro (nunca o HTML nem a letra). Removida na release seguinte. Confirmar no log do release que a função some (o `deploy.yml` usa `--force`). |

### 3.3 Validação do IP (R1): o menor custo que responde

Ordem, da mais barata para a mais cara:

1. **Passo 1, sem deploy (pessoa, Cloud Shell):** `curl` com os headers da issue, da mesma rede do GCP, para uma página de cifra. O 403 que a pessoa relatou na issue veio de `curl` simples, sem os headers; por isso o teste só vale com eles.

   ```bash
   curl -sS -o /dev/null -w "%{http_code} %{size_download}\n" \
     -H "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36" \
     -H "Accept-Language: pt-BR,pt;q=0.9,en;q=0.8" \
     -H "Referer: https://www.cifraclub.com.br/" \
     -H "Upgrade-Insecure-Requests: 1" \
     -H "Sec-Fetch-Dest: document" -H "Sec-Fetch-Mode: navigate" -H "Sec-Fetch-Site: same-origin" \
     "https://www.cifraclub.com.br/legiao-urbana/eduardo-e-monica/"
   ```

   - **403 ou 429:** bloqueio por IP de datacenter. Parar (gate A). Não avançar.
   - **404:** a URL de teste não existe mais. Trocar por outra página do mesmo artista e repetir. Só 403/429 contam como bloqueio.
   - **200:** o Cloud Shell passou. Não prova a Cloud Function (outro pool de IPs). Segue para o passo 2.

2. **Passo 2, release da sonda (Tarefa P):** a sonda usa o mesmo `fetchCifraClubHtml` das Tarefas 2 e 3, no IP real da Cloud Function. A pessoa roda o `curl` abaixo com a chave que o orquestrador passar no chat. A resposta é JSON com `status`, `bytes`, `hasBody` e `error` (`null` quando a página veio). Nada mais: nunca o HTML.

   ```bash
   curl -sS -H "x-probe-key: <CHAVE>" "<URL DA SONDA impressa pelo deploy>?url=https://www.cifraclub.com.br/legiao-urbana/eduardo-e-monica/"
   ```

   - `status` 200 e `hasBody: true`: o IP passou e a extração encontra a cifra. Seguir.
   - `status` 403 ou 429: bloqueio para o IP do GCP. Gate A.
   - `hasBody: false` com 200: a página abriu, mas a marcação mudou ou a página não é de cifra. Não é bloqueio: reportar e rever a extração (R7) antes de seguir.

3. **Passo 3, se o passo 2 der bloqueio:** a #212 para. Alternativas para a pessoa escolher (sem implementar nada antes): projeto Firebase de teste separado (passo manual e gatilho 3 de novo), ou desistir da busca automática e voltar para colar a cifra. Não é decisão desta etapa.

## 4. Interfaces TypeScript exatas

### 4.1 `packages/chords/src/cifraclubPage.ts` (puro)

```ts
/** Três campos do HTML da página do Cifra Club. Strings são HTML (innerHTML), não texto. */
export interface CifraClubPageFields {
  /** innerHTML do botão `data-anchor="--chord-tone"`; null se o botão não existe. */
  tone: string | null;
  /** innerHTML do botão `data-anchor="--chord-capo"`; null se a página não tem a linha. */
  capo: string | null;
  /** innerHTML do primeiro `<pre>` depois de `id="chordPage"`; null se não achou. */
  body: string | null;
}

/** Lê os três campos. Não interpreta nada: quem interpreta é `formatCifraClub`. */
export function extractCifraClubPage(html: string): CifraClubPageFields;

/**
 * true só para `https`, host do Cifra Club (`www.` ou raiz), sem usuário, senha nem porta,
 * e caminho com pelo menos dois segmentos (`/banda/musica/`). `/busca/?q=...` é recusado.
 */
export function isCifraClubPageUrl(url: string): boolean;
```

Reexportado em `packages/chords/src/index.ts` (Tarefa 2): as funções novas e `htmlToText`, que hoje não é reexportado e a Tarefa 4 precisa.

```ts
export { extractCifraClubPage, isCifraClubPageUrl } from './cifraclubPage';
export type { CifraClubPageFields } from './cifraclubPage';
export { htmlToText } from './cifraclubText';
```

### 4.2 `apps/functions/src/cifraclub/fetchPage.ts`

```ts
export type CifraClubErrorCode =
  | 'invalid-url'
  | 'invalid-query'
  | 'blocked'
  | 'not-found'
  | 'unavailable'
  | 'not-a-chord-page';

export class CifraClubError extends Error {
  /** Código HTTP quando a resposta chegou (403, 429, 404, 5xx); ausente em erro de rede ou timeout. */
  constructor(
    readonly code: CifraClubErrorCode,
    readonly status?: number,
  ) {
    super(code);
    this.name = 'CifraClubError';
  }
}

/** Headers de navegador da issue #212, com o UA fixado no pré-voo. */
export const BROWSER_HEADERS: Readonly<Record<string, string>>;

export interface FetchDeps {
  fetch: typeof fetch;
  timeoutMs?: number; // padrão 10_000
}

/**
 * Devolve o HTML da página (só em 2xx). Lança CifraClubError:
 * invalid-url (URL fora da allowlist, ou o destino final do redirect fora dela),
 * blocked (403/429), not-found (404), unavailable (outros 4xx/5xx, rede, timeout, falha ao ler o corpo).
 */
export function fetchCifraClubHtml(url: string, deps: FetchDeps): Promise<string>;
```

Redirect: segue o padrão (`redirect: 'follow'`) e confere `res.url`. Descartei `redirect: 'manual'`: redirecionamentos legítimos do próprio site (por exemplo, para o host canônico) passariam a falhar, e o destino final é conferido de qualquer modo. O servidor que redireciona é o do Cifra Club, então o atacante não escolhe o destino intermediário.

### 4.3 `apps/functions/src/cifraclub/search.ts`

```ts
export interface CifraClubCandidate {
  title: string;  // nome da música, texto puro (entidades HTML decodificadas); nunca vazio
  artist: string; // artista, texto puro; string vazia quando o resultado não traz artista
  url: string;    // link absoluto da cifra; sempre passa isCifraClubPageUrl
}

export const MAX_CANDIDATES = 10;
export const MAX_QUERY_LENGTH = 100;

/** Tira espaço das pontas e colapsa espaços internos. Menos de 2 ou mais de 100 caracteres -> CifraClubError('invalid-query'). */
export function normalizeQuery(raw: string): string;

/**
 * Lê os candidatos do HTML já renderizado. Regras:
 * - href relativo resolve contra `https://www.cifraclub.com.br/`;
 * - item sem título (após trim) é descartado;
 * - item cujo link resolvido não passa `isCifraClubPageUrl` é descartado;
 * - artista ausente vira `''`;
 * - título e artista passam por `htmlToText` com `<span>` em volta (htmlToText só decodifica entidades quando há tag).
 */
export function parseSearchResults(html: string): CifraClubCandidate[];

export interface SearchDeps {
  /** Renderiza a busca no navegador e devolve o HTML final (ver browser.ts). Erro -> CifraClubError('unavailable'). */
  renderSearch: (query: string) => Promise<string>;
}

/** [] é resultado válido (sem candidatos). Limita a MAX_CANDIDATES. */
export function findCandidates(rawQuery: string, deps: SearchDeps): Promise<CifraClubCandidate[]>;
```

### 4.4 `apps/functions/src/cifraclub/extract.ts`

```ts
import type { CifraClubText } from '@cifras/chords';

export interface ExtractDeps {
  fetchHtml: (url: string) => Promise<string>; // em produção: (u) => fetchCifraClubHtml(u, { fetch })
}

/** Página sem `<pre>` da cifra -> CifraClubError('not-a-chord-page'). Não reformata: usa formatCifraClub. */
export function extractSong(
  url: string,
  deps: ExtractDeps,
): Promise<CifraClubText & { url: string }>;
```

### 4.5 `apps/functions/src/cifraclub/browser.ts` (I/O, sem teste unitário)

```ts
/** Monta a URL da busca (padrão a confirmar na spike) e abre no Chromium. Bloqueia imagem, fonte, mídia e folha de estilo. */
export function renderSearchPage(query: string): Promise<string>;
```

### 4.6 `apps/functions/src/cifraclub/probe.ts` (sonda, removida na release seguinte)

```ts
/** true se sha256(header) bate com a chave esperada, em tempo constante. Header ausente -> false. */
export function probeAuthorized(headerValue: string | undefined, expectedSha256Hex: string): boolean;
```

### 4.7 `apps/functions/src/index.ts`: callables

```ts
// Busca: navegador headless, memória para o Chromium, timeout com folga (R3).
export const searchCifraClub = onCall(
  { region: REGION, memory: '2GiB', timeoutSeconds: 90, maxInstances: 2, concurrency: 1 },
  async (request) => { /* requireCatalogContributor(guardDeps, uid); findCandidates(...) */ },
);

// Extração: só fetch, sem Chromium.
export const extractCifraClub = onCall(
  { region: REGION, memory: '256MiB', timeoutSeconds: 30, maxInstances: 5 },
  async (request) => { /* requireCatalogContributor(guardDeps, uid); extractSong(...) */ },
);
```

Entrada: `searchCifraClub({ query: string })` e `extractCifraClub({ url: string })`. Erros de `CifraClubError` viram `HttpsError` em pt-BR: `invalid-query` e `invalid-url` -> `invalid-argument`; `blocked` e `unavailable` -> `unavailable`; `not-found` -> `not-found`; `not-a-chord-page` -> `failed-precondition`. Saída de `extractCifraClub` é o `CifraClubText` com `url` (inclui `lines` e `warnings`).

Sonda (só até a release seguinte):

```ts
export const cifraclubProbe = onRequest(
  { region: REGION, memory: '256MiB', timeoutSeconds: 30, maxInstances: 1 },
  async (req, res) => { /* ver Tarefa P */ },
);
```

## 5. Tarefas

Fluxo de cada tarefa: teste escrito e vermelho, código, teste verde, commit. Mensagens de commit em inglês (Conventional Commits), por tarefa. Nenhum teste usa letra real: ver §6.2.

### Tarefa 0: ambiente (sem TDD)

Arquivos: nenhum.

- [ ] Na worktree `C:/Users/SPO/Documents/Church/212-busca-extracao-cifraclub`: `npm ci` (a worktree não tem `node_modules`).
- [ ] `npm test -w @cifras/chords` e `npm test -w @cifras/functions` verdes antes de mexer. Se não estiverem, parar e reportar.

### Tarefa 1: spike local (sem commit, sem GCP)

Arquivos: nenhum no repositório. Rascunhos fora dele (pasta de scratchpad da sessão).

Usa o Playwright já presente em `e2e/` (Chromium local, não o da Cloud Function). Até 10 requisições ao Cifra Club no total. O UA já está fixado (§5, Tarefa 3): a spike confirma se a página abre com ele e quais headers são necessários.

- [ ] Descobrir a URL de busca e o seletor de cada resultado (título, artista, link). Registrar os seletores.
- [ ] Interceptar as respostas da busca: se houver JSON com os candidatos, registrar a URL e o formato. Se houver, o orquestrador leva à pessoa (já há resposta: headless, §7, pergunta 3; reabre só se R2 falhar).
- [ ] Confirmar os três seletores da página da cifra (`button[data-anchor="--chord-tone"]`, `button[data-anchor="--chord-capo"]`, `#chordPage article pre`) e o uso de `textContent`.
- [ ] Testar os headers de §5, Tarefa 3, com o UA fixado: quais são necessários para a página abrir.
- [ ] Salvar o HTML de uma página **só fora do repositório** e só para estudar a estrutura. Esse HTML tem letra real: não entra no repositório, no plano, em fixture ou em commit.
- [ ] Devolver ao orquestrador um texto com: URL de busca, seletores dos resultados, se há endpoint JSON, marcação de "sem resultado" (se houver), e um parágrafo sobre R2 (o Chromium do pacote sobe no Linux do contêiner?). Sem trechos de letra.

### Tarefa 2: extração da página (pura) (`packages/chords`)

Grupo A (paralelo à Tarefa 3: arquivos diferentes).

Arquivos:
- Criar: `packages/chords/src/cifraclubPage.test.ts`
- Criar: `packages/chords/src/cifraclubPage.ts`
- Criar: `packages/chords/src/__tests__/cifraclubPageFixtures.ts`
- Modificar: `packages/chords/src/index.ts` (reexports, §4.1)

- [ ] **Fixture sintética** (`cifraclubPageFixtures.ts`). Nada de letra real: palavras inventadas, acordes de exemplo.

```ts
// Página inventada, com a mesma estrutura do Cifra Club (confirmada na spike). Sem letra real.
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

// Sem capotraste na página.
export const PAGE_WITHOUT_CAPO = PAGE_HTML.replace(/<button class="btn" data-anchor="--chord-capo">.*?<\/button>/, '');

// Sem o bloco da cifra.
export const PAGE_WITHOUT_PRE = '<html><body><main id="chordPage"><article><p>Página sem bloco de acordes</p></article></main></body></html>';
```

- [ ] **Teste** (`cifraclubPage.test.ts`), antes do código:

```ts
import { describe, expect, it } from 'vitest';
import { extractCifraClubPage, isCifraClubPageUrl } from './cifraclubPage';
import { PAGE_HTML, PAGE_WITHOUT_CAPO, PAGE_WITHOUT_PRE, TONE_HTML, CAPO_HTML } from './__tests__/cifraclubPageFixtures';

describe('extractCifraClubPage', () => {
  it('lê tom, capotraste e o primeiro pre depois de chordPage', () => {
    const f = extractCifraClubPage(PAGE_HTML);
    expect(f.tone).toBe(TONE_HTML);
    expect(f.capo).toBe(CAPO_HTML);
    expect(f.body).toContain('<div><b>F</b>');
    expect(f.body).not.toContain('NAO DEVE SER LIDO');
  });

  it('capotraste ausente vira null, sem erro', () => {
    expect(extractCifraClubPage(PAGE_WITHOUT_CAPO).capo).toBeNull();
  });

  it('sem o pre da cifra, body é null', () => {
    expect(extractCifraClubPage(PAGE_WITHOUT_PRE).body).toBeNull();
  });

  it('aceita atributos em outra ordem e aspas simples', () => {
    const html = "<button class='x' data-anchor='--chord-tone'>G</button><main id='chordPage'><pre>a</pre></main>";
    const f = extractCifraClubPage(html);
    expect(f.tone).toBe('G');
    expect(f.body).toBe('a');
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
    'http://www.cifraclub.com.br/banda/musica/', // sem https
    'https://www.cifraclub.com.br.evil.test/x/', // host de outro domínio
    'https://user:pass@www.cifraclub.com.br/x/', // credenciais
    'https://www.cifraclub.com.br:8443/x/', // porta
    'https://www.cifraclub.com.br/', // sem caminho
    'https://www.cifraclub.com.br/banda/', // um segmento só
    'https://www.cifraclub.com.br/busca/?q=abc', // página de busca, não de música
    'not a url',
    '',
  ])('recusa %s', (url) => expect(isCifraClubPageUrl(url)).toBe(false));
});
```

- [ ] Rodar `npm test -w @cifras/chords -- cifraclubPage` e confirmar a falha (módulo não existe).
- [ ] **Código** (`cifraclubPage.ts`):

```ts
const HOSTS = new Set(['www.cifraclub.com.br', 'cifraclub.com.br']);
const TONE_BUTTON = /<button\b[^>]*\bdata-anchor=["']--chord-tone["'][^>]*>([\s\S]*?)<\/button>/i;
const CAPO_BUTTON = /<button\b[^>]*\bdata-anchor=["']--chord-capo["'][^>]*>([\s\S]*?)<\/button>/i;
const CHORD_PAGE = /id=["']chordPage["']/i;
const PRE = /<pre\b[^>]*>([\s\S]*?)<\/pre>/i;

export interface CifraClubPageFields {
  tone: string | null;
  capo: string | null;
  body: string | null;
}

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

- [ ] Reexports em `packages/chords/src/index.ts` (§4.1, inclui `htmlToText`).
- [ ] `npm test -w @cifras/chords` verde; `npm run typecheck -w @cifras/chords`.
- [ ] Commit: `feat(212): extract cifraclub page fields and validate page url`.

### Tarefa 3: fetch da página (`apps/functions`)

Grupo A (paralelo à Tarefa 2 no arquivo; esta tarefa importa `isCifraClubPageUrl` de `@cifras/chords`, então só roda o teste **depois** que a Tarefa 2 estiver no branch).

Arquivos:
- Criar: `apps/functions/src/cifraclub/fetchPage.test.ts`
- Criar: `apps/functions/src/cifraclub/fetchPage.ts`

- [ ] **Teste** (`fetchPage.test.ts`), antes do código:

```ts
import { describe, expect, it, vi } from 'vitest';
import { BROWSER_HEADERS, CifraClubError, fetchCifraClubHtml } from './fetchPage';

const URL_OK = 'https://www.cifraclub.com.br/banda/musica-inventada/';

type FakeResponse = { ok: boolean; status: number; url: string; text: () => Promise<string> };

// Mock tipado: parâmetros explícitos, para o `mock.calls` ter tipo.
function fakeFetch(res: Partial<FakeResponse> = {}) {
  return vi.fn(async (_url: string, _init?: RequestInit): Promise<Response> => {
    const base: FakeResponse = { ok: true, status: 200, url: URL_OK, text: async () => '<html></html>' };
    return { ...base, ...res } as unknown as Response;
  });
}

const depsOf = (f: ReturnType<typeof fakeFetch>) => ({ fetch: f as unknown as typeof fetch });

describe('fetchCifraClubHtml', () => {
  it('manda os headers de navegador e devolve o HTML', async () => {
    const f = fakeFetch({ text: async () => 'OK' });
    await expect(fetchCifraClubHtml(URL_OK, depsOf(f))).resolves.toBe('OK');
    const init = f.mock.calls[0]![1] as RequestInit;
    expect(init.headers).toEqual(BROWSER_HEADERS);
    expect(BROWSER_HEADERS['Accept-Language']).toMatch(/pt-BR/);
    expect(BROWSER_HEADERS['Upgrade-Insecure-Requests']).toBe('1');
  });

  it('não chama o fetch para URL fora da allowlist', async () => {
    const f = fakeFetch();
    await expect(fetchCifraClubHtml('https://evil.test/x/y/', depsOf(f))).rejects.toMatchObject({ code: 'invalid-url' });
    expect(f).not.toHaveBeenCalled();
  });

  it('redirecionamento para outro host vira invalid-url', async () => {
    const f = fakeFetch({ url: 'https://evil.test/x/y/' });
    await expect(fetchCifraClubHtml(URL_OK, depsOf(f))).rejects.toMatchObject({ code: 'invalid-url' });
  });

  it.each([
    [403, 'blocked'],
    [429, 'blocked'],
    [404, 'not-found'],
    [500, 'unavailable'],
  ])('status %i vira %s e guarda o status', async (status, code) => {
    const f = fakeFetch({ ok: false, status });
    await expect(fetchCifraClubHtml(URL_OK, depsOf(f))).rejects.toMatchObject({ code, status });
  });

  it('erro de rede ou timeout vira unavailable, sem status', async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit): Promise<Response> => {
      throw new TypeError('fetch failed');
    });
    const err = await fetchCifraClubHtml(URL_OK, depsOf(f as unknown as ReturnType<typeof fakeFetch>)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CifraClubError);
    expect(err).toMatchObject({ code: 'unavailable', status: undefined });
  });

  it('falha ao ler o corpo (timeout no meio) vira unavailable', async () => {
    const f = fakeFetch({ text: async () => { throw new Error('aborted'); } });
    await expect(fetchCifraClubHtml(URL_OK, depsOf(f))).rejects.toMatchObject({ code: 'unavailable', status: 200 });
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código** (`fetchPage.ts`):

```ts
import { isCifraClubPageUrl } from '@cifras/chords';

export type CifraClubErrorCode =
  | 'invalid-url'
  | 'invalid-query'
  | 'blocked'
  | 'not-found'
  | 'unavailable'
  | 'not-a-chord-page';

export class CifraClubError extends Error {
  constructor(
    readonly code: CifraClubErrorCode,
    readonly status?: number,
  ) {
    super(code);
    this.name = 'CifraClubError';
  }
}

// UA fixado no pré-voo (Chrome 158 em Windows). Headers da issue #212.
export const BROWSER_HEADERS: Readonly<Record<string, string>> = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
  Referer: 'https://www.cifraclub.com.br/',
  'Upgrade-Insecure-Requests': '1',
  'Sec-Fetch-Dest': 'document',
  'Sec-Fetch-Mode': 'navigate',
  'Sec-Fetch-Site': 'same-origin',
  'Sec-Fetch-User': '?1',
};

export interface FetchDeps {
  fetch: typeof fetch;
  timeoutMs?: number;
}

export async function fetchCifraClubHtml(url: string, deps: FetchDeps): Promise<string> {
  if (!isCifraClubPageUrl(url)) throw new CifraClubError('invalid-url');
  let res: Response;
  try {
    res = await deps.fetch(url, {
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(deps.timeoutMs ?? 10_000),
    });
  } catch {
    throw new CifraClubError('unavailable');
  }
  if (!isCifraClubPageUrl(res.url)) throw new CifraClubError('invalid-url', res.status);
  if (res.status === 403 || res.status === 429) throw new CifraClubError('blocked', res.status);
  if (res.status === 404) throw new CifraClubError('not-found', res.status);
  if (!res.ok) throw new CifraClubError('unavailable', res.status);
  try {
    return await res.text();
  } catch {
    throw new CifraClubError('unavailable', res.status);
  }
}
```

- [ ] Testes verdes; `npm run typecheck -w @cifras/functions`.
- [ ] Commit: `feat(212): fetch cifraclub page with browser headers`.

### Tarefa P: sonda de IP (release separado)

Grupo: sequencial depois das Tarefas 2 e 3. **Um PR pequeno, só com a sonda**, para o release ser isolado e a remoção simples. Só começa **depois do passo 1 do §3.3** (curl no Cloud Shell) dar 200 ou 404 corrigido: 403/429 no passo 1 já para a #212 sem deploy.

Arquivos:
- Criar: `apps/functions/src/cifraclub/probe.test.ts`
- Criar: `apps/functions/src/cifraclub/probe.ts`
- Modificar: `apps/functions/src/index.ts` (só o `export const cifraclubProbe`, §4.7)

Constante fixada no pré-voo (a chave em texto não entra no repositório):

```ts
export const PROBE_KEY_SHA256 = '6d5bd4ca5aefa769513718d9feccfb416b780097c763e38cba0fc3618cb55c84';
```

- [ ] **Teste** (`probe.test.ts`), antes do código:

```ts
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { probeAuthorized } from './probe';

const KEY = 'chave-inventada-para-teste';
const HASH = createHash('sha256').update(KEY).digest('hex');

describe('probeAuthorized', () => {
  it('aceita a chave certa', () => expect(probeAuthorized(KEY, HASH)).toBe(true));
  it('recusa chave errada', () => expect(probeAuthorized('outra', HASH)).toBe(false));
  it('recusa header ausente', () => expect(probeAuthorized(undefined, HASH)).toBe(false));
  it('recusa hash com tamanho diferente sem lançar', () => expect(probeAuthorized(KEY, 'abc')).toBe(false));
});
```

- [ ] **Código** (`probe.ts`):

```ts
import { createHash, timingSafeEqual } from 'node:crypto';

export function probeAuthorized(headerValue: string | undefined, expectedSha256Hex: string): boolean {
  if (headerValue === undefined) return false;
  const got = createHash('sha256').update(headerValue).digest();
  const want = Buffer.from(expectedSha256Hex, 'hex');
  return want.length === got.length && timingSafeEqual(got, want);
}
```

- [ ] `cifraclubProbe` em `index.ts`, com este corpo (a chave errada responde 404, para não revelar a sonda):

```ts
export const cifraclubProbe = onRequest(
  { region: REGION, memory: '256MiB', timeoutSeconds: 30, maxInstances: 1 },
  async (req, res) => {
    if (!probeAuthorized(req.get('x-probe-key'), PROBE_KEY_SHA256)) {
      res.status(404).end();
      return;
    }
    const url = String(req.query.url ?? '');
    if (!isCifraClubPageUrl(url)) {
      res.status(400).json({ error: 'invalid-url' });
      return;
    }
    try {
      const html = await fetchCifraClubHtml(url, { fetch });
      res.json({
        status: 200,
        bytes: Buffer.byteLength(html),
        hasBody: extractCifraClubPage(html).body !== null,
        error: null,
      });
    } catch (err) {
      const failed = err instanceof CifraClubError;
      res.json({
        status: failed ? (err.status ?? null) : null,
        bytes: 0,
        hasBody: false,
        error: failed ? err.code : 'unknown',
      });
    }
  },
);
```

  `status` é 200 quando a página veio (`fetchCifraClubHtml` só devolve em 2xx; a sonda reporta 200). Com erro, reporta o código HTTP real ou `null` (rede/timeout). Nenhum conteúdo da página sai na resposta.

- [ ] Testes verdes; `npm run build -w @cifras/functions`.
- [ ] Commit: `feat(212): add temporary ip probe for cifraclub fetch`.
- [ ] PR para `main` (base confirmada no pré-voo, §3.1), só com esta tarefa. Release pelo orquestrador. Depois do deploy, a pessoa roda o passo 2 de §3.3.
- [ ] **Gate A (§6.3).** `status` 403/429 para o IP do GCP: parar a #212 e perguntar (§3.3, passo 3). `status` 200 com `hasBody: true`: seguir. `hasBody: false` com 200: rever a extração antes (R7).
- [ ] **Remover a sonda** no PR seguinte (junto com a Tarefa 7, se o gate já tiver passado): apagar `probe.ts`, `probe.test.ts`, o export e a constante `PROBE_KEY_SHA256`. O release seguinte apaga a função (confirmar no log).

### Tarefa 4: busca (candidatos) (`apps/functions/src/cifraclub/search.ts`)

Grupo B (paralelo às Tarefas 5 e 6: arquivos diferentes). Depende da spike (seletores, R4) e do gate A. Depende de `htmlToText` reexportado na Tarefa 2.

Arquivos:
- Criar: `apps/functions/src/cifraclub/search.test.ts`
- Criar: `apps/functions/src/cifraclub/search.ts`

- [ ] **Teste** (`search.test.ts`), antes do código. A fixture usa **os seletores da spike** (substituir `<SEL_ITEM>`, `<SEL_TITULO>`, `<SEL_ARTISTA>` no pré-voo):

```ts
import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from './fetchPage';
import { MAX_CANDIDATES, findCandidates, normalizeQuery, parseSearchResults } from './search';

const RESULTS_HTML = `
<ul>
  <li class="<SEL_ITEM>"><a class="<SEL_TITULO>" href="/banda-x/musica-um/">Música Um</a><span class="<SEL_ARTISTA>">Banda X</span></li>
  <li class="<SEL_ITEM>"><a class="<SEL_TITULO>" href="https://evil.test/x/y/">Fora</a><span class="<SEL_ARTISTA>">Ninguém</span></li>
  <li class="<SEL_ITEM>"><a class="<SEL_TITULO>" href="/banda-y/musica-dois/"></a><span class="<SEL_ARTISTA>">Sem título</span></li>
  <li class="<SEL_ITEM>"><a class="<SEL_TITULO>" href="/banda-z/rock-e-roll/">Rock &amp; Roll</a></li>
</ul>`;

function thrownCode(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return undefined;
}

describe('normalizeQuery', () => {
  it('tira espaços das pontas e colapsa o do meio', () => {
    expect(normalizeQuery('  Canção   inventada ')).toBe('Canção inventada');
  });
  it('menos de 2 caracteres é invalid-query', () => {
    expect(thrownCode(() => normalizeQuery(' a '))).toMatchObject({ code: 'invalid-query' });
  });
  it('mais de 100 caracteres é invalid-query', () => {
    const err = thrownCode(() => normalizeQuery('x'.repeat(101)));
    expect(err).toBeInstanceOf(CifraClubError);
    expect(err).toMatchObject({ code: 'invalid-query' });
  });
});

describe('parseSearchResults', () => {
  it('resolve href relativo, descarta fora da allowlist e sem título, decodifica entidades e aceita artista vazio', () => {
    expect(parseSearchResults(RESULTS_HTML)).toEqual([
      { title: 'Música Um', artist: 'Banda X', url: 'https://www.cifraclub.com.br/banda-x/musica-um/' },
      { title: 'Rock & Roll', artist: '', url: 'https://www.cifraclub.com.br/banda-z/rock-e-roll/' },
    ]);
  });
  it('sem resultado devolve []', () => {
    expect(parseSearchResults('<main></main>')).toEqual([]);
  });
});

describe('findCandidates', () => {
  it('chama o navegador com a busca normalizada e limita a MAX_CANDIDATES', async () => {
    const many = Array.from({ length: MAX_CANDIDATES + 5 }, (_, i) =>
      `<li class="<SEL_ITEM>"><a class="<SEL_TITULO>" href="/b/m${i}/">M${i}</a><span class="<SEL_ARTISTA>">B</span></li>`,
    ).join('');
    const renderSearch = vi.fn(async (_q: string) => many);
    const out = await findCandidates('  Canção  ', { renderSearch });
    expect(renderSearch).toHaveBeenCalledWith('Canção');
    expect(out).toHaveLength(MAX_CANDIDATES);
  });
  it('renderSearch que falha propaga o erro sem virar lista vazia', async () => {
    const renderSearch = vi.fn(async (_q: string): Promise<string> => { throw new CifraClubError('unavailable'); });
    await expect(findCandidates('abc', { renderSearch })).rejects.toMatchObject({ code: 'unavailable' });
  });
});
```

- [ ] Rodar e ver a falha.
- [ ] **Código** (`search.ts`):
  - `normalizeQuery`: `raw.trim().replace(/\s+/g, ' ')`; fora de 2–100 caracteres → `CifraClubError('invalid-query')`.
  - `parseSearchResults`: uma regex por item (`<li ... class="<SEL_ITEM>" ...>...</li>`), e dentro dela uma para o título (`<a ... class="<SEL_TITULO>" ... href="...">...</a>`) e uma para o artista (`<span ... class="<SEL_ARTISTA>">...</span>`). As regex seguem a marcação confirmada na spike. Para cada item: `href` resolvido com `new URL(href, 'https://www.cifraclub.com.br/').toString()`; descartado se não passa `isCifraClubPageUrl`. Texto de título e artista: `textOf(inner) = htmlToText(\`<span>${inner}</span>\`).replace(/\s+/g, ' ').trim()`. O `<span>` em volta existe porque `htmlToText` só decodifica entidades quando há tag. Título vazio → descarta. Sem regex de `DOMParser` nem parser novo (R6).
  - `findCandidates`: `normalizeQuery`, `deps.renderSearch(query)`, `parseSearchResults(html).slice(0, MAX_CANDIDATES)`. Sem `console.log` com a busca.
- [ ] Testes verdes. Commit: `feat(212): search cifraclub candidates from rendered results`.

### Tarefa 5: extração (`apps/functions/src/cifraclub/extract.ts`)

Grupo B (paralelo às Tarefas 4 e 6). Depende das Tarefas 2 e 3 (já no branch).

Arquivos:
- Criar: `apps/functions/src/cifraclub/__fixtures__/page.ts`
- Criar: `apps/functions/src/cifraclub/extract.test.ts`
- Criar: `apps/functions/src/cifraclub/extract.ts`

Não importar fixture de outro pacote: a página abaixo é própria e inventada.

- [ ] **Fixture** (`__fixtures__/page.ts`): tom `Dm`, capotraste `1ª casa`, corpo só com acordes sem token ambíguo e uma linha de letra inventada. Sem frase de #209–#211 (§6.2).

```ts
// Página inventada. Sem letra real.
export const PAGE = `<html><body>
  <button data-anchor="--chord-tone">Dm</button>
  <button data-anchor="--chord-capo">1ª casa</button>
  <main id="chordPage"><article><pre><div><b>Dm</b>   <b>Gm7</b></div><div>Vento leve pela janela</div><div><b>Dm</b>   <b>Gm7</b></div></pre></article></main>
</body></html>`;
```

- [ ] **Teste** (`extract.test.ts`), antes do código. Expectativas verificadas: `parseHeader('Dm')` → `key` Dm, sem aviso (`cifraclubHeader.ts`: a raiz `Dm` é válida em `keys.ts`); o corpo só tem linhas `chords` e `lyric` não ambíguas (`cifraclubLines.ts`, regra de `classifyLine`, sem tokens de uma letra). O teste roda de fato na implementação; se o `warnings` vier não vazio, a fixture é trocada, não o teste.

```ts
import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from './fetchPage';
import { extractSong } from './extract';
import { PAGE } from './__fixtures__/page';

const URL_OK = 'https://www.cifraclub.com.br/banda-x/musica-dois/';

describe('extractSong', () => {
  it('extrai e formata a cifra com formatCifraClub (tom, capotraste, corpo)', async () => {
    const out = await extractSong(URL_OK, { fetchHtml: vi.fn(async (_u: string) => PAGE) });
    expect(out.url).toBe(URL_OK);
    expect(out.tone).toBe('Dm');
    expect(out.capo).toBe('1ª casa');
    expect(out.text).toContain('Tom: Dm\nCapotraste: 1ª casa');
    expect(out.warnings).toEqual([]);
  });
  it('página sem cifra -> not-a-chord-page', async () => {
    await expect(extractSong(URL_OK, { fetchHtml: async (_u: string) => '<html></html>' })).rejects.toMatchObject({ code: 'not-a-chord-page' });
  });
  it('erro do fetch sobe sem mudar', async () => {
    await expect(extractSong(URL_OK, { fetchHtml: async (_u: string): Promise<string> => { throw new CifraClubError('blocked', 403); } }))
      .rejects.toMatchObject({ code: 'blocked', status: 403 });
  });
});
```

- [ ] **Código** (`extract.ts`):

```ts
import { extractCifraClubPage, formatCifraClub, type CifraClubText } from '@cifras/chords';
import { CifraClubError } from './fetchPage';

export interface ExtractDeps {
  fetchHtml: (url: string) => Promise<string>;
}

export async function extractSong(url: string, deps: ExtractDeps): Promise<CifraClubText & { url: string }> {
  const fields = extractCifraClubPage(await deps.fetchHtml(url));
  if (fields.body === null) throw new CifraClubError('not-a-chord-page');
  return { ...formatCifraClub({ tone: fields.tone, capo: fields.capo, body: fields.body }), url };
}
```

- [ ] Testes verdes. Commit: `feat(212): extract and format cifraclub song from page`.

### Tarefa 6: navegador (`apps/functions/src/cifraclub/browser.ts`)

Grupo B (paralelo às Tarefas 4 e 5). Sem teste unitário: é a fronteira com o Chromium. Coberto por smoke no contêiner Linux e pelo uso real depois.

Arquivos:
- Criar: `apps/functions/src/cifraclub/browser.ts`
- Modificar: `apps/functions/package.json` (dependências **exatas**: `"puppeteer-core": "26.3.0"` e `"@sparticuz/chromium": "158.0.1"`, sujeito à checagem de engines de R6)

- [ ] Código (API a confirmar na versão fixada; `launch` e o `try` são um só bloco, para que falha de launch vire `unavailable`):

```ts
import chromium from '@sparticuz/chromium';
import puppeteer, { type Browser } from 'puppeteer-core';
import { CifraClubError } from './fetchPage';

const SEARCH_URL = (query: string): string => `<URL DE BUSCA DA SPIKE>?q=${encodeURIComponent(query)}`;
const RESULT_READY = '<SEL_ITEM>';
const BLOCKED = new Set(['image', 'font', 'media', 'stylesheet']);
const GOTO_TIMEOUT_MS = 30_000;
const RESULT_TIMEOUT_MS = 15_000;

export async function renderSearchPage(query: string): Promise<string> {
  let browser: Browser | undefined;
  try {
    browser = await puppeteer.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
    });
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on('request', (req) => (BLOCKED.has(req.resourceType()) ? req.abort() : req.continue()));
    await page.goto(SEARCH_URL(query), { waitUntil: 'domcontentloaded', timeout: GOTO_TIMEOUT_MS });
    // Espera que expira não é erro: devolve o HTML atual, e parseSearchResults devolve [].
    await page.waitForSelector(RESULT_READY, { timeout: RESULT_TIMEOUT_MS }).catch(() => undefined);
    return await page.content();
  } catch {
    throw new CifraClubError('unavailable');
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
```

  Orçamento: launch (a medir; alvo ≤ 15 s no cold start) + `goto` ≤ 30 s + espera ≤ 15 s + `close`, dentro dos 90 s da callable (§4.7). Se o launch medido passar de 15 s, o ajuste é no timeout da callable, não nos limites internos.

  Trade-off assumido: uma espera que expira sem resultados é lida como "sem candidatos". A spike procura uma marcação de "sem resultado" para distinguir; se achar, a espera passa a procurar essa marcação também.

- [ ] **Smoke** (sem deploy): `docker compose run --rm --no-deps functions` com um script de uma linha que chama `renderSearchPage('<consulta inventada>')` e imprime o tamanho do HTML. Passa se o Chromium sobe no Linux do contêiner. Se não subir: parar e reportar (R2).
- [ ] Commit: `feat(212): render cifraclub search with headless chromium`.

### Tarefa 7: callables e exports (`apps/functions/src/index.ts`)

Grupo: sequencial, depois das Tarefas 4, 5 e 6 (único arquivo que as junta). Também remove a sonda (Tarefa P), que sai nesta fase ou na release seguinte, conforme o gate.

Arquivos:
- Modificar: `apps/functions/src/index.ts` (`searchCifraClub`, `extractCifraClub`, mapeamento de erro)
- Modificar: `apps/functions/src/index.exports.test.ts` (novos asserts)

- [ ] **Teste primeiro** (acrescentar a `index.exports.test.ts`). O recorte de cada callable vai do `export const` até o `\n);` que fecha o `onCall`, para que um callable não empreste asserts do outro:

```ts
function callableBlock(name: string): string {
  const start = src.indexOf(`export const ${name} = onCall(`);
  expect(start).toBeGreaterThanOrEqual(0);
  const end = src.indexOf('\n);', start);
  expect(end).toBeGreaterThan(start);
  return src.slice(start, end);
}

  it('searchCifraClub: 2GiB, timeout 90, concorrência 1 e requireCatalogContributor', () => {
    const block = callableBlock('searchCifraClub');
    expect(block).toMatch(/memory: '2GiB'/);
    expect(block).toMatch(/timeoutSeconds: 90/);
    expect(block).toMatch(/concurrency: 1/);
    expect(block).toMatch(/requireCatalogContributor\(guardDeps/);
  });
  it('extractCifraClub: requireCatalogContributor e sem Chromium (256MiB)', () => {
    const block = callableBlock('extractCifraClub');
    expect(block).toMatch(/memory: '256MiB'/);
    expect(block).toMatch(/requireCatalogContributor\(guardDeps/);
    expect(block).not.toMatch(/2GiB/);
  });
  it('a sonda não está exportada depois da remoção', () => {
    expect(src).not.toMatch(/cifraclubProbe/);
  });
```

  O último `it` só passa depois da remoção da sonda: se a sonda ainda existir, a Tarefa 7 não é mergeada antes disso.

- [ ] Rodar e ver as falhas.
- [ ] **Código:** os dois `onCall` (§4.7), com `request.auth?.uid` e `requireCatalogContributor(guardDeps, uid)` antes de qualquer I/O; `query` e `url` lidos de `request.data` e validados como string; mapeamento de `CifraClubError` para `HttpsError` (§4.7). Deps: `fetchHtml: (u) => fetchCifraClubHtml(u, { fetch })` e `renderSearch: renderSearchPage`.
- [ ] Testes verdes; `npm run typecheck -w @cifras/functions`; `npm run build -w @cifras/functions`.
- [ ] Commit: `feat(212): expose search and extract callables`.

### Tarefa 8: documentação (`docs/sistema.md`)

Grupo: depois da Tarefa 7. Arquivo único, sem conflito.

- [ ] Acrescentar na tabela "Functions e jobs" as duas callables (papel: admin da app ou quem tem ministério, pelo guard; faz: busca candidatos / extrai cifra, sem gravar). Acrescentar em "Limites conhecidos e pendências" que a busca depende do site do Cifra Club e do Chromium (R2, R7).
- [ ] Commit: `docs(212): document cifraclub search and extraction callables`.

## 6. Ordem, paralelismo e gates

### 6.1 Grupos

| Grupo | Tarefas | Arquivos | Paralelo? |
| --- | --- | --- | --- |
| 0 | T0 (ambiente) | nenhum | — |
| 1 | T1 (spike local) | nenhum no repositório | sim, com o grupo A |
| 1b | `curl` do Cloud Shell (§3.3, passo 1) | nenhum | pessoa, em paralelo; gate A se der 403/429 |
| A | T2 (`packages/chords`) ∥ T3 (`apps/functions/src/cifraclub/fetchPage*`) | arquivos disjuntos; T3 testa depois de T2 | sim |
| P | Tarefa P (sonda) | `probe*`, `index.ts` (só o export) | sequencial depois de A; **release isolado** |
| — | **gate A (IP)** (§6.3) | — | — |
| B | T4 (`search*`) ∥ T5 (`extract*`) ∥ T6 (`browser.ts`, `package.json`) | arquivos disjuntos | sim, depois da spike e do gate A |
| 7 | T7 (`index.ts`, `index.exports.test.ts`) | — | sequencial |
| 8 | T8 (`docs/sistema.md`) | — | sequencial |

Quem faz: `backend-dev` (todas). `frontend-dev` não entra. Nenhuma tarefa de `apps/web`.

Conflito de arquivo: `index.ts` é tocado pela Tarefa P (export da sonda) e pela Tarefa 7. Por isso a P sai num release à parte, e a 7 começa depois.

Conflito de arquivo, segundo ponto: `packages/chords/src/index.ts` é tocado só pela Tarefa 2 (reexports, incluindo `htmlToText`). A Tarefa 4 depende dele, mas não edita o arquivo.

### 6.2 Fixtures e direitos autorais

- Todas as fixtures são **sintéticas**: palavras inventadas e acordes de exemplo. Nada copiado de cifra real.
- As frases das fixtures não podem coincidir com letras já usadas nas #209, #210 e #211, nem com as da Análise da #205, nem com títulos de teste de outras partes do repositório (caso de "Sem cifra" em `e2e/pad.spec.ts`, já trocado). Antes do commit, rodar `git grep -n -i -F "<trecho>" -- packages apps e2e` para cada frase nova. Se aparecer em outro lugar, trocar a frase.
- O HTML real da spike (Tarefa 1) fica **fora do repositório** e não entra em nenhum arquivo versionado.
- Pendência 1 da Análise da #205 (letra real em `cifraclubLines.test.ts`) não é corrigida aqui: é decisão da pessoa, e esta entrega não a agrava.

### 6.3 Gates (pontos de parada)

- **Gate A (IP):** o passo 1 (Cloud Shell) ou o passo 2 (sonda) do §3.3. 403/429 → a #212 para e a pergunta vai para a pessoa. Não seguir para as Tarefas 4 a 7.
- **Gate B (spike):** se a spike achar endpoint JSON, o orquestrador leva à pessoa antes de escrever `browser.ts`. A resposta já dada é headless; a troca só se R2 falhar.
- **Gate C (smoke):** se o Chromium não subir no contêiner Linux, parar e reportar (R2).
- **Gate D (engines):** se o runtime `nodejs22` da Cloud Function não tiver Node ≥ 22.17, fixar o `@sparticuz/chromium` numa versão compatível (R6) antes da Tarefa 6.

## 7. Decisões da pessoa (respondidas)

| # | Pergunta | Resposta | Consequência neste plano |
| --- | --- | --- | --- |
| 1 | Como validar o IP do GCP? | **A:** Cloud Shell (sem deploy) e sonda em release pequeno, com chave por hash e remoção no release seguinte | §3.3, Tarefa P |
| 2 | Quem pode usar busca e extração? | **A:** `requireCatalogContributor` | §4.7, Tarefa 7 |
| 3 | Headless ou endpoint JSON, se a spike achar um? | **A:** manter o headless; reabre só se R2 falhar | Tarefa 6, gate B |

Nota (não é pergunta desta etapa): R8, termos de uso e `robots.txt` do Cifra Club, não verificados. Recomendo a pessoa decidir antes do release da busca.

## 8. Verificação antes do PR final

- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` verdes na raiz.
- [ ] `npm run test:harness` verde (não mexe em `.claude/`, mas o hook exige).
- [ ] `npm run test:rules` **não** é necessário (nenhuma Rule muda); confirmar com `git diff --stat origin/main -- firestore.rules storage.rules`.
- [ ] `git diff --stat origin/main -- firebase.json .github AGENTS.md CLAUDE.md .claude` vazio (nenhuma trava mexida).
- [ ] Commits por tarefa, em inglês, com o rodapé do harness.
- [ ] Nenhum arquivo com letra real: `git grep -n -i -F` das frases de fixture contra `origin/main` (§6.2).
- [ ] Sonda removida (Tarefa P, passo de remoção) antes do PR final da busca.
- [ ] PR para `main` (exceção da Análise, §3.1) com o corpo em pt-BR: `Parte de #205`, `Resolve #212`, o que muda (duas callables, sem gravação), e o que a pessoa deve conferir (passos 1 e 2 de §3.3, se ainda não feitos).

## 9. Correções do pré-voo (registro)

| Achado | Onde foi corrigido |
| --- | --- |
| A1: sonda sem status HTTP e `hasBody` indefinido | `CifraClubError(code, status?)` (§4.2); `hasBody = extractCifraClubPage(html).body !== null`; resposta `{ status, bytes, hasBody, error }` (§3.3 passo 2; Tarefa P) |
| A2: `res.text()` fora do `try` | §4.2 e Tarefa 3 (código e teste de timeout na leitura) |
| A3: launch fora do `try` no `browser.ts` | Tarefa 6: `browser` declarado antes, launch dentro do `try`, `close` condicional |
| A4: orçamento de tempo acima de 60 s | `goto` ≤ 30 s, espera ≤ 15 s, callable com 90 s (§3.1, R3, §4.7, Tarefa 6) |
| A5: href relativo, entidades, artista ausente | §4.3 (regras), Tarefa 4 (teste e código); `htmlToText` reexportado na Tarefa 2 |
| A6: `isCifraClubPageUrl` aceitava `/busca/` | `segments.length >= 2` (§4.1, Tarefa 2 código e teste) |
| A7: mock sem tipo quebra `calls[0]![1]` | Tarefa 3: `vi.fn(async (_url: string, _init?: RequestInit): Promise<Response> => ...)` e `depsOf` |
| A8: `toThrow(expect.objectContaining)` | Tarefa 4: `thrownCode` com `toMatchObject` |
| A9: regex lazy atravessa callables | Tarefa 7: `callableBlock` recorta até o `\n);` |
| A10: descrição do bloqueio sem `stylesheet` | §4.5 alinhada ao código |
| A11: redirect | Mantido `follow` com `res.url` conferido; justificativa em §4.2 |
| A12: fixture "Sem cifra" | Trocada por "Página sem bloco de acordes" (Tarefa 2); a varredura passou a incluir `e2e` (§6.2). Achado: no `origin/main` a expressão aparece em `e2e/pad.spec.ts` como título em minúscula ("aba Metrônomo sem cifra"), que a busca exata com maiúscula não pegava |
| A13: `warnings: []` na fixture | Verificado no código: `Dm` é raiz válida; corpo só com acordes e letra não ambígua (Tarefa 5). Se o teste real achar aviso, troca-se a fixture |
| Valores fixados | UA (Tarefa 3, §3.3); URL de teste (§3.3, com plano B para 404); `PROBE_KEY_SHA256` (Tarefa P); `puppeteer-core` 26.3.0 e `@sparticuz/chromium` 158.0.1 (Tarefa 6, com gate D para o engine) |
| Hipótese do `allUsers` | Continua hipótese: o repositório não tem referência (§3.1), confirmar no smoke ou no primeiro release |
