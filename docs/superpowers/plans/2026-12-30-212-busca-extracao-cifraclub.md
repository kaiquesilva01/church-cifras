# Buscar e extrair cifra do Cifra Club: plano de implementação (#212)

> **For agentic workers:** execute tarefa a tarefa, na ordem dos grupos (§6). Cada tarefa começa pelo teste (TDD). Passos com checkbox (`- [ ]`) para acompanhamento. **Nenhum passo desta lista faz deploy:** produção só muda pelo merge do release, feito pelo orquestrador com as travas.

**Goal:** dar à entrega de importação (#215) duas operações de backend: (1) **buscar por nome** no Cifra Club e devolver candidatos (nome, artista, link), com um navegador headless numa Cloud Function; (2) **obter a página** do candidato escolhido com `fetch` e headers de navegador, extrair tom, capotraste e o bloco da cifra, e passar isso ao `formatCifraClub` já existente. Esta entrega **não reformata** o texto: o parsing é o da #209/#211.

**Architecture:** três camadas, separadas para testar sem rede:

- `packages/chords` (puro, sem I/O): extrai os três campos do HTML da página (`cifraclubPage.ts`) e valida a URL de destino (allowlist do host). Sem dependência nova.
- `apps/functions/src/cifraclub/` (I/O injetado por `deps`): `fetchPage.ts` (fetch com headers, mapeia erros), `search.ts` (normaliza a busca e lê os candidatos do HTML renderizado), `extract.ts` (compõe fetch + extração + `formatCifraClub`), `browser.ts` (único arquivo que fala com o Chromium; sem teste unitário, coberto por smoke).
- `apps/functions/src/index.ts`: dois `onCall` novos, com o guard de catálogo; o de busca tem memória para Chromium; o de extração não precisa de Chromium.

**Tech Stack:** TypeScript `strict` (`noUncheckedIndexedAccess`), Vitest 5 (`packages/chords` e `apps/functions`), `puppeteer-core` + `@sparticuz/chromium` (só o de busca), Firebase Functions Gen 2 (`firebase-functions/v2/https`).

**Issue:** #212, "Parte de #205". Base: `origin/main` (`9582a5f`), já com #209, #210 e #211, conforme a decisão registrada para esta entrega. Dono: `backend-dev` (todo o trabalho é de backend). Nenhum arquivo de `apps/web` é tocado: `frontend-dev` não entra nesta entrega.

---

## 1. Contexto e reuso

A #205 quer que a pessoa pesquise uma música no Cifra Club, escolha o resultado e receba a cifra no formato do app. A #212 cuida só do lado de dados: achar os candidatos e obter a página. Gravar nada (#214) e mostrar nada (#215) ficam de fora.

Reaproveitado, sem cópia:

- `formatCifraClub` (`cifraclub.ts`): recebe `{ tone, capo, body }` (HTML) e devolve texto, tom, `key`, capotraste, linhas classificadas e avisos. Já limpa `\u200B`, trata `<div>`/`<b>` e colapsa linhas em branco.
- `parseHeader` (`cifraclubHeader.ts`) é chamado por dentro do `formatCifraClub`. Não é chamado direto aqui.
- `htmlToText` (`cifraclubText.ts`), idem.
- `isCifraClubPageUrl` é novo, mas fica em `cifraclubPage.ts` ao lado do extrator (ver §4).
- `requireCatalogContributor` (`apps/functions/src/auth/guards.ts`) e `guardDeps` (`index.ts`).

Não reaproveitado: `packages/chords/src/cifraclubCapo.ts` (#211). Transpor é a próxima etapa (#215 decide o tom), não esta.

## 2. Abordagem proposta (e o que a pessoa precisa decidir)

1. **Busca com navegador headless (escolha da pessoa, Análise da #205).** Chromium via `@sparticuz/chromium` + `puppeteer-core`, numa função **Gen 2** (`onCall`, região `southamerica-east1`). Gen 2 é o padrão do `onCall` v2 que o projeto já usa, e o runtime `nodejs22` do `firebase.json` só existe na Gen 2. A configuração (memória, timeout, instâncias) fica no código, então **`firebase.json` não muda**.
2. **Extração sem navegador.** `fetch` com os headers de navegador da issue, na função `extractCifraClub` (256 MiB, sem Chromium). Só a busca paga o custo do Chromium.
3. **Antes de implementar a busca, validar o IP** (bloqueante da issue), com um teste de custo mínimo: a **sonda** (§3, risco R1). Se o Cifra Club recusar o IP do GCP, a #212 para antes de qualquer código de busca.
4. **Antes da busca, uma spike local** (sem GCP, sem commit, fora do repositório): descobrir a URL de busca, os seletores dos resultados e se a SPA chama algum endpoint JSON. Se houver endpoint JSON, a busca pode não precisar de Chromium; isso muda o plano e vai para a pessoa (pergunta 3).

Sem superengenharia: sem Cloud Run separado, sem container próprio, sem fila, sem cache, sem persistência.

## 3. Riscos e gatilhos

### 3.1 Gatilhos do `AGENTS.md`

**Gatilho 3 (custo novo no Firebase/GCP): atingido, já confirmado pela pessoa na Análise da #205.** Não reabrir. O que esta entrega acrescenta, em ordem de grandeza (estimativas a confirmar no pré-voo; preço e cota conferidos na tabela pública do Google Cloud, não de memória):

| Item | O que é | Custo |
| --- | --- | --- |
| `searchCifraClub` | Gen 2, 2 GiB, timeout 60 s, até 2 instâncias, concorrência 1 | ~2 GiB × tempo de execução por busca (estimativa 5 a 15 s, a medir) ≈ 10 a 30 GB-s por busca |
| `extractCifraClub` | Gen 2, 256 MiB, timeout 30 s | ~0,25 GB-s por extração |
| sonda (`cifraclubProbe`) | Gen 2, 256 MiB, removida na release seguinte | desprezível: poucas chamadas |
| Artifact Registry | a imagem do deploy passa a levar o Chromium (dezenas de MB por release) | pequeno, mas cresce a cada release; conferir a política de limpeza de versões antigas que o Firebase CLI aplica, no primeiro deploy |
| Cota | uso esperado: poucas dezenas de buscas por semana (estimativa, a confirmar pela pessoa) | dentro do nível gratuito mensal de Functions, se a cota for a que se conhece (conferir) |

Nenhuma API nova: `docs/deploy.md` já lista Cloud Functions, Cloud Build, Artifact Registry, Cloud Run, Eventarc e Pub/Sub como ativas para o projeto que já publica Functions.

**Gatilho 4 (depende de passo manual da pessoa): sim, em dois pontos, ambos leves:**

- **Teste do IP com `curl` no Cloud Shell** (§3.3, passo 1): a pessoa roda um comando no console do GCP. Sem deploy, sem custo.
- **URL e chave da sonda**: a sonda é `onRequest`. Hipótese a confirmar no pré-voo: no Gen 2, o Firebase cria o invocador `allUsers` automaticamente para `onRequest`. Se confirmado, é uma mudança de IAM feita pelo deploy, e não por um passo manual, mas a pessoa precisa saber. A proteção é uma chave na header (`x-probe-key`), guardada no código só como SHA-256 (sem passo manual de secret). A pessoa recebe a chave em texto e a usa no `curl`.

Nenhuma configuração no console além disso.

**Gatilho 2 (muda o que um papel faz): sim, em forma leve, com pergunta (§7, pergunta 2).** A busca e a extração passam a permitir que quem tem ministério use uma fonte externa para criar catálogo. Proposta: `requireCatalogContributor` (já existe, é o guard de quem cria cifra). Quem decide é a pessoa.

**Gatilho 7 (altera as travas): não previsto.** `firebase.json`, `.github/workflows/`, `.claude/`, `AGENTS.md` e `CLAUDE.md` ficam intactos. Se o pré-voo mostrar que o deploy precisa de mudança ali, o texto exato entra como pergunta e a pessoa faz o merge. Observação de fluxo, não de trava: a base é `origin/main`, como a Análise da #205 registra para esta entrega. Se o `git-guard` bloquear o PR com base `main`, é trava e vai para a pessoa.

**Gatilho 5 (contraria não-objetivo): não.** Conferido em `docs/sistema.md` ("Não-objetivos decididos"): nenhum item proíbe importar de fonte externa. A decisão de produto já está na #205.

**Gatilho 1 e 6: não.** Esta entrega não grava nada (a busca e a página não são persistidas; a gravação é #214), e não cria dado sobre pessoas. A consulta do usuário não é registrada com identificação.

### 3.2 Riscos técnicos

| # | Risco | Como lidar |
| --- | --- | --- |
| R1 | **Bloqueante:** o Cifra Club recusa o IP de datacenter do GCP. O teste manual da issue foi de IP residencial. | **Sonda** (§5, Tarefa P). Antes de qualquer código de busca. Resultado 403/429 para o IP do GCP → a #212 para (§6, gate). |
| R2 | O Chromium do `@sparticuz/chromium` pode não rodar no ambiente da Gen 2 (é um build para outro runtime). | Spike local e smoke no contêiner Linux do emulador (`docker compose`) antes do release. Se falhar, a alternativa é o endpoint JSON da SPA (spike) ou um Cloud Run separado (gatilho 7 e 4, pergunta). |
| R3 | Memória e tempo: Chromium consome memória (o `/tmp` da Gen 2 também conta), e o cold start é longo. | 2 GiB e 60 s no ponto de partida; medir na sonda ou no smoke e ajustar antes do release da busca. `concurrency: 1` evita duas buscas dividindo a memória. |
| R4 | Seletores da lista de resultados são desconhecidos (a issue só traz os da página da cifra). | Spike (Tarefa 1). `parseSearchResults` fica com a forma da interface, e o seletor entra quando a spike fechar. |
| R5 | **SSRF e abuso:** a extração recebe uma URL do cliente. A busca consome CPU. | `isCifraClubPageUrl` (allowlist de `https` e host do Cifra Club), validação de `res.url` depois do redirect, `requireCatalogContributor`, limite de 100 caracteres na busca, máximo de 10 candidatos, `maxInstances: 2`. |
| R6 | O Cloud Build instala só o `apps/functions/package.json`, sem lockfile (`.npmrc` com `legacy-peer-deps`). Versão solta vira outra versão no deploy. | Versões **exatas** (como o resto do arquivo). Escolhidas no pré-voo com `npm view <pacote> version` e com o Chromium compatível com o pacote. |
| R7 | O site muda a marcação. Sem `<pre>` a extração devolve `null`. | Erro claro `not-a-chord-page`, não texto vazio. Fixtures sintéticas com a estrutura confirmada pela spike. |
| R8 | **Não verificado nesta etapa:** termos de uso e `robots.txt` do Cifra Club. | Não checado (sem acesso de rede a esse conteúdo no planejamento). Entra como risco para a pessoa decidir antes do release da busca (§7, nota). |
| R9 | A sonda fica pública em produção (sem login), por um tempo. | Chave por SHA-256 em tempo constante, resposta só com status, tamanho e `hasBody` (nunca o HTML nem a letra), removida na release seguinte. Confirmar no log do release que a remoção apaga a função (o `deploy.yml` usa `--force`). |

### 3.3 Validação do IP (R1): o menor custo que responde

Ordem, da mais barata para a mais cara:

1. **Passo 1, sem deploy (pessoa, Cloud Shell):** `curl` com os headers da issue, da mesma rede do GCP, para uma página de cifra conhecida. Mostra o código HTTP e o tamanho. Atenção: o 403 que a pessoa relatou na issue veio de `curl` simples, sem os headers. Não se sabe se a causa foi o IP ou a falta dos headers, então esse teste só vale com eles.

   ```bash
   curl -sS -o /dev/null -w "%{http_code} %{size_download}\n" \
     -H "User-Agent: <UA de navegador fixado no pré-voo>" \
     -H "Accept-Language: pt-BR,pt;q=0.9,en;q=0.8" \
     -H "Referer: https://www.cifraclub.com.br/" \
     -H "Upgrade-Insecure-Requests: 1" \
     -H "Sec-Fetch-Dest: document" -H "Sec-Fetch-Mode: navigate" -H "Sec-Fetch-Site: same-origin" \
     "<URL DE UMA CIFRA>"
   ```

   - **403 ou 429:** bloqueio por IP de datacenter. Parar (gate, §6). Não avançar.
   - **200:** o Cloud Shell passou. Não prova o Cloud Functions (outro pool de IPs). Segue para o passo 2.

2. **Passo 2, release da sonda (Tarefa P):** a sonda usa o mesmo `fetchCifraClubHtml` das Tarefas 2 e 3, no IP real da Cloud Function. A pessoa roda o `curl` (abaixo) com a chave que o orquestrador passar no chat. A resposta é JSON com `status`, `bytes` e `hasBody`. Nada mais.

   ```bash
   curl -sS -H "x-probe-key: <CHAVE>" "<URL DA SONDA impressa pelo deploy>?url=<URL DE UMA CIFRA>"
   ```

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

/** true só para `https` e host do Cifra Club (`www.` ou raiz), sem usuário, senha, porta nem caminho vazio. */
export function isCifraClubPageUrl(url: string): boolean;
```

Reexportado em `packages/chords/src/index.ts`:

```ts
export { extractCifraClubPage, isCifraClubPageUrl } from './cifraclubPage';
export type { CifraClubPageFields } from './cifraclubPage';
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
  constructor(readonly code: CifraClubErrorCode) {
    super(code);
    this.name = 'CifraClubError';
  }
}

/** Headers de navegador da issue #212. Valores fixados na spike (UA de um Chrome real). */
export const BROWSER_HEADERS: Readonly<Record<string, string>>;

export interface FetchDeps {
  fetch: typeof fetch;
  timeoutMs?: number; // padrão 10_000
}

/** Devolve o HTML da página. Lança CifraClubError: invalid-url, blocked (403/429), not-found (404), unavailable (5xx, rede, timeout). */
export function fetchCifraClubHtml(url: string, deps: FetchDeps): Promise<string>;
```

### 4.3 `apps/functions/src/cifraclub/search.ts`

```ts
export interface CifraClubCandidate {
  title: string;  // nome da música, como aparece no resultado
  artist: string; // artista
  url: string;    // link da cifra; sempre passa isCifraClubPageUrl
}

export const MAX_CANDIDATES = 10;
export const MAX_QUERY_LENGTH = 100;

/** Tira espaço das pontas e colapsa espaços internos. Menos de 2 ou mais de 100 caracteres -> CifraClubError('invalid-query'). */
export function normalizeQuery(raw: string): string;

/** Lê os candidatos do HTML já renderizado. Ignora item sem título ou com link fora da allowlist. Seletores fixados na spike (R4). */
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
/** Monta a URL da busca (padrão a confirmar na spike) e abre no Chromium. Bloqueia imagem, fonte e mídia. */
export function renderSearchPage(query: string): Promise<string>;
```

### 4.6 `apps/functions/src/cifraclub/probe.ts` (sonda, removida na release seguinte)

```ts
/** true se sha256(header) bate com a chave esperada, em tempo constante. Header ausente -> false. */
export function probeAuthorized(headerValue: string | undefined, expectedSha256Hex: string): boolean;
```

### 4.7 `apps/functions/src/index.ts`: callables

```ts
// Busca: navegador headless, memória para o Chromium.
export const searchCifraClub = onCall(
  { region: REGION, memory: '2GiB', timeoutSeconds: 60, maxInstances: 2, concurrency: 1 },
  async (request) => { /* requireCatalogContributor(guardDeps, uid); findCandidates(...) */ },
);

// Extração: só fetch, sem Chromium.
export const extractCifraClub = onCall(
  { region: REGION, memory: '256MiB', timeoutSeconds: 30, maxInstances: 5 },
  async (request) => { /* requireCatalogContributor(guardDeps, uid); extractSong(...) */ },
);
```

Entrada: `searchCifraClub({ query: string })` e `extractCifraClub({ url: string })`. Erros de `CifraClubError` viram `HttpsError` em pt-BR: `invalid-query` e `invalid-url` -> `invalid-argument`; `blocked` e `unavailable` -> `unavailable`; `not-found` -> `not-found`; `not-a-chord-page` -> `failed-precondition`. Saída de `extractCifraClub` é o `CifraClubText` (inclui `lines` e `warnings`).

Sonda (só até a release seguinte):

```ts
export const cifraclubProbe = onRequest(
  { region: REGION, memory: '256MiB', timeoutSeconds: 30, maxInstances: 1 },
  async (req, res) => { /* probeAuthorized(req.get('x-probe-key'), PROBE_KEY_SHA256); ?url validada por isCifraClubPageUrl; devolve { status, bytes, hasBody } */ },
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

Usa o Playwright já presente em `e2e/` (Chromium local, não o da Cloud Function). Até 10 requisições ao Cifra Club no total.

- [ ] Descobrir a URL de busca e o seletor de cada resultado (título, artista, link). Registrar os seletores.
- [ ] Interceptar as respostas da busca: se houver JSON com os candidatos, registrar a URL e o formato. Se houver, a pessoa decide entre headless e JSON (§7, pergunta 3).
- [ ] Confirmar os três seletores da página da cifra (`button[data-anchor="--chord-tone"]`, `button[data-anchor="--chord-capo"]`, `#chordPage article pre`) e o uso de `textContent`.
- [ ] Testar os headers de §5.2 com a UA escolhida: quais são necessários para a página abrir.
- [ ] Salvar o HTML de uma página **só fora do repositório** e só para estudar a estrutura. Esse HTML tem letra real: não entra no repositório nem no plano, nem em fixture, nem no commit.
- [ ] Devolver ao orquestrador um texto com: URL de busca, seletores dos resultados, versão de UA, se há endpoint JSON e um parágrafo sobre R2 (Chromium): aparece o problema de runtime? Sem trechos de letra.

### Tarefa 2: extração da página (pura) (`packages/chords`)

Grupo A (paralelo à Tarefa 3: arquivos diferentes).

Arquivos:
- Criar: `packages/chords/src/cifraclubPage.test.ts`
- Criar: `packages/chords/src/cifraclubPage.ts`
- Criar: `packages/chords/src/__tests__/cifraclubPageFixtures.ts`
- Modificar: `packages/chords/src/index.ts` (reexport, §4.1)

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
export const PAGE_WITHOUT_PRE = '<html><body><main id="chordPage"><article><p>Sem cifra</p></article></main></body></html>';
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
    'https://www.cifraclub.com.br/', // sem caminho de música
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
    return (
      url.protocol === 'https:' &&
      HOSTS.has(url.hostname) &&
      url.username === '' &&
      url.password === '' &&
      url.port === '' &&
      url.pathname.length > 1
    );
  } catch {
    return false;
  }
}
```

- [ ] `npm test -w @cifras/chords` verde; `npm run typecheck -w @cifras/chords`.
- [ ] Commit: `feat(212): extract cifraclub page fields and validate page url`.

### Tarefa 3: fetch da página (`apps/functions`)

Grupo A (paralelo à Tarefa 2: nenhum arquivo em comum; este módulo não importa `packages/chords`).

Arquivos:
- Criar: `apps/functions/src/cifraclub/fetchPage.test.ts`
- Criar: `apps/functions/src/cifraclub/fetchPage.ts`

Dependência: `isCifraClubPageUrl` da Tarefa 2 (import de `@cifras/chords`). Por isso esta tarefa começa **depois** que a Tarefa 2 estiver no branch (sequência dentro do grupo; o trabalho de escrever o teste pode andar em paralelo).

- [ ] **Teste** (`fetchPage.test.ts`), antes do código:

```ts
import { describe, expect, it, vi } from 'vitest';
import { BROWSER_HEADERS, CifraClubError, fetchCifraClubHtml } from './fetchPage';

const URL_OK = 'https://www.cifraclub.com.br/banda/musica-inventada/';

function fakeFetch(res: Partial<Response> & { text?: () => Promise<string> }) {
  return vi.fn(async () => ({ ok: true, status: 200, url: URL_OK, text: async () => '<html></html>', ...res }) as Response);
}

describe('fetchCifraClubHtml', () => {
  it('manda os headers de navegador e devolve o HTML', async () => {
    const fetch = fakeFetch({ text: async () => 'OK' });
    await expect(fetchCifraClubHtml(URL_OK, { fetch: fetch as typeof globalThis.fetch })).resolves.toBe('OK');
    const init = fetch.mock.calls[0]![1] as RequestInit;
    expect(init.headers).toEqual(BROWSER_HEADERS);
    expect(BROWSER_HEADERS['Accept-Language']).toMatch(/pt-BR/);
    expect(BROWSER_HEADERS['Upgrade-Insecure-Requests']).toBe('1');
  });

  it('não chama o fetch para URL fora da allowlist', async () => {
    const fetch = fakeFetch({});
    await expect(fetchCifraClubHtml('https://evil.test/x/', { fetch: fetch as typeof globalThis.fetch })).rejects.toMatchObject({ code: 'invalid-url' });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('redirecionamento para outro host vira invalid-url', async () => {
    const fetch = fakeFetch({ url: 'https://evil.test/x/' });
    await expect(fetchCifraClubHtml(URL_OK, { fetch: fetch as typeof globalThis.fetch })).rejects.toMatchObject({ code: 'invalid-url' });
  });

  it.each([
    [403, 'blocked'],
    [429, 'blocked'],
    [404, 'not-found'],
    [500, 'unavailable'],
  ])('status %i vira %s', async (status, code) => {
    const fetch = fakeFetch({ ok: false, status });
    await expect(fetchCifraClubHtml(URL_OK, { fetch: fetch as typeof globalThis.fetch })).rejects.toMatchObject({ code });
  });

  it('erro de rede ou timeout vira unavailable', async () => {
    const fetch = vi.fn(async () => { throw new TypeError('fetch failed'); });
    const err = await fetchCifraClubHtml(URL_OK, { fetch: fetch as unknown as typeof globalThis.fetch }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CifraClubError);
    expect((err as CifraClubError).code).toBe('unavailable');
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
  constructor(readonly code: CifraClubErrorCode) {
    super(code);
    this.name = 'CifraClubError';
  }
}

// UA e valores exatos: fixados na spike (Tarefa 1). Os nomes dos headers são os da issue #212.
export const BROWSER_HEADERS: Readonly<Record<string, string>> = {
  'User-Agent': '<UA da spike>',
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
  if (!isCifraClubPageUrl(res.url)) throw new CifraClubError('invalid-url');
  if (res.status === 403 || res.status === 429) throw new CifraClubError('blocked');
  if (res.status === 404) throw new CifraClubError('not-found');
  if (!res.ok) throw new CifraClubError('unavailable');
  return res.text();
}
```

- [ ] Testes verdes; `npm run typecheck -w @cifras/functions`.
- [ ] Commit: `feat(212): fetch cifraclub page with browser headers`.

### Tarefa P: sonda de IP (release separado)

Grupo: sequencial depois das Tarefas 2 e 3. **Um PR pequeno, só com a sonda**, para o release ser isolado e a remoção simples.

Arquivos:
- Criar: `apps/functions/src/cifraclub/probe.test.ts`
- Criar: `apps/functions/src/cifraclub/probe.ts`
- Modificar: `apps/functions/src/index.ts` (só o `export const cifraclubProbe`, §4.7)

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

- [ ] `cifraclubProbe` (§4.7) em `index.ts`: lê `x-probe-key`, confere com `probeAuthorized`, valida `?url=` com `isCifraClubPageUrl`, chama `fetchCifraClubHtml` com `fetch` global, responde `{ status, bytes, hasBody }` (sem o HTML). `PROBE_KEY_SHA256` é a constante com o hash da chave, gerada no pré-voo. A chave em texto **não** vai para o repositório.
- [ ] Testes verdes; `npm run build -w @cifras/functions`.
- [ ] Commit: `feat(212): add temporary ip probe for cifraclub fetch`.
- [ ] PR para `main` (base confirmada no pré-voo, §3.1), só com esta tarefa. Release pelo orquestrador. Depois do deploy, a pessoa roda o passo 2 de §3.3.
- [ ] **Gate (§6).** Se der 403/429 para o IP do GCP: parar a #212, escrever na Análise, perguntar (§3.3, passo 3). Se der 200 com `hasBody: true`: seguir.
- [ ] **Remover a sonda** no PR seguinte (junto com a Tarefa 7, ou sozinho): apagar `probe.ts`, `probe.test.ts` e o export. O release seguinte apaga a função (confirmar no log).

### Tarefa 4: busca (candidatos) (`apps/functions/src/cifraclub/search.ts`)

Grupo B (paralelo à Tarefa 5 e à Tarefa 6: arquivos diferentes). Depende da spike (seletores, R4).

Arquivos:
- Criar: `apps/functions/src/cifraclub/search.test.ts`
- Criar: `apps/functions/src/cifraclub/search.ts`

- [ ] **Teste** (`search.test.ts`), antes do código. A fixture de resultados é sintética e usa **os seletores da spike** (substituir `<SEL_ITEM>`, `<SEL_TITULO>`, `<SEL_ARTISTA>` no pré-voo):

```ts
import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from './fetchPage';
import { MAX_CANDIDATES, findCandidates, normalizeQuery, parseSearchResults } from './search';

const RESULTS_HTML = `
<ul>
  <li class="<SEL_ITEM>"><a class="<SEL_TITULO>" href="https://www.cifraclub.com.br/banda-x/musica-um/">Música Um</a><span class="<SEL_ARTISTA>">Banda X</span></li>
  <li class="<SEL_ITEM>"><a class="<SEL_TITULO>" href="https://evil.test/x/">Fora</a><span class="<SEL_ARTISTA>">Ninguém</span></li>
  <li class="<SEL_ITEM>"><a class="<SEL_TITULO>" href="https://www.cifraclub.com.br/banda-y/musica-dois/"></a><span class="<SEL_ARTISTA>">Sem título</span></li>
</ul>`;

describe('normalizeQuery', () => {
  it('tira espaços das pontas e colapsa o do meio', () => {
    expect(normalizeQuery('  Canção   inventada ')).toBe('Canção inventada');
  });
  it('menos de 2 caracteres é invalid-query', () => {
    expect(() => normalizeQuery(' a ')).toThrow(CifraClubError);
  });
  it('mais de 100 caracteres é invalid-query', () => {
    expect(() => normalizeQuery('x'.repeat(101))).toThrow(expect.objectContaining({ code: 'invalid-query' }) as never);
  });
});

describe('parseSearchResults', () => {
  it('devolve só itens com título e link da allowlist', () => {
    expect(parseSearchResults(RESULTS_HTML)).toEqual([
      { title: 'Música Um', artist: 'Banda X', url: 'https://www.cifraclub.com.br/banda-x/musica-um/' },
    ]);
  });
  it('sem resultado devolve []', () => {
    expect(parseSearchResults('<main></main>')).toEqual([]);
  });
});

describe('findCandidates', () => {
  it('chama o navegador com a busca normalizada e limita a MAX_CANDIDATES', async () => {
    const many = Array.from({ length: MAX_CANDIDATES + 5 }, (_, i) =>
      `<li class="<SEL_ITEM>"><a class="<SEL_TITULO>" href="https://www.cifraclub.com.br/b/m${i}/">M${i}</a><span class="<SEL_ARTISTA>">B</span></li>`,
    ).join('');
    const renderSearch = vi.fn(async () => many);
    const out = await findCandidates('  Canção  ', { renderSearch });
    expect(renderSearch).toHaveBeenCalledWith('Canção');
    expect(out).toHaveLength(MAX_CANDIDATES);
  });
  it('renderSearch que falha propaga o erro sem virar lista vazia', async () => {
    const renderSearch = vi.fn(async () => { throw new CifraClubError('unavailable'); });
    await expect(findCandidates('abc', { renderSearch })).rejects.toMatchObject({ code: 'unavailable' });
  });
});
```

- [ ] **Código** (`search.ts`): `normalizeQuery` (trim, `replace(/\s+/g, ' ')`, faixa 2–100), `parseSearchResults` (lê `<SEL_ITEM>` com `DOMParser`? **Não**: sem DOM no Node; usar regex por item, como `cifraclubPage.ts`, ou `node-html-parser` se a spike mostrar aninhamento; decisão no pré-voo, registrada aqui), `findCandidates` (§4.3). Sem `console.log` com a busca.

   Recomendação para `parseSearchResults`: regex por bloco, mesmo padrão de `cifraclubPage.ts`, para não criar dependência nova no Cloud Build (R6). Se a spike mostrar que a marcação não é regular, a dependência entra com versão exata e a pergunta vai para a pessoa.

- [ ] Testes verdes. Commit: `feat(212): search cifraclub candidates from rendered results`.

### Tarefa 5: extração (`apps/functions/src/cifraclub/extract.ts`)

Grupo B (paralelo às Tarefas 4 e 6). Depende das Tarefas 2 e 3 (já no branch).

Arquivos:
- Criar: `apps/functions/src/cifraclub/extract.test.ts`
- Criar: `apps/functions/src/cifraclub/extract.ts`

- [ ] **Teste** (`extract.test.ts`), antes do código: reutiliza `PAGE_HTML` de `packages/chords/src/__tests__/cifraclubPageFixtures.ts`? **Não importar de `packages`** (é fixture de outro pacote); copiar uma página sintética própria, com outras palavras, para `apps/functions/src/cifraclub/__fixtures__/page.ts`.

```ts
import { describe, expect, it, vi } from 'vitest';
import { CifraClubError } from './fetchPage';
import { extractSong } from './extract';
import { PAGE } from './__fixtures__/page';

const URL_OK = 'https://www.cifraclub.com.br/banda-x/musica-dois/';

describe('extractSong', () => {
  it('extrai e formata a cifra com formatCifraClub (tom, capotraste, corpo)', async () => {
    const out = await extractSong(URL_OK, { fetchHtml: vi.fn(async () => PAGE) });
    expect(out.url).toBe(URL_OK);
    expect(out.tone).toBe('<TOM DA FIXTURE>');
    expect(out.capo).toBe('<CAPO DA FIXTURE>');
    expect(out.text).toContain('Tom: <TOM DA FIXTURE>');
    expect(out.warnings).toEqual([]);
  });
  it('página sem cifra -> not-a-chord-page', async () => {
    await expect(extractSong(URL_OK, { fetchHtml: async () => '<html></html>' })).rejects.toMatchObject({ code: 'not-a-chord-page' });
  });
  it('erro do fetch sobe sem mudar', async () => {
    await expect(extractSong(URL_OK, { fetchHtml: async () => { throw new CifraClubError('blocked'); } })).rejects.toMatchObject({ code: 'blocked' });
  });
});
```

- [ ] **Código** (`extract.ts`, §4.4):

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

  Nota: `formatCifraClub` já exporta `CifraClubText` com `lines`/`warnings`. Confirmar que `CifraClubText` e `formatCifraClub` estão reexportados em `packages/chords/src/index.ts` (estão: `formatCifraClub` e `CifraClubText` na linha 1 e 2 do índice).

### Tarefa 6: navegador (`apps/functions/src/cifraclub/browser.ts`)

Grupo B (paralelo às Tarefas 4 e 5). Sem teste unitário: é a fronteira com o Chromium. Coberto por smoke no contêiner Linux (passo abaixo) e pelo uso real depois.

Arquivos:
- Criar: `apps/functions/src/cifraclub/browser.ts`
- Modificar: `apps/functions/package.json` (dependências **exatas**, `puppeteer-core` e `@sparticuz/chromium`, versões escolhidas no pré-voo com `npm view`)

- [ ] Esboço (API a confirmar na versão fixada, R2 e R6):

```ts
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import { CifraClubError } from './fetchPage';

const SEARCH_URL = (query: string): string => `<URL DE BUSCA DA SPIKE>?q=${encodeURIComponent(query)}`;
const RESULT_READY = '<SEL_ITEM>';
const BLOCKED = new Set(['image', 'font', 'media', 'stylesheet']);
const TIMEOUT_MS = 45_000;

export async function renderSearchPage(query: string): Promise<string> {
  const browser = await puppeteer.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: true,
  });
  try {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on('request', (req) => (BLOCKED.has(req.resourceType()) ? req.abort() : req.continue()));
    await page.goto(SEARCH_URL(query), { waitUntil: 'domcontentloaded', timeout: TIMEOUT_MS });
    await page.waitForSelector(RESULT_READY, { timeout: TIMEOUT_MS }).catch(() => undefined);
    return await page.content();
  } catch {
    throw new CifraClubError('unavailable');
  } finally {
    await browser.close();
  }
}
```

  `waitForSelector` que expira não lança: devolve o HTML atual, e `parseSearchResults` devolve `[]` (sem resultado). Isso separa "a busca não achou nada" de "o navegador caiu".

- [ ] **Smoke** (sem deploy): `docker compose run --rm --no-deps functions` com um script de uma linha que chama `renderSearchPage('<consulta inventada>')` e imprime o tamanho do HTML. Passa se o Chromium sobe no Linux do contêiner. Se não subir: parar e reportar (R2).

- [ ] Commit: `feat(212): render cifraclub search with headless chromium`.

### Tarefa 7: callables e exports (`apps/functions/src/index.ts`)

Grupo: sequencial, depois das Tarefas 4, 5 e 6 (único arquivo que as junta). Também remove a sonda (Tarefa P), que sai nesta fase ou na release seguinte, conforme o gate.

Arquivos:
- Modificar: `apps/functions/src/index.ts` (`searchCifraClub`, `extractCifraClub`, mapeamento de erro)
- Modificar: `apps/functions/src/index.exports.test.ts` (novos asserts)

- [ ] **Teste primeiro** (acrescentar a `index.exports.test.ts`): o arquivo lê o código-fonte e confere com regex; seguir o padrão existente.

```ts
  it('searchCifraClub e extractCifraClub são callables com requireCatalogContributor', () => {
    expect(src).toMatch(/export const searchCifraClub = onCall\(\s*\{[^}]*memory: '2GiB'/);
    expect(src).toMatch(/export const searchCifraClub = onCall[\s\S]*?requireCatalogContributor\(guardDeps/);
    expect(src).toMatch(/export const extractCifraClub = onCall[\s\S]*?requireCatalogContributor\(guardDeps/);
    expect(src).toMatch(/concurrency: 1/);
  });
  it('a sonda não está exportada depois da remoção', () => {
    expect(src).not.toMatch(/cifraclubProbe/);
  });
```

  O segundo `it` só passa depois da remoção da sonda: se a sonda ainda existir nesta fase, o `it` fica para a release seguinte, e a Tarefa 7 não é mergeada antes disso.

- [ ] Rodar e ver as falhas.
- [ ] **Código:** os dois `onCall` (§4.7) com `request.auth?.uid`, `requireCatalogContributor(guardDeps, uid)` antes de qualquer I/O, `(request.data as { query?: unknown })?.query` validado como string; mapeamento de `CifraClubError` para `HttpsError` (§4.7). Deps: `fetchHtml: (u) => fetchCifraClubHtml(u, { fetch })`, `renderSearch: renderSearchPage`.
- [ ] Testes verdes; `npm run typecheck -w @cifras/functions`; `npm run build -w @cifras/functions`; `npm test` do `index.exports.test.ts`.
- [ ] Commit: `feat(212): expose search and extract callables`.

### Tarefa 8: documentação (`docs/sistema.md`)

Grupo: depois da Tarefa 7. Arquivo único, sem conflito.

- [ ] Acrescentar na tabela "Functions e jobs" as duas callables (papel: admin da app ou membro de ministério, conforme o guard; faz: busca candidatos / extrai cifra, sem gravar). Acrescentar em "Limites conhecidos e pendências" que a busca depende do site do Cifra Club e de Chromium (R2, R7).
- [ ] Commit: `docs(212): document cifraclub search and extraction callables`.

## 6. Ordem, paralelismo e gates

### 6.1 Grupos

| Grupo | Tarefas | Arquivos | Paralelo? |
| --- | --- | --- | --- |
| 0 | T0 (ambiente) | nenhum | — |
| 1 | T1 (spike local) | nenhum no repositório | sim, com o grupo A |
| A | T2 (`packages/chords`) ∥ T3 (`apps/functions/src/cifraclub/fetchPage*`) | arquivos disjuntos | sim |
| P | Tarefa P (sonda) | `probe*`, `index.ts` (só o export) | sequencial depois de A; **release isolado** |
| — | **gate do IP** (§6.3) | — | — |
| B | T4 (`search*`) ∥ T5 (`extract*`) ∥ T6 (`browser.ts`, `package.json`) | arquivos disjuntos | sim, depois da spike e do gate |
| 7 | T7 (`index.ts`, `index.exports.test.ts`) | — | sequencial |
| 8 | T8 (`docs/sistema.md`) | — | sequencial |

Quem faz: `backend-dev` (todas). `frontend-dev` não entra. Nenhuma tarefa de `apps/web`.

Conflito de arquivo: `index.ts` é tocado pela Tarefa P (export da sonda) e pela Tarefa 7. Por isso a P sai num release à parte, e a 7 começa depois.

### 6.2 Fixtures e direitos autorais

- Todas as fixtures são **sintéticas**: palavras inventadas e acordes de exemplo. Nada copiado de cifra real.
- As frases das fixtures não podem coincidir com letras já usadas nas #209, #210 e #211, nem com as da Análise da #205. Antes do commit, rodar `git grep -n -i -F "<trecho>" -- packages apps` para cada frase nova. Se aparecer em outro lugar, trocar a frase.
- O HTML real da spike (Tarefa 1) fica **fora do repositório** e não entra em nenhum arquivo versionado.
- Pendência 1 da Análise da #205 (letra real em `cifraclubLines.test.ts`) não é corrigida aqui: é decisão da pessoa, e esta entrega não a agrava.

### 6.3 Gates (pontos de parada)

- **Gate A (IP):** depois do release da sonda, o resultado do passo 2 de §3.3. 403/429 → a #212 para e a pergunta vai para a pessoa. Não seguir para as Tarefas 4 a 7.
- **Gate B (spike):** se a spike achar endpoint JSON, parar e perguntar (§7, pergunta 3) antes de escrever `browser.ts`. Se não achar, seguir com headless.
- **Gate C (smoke):** se o Chromium não subir no contêiner Linux, parar e reportar (R2).

## 7. Perguntas para a pessoa

Até 3. Cada uma com opções, implicação e recomendação.

1. **Como validar o IP do GCP (bloqueante)?**
   - **A (recomendada):** passo 1 no Cloud Shell (sem deploy), e a sonda por um release pequeno, com chave por hash e remoção no release seguinte. Implica: a sonda fica pública por um release, protegida pela chave (R9). Custo desprezível.
   - **B:** projeto Firebase de teste separado para a sonda. Implica: passo manual de criar o projeto e ativar o Blaze (gatilho 4 e 3 de novo) e mais configuração. Isola a produção.
   - **C:** só o Cloud Shell, sem sonda. Implica: o resultado é indicativo (outro pool de IPs), e o risco de descobrir o bloqueio só depois de implementar a busca.
   - **Recomendação:** A.
2. **Quem pode usar a busca e a extração?** A proposta é `requireCatalogContributor`: admin da app ou quem tem algum ministério (gatilho 2, leve).
   - **A (recomendada):** `requireCatalogContributor`, o mesmo de quem já cadastra música.
   - **B:** só admin da app. Implica: membro comum não usa a importação (a #215 terá de esconder o botão para os demais).
   - **Recomendação:** A.
3. **Busca por navegador headless ou por endpoint JSON, se a spike achar um?** A Análise da #205 registra o headless como escolha da pessoa. Se a spike achar um endpoint JSON da própria SPA, a busca pode ser um `fetch`, sem Chromium (menos memória, menos cold start, sem R2).
   - **A (recomendada):** confirmar o headless para esta entrega, e reabrir só se a spike mostrar que o Chromium não sobe no GCP (R2).
   - **B:** trocar para o endpoint JSON, se a spike achar um. Implica: decisão contrária ao que a pessoa escolheu, então precisa da confirmação dela.
   - **Recomendação:** A, com a troca só se R2 falhar.

Nota (não é pergunta desta etapa): R8, termos de uso e `robots.txt` do Cifra Club, não verificados. Recomendo a pessoa decidir antes do release da busca.

## 8. Verificação antes do PR final

- [ ] `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` verdes na raiz.
- [ ] `npm run test:harness` verde (não mexe em `.claude/`, mas o hook exige).
- [ ] `npm run test:rules` **não** é necessário (nenhuma Rule muda); confirmar com `git diff --stat origin/main -- firestore.rules storage.rules`.
- [ ] `git diff --stat origin/main -- firebase.json .github AGENTS.md CLAUDE.md .claude` vazio (nenhuma trava mexida).
- [ ] Commits por tarefa, em inglês, com o rodapé do harness.
- [ ] Nenhum arquivo com letra real: `git grep -n -i -F` das frases de fixture contra `origin/main` (§6.2).
- [ ] PR para `main` (exceção da Análise, §3.1) com o corpo em pt-BR: `Parte de #205`, `Resolve #212`, o que muda (duas callables, sem gravação), e o que a pessoa deve conferir (passo 1 e 2 de §3.3).
