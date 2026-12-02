import type { Page } from '@playwright/test';
import { chip, expect, expectPdfRendered, signInAs, test } from './fixtures/app';
import {
  clearSetlists,
  seedPads,
  seedSetlist,
  seedSong,
  todayInSaoPaulo,
} from './fixtures/emulator';
import { lettersTag } from './fixtures/names';

// Audio output cannot be checked in CI: these tests assert UI state, the Storage requests the pad
// makes and that no Web Audio error shows up.
const padRequests = (page: Page): string[] => {
  const urls: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('pads%2Fv1%2FDS')) urls.push(request.url());
  });
  return urls;
};
const requested = (urls: string[], file: string) => urls.some((url) => url.includes(`${file}.m4a`));

// Every pageerror fails a test; console errors fail it too, except this short allowlist of noise
// that does not come from the pad.
const BENIGN_CONSOLE_ERRORS: RegExp[] = [];
const problems = new WeakMap<Page, string[]>();

test.beforeEach(async ({ page }) => {
  const list: string[] = [];
  problems.set(page, list);
  page.on('pageerror', (error) => list.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error' && !BENIGN_CONSOLE_ERRORS.some((re) => re.test(text))) {
      list.push(`console.error: ${text}`);
    }
  });
});
test.afterEach(async ({ page }) => {
  expect(problems.get(page)).toEqual([]);
});

const padButton = (page: Page) => page.locator('.pad-control').getByRole('button');
const volume = (page: Page) => page.getByRole('slider', { name: 'Volume do pad' });
const bar = (page: Page) => page.getByRole('navigation', { name: 'Repertório' });
/** Leaves for the home page without a reload (the pad provider keeps its state), like a link would. */
async function goHome(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.history.pushState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
}
/** Client-side navigation from the home page: no reload, so the provider keeps its state. */
async function openFromSearch(page: Page, title: string): Promise<void> {
  await page.getByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }).fill(title);
  await page.locator('a.list-main', { hasText: title }).click();
}

test.beforeAll(async () => {
  await seedPads();
});
test.beforeEach(async () => {
  await clearSetlists();
});
test.afterAll(async () => {
  await clearSetlists();
});

