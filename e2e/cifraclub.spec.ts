import { expect, signInAs, test } from './fixtures/app';
import { lettersTag } from './fixtures/names';
import { seedSong } from './fixtures/emulator';
import { solrSearchPage } from '../packages/chords/src/__tests__/cifraclubSearchFixtures';
import type { Page, Route } from '@playwright/test';

// Importação do Cifra Club (#215) na tela "Nova cifra". Toda a rede externa é interceptada:
// a busca vai direto ao Solr (solr.sscdn.co, CORS aberto), e a extração da página passa pelo Jina
// (r.jina.ai); as duas são sempre uma resposta falsa aqui, e os proxies públicos de fallback da
// extração são abortados. Nenhuma requisição sai para o Cifra Club de verdade. Os nomes das músicas
// e dos cantores são inventados, com tag aleatória, e a letra é sintética.

const LYRIC = 'Vento leve pela janela';
const PARTIAL_MESSAGE = 'Algumas informações não vieram da página: confira título, cantor e tom.';

interface Entry {
  title: string;
  artist: string;
  slug: string;
  artistSlug: string;
}

interface Mock {
  /** 'songs': devolve `songs`; 'empty': lista vazia; 'error': falha de rede. */
  search: 'songs' | 'empty' | 'error';
  songs: Entry[];
  /** 'ok': devolve `html`; 'error': falha de rede na extração. */
  page: 'ok' | 'error';
  html: string;
}

/** Entrada de música com nomes inventados e slugs válidos (letras minúsculas e tag). */
function makeEntry(title: string, artist: string, tag: string): Entry {
  const lower = tag.toLowerCase();
  return { title, artist, slug: `cancao-${lower}`, artistSlug: `banda-${lower}` };
}

/** Página de cifra no formato do Jina em modo HTML (como `__fixtures__/jina.ts`), com tom e capotraste. */
function cifraPage({ tone, capo }: { tone: string | null; capo: string | null }): string {
  const toneButton =
    tone === null ? '' : `<button type="button" data-anchor="--chord-tone">${tone}</button>`;
  const capoButton =
    capo === null ? '' : `<button type="button" data-anchor="--chord-capo">${capo}</button>`;
  // Sem marcador de seção ("[Intro]"): `assembleBody` (cifraclub.ts) cerca toda linha 'section' com
  // uma linha em branco antes e depois, de propósito (formatCifraClub.test.ts). Isso empurraria a
  // letra para fora das 3 linhas que a pré-visualização mostra (PREVIEW_LINES, CifraClubForm.tsx) e
  // o teste de tela cheia não acharia o texto editado fora do diálogo. Acorde numa linha à parte,
  // como teria uma cifra de verdade, também evita zerar o contador de acordes e travar "Salvar cifra".
  return `<html><body>${toneButton}${capoButton}<main id="chordPage"><article><pre data-chord-content="true"><div><b data-chord-name="G">G</b>  <b data-chord-name="C9">C9</b></div><div>${LYRIC}</div></pre></article></main></body></html>`;
}

const htmlResponse = (body: string) => ({
  status: 200,
  contentType: 'text/html; charset=utf-8',
  // O app faz fetch cross-origin com um cabeçalho customizado (X-Return-Format): isso força um
  // preflight OPTIONS, que esta mesma resposta também responde (liberando origem, métodos e cabeçalhos).
  headers: {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
  },
  body,
});

const jsonResponse = (body: string) => ({
  status: 200,
  contentType: 'application/json; charset=utf-8',
  // O Solr de verdade já libera CORS para qualquer origem (sem cabeçalho customizado no pedido).
  headers: { 'access-control-allow-origin': '*' },
  body,
});

/** Intercepta toda a rede do Cifra Club: Solr (busca) e Jina (extração) respondidos pelo `mock`. */
async function mockCifraClub(page: Page, mock: Mock): Promise<Mock> {
  // Os fallbacks (allorigins, codetabs, corsproxy) nunca podem sair para a rede de verdade.
  await page.route(/allorigins\.win|codetabs\.com|corsproxy\.io/, (route: Route) => route.abort());
  await page.route(
    (url) => url.hostname === 'solr.sscdn.co',
    async (route: Route) => {
      if (mock.search === 'error') return route.abort();
      const docs = mock.search === 'empty' ? [] : mock.songs.map(toSolrDoc);
      return route.fulfill(jsonResponse(solrSearchPage(docs)));
    },
  );
  await page.route(
    (url) => url.hostname === 'r.jina.ai',
    async (route: Route) => {
      if (mock.page === 'error') return route.abort();
      return route.fulfill(htmlResponse(mock.html));
    },
  );
  return mock;
}

/** Entrada no formato do doc de busca do Solr (`{txt, url, art, dns}`). */
function toSolrDoc(entry: Entry) {
  return { txt: entry.title, url: entry.slug, art: entry.artist, dns: entry.artistSlug };
}

