import { expect, test, type Page } from '@playwright/test';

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
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 0.98 });
    await expect(page.getByRole('link', { name: 'Quero no meu ministério' })).toBeInViewport({
      ratio: 0.98,
    });
    await expect(page.locator('.hero__text').getByText('Sem propagandas.')).toBeInViewport({
      ratio: 0.98,
    });
    for (const name of FUNCTIONS) {
      await expect(page.getByRole('tab', { name })).toBeInViewport({ ratio: 0.98 });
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
  await expect(page.getByText(/não mostra anúncios/)).toBeVisible();
});

/** Leva a página a um ponto do capítulo (0 = começo, 1 = fim). */
const scrollInto = (page: Page, scene: string, progress: number) =>
  page.evaluate(
    ([name, p]) => {
      const box = document.querySelector(`.chapter[data-scene="${name}"]`)!.getBoundingClientRect();
      const top = box.top + window.scrollY + p * (box.height - window.innerHeight);
      window.scrollTo({ top, behavior: 'instant' });
    },
    [scene, progress] as const,
  );

test('rolar conta a história no celular, e voltar desfaz', async ({ page }) => {
  await page.goto('/conhecer/');
  await scrollInto(page, 'escala', 0.03);
  await expect(page.locator('#presenca')).toHaveText('Pendente');
  await scrollInto(page, 'escala', 0.8);
  await expect(page.locator('#presenca')).toHaveText('Confirmado');
  await expect(page.locator('#repetidas')).toBeInViewport();
  // O que não coube na tela do aparelho aparece antes do fim do capítulo.
  await scrollInto(page, 'escala', 0.97);
  await expect(page.locator('#repetir')).toBeInViewport({ ratio: 0.95 });
  await scrollInto(page, 'repertorio', 0.9);
  await expect(page.locator('#painel-repertorio .songs li').last()).toHaveCSS('opacity', '1');
  await scrollInto(page, 'cifra', 0.3);
  await expect(page.getByRole('radio', { name: 'A', exact: true })).toBeChecked();
  await expect(page.locator('#folha')).toContainText('E/G#');
  // A pessoa também mexe: o toque vale até o próximo passo da rolagem.
  // Toque na posição: `check()` pode rolar a página antes, e a rolagem muda o passo.
  const key = (await page.getByRole('radio', { name: 'E', exact: true }).boundingBox())!;
  await page.mouse.click(key.x + key.width / 2, key.y + key.height / 2);
  await expect(page.locator('#folha')).toContainText('B/D#');
  // O aviso do ensaio só chega depois do pad, já no metrônomo, e sai antes do fim.
  for (const progress of [0.1, 0.5, 0.95]) {
    await scrollInto(page, 'pad', progress);
    await expect(page.locator('#historia')).toHaveAttribute('data-scene', 'pad');
    await expect(page.locator('.push')).toBeHidden();
  }
  await scrollInto(page, 'metronomo', 0.03);
  await expect(page.locator('#historia')).toHaveAttribute('data-scene', 'metronomo');
  await expect(page.locator('.push')).toBeHidden();
  await scrollInto(page, 'metronomo', 0.4);
  await expect(page.locator('.push')).toHaveCSS('opacity', '1');
  await expect(page.locator('#tempos .on')).toHaveCount(1);
  await scrollInto(page, 'metronomo', 0.8);
  await expect(page.locator('.push')).toBeHidden();
  await scrollInto(page, 'escala', 0.03);
  await expect(page.locator('#presenca')).toHaveText('Pendente');
});

test('tocar numa função leva ao capítulo dela', async ({ page }) => {
  await page.goto('/conhecer/');
  await page.getByRole('tab', { name: 'Pad' }).click();
  await expect(page.getByRole('heading', { name: /O ambiente certo/ })).toBeInViewport();
  await expect(page.locator('#historia')).toHaveAttribute('data-scene', 'pad');
});

test('tocar em Repertório já mostra os louvores', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/conhecer/');
  await page.getByRole('tab', { name: 'Repertório' }).click();
  await expect(page.locator('#painel-repertorio .songs li').first()).toHaveCSS('opacity', '1');
  await page.getByRole('tab', { name: 'Metrônomo' }).click();
  await expect(page.locator('#tocar')).toBeInViewport({ ratio: 0.95 });
});

