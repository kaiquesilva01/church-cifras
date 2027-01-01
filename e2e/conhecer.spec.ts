import { expect, test } from '@playwright/test';

const FUNCTIONS = ['Escala', 'Repertório', 'Cifra', 'Pad', 'Metrônomo'];

for (const [width, height] of [
  [320, 640],
  [360, 640],
  [390, 844],
  [768, 1024],
  [1440, 900],
] as const) {
  test(`landing page em ${width}x${height}: promessa, ação e funções sem rolar`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/conhecer/');
    await expect(page.getByRole('tab', { name: 'Escala' })).toBeVisible();
    for (const name of FUNCTIONS) {
      await page.getByRole('tab', { name }).click();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, name).toBe(0);
    }
    // 320 px é o piso de zoom: ali só não pode haver rolagem lateral.
    if (width === 320) return;
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('link', { name: 'Quero no meu ministério' })).toBeInViewport({
      ratio: 1,
    });
    await expect(page.locator('.hero').getByText('Sem propagandas.')).toBeInViewport({ ratio: 1 });
    for (const name of FUNCTIONS) {
      await expect(page.getByRole('tab', { name })).toBeInViewport({ ratio: 1 });
    }
  });
}

test('a landing page não carrega o app, e "Entrar" leva ao login', async ({ page }) => {
  const scripts: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'script') scripts.push(request.url());
  });
  await page.goto('/conhecer/');
  await expect(page.getByRole('tab', { name: 'Escala' })).toBeVisible();
  expect(scripts.join(' ')).not.toMatch(/firebase|bootstrap|index-/);
  await page.getByRole('link', { name: 'Entrar' }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: /Entrar com Google/ })).toBeVisible();
});

test('/conhecer#perguntas abre nas perguntas', async ({ page }) => {
  await page.goto('/conhecer/#perguntas');
  await expect(page.getByRole('heading', { name: 'Perguntas e respostas' })).toBeInViewport();
  await page.getByText('Tem propagandas?').click();
  await expect(page.getByText(/mantido pela assinatura/)).toBeVisible();
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('mostra a escala e o texto, sem controles mortos', async ({ page }) => {
    await page.goto('/conhecer/');
    await expect(page.getByText('Confirmado', { exact: true })).toBeVisible();
    await expect(page.locator('.tabs')).toBeHidden();
    await expect(page.locator('#confirmar')).toBeHidden();
  });
});

test.describe('com o app já instalado', () => {
  test.use({ serviceWorkers: 'allow' });
  test('/conhecer abre a landing page, não o app', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
      .toBe(true);
    // Sem a barra, quem redireciona é o Hosting; o `vite preview` não faz isso.
    for (const path of ['/conhecer/', '/conhecer/?origem=teste']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toContainText('ministério de louvor');
    }
  });
});