/** Campo visível com esse rótulo (as duas abas ficam montadas; a inativa está em `hidden`). */
const visibleField = (page: Page, label: string) =>
  page.getByLabel(label, { exact: true }).filter({ visible: true });

async function openNovaCifra(page: Page): Promise<void> {
  await page.getByRole('link', { name: /Nova cifra/ }).click();
  await expect(page.getByRole('heading', { name: 'Nova cifra' })).toBeVisible();
  await page.getByRole('button', { name: 'Buscar no Cifra Club', exact: true }).click();
}

async function search(page: Page, query: string): Promise<void> {
  await visibleField(page, 'Música').fill(query);
  await page.getByRole('button', { name: 'Buscar', exact: true }).click();
}

/** Busca, escolhe a música na lista e espera o formulário com o título preenchido. */
async function pickFromSearch(page: Page, entry: Entry): Promise<void> {
  await search(page, entry.title);
  await page.locator('.entry-row', { hasText: entry.title }).click();
  await expect(visibleField(page, 'Música')).toHaveValue(entry.title);
}

/** Importa uma música nova até a gravação; devolve quando a URL do visualizador aparece. */
async function importAndSave(page: Page, entry: Entry, mock: Mock): Promise<void> {
  mock.songs = [entry];
  mock.page = 'ok';
  mock.html = cifraPage({ tone: 'Bb (com forma de G)', capo: '3ª casa' });
  await openNovaCifra(page);
  await pickFromSearch(page, entry);
  await page.getByRole('button', { name: 'Salvar cifra', exact: true }).click();
  await expect(page).toHaveURL(/\/musicas\/[^/?]+\?tom=G$/);
}

test('membro comum não vê a aba "Buscar no Cifra Club"', async ({ page }) => {
  // Membro sem a permissão de envio não chega a "Nova cifra"; a aba de busca nunca aparece para ele.
  await signInAs(page, 'member');
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Nova cifra/ })).toHaveCount(0);

  await page.goto('/nova');
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Buscar no Cifra Club', exact: true })).toHaveCount(
    0,
  );
});

test('busca sem resultado mostra "Nenhuma música encontrada"', async ({ page }) => {
  const tag = lettersTag();
  await mockCifraClub(page, { search: 'empty', songs: [], page: 'ok', html: '' });
  await signInAs(page, 'admin');
  await openNovaCifra(page);

  const query = `Busca ${tag}`;
  await search(page, query);

  await expect(page.locator('.empty-card')).toContainText(
    `Nenhuma música encontrada para "${query}".`,
  );
});

test('busca com erro mostra a falha e repete com "Tentar de novo"', async ({ page }) => {
  const tag = lettersTag();
  const entry = makeEntry(`Musica Erro ${tag}`, `Banda Erro ${tag}`, tag);
  const mock = await mockCifraClub(page, {
    search: 'error',
    songs: [entry],
    page: 'ok',
    html: '',
  });
  await signInAs(page, 'admin');
  await openNovaCifra(page);

  await search(page, entry.title);
  const errorBox = page.locator('.error-box');
  await expect(errorBox).toContainText('Não foi possível buscar agora.');
  // A busca fica no campo para quem quiser repetir.
  await expect(visibleField(page, 'Música')).toHaveValue(entry.title);

  // A rede volta: "Tentar de novo" repete a última busca e a lista aparece.
  mock.search = 'songs';
  await errorBox.getByRole('button', { name: 'Tentar de novo' }).click();
  await expect(page.locator('.entry-row', { hasText: entry.title })).toBeVisible();
});

test('lista de candidatos e extração da página escolhida', async ({ page }) => {
  const tag = lettersTag();
  const entry = makeEntry(`Musica Lista ${tag}`, `Banda Lista ${tag}`, tag);
  const other = makeEntry(`Outra Faixa ${tag}`, `Grupo ${tag}`, `${tag}x`);
  await mockCifraClub(page, {
    search: 'songs',
    songs: [entry, other],
    page: 'ok',
    html: cifraPage({ tone: 'Bb (com forma de G)', capo: '3ª casa' }),
  });
  await signInAs(page, 'admin');
  await openNovaCifra(page);

  await search(page, entry.title);
  await expect(page.locator('.entry-row')).toHaveCount(2);
  await page.locator('.entry-row', { hasText: entry.title }).click();

  // Formulário com os dados da página: título e cantor do candidato, tom das formas e o selo.
  await expect(visibleField(page, 'Música')).toHaveValue(entry.title);
  await expect(visibleField(page, 'Cantor')).toHaveValue(entry.artist);
  await expect(visibleField(page, 'Tom')).toHaveValue('G');
  await expect(page.getByText('· lido do Cifra Club')).toBeVisible();
  // Página completa: nenhum aviso de parcial.
  await expect(page.getByText(PARTIAL_MESSAGE)).toHaveCount(0);
});