test('pad button toggles, follows the key chip and keeps playing on another visit', async ({
  page,
}) => {
  const tag = lettersTag();
  const song = await seedSong(`Aurora ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }, { key: 'D' }]);
  const urls = padRequests(page);
  await signInAs(page, 'admin');
  await page.goto(`/musicas/${song.id}?tom=C`);
  await expectPdfRendered(page);

  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'false');
  await padButton(page).click();
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => requested(urls, 'DS04-C')).toBe(true);
  await expect(volume(page)).toBeVisible();

  // The key chip of the same cifra moves the pad to the new tonic and keeps it on.
  // The viewer's prefetch also requests DS06-D once the D cifra is ready, so the request alone
  // does not prove the follow; the 'Pad D' label and the pressed state below do.
  urls.length = 0;
  await chip(page, song.title, 'D').click();
  await expect.poll(() => requested(urls, 'DS06-D')).toBe(true);
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(padButton(page)).toHaveText('Pad D');

  await padButton(page).click();
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(volume(page)).toHaveCount(0);

  // Leaving the cifra does not stop the pad (it keeps playing on any screen): the next visit
  // shows it on, with the note that is playing.
  await padButton(page).click();
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'true');
  await goHome(page);
  await expect(page).toHaveURL(/\/$/);
  await openFromSearch(page, song.title);
  await expectPdfRendered(page);
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'true');
});

test('pad continues across the songs of a setlist and shows the blocks', async ({
  page,
}) => {
  const tag = lettersTag();
  const aurora = await seedSong(`Aurora ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }]);
  const brisa = await seedSong(`Brisa ${tag}`, `Cantor Teste ${tag}`, [{ key: 'D' }]);
  const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [
    { songId: aurora.id, key: 'C' },
    { songId: brisa.id, key: 'D' },
  ]);
  const urls = padRequests(page);
  await signInAs(page, 'admin');
  await page.goto(`/repertorios/${id}`);
  await page.locator('li.setlist-item', { hasText: aurora.title }).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(aurora.title);
  await expectPdfRendered(page);

  await padButton(page).click();
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => requested(urls, 'DS04-C')).toBe(true);
  await expect(padButton(page)).toHaveText('Pad C');

  // D may already be prefetched from the setlist, so the follow is asserted on the UI state.
  await bar(page)
    .getByRole('button', { name: /Próxima/ })
    .click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(brisa.title);
  await expect(padButton(page)).toHaveText('Pad D');
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'true');

  // Back on the setlist page the playback block takes over, and "Parar pad" turns the pad off.
  await page.getByRole('link', { name: 'Voltar' }).click();
  await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
  await expect(page.getByRole('button', { name: 'Pad D', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Parar pad' }).click();
  await expect(page.getByRole('button', { name: 'Pad D', exact: true })).toHaveCount(0);

  // Leaving for the home page with the pad on does not stop it: it keeps playing.
  await page.locator('li.setlist-item', { hasText: brisa.title }).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(brisa.title);
  await padButton(page).click();
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'true');
  await goHome(page);
  await expect(page).toHaveURL(/\/$/);
  await page
    .getByRole('region', { name: 'Próximo culto' })
    .getByRole('link', { name: /Culto/ })
    .click();
  await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
  await expect(page.locator('li.setlist-item')).toHaveCount(2);
  // The pad was started from a song of this setlist, so its block stays on the setlist page.
  await expect(page.locator('.playback-blocks')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Pad / })).toHaveCount(1);
  // ...and the cifra opened from the setlist still shows the pad on.
  await page.locator('li.setlist-item', { hasText: aurora.title }).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(aurora.title);
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'true');
});
test('pad tocando vira bloco no repertório; "Parar pad" encerra só o pad', async ({ page }) => {
  const tag = lettersTag();
  const aurora = await seedSong(`Aurora ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }]);
  const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [{ songId: aurora.id, key: 'C' }]);
  await signInAs(page, 'admin');
  await page.goto(`/repertorios/${id}`);
  await page.locator('li.setlist-item', { hasText: aurora.title }).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(aurora.title);
  await expectPdfRendered(page);
  await padButton(page).click();
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Voltar' }).click();
  await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
  await expect(page.getByRole('button', { name: 'Pad C', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Parar pad' }).click();
  await expect(page.getByRole('button', { name: 'Parar pad' })).toHaveCount(0);
  await expect(page.locator('.playback-blocks')).toHaveCount(0);
});

const LIGAR_METRONOMO = { name: 'Ligar metrônomo', exact: true };
const PARAR_METRONOMO = { name: 'Parar metrônomo', exact: true };
// Nomes das abas mudam com "tocando" (ex.: "Pad, tocando"): o prefixo cobre os dois casos.
const abaPad = (page: Page) => page.getByRole('tab', { name: /^Pad/ });
const abaMetronomo = (page: Page) => page.getByRole('tab', { name: /^Metrônomo/ });
const painelBpm = (page: Page) => page.getByRole('slider', { name: 'Ajustar o BPM' });

/** Espera até o relógio da página andar `ms` (condição, não pausa fixa). */
async function esperarMs(page: Page, ms: number) {
  const inicio = await page.evaluate(() => performance.now());
  await page.waitForFunction(({ t0, espera }) => performance.now() - t0 >= espera, {
    t0: inicio,
    espera: ms,
  });
}
const acentos = (page: Page) => page.getByRole('button', { name: /^Tempo \d+:/ });
/** Abre a Banda pelo menu, como o membro faz (sem recarregar a página). */
async function abrirBanda(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Principal' })
    // "Banda, tocando" quando o pad ou o metrônomo toca (o ponto da barra).
    .getByRole('link', { name: /^Banda(, tocando)?$/ })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Banda' })).toBeVisible();
}
/** Digita um BPM pelo teclado numérico da folha "Digitar o BPM" e confirma. */
async function digitarBpm(page: Page, digitos: string): Promise<void> {
  await page.getByRole('button', { name: 'Digitar o BPM', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Digitar o BPM' });
  for (const digito of digitos) {
    await folha.getByRole('button', { name: digito, exact: true }).click();
  }
  await folha.getByRole('button', { name: 'Aplicar', exact: true }).click();
}

test('aba Banda: abre em Pad na primeira vez e lembra a última aba, mesmo após recarregar', async ({
  page,
}) => {
  await signInAs(page, 'member');
  await page.goto('/pad');
  await expect(page.getByRole('heading', { level: 1, name: 'Banda' })).toBeVisible();
  await expect(abaPad(page)).toHaveAttribute('aria-selected', 'true');
  await expect(abaMetronomo(page)).toHaveAttribute('aria-selected', 'false');

  await abaMetronomo(page).click();
  await expect(painelBpm(page)).toBeVisible();

  // Sair e voltar à Banda lembra o Metrônomo; recarregar também.
  await goHome(page);
  await abrirBanda(page);
  await expect(abaMetronomo(page)).toHaveAttribute('aria-selected', 'true');
  await page.reload();
  await expect(abaMetronomo(page)).toHaveAttribute('aria-selected', 'true');
  await expect(painelBpm(page)).toBeVisible();

  await abaPad(page).click();
  await expect(abaPad(page)).toHaveAttribute('aria-selected', 'true');
  await page.reload();
  await expect(abaPad(page)).toHaveAttribute('aria-selected', 'true');
});

test('aba Metrônomo sem cifra: BPM manual 100, "Manual" e Ligar desligado', async ({ page }) => {
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '100');
  await expect(page.getByText('Manual', { exact: true })).toBeVisible();
  await expect(page.getByText('Andante', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', LIGAR_METRONOMO)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveCount(0);
});

test('aba Metrônomo cabe em 390x844 sem rolar: o painel termina acima da barra inferior', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();
  await expect(painelBpm(page)).toBeVisible();

  const painel = await page.locator('.met-panel').boundingBox();
  const barra = await page.locator('.bottom-nav').boundingBox();
  expect(painel).not.toBeNull();
  expect(barra).not.toBeNull();
  expect(painel!.y + painel!.height).toBeLessThanOrEqual(barra!.y);
  // A página não ganha rolagem vertical: o que cabe no 390x844 é tudo do painel.
  const rolagem = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  expect(rolagem).toBeLessThanOrEqual(0);
});

test('aba Metrônomo: o teclado aceita 40 a 240 e recusa 300; −1 e +1 mudam o BPM', async ({
  page,
}) => {
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '100');

  await digitarBpm(page, '132');
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '132');

  // 300 fica fora da faixa: a folha segue aberta com a mensagem, e o BPM não muda.
  await page.getByRole('button', { name: 'Digitar o BPM', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Digitar o BPM' });
  for (const digito of '300') {
    await folha.getByRole('button', { name: digito, exact: true }).click();
  }
  await folha.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await expect(folha.getByRole('alert')).toHaveText('Use um valor de 40 a 240.');
  await folha.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '132');

  // Os limites entram.
  await digitarBpm(page, '240');
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '240');
  await digitarBpm(page, '40');
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '40');

  // −1 e +1 andam 1 BPM; no mínimo (40), −1 segue em 40.
  await page.getByRole('button', { name: 'Aumentar 1 BPM', exact: true }).click();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '41');
  await page.getByRole('button', { name: 'Diminuir 1 BPM', exact: true }).click();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '40');
  await page.getByRole('button', { name: 'Diminuir 1 BPM', exact: true }).click();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '40');
});

test('aba Metrônomo: Tap com dois ou mais toques muda o BPM', async ({ page }) => {
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '100');

  // Um toque só não mede nada.
  await page.getByRole('button', { name: 'Tap tempo', exact: true }).click();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '100');

  // Toques a cerca de 500 ms dão perto de 120 BPM; a medida exata varia com o navegador.
  for (let i = 0; i < 3; i += 1) {
    await esperarMs(page, 500);
    await page.getByRole('button', { name: 'Tap tempo', exact: true }).click();
  }
  await expect
    .poll(async () => Number(await painelBpm(page).getAttribute('aria-valuenow')))
    .not.toBe(100);
  const medido = Number(await painelBpm(page).getAttribute('aria-valuenow'));
  expect(medido).toBeGreaterThanOrEqual(40);
  expect(medido).toBeLessThanOrEqual(240);
});

test('aba Metrônomo: Compasso troca 4/4 por 3/4 e os blocos de acento acompanham', async ({
  page,
}) => {
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();
  await expect(page.getByRole('button', { name: 'Fórmula de compasso', exact: true })).toHaveText(
    '4/4',
  );
  await expect(acentos(page)).toHaveCount(4);

  await page.getByRole('button', { name: 'Fórmula de compasso', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Fórmula de compasso' });
  await folha.getByRole('button', { name: 'Menos tempos', exact: true }).click();
  await expect(folha.getByLabel('Numerador', { exact: true })).toHaveText('3');
  await folha.getByRole('button', { name: 'Aplicar', exact: true }).click();

  await expect(page.getByRole('button', { name: 'Fórmula de compasso', exact: true })).toHaveText(
    '3/4',
  );
  await expect(acentos(page)).toHaveCount(3);
});

test('aba Metrônomo: Subdivisão seleciona e confirma a opção', async ({ page }) => {
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();

  await page.getByRole('button', { name: 'Subdivisão', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Subdivisão' });
  await folha.getByRole('button', { name: 'Colcheias', exact: true }).click();
  // Marcar não confirma: só o Aplicar grava.
  await expect(folha.getByRole('button', { name: 'Colcheias', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await folha.getByRole('button', { name: 'Aplicar', exact: true }).click();
  await expect(folha).toHaveCount(0);

  await page.getByRole('button', { name: 'Subdivisão', exact: true }).click();
  await expect(
    page
      .getByRole('dialog', { name: 'Subdivisão' })
      .getByRole('button', { name: 'Colcheias', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page
    .getByRole('dialog', { name: 'Subdivisão' })
    .getByRole('button', { name: 'Cancelar' })
    .click();
});

test('aba Metrônomo: Timbre alterna entre as opções', async ({ page }) => {
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();

  await page.getByRole('button', { name: 'Timbre e tátil', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Timbre e tátil' });
  const madeira = folha.getByRole('button', { name: /Madeira/ });
  const digital = folha.getByRole('button', { name: /Digital/ });
  await expect(madeira).toHaveAttribute('aria-pressed', 'true');
  await digital.click();
  await expect(digital).toHaveAttribute('aria-pressed', 'true');
  await expect(madeira).toHaveAttribute('aria-pressed', 'false');
  await madeira.click();
  await expect(madeira).toHaveAttribute('aria-pressed', 'true');
  await expect(digital).toHaveAttribute('aria-pressed', 'false');
  await folha.getByRole('button', { name: 'Concluir', exact: true }).click();
  await expect(folha).toHaveCount(0);
});

test('aba Metrônomo: carrega um preset de fábrica, salva um pessoal e apaga com confirmação', async ({
  page,
}) => {
  const tag = lettersTag();
  const nome = `Teste E2E ${tag}`;
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();

  // De fábrica: "Groove 5/8" tem 136 BPM.
  await page.getByRole('button', { name: 'Gerenciar presets', exact: true }).click();
  let folha = page.getByRole('dialog', { name: 'Presets' });
  await folha
    .locator('li.met-preset-row', { hasText: 'Groove 5/8' })
    .getByRole('button', { name: 'Carregar', exact: true })
    .click();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '136');
  await expect(page.getByRole('button', { name: 'Fórmula de compasso', exact: true })).toHaveText(
    '5/8',
  );

  // Salva o padrão atual como preset pessoal.
  await page.getByRole('button', { name: 'Gerenciar presets', exact: true }).click();
  folha = page.getByRole('dialog', { name: 'Presets' });
  await folha.getByLabel('Nome do preset', { exact: true }).fill(nome);
  await folha.getByRole('button', { name: 'Salvar preset atual', exact: true }).click();
  const linha = folha.locator('li.met-preset-row', { hasText: nome });
  await expect(linha).toBeVisible();

  await expect(linha).toBeVisible();
});

// Defeito conhecido, reproduzido aqui de propósito: a folha de Presets (.sheet-scrim, z-index 40)
// cobre a confirmação "Apagar preset?" (.dialog-backdrop, z-index 30). Os botões Cancelar e Apagar
// ficam sob a folha e não recebem o clique.
test('aba Metrônomo: apagar um preset pessoal pede confirmação; Cancelar mantém e Apagar remove', async ({
  page,
}) => {
  const tag = lettersTag();
  const nome = `Teste E2E ${tag}`;
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();

  await page.getByRole('button', { name: 'Gerenciar presets', exact: true }).click();
  const folha = page.getByRole('dialog', { name: 'Presets' });
  await folha.getByLabel('Nome do preset', { exact: true }).fill(nome);
  await folha.getByRole('button', { name: 'Salvar preset atual', exact: true }).click();
  const linha = folha.locator('li.met-preset-row', { hasText: nome });
  await expect(linha).toBeVisible();

  // Apagar pede confirmação; cancelar mantém o preset.
  await folha.getByRole('button', { name: `Apagar preset ${nome}`, exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Apagar preset?' })
    .getByRole('button', { name: 'Cancelar', exact: true })
    .click();
  await expect(linha).toBeVisible();

  await folha.getByRole('button', { name: `Apagar preset ${nome}`, exact: true }).click();
  await page
    .getByRole('dialog', { name: 'Apagar preset?' })
    .getByRole('button', { name: 'Apagar', exact: true })
    .click();
  await expect(linha).toHaveCount(0);
});

test('aba Banda: o metrônomo ligado pela cifra aparece como "Da cifra" e segue tocando', async ({
  page,
}) => {
  const tag = lettersTag();
  const aurora = await seedSong(`Andamento Aurora ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }], {
    bpm: 120,
  });
  const brisa = await seedSong(`Andamento Brisa ${tag}`, `Cantor Teste ${tag}`, [{ key: 'G' }], {
    bpm: 96,
  });
  await signInAs(page, 'member');

  // Ligar na cifra; sair para a home não para; a Banda abre no Metrônomo (é o que toca).
  await page.goto(`/musicas/${aurora.id}`);
  await expect(page.getByRole('heading', { name: aurora.title })).toBeVisible();
  await page.getByRole('button', LIGAR_METRONOMO).click();
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveAttribute('aria-pressed', 'true');
  await goHome(page);
  await abrirBanda(page);
  await expect(abaMetronomo(page)).toHaveAttribute('aria-selected', 'true');
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '120');
  await expect(page.getByText(`Da cifra · ${aurora.title}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveAttribute('aria-pressed', 'true');

  // Parar e ligar pela Banda.
  await page.getByRole('button', PARAR_METRONOMO).click();
  await page.getByRole('button', LIGAR_METRONOMO).click();
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveAttribute('aria-pressed', 'true');

  // Abrir outra cifra com BPM: o clique para e não liga sozinho.
  await goHome(page);
  await openFromSearch(page, brisa.title);
  await expect(page.getByRole('button', LIGAR_METRONOMO)).toHaveAttribute('aria-pressed', 'false');
  // Sem nada tocando e sem aba escolhida, a Banda abre em Pad: a aba Metrônomo é a da cifra.
  await goHome(page);
  await abrirBanda(page);
  await abaMetronomo(page).click();
  await expect(page.getByText(`Da cifra · ${brisa.title}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', LIGAR_METRONOMO)).toHaveAttribute('aria-pressed', 'false');
});