for (const height of [580, 640, 700]) {
  test(`teclado em 360x${height}: mostra o controle que não coube, sem andar a história`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height });
    await page.goto('/conhecer/');
    await page.getByRole('tab', { name: 'Escala' }).press('Enter');
    await expect(page.locator('#historia')).toHaveAttribute('data-scene', 'escala');
    const before = await page.evaluate(() => window.scrollY);
    for (const id of ['painel-escala', 'confirmar', 'repetir']) {
      await page.keyboard.press('Tab');
      await expect(page.locator(`#${id}`)).toBeFocused();
    }
    await expect(page.locator('#repetir')).toBeInViewport({ ratio: 0.95 });
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  });
}

test('girar o aparelho não deixa a demonstração deslocada', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto('/conhecer/');
  await scrollInto(page, 'escala', 0.97);
  await expect(page.locator('#painel-escala')).not.toHaveCSS('translate', /^(none|0px)$/);
  await page.setViewportSize({ width: 640, height: 360 });
  await expect(page.locator('#painel-escala')).toHaveCSS('translate', 'none');
});

test('o pad toca um trecho de verdade, baixado só depois do toque', async ({ page }) => {
  const clips: number[] = [];
  page.on('response', (response) => {
    if (response.url().includes('pad-demo')) clips.push(response.status());
  });
  await page.goto('/conhecer/');
  await page.getByRole('tab', { name: 'Pad' }).click();
  await expect(page.getByRole('button', { name: 'Tocar pad' })).toBeAttached();
  expect(clips).toEqual([]);
  // Toque na posição, como no dedo: `click()` rola a página por conta própria e pode mudar de capítulo.
  const tone = page.locator('#pads').getByText('A', { exact: true });
  let last = -1;
  await expect
    .poll(async () => {
      const before = last;
      last = (await tone.boundingBox())!.y;
      return last - before;
    })
    .toBe(0);
  const box = (await tone.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect.poll(() => clips).toEqual([200]);
  await expect(page.getByRole('button', { name: 'Parar pad' })).toBeAttached();
  await expect(page.locator('#pad-erro')).toBeEmpty();
  // Um pequeno arrasto para cima não sai do capítulo nem cala o pad.
  await page.evaluate(() => window.scrollBy({ top: -60, behavior: 'instant' }));
  await page.waitForTimeout(300);
  await expect(page.locator('#historia')).toHaveAttribute('data-scene', 'pad');
  await expect(page.locator('#tocar-pad')).toHaveText('Parar pad');
  await page.getByRole('tab', { name: 'Metrônomo' }).click();
  await expect(page.locator('#tocar-pad')).toHaveText('Tocar pad');
});

test('canal de som travado: o pad abre outro e toca', async ({ page }) => {
  // Imita o iPhone: o primeiro canal diz "running", mas o relógio não anda.
  await page.addInitScript(() => {
    const Real = window.AudioContext;
    let count = 0;
    window.AudioContext = class extends Real {
      constructor() {
        super();
        count += 1;
        document.documentElement.dataset.channels = String(count);
        if (count === 1) Object.defineProperty(this, 'currentTime', { get: () => 0 });
      }
    };
  });
  await page.goto('/conhecer/');
  await page.getByRole('tab', { name: 'Pad' }).press('Enter');
  await page.locator('#tocar-pad').press('Enter');
  await expect(page.locator('#tocar-pad')).toHaveText('Parar pad');
  expect(Number(await page.locator('html').getAttribute('data-channels'))).toBeGreaterThanOrEqual(
    2,
  );
  await expect(page.locator('#pad-erro')).toBeEmpty();
});

test('tela baixa: página corrida, sem celular preso', async ({ page }) => {
  await page.setViewportSize({ width: 740, height: 360 });
  await page.goto('/conhecer/');
  await expect(page.locator('html')).not.toHaveClass(/pinned/);
  await page.getByRole('tab', { name: 'Cifra' }).click();
  await expect(page.locator('#folha')).toBeVisible();
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('mostra a escala e o texto, sem controles mortos', async ({ page }) => {
    await page.goto('/conhecer/');
    await expect(page.getByText('Confirmado', { exact: true }).first()).toBeVisible();
    await expect(page.locator('.tabs')).toBeHidden();
    await expect(page.getByRole('heading', { name: 'A banda no mesmo tempo.' })).toBeVisible();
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