test('erro ao extrair a página mostra a falha e "Voltar à lista" preserva a busca', async ({
  page,
}) => {
  const tag = lettersTag();
  const entry = makeEntry(`Musica Falha ${tag}`, `Banda Falha ${tag}`, tag);
  await mockCifraClub(page, {
    search: 'songs',
    songs: [entry],
    page: 'error',
    html: '',
  });
  await signInAs(page, 'admin');
  await openNovaCifra(page);

  await search(page, entry.title);
  await page.locator('.entry-row', { hasText: entry.title }).click();

  const errorBox = page.locator('.error-box');
  await expect(errorBox).toContainText('Não foi possível buscar a cifra agora.');
  await expect(errorBox.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();

  await errorBox.getByRole('button', { name: 'Voltar à lista' }).click();
  await expect(page.locator('.entry-row', { hasText: entry.title })).toBeVisible();
  await expect(visibleField(page, 'Música')).toHaveValue(entry.title);
});

test('extração parcial mostra o aviso e segue para o formulário', async ({ page }) => {
  const tag = lettersTag();
  const entry = makeEntry(`Musica Parcial ${tag}`, `Banda Parcial ${tag}`, tag);
  // Sem botão de tom: o aviso "missing-tone" deixa a página parcial, mas o corpo existe.
  await mockCifraClub(page, {
    search: 'songs',
    songs: [entry],
    page: 'ok',
    html: cifraPage({ tone: null, capo: '3ª casa' }),
  });
  await signInAs(page, 'admin');
  await openNovaCifra(page);
  await pickFromSearch(page, entry);

  await expect(page.getByRole('status').filter({ hasText: PARTIAL_MESSAGE })).toBeVisible();
  // Segue para o formulário mesmo assim: sem tom, a pessoa escolhe e grava.
  await expect(visibleField(page, 'Tom')).toHaveValue('');
  await visibleField(page, 'Tom').selectOption('G');
  await expect(page.getByRole('button', { name: 'Salvar cifra', exact: true })).toBeEnabled();
});

test('capotraste: "Manter" e "Remover" trocam o tom e o texto gravado', async ({ page }) => {
  const tag = lettersTag();
  const entry = makeEntry(`Musica Capo ${tag}`, `Banda Capo ${tag}`, tag);
  await mockCifraClub(page, {
    search: 'songs',
    songs: [entry],
    page: 'ok',
    html: cifraPage({ tone: 'Bb (com forma de G)', capo: '3ª casa' }),
  });
  await signInAs(page, 'admin');
  await openNovaCifra(page);
  await pickFromSearch(page, entry);

  const keep = page.getByRole('button', { name: 'Manter', exact: true });
  const remove = page.getByRole('button', { name: 'Remover', exact: true });

  // Padrão: manter, com o tom das formas (G). A expressão do cabeçalho é explícita, não há suposição.
  await expect(keep).toHaveAttribute('aria-pressed', 'true');
  await expect(remove).toBeEnabled();
  await expect(visibleField(page, 'Tom')).toHaveValue('G');
  await expect(page.getByText('O tom das formas veio do cabeçalho')).toHaveCount(0);

  // Remover: o campo Tom vira o tom soante (Bb) e o texto some a linha de capotraste.
  await remove.click();
  await expect(remove).toHaveAttribute('aria-pressed', 'true');
  await expect(visibleField(page, 'Tom')).toHaveValue('Bb');
  await page.getByRole('button', { name: 'Editar texto completo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar texto da cifra' });
  const textarea = dialog.getByRole('textbox', { name: 'Texto da cifra' });
  await expect(textarea).toHaveValue(/^Tom: Bb\n\n/);
  await expect(textarea).not.toHaveValue(/Capotraste/);
  await dialog.getByRole('button', { name: 'Fechar' }).click();
  await expect(dialog).toBeHidden();

  // Voltar a manter restaura o tom das formas.
  await keep.click();
  await expect(visibleField(page, 'Tom')).toHaveValue('G');
});

test('tela cheia: edita o texto, "Usar este texto" aplica e "Fechar" descarta', async ({
  page,
}) => {
  const tag = lettersTag();
  const entry = makeEntry(`Musica Tela ${tag}`, `Banda Tela ${tag}`, tag);
  await mockCifraClub(page, {
    search: 'songs',
    songs: [entry],
    page: 'ok',
    html: cifraPage({ tone: 'Bb (com forma de G)', capo: '3ª casa' }),
  });
  await signInAs(page, 'admin');
  await openNovaCifra(page);
  await pickFromSearch(page, entry);

  await page.getByRole('button', { name: 'Editar texto completo' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar texto da cifra' });
  await expect(dialog).toBeVisible();
  const textarea = dialog.getByRole('textbox', { name: 'Texto da cifra' });
  await expect(textarea).toContainText(LYRIC);

  const edited = (await textarea.inputValue()).replace(LYRIC, 'Linha editada pela QA');
  await textarea.fill(edited);
  await dialog.getByRole('button', { name: 'Usar este texto' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Linha editada pela QA')).toBeVisible();

  // Abrir de novo, alterar e fechar com × não aplica a mudança.
  await page.getByRole('button', { name: 'Editar texto completo' }).click();
  await dialog.getByRole('textbox', { name: 'Texto da cifra' }).fill('Texto descartado');
  await dialog.getByRole('button', { name: 'Fechar' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Linha editada pela QA')).toBeVisible();
  await expect(page.getByText('Texto descartado')).toHaveCount(0);
});

test('salvar como música nova leva ao visualizador de texto e aparece no catálogo', async ({
  page,
}) => {
  const tag = lettersTag();
  const entry = makeEntry(`Musica Nova ${tag}`, `Banda Nova ${tag}`, tag);
  const mock: Mock = { search: 'songs', songs: [], page: 'ok', html: '' };
  await mockCifraClub(page, mock);
  await signInAs(page, 'admin');
  await importAndSave(page, entry, mock);

  // Visualizador: o texto aparece como texto (sem PDF).
  const cifra = page.getByRole('region', { name: `Cifra de ${entry.title}` });
  await expect(cifra).toBeVisible();
  await expect(cifra).toContainText(LYRIC);
  await expect(page.locator('.pdf-page canvas')).toHaveCount(0);

  // Aparece no catálogo, pela busca da página inicial.
  await page.goto('/');
  await page.getByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }).fill(entry.title);
  await expect(page.locator('a.list-main', { hasText: entry.title })).toBeVisible();
});

test('tom bloqueado: a gravação fica impedida quando o tom já tem arranjo feito à mão', async ({
  page,
}) => {
  const tag = lettersTag();
  const title = `Musica Bloqueada ${tag}`;
  const artist = `Banda Bloqueada ${tag}`;
  const entry = makeEntry(title, artist, tag);
  // Arranjo feito à mão (PDF sintético) no tom G, que o formulário vai escolher.
  await seedSong(title, artist, [{ key: 'G' }]);
  await mockCifraClub(page, {
    search: 'songs',
    songs: [entry],
    page: 'ok',
    html: cifraPage({ tone: 'Bb (com forma de G)', capo: '3ª casa' }),
  });
  await signInAs(page, 'admin');
  await openNovaCifra(page);
  await pickFromSearch(page, entry);

  await expect(
    page.getByRole('status').filter({
      hasText:
        'Essa música já tem um arranjo enviado à mão em G. Para trocar, peça a um admin para apagar o tom antes.',
    }),
  ).toBeVisible();
  const save = page.getByRole('button', { name: 'Salvar cifra', exact: true });
  await expect(save).toBeDisabled();
  // Nada foi gravado: continua na tela de envio, sem virar música nova.
  await expect(page).toHaveURL(/\/nova$/);
});

test('compartilhar o texto gera o PDF no clique sem lançar erro', async ({ page }) => {
  const tag = lettersTag();
  const entry = makeEntry(`Musica Pdf ${tag}`, `Banda Pdf ${tag}`, tag);
  const mock: Mock = { search: 'songs', songs: [], page: 'ok', html: '' };
  await mockCifraClub(page, mock);
  // O compartilhamento nativo do SO não existe no navegador de teste: a Web Share API é substituída
  // para registrar o arquivo que seria entregue. Não há nada a testar além disso (limite conhecido).
  await page.addInitScript(() => {
    const spy = window as unknown as {
      __shares: Array<{ name: string; type: string; size: number }>;
    };
    spy.__shares = [];
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async (data: { files?: File[] }) => {
        const file = data.files?.[0];
        if (file) spy.__shares.push({ name: file.name, type: file.type, size: file.size });
      },
    });
  });
  await signInAs(page, 'admin');
  await importAndSave(page, entry, mock);

  await expect(page.getByRole('region', { name: `Cifra de ${entry.title}` })).toBeVisible();
  await page.getByRole('button', { name: 'Compartilhar', exact: true }).click();

  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __shares: unknown[] }).__shares.length))
    .toBe(1);
  const [shared] = await page.evaluate(
    () =>
      (window as unknown as { __shares: Array<{ name: string; type: string; size: number }> })
        .__shares,
  );
  expect(shared?.type).toBe('application/pdf');
  expect(shared?.name.endsWith('.pdf')).toBe(true);
  expect(shared?.size ?? 0).toBeGreaterThan(0);
  await expect(page.getByText('Não foi possível', { exact: false })).toHaveCount(0);
});