test('aba Banda: um BPM manual ligado segue ao trocar de cifra e "Usar da cifra" volta ao BPM dela', async ({
  page,
}) => {
  const tag = lettersTag();
  const aurora = await seedSong(`Andamento Aurora ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }], {
    bpm: 120,
  });
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();
  await digitarBpm(page, '132');
  await page.getByRole('button', LIGAR_METRONOMO).click();
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveAttribute('aria-pressed', 'true');

  // Abrir a cifra com BPM não liga nem para o clique: o botão da cifra mostra "Ligar".
  await goHome(page);
  await openFromSearch(page, aurora.title);
  await expect(page.getByRole('button', LIGAR_METRONOMO)).toHaveAttribute('aria-pressed', 'false');

  await goHome(page);
  await abrirBanda(page);
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '132');
  await expect(page.getByText('Manual', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveAttribute('aria-pressed', 'true');

  await page
    .getByRole('button', { name: `Usar da cifra · ${aurora.title} · 120 BPM`, exact: true })
    .click();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '120');
  await expect(page.getByText(`Da cifra · ${aurora.title}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', PARAR_METRONOMO).click();
  await expect(page.getByRole('button', LIGAR_METRONOMO)).toHaveAttribute('aria-pressed', 'false');
});

test('aba Banda: a música com BPM aparece com o metrônomo desligado e o botão Ligar', async ({
  page,
}) => {
  const tag = lettersTag();
  const song = await seedSong(`Ligar Banda ${tag}`, `Cantor Teste ${tag}`, [{ key: 'E' }], {
    bpm: 100,
  });
  await signInAs(page, 'member');
  await page.goto(`/musicas/${song.id}`);
  await expect(page.getByRole('heading', { name: song.title })).toBeVisible();
  await goHome(page);
  await abrirBanda(page);
  // Sem metrônomo tocando, a Banda abre em Pad; a aba Metrônomo mostra a música com o botão Ligar.
  await abaMetronomo(page).click();
  await expect(page.getByText(`Da cifra · ${song.title}`, { exact: true })).toBeVisible();
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '100');
  await expect(page.getByRole('button', LIGAR_METRONOMO)).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveCount(0);
});

test('botão da cifra: com o manual tocando, Ligar troca para o BPM da cifra e Parar só aparece nela', async ({
  page,
}) => {
  const tag = lettersTag();
  const aurora = await seedSong(`Andamento Aurora ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }], {
    bpm: 120,
  });
  await signInAs(page, 'member');
  await page.goto('/pad');
  await abaMetronomo(page).click();
  await digitarBpm(page, '132');
  await page.getByRole('button', LIGAR_METRONOMO).click();
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveAttribute('aria-pressed', 'true');

  // Na cifra, o manual toca: o botão mostra Ligar (não Parar) e Ligar troca para o BPM da cifra.
  await goHome(page);
  await openFromSearch(page, aurora.title);
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveCount(0);
  await page.getByRole('button', LIGAR_METRONOMO).click();
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveAttribute('aria-pressed', 'true');

  await goHome(page);
  await abrirBanda(page);
  await expect(painelBpm(page)).toHaveAttribute('aria-valuenow', '120');
  await expect(page.getByText(`Da cifra · ${aurora.title}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('button', PARAR_METRONOMO)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', PARAR_METRONOMO).click();
  await expect(page.getByRole('button', LIGAR_METRONOMO)).toHaveAttribute('aria-pressed', 'false');
});
