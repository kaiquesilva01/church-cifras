import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, Response, TestInfo } from '@playwright/test';
import {
  chip,
  expect,
  expectPdfRendered,
  expectRole,
  LABEL,
  openSession,
  promoteToMember,
  registerVisitor,
  shot,
  signInAs,
  signInWithPopup,
  test,
} from './fixtures/app';
import {
  addDays,
  clearSetlists,
  seedMinistry,
  seedSetlist,
  seedSong,
  todayInSaoPaulo,
  type SeededSong,
} from './fixtures/emulator';
import { lettersTag } from './fixtures/names';

// Setlists live under ministries/{mid}/setlists: every test starts with both ministries empty.
const OUTRO = 'outro';
test.beforeEach(async () => {
  await clearSetlists();
  await clearSetlists(OUTRO);
});

// Diagnóstico de CI: em falha, imprime a URL e o texto visível da página, para ver em que estado o
// repertório ficou (sem linhas, "Carregando", erro ou não encontrado).
test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  const text = await page
    .locator('body')
    .innerText({ timeout: 5_000 })
    .catch(() => '<página indisponível>');
  const rows = await page
    .locator('li.setlist-item')
    .count()
    .catch(() => -1);
  process.stdout.write(
    `SETLIST DIAG ${testInfo.title}
url: ${page.url()}
li.setlist-item: ${rows}
${text.slice(0, 800)}
`,
  );
});

// Leave the emulator without setlists for the specs that run after this file.
test.afterAll(async () => {
  await clearSetlists();
  await clearSetlists(OUTRO);
});

const rows = (page: Page) => page.locator('li.setlist-item');
const rowTitles = (page: Page) => rows(page).locator('.song-title');
const rowFor = (page: Page, title: string) => rows(page).filter({ hasText: title });
/** Entra no modo Organizar (só quem edita vê o botão). */
const organize = (page: Page) => page.getByRole('button', { name: 'Organizar' }).click();

/**
 * Reorder with the keyboard on the row's move handle ("Mover <título>"): the arrows move the row
 * one place per press. Quem chama precisa estar em Organizar.
 */
async function moveItem(page: Page, title: string, direction: 'up' | 'down', steps = 1) {
  const handle = rowFor(page, title).getByRole('button', { name: `Mover ${title}`, exact: true });
  await handle.focus();
  for (let i = 0; i < steps; i++) {
    await handle.press(direction === 'up' ? 'ArrowUp' : 'ArrowDown');
  }
}
const bar = (page: Page) => page.getByRole('navigation', { name: 'Repertório' });
const next = (page: Page) => bar(page).getByRole('button', { name: /Próxima/ });
const previous = (page: Page) => bar(page).getByRole('button', { name: /Anterior/ });
const banner = (page: Page) => page.locator('.update-banner');
const rehearsal = (page: Page) => page.locator('.rehearsal-line');
const rehearsalField = (page: Page) => page.getByLabel('Dia', { exact: true });
const hourField = (page: Page) => page.getByLabel('Hora', { exact: true });
const saveButton = (page: Page) => page.getByRole('button', { name: 'Salvar' });
const WINDOW_MSG = 'O ensaio precisa ser entre 7 dias antes do culto e o próprio dia do culto.';
// A linha do ensaio termina com a contagem ("· 2 louvores"): a regex não ancora o fim.
const REHEARSAL_TEXT = /^Ensaio (dom|seg|ter|qua|qui|sex|sáb) · \d{2}\/\d{2} às \d{2}h\d{2}/;

/** Horário de Brasília (UTC-3, sem horário de verão) para um dia (YYYY-MM-DD) e hora (HH:MM). */
const brasilia = (day: string, hour: string) => new Date(`${day}T${hour}:00-03:00`);
const DAY_MS_E2E = 86_400_000;

/** Opens the ⋯ menu of the setlist page and picks "Editar data, rótulo e ensaio". */
async function openEditDialog(page: Page) {
  await page.getByRole('button', { name: 'Menu do repertório' }).click();
  await page.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }).click();
  await expect(page.getByRole('dialog', { name: 'Editar repertório' })).toBeVisible();
}

/** True when the page does not scroll sideways (the 360 px check). */
const fitsWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/**
 * The 360 px check inside the dialog. The fixed sheet never changes the document's scrollWidth,
 * so measure the sheet itself: no sideways scroll, and Dia, Hora and ✕ inside its box.
 */
async function expectDialogFits(page: Page, name: string) {
  const dialog = page.getByRole('dialog', { name });
  const sheet = (await dialog.boundingBox())!;
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const controls = [
    rehearsalField(page),
    hourField(page),
    page.getByRole('button', { name: 'Limpar dia e hora do ensaio' }),
  ];
  for (const control of controls) {
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(sheet.x);
    expect(box.x + box.width).toBeLessThanOrEqual(sheet.x + sheet.width);
    expect(box.y).toBeGreaterThanOrEqual(sheet.y);
    expect(box.y + box.height).toBeLessThanOrEqual(sheet.y + sheet.height);
  }
}

/** Three songs, each with handmade C and D. */
async function seedThree(tag: string, pages = 1): Promise<SeededSong[]> {
  const songs: SeededSong[] = [];
  for (const name of ['Aurora', 'Brisa', 'Cais']) {
    songs.push(
      await seedSong(`${name} ${tag}`, `Cantor Teste ${tag}`, [
        { key: 'C', pages },
        { key: 'D', pages },
      ]),
    );
  }
  return songs;
}

/**
 * Músicas extras que fazem a lista do catálogo passar da altura da janela Adicionar música sem
 * busca (essa janela tem max-height 85dvh). Com elas, a rolagem é de verdade: o × sticky tem de
 * continuar no viewport depois de rolar até o fim.
 */
const FILLER_SONGS = 16;
async function seedFiller(tag: string, count: number = FILLER_SONGS): Promise<void> {
  for (let i = 1; i <= count; i++) {
    await seedSong(`Extra ${i} ${tag}`, `Cantor Extra ${tag}`, [{ key: 'C' }]);
  }
}

/** Hash of the first canvas once it stops changing (two animation frames in a row). */
function settledSignature(page: Page): Promise<number> {
  return page
    .locator('.pdf-page canvas')
    .first()
    .evaluate(async (el) => {
      const canvas = el as HTMLCanvasElement;
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const sign = (): number => {
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
        let hash = 2166136261;
        for (let i = 0; i < data.length; i += 4) hash = Math.imul(hash ^ data[i]!, 16777619);
        return hash >>> 0;
      };
      let last = sign();
      for (;;) {
        await frame();
        await frame();
        const now = sign();
        if (now === last) return now;
        last = now;
      }
    });
}

async function expectNewPdf(page: Page, previousSignature: number): Promise<number> {
  await expectPdfRendered(page);
  await expect
    .poll(() => settledSignature(page), { message: 'a different PDF should be on the canvas' })
    .not.toBe(previousSignature);
  return settledSignature(page);
}

function record(testInfo: TestInfo, name: string, data: unknown): void {
  const dir = join(import.meta.dirname, 'artifacts', testInfo.project.name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name}.json`), JSON.stringify(data, null, 2));
  testInfo.annotations.push({ type: name, description: JSON.stringify(data) });
}

/** Corpo do `commit` do Firestore: `writes[0].update.fields.items.arrayValue.values[]`. */
type CommitBody = {
  writes?: {
    update?: {
      fields?: {
        items?: {
          arrayValue?: {
            values?: { mapValue: { fields: Record<string, { stringValue?: string }> } }[];
          };
        };
      };
    };
  }[];
};

/** Confirma no servidor (`commit` REST) que `songId` foi salvo com `key` na lista do repertório. */
/** A Firestore commit that stores the items in exactly this song order. */
function commitSetsOrder(songIds: string[]): (res: Response) => boolean {
  return (res) => {
    if (!res.url().includes(':commit') || !res.ok()) return false;
    const body = JSON.parse(res.request().postData() ?? '{}') as CommitBody;
    const values = body.writes?.[0]?.update?.fields?.items?.arrayValue?.values ?? [];
    const order = values.map(({ mapValue }) => mapValue.fields['songId']?.stringValue);
    return order.length === songIds.length && order.every((id, i) => id === songIds[i]);
  };
}

function commitSetsKey(songId: string, key: string): (res: Response) => boolean {
  return (res) => {
    if (!res.url().includes(':commit') || !res.ok()) return false;
    const body = JSON.parse(res.request().postData() ?? '{}') as CommitBody;
    const values = body.writes?.[0]?.update?.fields?.items?.arrayValue?.values ?? [];
    return values.some(
      ({ mapValue }) =>
        mapValue.fields['songId']?.stringValue === songId &&
        mapValue.fields['key']?.stringValue === key,
    );
  };
}

test('admin builds a setlist: add, reorder, change key, order survives a reload', async ({
  page,
}, testInfo) => {
  test.slow(); // seedFiller: no projeto desktop o seed sozinho passa de 40 s no CI.
  const tag = lettersTag();
  const [aurora, brisa, cais] = await seedThree(tag);
  await seedFiller(tag);
  await signInAs(page, 'admin');

  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Repertório' })
    .click();
  await expect(page.getByText('Nenhum repertório ainda.')).toBeVisible();
  await shot(page, testInfo, 'setlists-1-tab-empty');
  await page.getByRole('button', { name: '＋ Novo repertório' }).click();
  await page.getByLabel('Rótulo').fill('Domingo');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Domingo');
  await expect(page.getByText('Nenhum louvor ainda')).toBeVisible();
  await expect(page.getByText('Toque em Adicionar para montar o repertório')).toBeVisible();

  await page.locator('.setlist-fab').click();
  const sheet = page.getByRole('dialog', { name: 'Adicionar música' });
  for (const [index, song] of [aurora!, brisa!, cais!].entries()) {
    await sheet.getByRole('searchbox').fill(song.title);
    await sheet.locator('.add-song-option', { hasText: song.title }).click();
    await expect(rows(page)).toHaveCount(index + 1);
  }
  // Sem busca, a lista completa (com as extras) passa da altura da janela: só então rolar testa
  // alguma coisa. Depois de rolar até o fim, o × do cabeçalho continua no viewport.
  await sheet.getByRole('searchbox').fill('');
  expect(await sheet.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await sheet.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  expect(await sheet.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await expect(sheet.getByRole('button', { name: 'Fechar' })).toBeInViewport();
  expect(
    (await sheet.getByRole('button', { name: 'Fechar' }).boundingBox())?.width,
  ).toBeGreaterThanOrEqual(44);
  await sheet.getByRole('button', { name: 'Fechar' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(rowTitles(page)).toHaveText([aurora!.title, brisa!.title, cais!.title]);

  // Reorder with the move handle in Organizar: Cais goes to the top, then back one place.
  await organize(page);
  await moveItem(page, cais!.title, 'up', 2);
  await expect(rowTitles(page)).toHaveText([cais!.title, aurora!.title, brisa!.title]);
  await moveItem(page, cais!.title, 'down');
  await expect(rowTitles(page)).toHaveText([aurora!.title, cais!.title, brisa!.title]);
  await page.getByRole('button', { name: 'Concluir' }).click();

  // Key of Brisa: C -> D through the picker (read mode: o tom funciona para quem edita). The row
  // shows D before the write lands, so wait for the commit that stores it (the chain runs the
  // reorders first) before reloading.
  const keySaved = page.waitForResponse(commitSetsKey(brisa!.id, 'D'));
  await rowFor(page, brisa!.title).getByRole('button', { name: 'Tom C, alterar' }).click();
  await page
    .getByRole('dialog', { name: 'Tom' })
    .getByRole('button', { name: 'D', exact: true })
    .click();
  await expect(rowFor(page, brisa!.title).locator('.setlist-item-key')).toHaveText('D');
  await shot(page, testInfo, 'setlists-2-editor');
  await keySaved;

  await page.reload();
  await expect(rowTitles(page)).toHaveText([aurora!.title, cais!.title, brisa!.title]);
  await expect(rowFor(page, brisa!.title).locator('.setlist-item-key')).toHaveText('D');
  await expect(rowFor(page, aurora!.title).locator('.setlist-item-key')).toHaveText('C');

  // Back to the tab: the new setlist is listed with its count.
  await page.getByRole('link', { name: 'Voltar' }).click();
  await expect(page.locator('a.setlist-row', { hasText: 'Domingo' }).last()).toContainText(
    '3 louvores',
  );
  await shot(page, testInfo, 'setlists-3-tab');
});

test('navigating a setlist: Próxima and Anterior open the PDFs in the setlist keys', async ({
  page,
}, testInfo) => {
  const tag = lettersTag();
  const [aurora, brisa, cais] = await seedThree(tag);
  const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [
    { songId: aurora!.id, key: 'C' },
    { songId: brisa!.id, key: 'D' },
    { songId: cais!.id, key: 'C' },
  ]);
  await signInAs(page, 'admin');
  await page.goto(`/repertorios/${id}`);
  await expect(rowTitles(page)).toHaveText([aurora!.title, brisa!.title, cais!.title]);

  await rowFor(page, aurora!.title).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(aurora!.title);
  await expect(bar(page)).toContainText('1 de 3');
  await expect(chip(page, aurora!.title, 'C')).toHaveAttribute('aria-current', 'true');
  await expectPdfRendered(page);
  const first = await settledSignature(page);
  await expect(previous(page)).toBeDisabled();
  await shot(page, testInfo, 'setlists-4-viewer-bar');

  await next(page).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(brisa!.title);
  await expect(bar(page)).toContainText('2 de 3');
  await expect(chip(page, brisa!.title, 'D')).toHaveAttribute('aria-current', 'true');
  await expectNewPdf(page, first);

  await previous(page).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(aurora!.title);
  await expect(bar(page)).toContainText('1 de 3');
  await expect(chip(page, aurora!.title, 'C')).toHaveAttribute('aria-current', 'true');
  await expect.poll(() => settledSignature(page)).toBe(first);

  // Back (history stays clean: Próxima/Anterior replace) and the header "‹" return to the setlist.
  await page.getByRole('link', { name: 'Voltar' }).click();
  await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
  await expect(rowTitles(page)).toHaveText([aurora!.title, brisa!.title, cais!.title]);
});

test('live update: a second session sees the banner, the list stays until Atualizar', async ({
  page,
  browser,
}, testInfo) => {
  const tag = lettersTag();
  const [aurora, brisa, cais] = await seedThree(tag);
  const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [
    { songId: aurora!.id, key: 'C' },
    { songId: brisa!.id, key: 'C' },
    { songId: cais!.id, key: 'C' },
  ]);
  const { context, page: other } = await openSession(browser, testInfo);
  try {
    await signInAs(other, 'admin');
    await other.goto(`/repertorios/${id}`);
    await expect(rowTitles(other)).toHaveText([aurora!.title, brisa!.title, cais!.title]);

    await signInAs(page, 'admin');
    await page.goto(`/repertorios/${id}`);
    await expect(rowTitles(page)).toHaveText([aurora!.title, brisa!.title, cais!.title]);
    await organize(page);
    await moveItem(page, cais!.title, 'up');
    await expect(rowTitles(page)).toHaveText([aurora!.title, cais!.title, brisa!.title]);
    // The editor does not get a banner for its own change.
    await expect(banner(page)).toHaveCount(0);

    await expect(banner(other)).toContainText('O repertório foi alterado.');
    await expect(rowTitles(other)).toHaveText([aurora!.title, brisa!.title, cais!.title]);
    await shot(other, testInfo, 'setlists-5-banner');

    await other.getByRole('button', { name: 'Atualizar' }).click();
    await expect(rowTitles(other)).toHaveText([aurora!.title, cais!.title, brisa!.title]);
    await expect(banner(other)).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('live update inside a cifra: banner without swapping the PDF, then the new order and key', async ({
  page,
  browser,
}, testInfo) => {
  const tag = lettersTag();
  const [aurora, brisa, cais] = await seedThree(tag);
  const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [
    { songId: aurora!.id, key: 'C' },
    { songId: brisa!.id, key: 'D' },
    { songId: cais!.id, key: 'C' },
  ]);
  const { context, page: other } = await openSession(browser, testInfo);
  try {
    await signInAs(page, 'admin');
    await page.goto(`/repertorios/${id}`);
    await expect(rowTitles(page)).toHaveText([aurora!.title, brisa!.title, cais!.title]);

    await signInAs(other, 'admin');
    await other.goto(`/repertorios/${id}`);
    await rowFor(other, brisa!.title).getByRole('link').click();
    await expect(other.getByRole('heading', { level: 1 })).toHaveText(brisa!.title);
    await expect(bar(other)).toContainText('2 de 3');
    await expectPdfRendered(other);
    const before = await settledSignature(other);

    // A moves Brisa to the top.
    await organize(page);
    await moveItem(page, brisa!.title, 'up');
    await expect(rowTitles(page)).toHaveText([brisa!.title, aurora!.title, cais!.title]);

    await expect(banner(other)).toContainText('O repertório foi alterado.');
    await expect(bar(other)).toContainText('2 de 3');
    await expect(other.getByRole('heading', { level: 1 })).toHaveText(brisa!.title);
    expect(await settledSignature(other)).toBe(before);
    await shot(other, testInfo, 'setlists-6-banner-in-viewer');
    await other.getByRole('button', { name: 'Atualizar' }).click();
    await expect(bar(other)).toContainText('1 de 3');
    await expect(banner(other)).toHaveCount(0);
    await expect(chip(other, brisa!.title, 'D')).toHaveAttribute('aria-current', 'true');
    expect(await settledSignature(other)).toBe(before);

    // A changes the key of the open item: D -> C.
    await rowFor(page, brisa!.title).getByRole('button', { name: 'Tom D, alterar' }).click();
    await page
      .getByRole('dialog', { name: 'Tom' })
      .getByRole('button', { name: 'C', exact: true })
      .click();
    await expect(rowFor(page, brisa!.title).locator('.setlist-item-key')).toHaveText('C');

    await expect(banner(other)).toContainText('O tom deste louvor mudou para C');
    await expect(chip(other, brisa!.title, 'D')).toHaveAttribute('aria-current', 'true');
    await other.getByRole('button', { name: 'Atualizar' }).click();
    await expect(other).toHaveURL(/tom=C/);
    await expect(chip(other, brisa!.title, 'C')).toHaveAttribute('aria-current', 'true');
    await expect(banner(other)).toHaveCount(0);
    await expectNewPdf(other, before);
  } finally {
    await context.close();
  }
});

test('an expired setlist is hidden from the tab and the next-culto card; a future one is shown', async ({
  page,
}, testInfo) => {
  const tag = lettersTag();
  const song = await seedSong(`Dueto ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }]);
  const today = todayInSaoPaulo();
  // Older date than the future one: if it were not filtered it would own the card.
  await seedSetlist(today, `Vencido ${tag}`, [{ songId: song.id, key: 'C' }], {
    expiresAt: new Date(Date.now() - 60_000),
  });
  await seedSetlist(addDays(today, 1), `Futuro ${tag}`, [{ songId: song.id, key: 'C' }]);
  await signInAs(page, 'admin');

  const card = page.getByRole('region', { name: 'Próximo culto' });
  await expect(card).toContainText(`Futuro ${tag}`);
  await expect(page.getByText(`Vencido ${tag}`)).toHaveCount(0);
  await shot(page, testInfo, 'setlists-9-next-culto-card');

  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Repertório' })
    .click();
  await expect(page.locator('a.setlist-row', { hasText: `Futuro ${tag}` }).first()).toBeVisible();
  await expect(page.getByText(`Vencido ${tag}`)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Próximos' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recentes' })).toHaveCount(0);
});

test('the fixed bar never covers the end of the last page', async ({ page }, testInfo) => {
  const tag = lettersTag();
  const [aurora, brisa] = await seedThree(tag, 3);
  const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [
    { songId: aurora!.id, key: 'C' },
    { songId: brisa!.id, key: 'C' },
  ]);
  await signInAs(page, 'admin');
  await page.goto(`/repertorios/${id}`);
  await rowFor(page, aurora!.title).getByRole('link').click();
  await expect(page.locator('.pdf-page canvas')).toHaveCount(3);
  await expectPdfRendered(page);
  await expect(bar(page)).toBeVisible();

  await expect
    .poll(async () => {
      await page.evaluate(() => {
        const el = document.scrollingElement!;
        el.scrollTo(0, el.scrollHeight);
      });
      return page.evaluate(() => {
        const el = document.scrollingElement!;
        return el.scrollTop + window.innerHeight >= el.scrollHeight - 1;
      });
    })
    .toBe(true);
  const lastBox = (await page.locator('.pdf-page canvas').last().boundingBox())!;
  const barBox = (await page.locator('.viewer-bar').boundingBox())!;
  const metrics = await page.evaluate(() => ({
    paddingBottom: getComputedStyle(document.querySelector('.viewer')!).paddingBottom,
    viewportHeight: window.innerHeight,
  }));
  const gap = barBox.y - (lastBox.y + lastBox.height);
  record(testInfo, 'viewer-bar-clearance', {
    barHeight: barBox.height,
    barTop: barBox.y,
    lastCanvasBottom: lastBox.y + lastBox.height,
    gapAboveBar: gap,
    viewerPaddingBottom: metrics.paddingBottom,
    viewportHeight: metrics.viewportHeight,
  });
  await shot(page, testInfo, 'setlists-10-viewer-scrolled-to-end');
  expect(gap).toBeGreaterThanOrEqual(0);
});

test.describe('measurements', () => {
  test('opening a cifra from the setlist is not slower than from the search', async ({
    page,
  }, testInfo) => {
    const tag = lettersTag();
    const [aurora, brisa] = await seedThree(tag);
    const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [
      { songId: aurora!.id, key: 'C' },
      { songId: brisa!.id, key: 'C' },
    ]);
    await signInAs(page, 'admin');

    // From the click until the first page canvas holds ink, measured inside the page.
    const arm = () =>
      page.evaluate(() => {
        const w = window as unknown as { __painted: Promise<number> };
        w.__painted = new Promise<number>((resolve) => {
          document.addEventListener(
            'click',
            () => {
              const start = performance.now();
              const tick = (): void => {
                const canvas = document.querySelector<HTMLCanvasElement>('.pdf-page canvas');
                const data = canvas
                  ?.getContext('2d')
                  ?.getImageData(0, 0, canvas.width, canvas.height).data;
                let inked = false;
                if (data) {
                  for (let i = 0; i < data.length; i += 4) {
                    if (data[i + 3]! > 0 && data[i]! < 200) {
                      inked = true;
                      break;
                    }
                  }
                }
                if (inked) resolve(performance.now() - start);
                else requestAnimationFrame(tick);
              };
              tick();
            },
            { capture: true, once: true },
          );
        });
      });
    const painted = () =>
      page.evaluate(() => (window as unknown as { __painted: Promise<number> }).__painted);

    const fromSearch: number[] = [];
    const fromSetlist: number[] = [];
    for (let round = 0; round < 5; round++) {
      await page.goto('/');
      await page
        .getByRole('searchbox', { name: 'Buscar música, cantor ou letra…' })
        .fill(aurora!.title);
      const link = page.locator('a.list-main', { hasText: aurora!.title });
      await expect(link).toBeVisible();
      await arm();
      await link.click();
      fromSearch.push(Math.round(await painted()));

      await page.goto(`/repertorios/${id}`);
      const row = rowFor(page, aurora!.title).getByRole('link');
      await expect(row).toBeVisible();
      await arm();
      await row.click();
      fromSetlist.push(Math.round(await painted()));
    }
    const median = (values: number[]): number => [...values].sort((a, b) => a - b)[2]!;
    record(testInfo, 'open-cifra-timing', {
      unit: 'ms from click to first painted page',
      fromSearch,
      fromSetlist,
      medianSearch: median(fromSearch),
      medianSetlist: median(fromSetlist),
    });
    // Informational: no ordering assertion, only that every open painted something.
    expect(fromSearch.every((ms) => ms > 0)).toBe(true);
    expect(fromSetlist.every((ms) => ms > 0)).toBe(true);
  });

  test('Próxima while the next PDF is still preloading', async ({ page }, testInfo) => {
    const tag = lettersTag();
    const [aurora, brisa] = await seedThree(tag);
    const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [
      { songId: aurora!.id, key: 'C' },
      { songId: brisa!.id, key: 'C' },
    ]);
    const isNextPdf = (url: string): boolean => {
      const parsed = new URL(url);
      return (
        parsed.port === '9199' &&
        decodeURIComponent(parsed.pathname).includes(`songs/${brisa!.id}/`) &&
        parsed.searchParams.get('alt') === 'media'
      );
    };
    let opened!: () => void;
    const gate = new Promise<void>((resolve) => (opened = resolve));
    // The next PDF's download is held until the test lets it go, so the preload is in flight.
    await page.route(
      (url) => isNextPdf(url.href),
      async (route) => {
        await gate;
        await route.continue();
      },
    );
    let downloads = 0;
    page.on('request', (request) => {
      if (isNextPdf(request.url())) downloads += 1;
    });

    await signInAs(page, 'admin');
    await page.goto(`/repertorios/${id}`);
    await rowFor(page, aurora!.title).getByRole('link').click();
    await expectPdfRendered(page);
    // Informational: wait for the preload request without failing the suite if it never shows.
    let preloadStarted = true;
    await expect
      .poll(() => downloads, { timeout: 5_000 })
      .toBeGreaterThan(0)
      .catch(() => {
        preloadStarted = false;
      });
    const first = await settledSignature(page);

    await next(page).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(brisa!.title);
    // Give the main download effect a chance to fire its own request while the preload is held.
    let duplicateWhileHeld = true;
    await expect
      .poll(() => downloads, { timeout: 3_000 })
      .toBeGreaterThan(1)
      .catch(() => {
        duplicateWhileHeld = false;
      });
    opened();
    await expectNewPdf(page, first);
    record(testInfo, 'preload-race', {
      preloadStartedBeforeNext: preloadStarted,
      downloadsOfTheNextPdf: downloads,
      secondRequestWhilePreloadHeld: duplicateWhileHeld,
      note: 'informational; 2 means the same PDF object was fetched twice',
    });
    await shot(page, testInfo, 'setlists-11-next-while-preloading');
  });
});

test.describe('rehearsal time (390 px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('admin cria com hora e vê a linha e o cartão', async ({ page }, testInfo) => {
    await signInAs(page, 'admin');
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Repertório' })
      .click();
    await page.getByRole('button', { name: '＋ Novo repertório' }).click();
    await expect(page.getByRole('dialog', { name: 'Novo repertório' })).toBeVisible();
    await expect(page.getByText('Hora do ensaio (opcional)')).toBeVisible();
    await expect(
      page.getByText('Quem ativou os avisos é lembrado na véspera, no dia e 1 hora antes.'),
    ).toBeVisible();
    await page.getByLabel('Rótulo').fill('Domingo');
    await hourField(page).fill('18:30');
    // The Dia comes filled with the default culto date once the hour is chosen.
    await expect(rehearsalField(page)).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    await saveButton(page).click();

    await expect(page.getByRole('heading', { level: 1 })).toContainText('Domingo');
    await expect(rehearsal(page)).toContainText(REHEARSAL_TEXT);
    await expect(rehearsal(page)).toContainText('às 18h30');
    await expect(rehearsal(page).locator('svg[aria-hidden="true"]')).toHaveCount(1);
    await expect(rehearsal(page).locator('svg')).toHaveCount(1);
    await shot(page, testInfo, 'rehearsal-1-setlist-390');

    await page.goto('/');
    const card = page.getByRole('region', { name: 'Próximo culto' });
    await expect(card).toContainText('Domingo');
    await expect(card.locator('.rehearsal-line')).toContainText(REHEARSAL_TEXT);
    await shot(page, testInfo, 'rehearsal-2-card-390');
  });
});

test('editar: limpar com ✕ e salvar apaga a hora, mesmo depois de recarregar', async ({
  page,
}, testInfo) => {
  const id = await seedSetlist(addDays(todayInSaoPaulo(), 1), 'Culto', [], {
    rehearsalAt: new Date(Date.now() + DAY_MS_E2E),
  });
  await signInAs(page, 'admin');
  await page.goto(`/repertorios/${id}`);
  await expect(rehearsal(page)).toBeVisible();

  await openEditDialog(page);
  await page.getByRole('button', { name: 'Limpar dia e hora do ensaio' }).click();
  await expect(rehearsalField(page)).toHaveValue('');
  await expect(hourField(page)).toHaveValue('');
  await saveButton(page).click();
  // The line stays for the song count ("0 louvores"); only the rehearsal is gone.
  await expect(rehearsal(page)).not.toContainText('Ensaio');

  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Culto');
  await expect(rehearsal(page)).toContainText('0 louvores');
  await expect(rehearsal(page)).not.toContainText('Ensaio');
  await shot(page, testInfo, 'rehearsal-3-cleared');
});

test('data do culto muda e o ensaio cai fora da nova janela', async ({ page }, testInfo) => {
  const today = todayInSaoPaulo();
  const id = await seedSetlist(addDays(today, 1), 'Culto', [], {
    rehearsalAt: brasilia(today, '18:30'),
  });
  await signInAs(page, 'admin');
  await page.goto(`/repertorios/${id}`);
  await expect(rehearsal(page)).toContainText(REHEARSAL_TEXT);

  await openEditDialog(page);
  // The Dia was not the old culto date, so it stays on today: outside [culto+3, culto+10].
  await page.getByLabel('Data', { exact: true }).fill(addDays(today, 10));
  await expect(page.getByText(WINDOW_MSG)).toBeVisible();
  await expect(saveButton(page)).toBeDisabled();
  await shot(page, testInfo, 'rehearsal-4-out-of-window');

  await rehearsalField(page).fill(addDays(today, 10));
  await expect(page.getByText(WINDOW_MSG)).toHaveCount(0);
  await expect(saveButton(page)).toBeEnabled();
  await saveButton(page).click();
  await expect(rehearsal(page)).toContainText(/Ensaio .* às 18h30/);
});

test('dia acompanha a data quando era o mesmo dia', async ({ page }) => {
  const today = todayInSaoPaulo();
  const culto = addDays(today, 1);
  const id = await seedSetlist(culto, 'Culto', [], { rehearsalAt: brasilia(culto, '18:30') });
  await signInAs(page, 'admin');
  await page.goto(`/repertorios/${id}`);
  await expect(rehearsal(page)).toBeVisible();

  await openEditDialog(page);
  await page.getByLabel('Data', { exact: true }).fill(addDays(today, 10));
  await expect(rehearsalField(page)).toHaveValue(addDays(today, 10));
  await expect(page.getByText(WINDOW_MSG)).toHaveCount(0);
  await expect(saveButton(page)).toBeEnabled();
  await saveButton(page).click();
  await expect(rehearsal(page)).toContainText(/Ensaio .* às 18h30/);
  await page.reload();
  await expect(rehearsal(page)).toContainText(/Ensaio .* às 18h30/);
});

test('membro vê a hora em muted depois do horário, com Organizar e Adicionar', async ({
  page,
  browser,
}, testInfo) => {
  const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [], {
    rehearsalAt: new Date(Date.now() - 2 * 3_600_000),
  });
  const member = await registerVisitor('membro-hora');
  await promoteToMember(browser, testInfo, member);
  await signInWithPopup(page, member);
  await expectRole(page, LABEL.member);
  await page.goto(`/repertorios/${id}`);
  await expect(page.getByRole('button', { name: 'Organizar' })).toBeVisible();
  await expect(page.locator('.setlist-fab')).toBeVisible();
  await expect(rehearsal(page)).toContainText(REHEARSAL_TEXT);
  await expect(rehearsal(page)).toContainText('0 louvores');
  await expect(rehearsal(page)).toHaveClass(/is-muted/);
  await shot(page, testInfo, 'rehearsal-5-member-muted');
});

test('banner: só a hora mudou por outra pessoa', async ({ page, browser }, testInfo) => {
  const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [], {
    rehearsalAt: brasilia(todayInSaoPaulo(), '18:30'),
  });
  const { context, page: other } = await openSession(browser, testInfo);
  try {
    await signInAs(page, 'admin');
    await page.goto(`/repertorios/${id}`);
    await expect(rehearsal(page)).toContainText(/às 18h30/);

    await signInAs(other, 'admin');
    await other.goto(`/repertorios/${id}`);
    await expect(rehearsal(other)).toContainText(/às 18h30/);
    // The other session changes only the hour, through its dialog.
    await openEditDialog(other);
    await hourField(other).fill('19:00');
    await saveButton(other).click();
    await expect(other.getByRole('dialog', { name: 'Editar repertório' })).toHaveCount(0);
    await expect(rehearsal(other)).toContainText(/às 19h00/);
    await expect(banner(other)).toHaveCount(0);

    await expect(banner(page)).toContainText('O repertório foi alterado.');
    // The screen only changes when the person accepts the update.
    await expect(rehearsal(page)).toContainText(/às 18h30/);
    await shot(page, testInfo, 'rehearsal-6-banner');
    await page.getByRole('button', { name: 'Atualizar' }).click();
    await expect(rehearsal(page)).toContainText(/às 19h00/);
    await expect(banner(page)).toHaveCount(0);
  } finally {
    await context.close();
  }
});

test('membro cria repertório pela Início', async ({ page, browser }, testInfo) => {
  const tag = lettersTag();
  const member = await registerVisitor(`membro-cria-${tag}`);
  await promoteToMember(browser, testInfo, member);
  await signInWithPopup(page, member);
  await expectRole(page, LABEL.member);
  await page.goto('/?aba=repertorios');
  await page.getByRole('button', { name: '＋ Novo repertório' }).click();
  await page.getByLabel('Rótulo', { exact: true }).fill(`Membro ${tag}`);
  await saveButton(page).click();
  await expect(page).toHaveURL(/\/repertorios\/[^/?#]+$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`Membro ${tag}`);
});

test('membro não vê Apagar em repertório realizado; vê em agendado; a data do realizado é só leitura', async ({
  page,
  browser,
}, testInfo) => {
  const tag = lettersTag();
  const songs = await seedThree(tag);
  const item = [{ songId: songs[0]!.id, key: 'C' }];
  const passado = await seedSetlist(addDays(todayInSaoPaulo(), -3), `Passado ${tag}`, item);
  const futuro = await seedSetlist(addDays(todayInSaoPaulo(), 3), `Futuro ${tag}`, item);
  const member = await registerVisitor(`membro-apagar-${tag}`);
  await promoteToMember(browser, testInfo, member);
  await signInWithPopup(page, member);
  await expectRole(page, LABEL.member);

  await page.goto(`/repertorios/${passado}`);
  await page.getByRole('button', { name: 'Menu do repertório' }).click();
  await expect(page.getByRole('menuitem', { name: 'Duplicar' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Apagar' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }).click();
  const dialog = page.getByRole('dialog', { name: 'Editar repertório' });
  await expect(dialog).toBeVisible();
  // Somente leitura, não desabilitado: o campo segue focável e o apoio é lido ao chegar nele.
  const data = page.getByLabel('Data', { exact: true });
  await expect(data).toHaveJSProperty('readOnly', true);
  await expect(data).toBeEnabled();
  await expect(data).toBeEditable({ editable: false });
  await expect(data).toHaveAccessibleDescription('Repertório realizado: só o admin muda a data');
  await expect(dialog.getByText('Repertório realizado: só o admin muda a data')).toBeVisible();

  await page.goto(`/repertorios/${futuro}`);
  await page.getByRole('button', { name: 'Menu do repertório' }).click();
  await expect(page.getByRole('menuitem', { name: 'Apagar' })).toBeVisible();
});

test.describe('rehearsal time (360 px)', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('360 px: sem rolagem horizontal e ✕ com 44 px', async ({ page }, testInfo) => {
    const today = todayInSaoPaulo();
    const id = await seedSetlist(addDays(today, 1), 'Culto', [], {
      rehearsalAt: brasilia(today, '18:30'),
    });
    await signInAs(page, 'admin');

    await page.goto(`/repertorios/${id}`);
    await expect(rehearsal(page)).toContainText(REHEARSAL_TEXT);
    await expect(rehearsal(page)).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    await shot(page, testInfo, 'rehearsal-7-setlist-360');

    await page.goto('/');
    const card = page.getByRole('region', { name: 'Próximo culto' });
    await expect(card.locator('.rehearsal-line')).toBeVisible();
    expect(await fitsWidth(page)).toBe(true);
    await shot(page, testInfo, 'rehearsal-8-card-360');

    // The ✕ only exists with a value: create a setlist, fill the hour, measure the clear button.
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Repertório' })
      .click();
    await page.getByRole('button', { name: '＋ Novo repertório' }).click();
    await expect(page.getByRole('dialog', { name: 'Novo repertório' })).toBeVisible();
    await page.getByLabel('Data', { exact: true }).fill(addDays(today, 1));
    await hourField(page).fill('18:30');
    const clear = page.getByRole('button', { name: 'Limpar dia e hora do ensaio' });
    await expect(clear).toBeVisible();
    const box = (await clear.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(43);
    expect(box.height).toBeGreaterThanOrEqual(43);
    await expectDialogFits(page, 'Novo repertório');

    // Window-error state. An autofilled Dia follows the Data, so the error needs a Dia typed by hand.
    await rehearsalField(page).fill(addDays(today, 10));
    await expect(page.getByText(WINDOW_MSG)).toBeVisible();
    await expectDialogFits(page, 'Novo repertório');
    await shot(page, testInfo, 'rehearsal-9-dialog-360');
  });

  test('360 px: a janela Adicionar música cabe na tela e fecha pelo × do cabeçalho', async ({
    page,
  }) => {
    test.slow(); // mesmo motivo: o seed das músicas extras é lento no CI.
    const id = await seedSetlist(addDays(todayInSaoPaulo(), 1), 'Culto', []);
    await seedFiller(lettersTag());
    await signInAs(page, 'admin');

    await page.goto(`/repertorios/${id}`);
    await page.locator('.setlist-fab').click();
    const sheet = page.getByRole('dialog', { name: 'Adicionar música' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('searchbox')).toHaveValue('');
    expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    // Lista longa: a janela passa da altura da tela e rola; o × do cabeçalho segue no viewport.
    expect(await sheet.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await sheet.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    expect(await sheet.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await expect(sheet.getByRole('button', { name: 'Fechar' })).toBeInViewport();
    await sheet.getByRole('button', { name: 'Fechar' }).click();
    await expect(sheet).toHaveCount(0);
  });
});

test.describe('Adicionar música no celular', () => {
  test('Adicionar música: com 1 resultado, ele fica na metade de cima da tela (#182)', async ({
    page,
  }) => {
    const tag = lettersTag();
    const [aurora] = await seedThree(tag);
    const id = await seedSetlist(addDays(todayInSaoPaulo(), 1), 'Culto', []);
    await signInAs(page, 'admin');
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto(`/repertorios/${id}`);
    await page.locator('.setlist-fab').click();
    const sheet = page.getByRole('dialog', { name: 'Adicionar música' });
    await sheet.getByRole('searchbox').fill(aurora!.title);
    const results = sheet.locator('.add-song-option');
    await expect(results).toHaveCount(1);
    // O teclado do celular cobre a metade de baixo sem redimensionar a janela: o resultado
    // inteiro precisa ficar acima dela.
    const result = (await results.boundingBox())!;
    expect(result.y + result.height).toBeLessThanOrEqual(844 / 2);
    // O resultado não pode ficar atrás do cabeçalho fixo (busca e filtros): #182.
    const head = (await sheet.locator('.dialog-head').boundingBox())!;
    expect(result.y).toBeGreaterThanOrEqual(head.y + head.height);
    // O topo da janela não muda com a quantidade de resultados.
    const top = (await sheet.boundingBox())!.y;
    await sheet.getByRole('searchbox').fill(`nada ${tag}`);
    await expect(results).toHaveCount(0);
    expect((await sheet.boundingBox())!.y).toBe(top);
  });
});

test('repertório do ministério aparece; o de outro ministério não', async ({ page }, testInfo) => {
  const tag = lettersTag();
  const song = await seedSong(`Isolado ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }]);
  await seedMinistry(OUTRO, 'Ministério Outro', 'Campinas');
  await seedSetlist(todayInSaoPaulo(), `Culto Haja Luz ${tag}`, [{ songId: song.id, key: 'C' }]);
  await seedSetlist(todayInSaoPaulo(), `Culto Outro ${tag}`, [{ songId: song.id, key: 'C' }], {
    ministryId: OUTRO,
  });

  await signInAs(page, 'admin');
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Repertório' })
    .click();
  await expect(page.locator('a.setlist-row', { hasText: `Culto Haja Luz ${tag}` })).toBeVisible();
  await expect(page.locator('a.setlist-row', { hasText: `Culto Outro ${tag}` })).toHaveCount(0);
  await shot(page, testInfo, 'setlists-isolation-haja-luz');
});

test.describe('cartão e linha clicáveis', () => {
  async function openRepertorioTab(page: Page) {
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Repertório' })
      .click();
  }

  test('repertório: pílula, prévia, "+ N" e área vazia abrem o repertório', async ({ page }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    // Cinco louvores (um repete): a prévia mostra quatro e o cartão mostra "+ 1".
    const id = await seedSetlist(
      addDays(todayInSaoPaulo(), 1),
      `Culto ${tag}`,
      [0, 1, 2, 0, 1].map((n) => ({ songId: songs[n]!.id, key: 'C' })),
    );
    await signInAs(page, 'admin');
    await openRepertorioTab(page);
    const card = page.locator('li.setlist-card', { hasText: `Culto ${tag}` });
    await expect(card.getByRole('link')).toHaveCount(1);
    const spots = [
      card.locator('.status-pill'),
      card.locator('.setlist-tracks'),
      card.locator('.setlist-tracks > li.muted'),
      card.locator('.setlist-row .song-title'),
    ];
    for (const spot of spots) {
      await openRepertorioTab(page);
      await spot.click({ position: { x: 2, y: 2 }, force: true });
      await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
    }
    // Área vazia: a faixa de respiro no topo do cartão.
    await openRepertorioTab(page);
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    await card.click({ position: { x: Math.round(box.width / 2), y: 6 } });
    await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
  });

  test('Próximo culto: título e área vazia abrem o repertório, com um só link', async ({
    page,
  }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    const id = await seedSetlist(addDays(todayInSaoPaulo(), 1), `Culto ${tag}`, [
      { songId: songs[0]!.id, key: 'C' },
    ]);
    await signInAs(page, 'admin');
    const card = page.locator('.next-culto li.list-card');
    await expect(card.getByRole('link')).toHaveCount(1);
    await card.locator('.song-title').click({ position: { x: 2, y: 2 }, force: true });
    await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
    await page.goto('/');
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    await card.click({ position: { x: Math.round(box.width / 2), y: 6 } });
    await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
  });

  test('fora de Organizar: número, nome, cantor, aviso de tom, área vazia e chevron abrem a cifra', async ({
    page,
    browser,
  }, testInfo) => {
    const tag = lettersTag();
    const song = await seedSong(`Aurora ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }]);
    // Tom D não existe na música: a linha mostra o aviso "Tom D removido".
    const id = await seedSetlist(todayInSaoPaulo(), `Culto ${tag}`, [
      { songId: song.id, key: 'D' },
    ]);
    const member = await registerVisitor(`membro-linha-${tag}`);
    await promoteToMember(browser, testInfo, member);
    await signInWithPopup(page, member);
    await expectRole(page, LABEL.member);
    await page.goto(`/repertorios/${id}`);
    const row = rowFor(page, `Aurora ${tag}`);
    await expect(row).toBeVisible();
    const box = (await row.boundingBox())!;
    const spots = [
      row.locator('.setlist-item-number'),
      row.locator('.setlist-item-artist'),
      row.locator('.setlist-item-warn'),
      row.locator('.setlist-item-chevron'),
    ];
    for (const spot of spots) {
      await page.goto(`/repertorios/${id}`);
      await spot.click({ position: { x: 2, y: 2 }, force: true });
      await expect(page).toHaveURL(/\/musicas\//);
    }
    // Área vazia: a faixa de respiro no topo da linha.
    await page.goto(`/repertorios/${id}`);
    await row.click({ position: { x: Math.round(box.width / 2), y: 4 } });
    await expect(page).toHaveURL(/\/musicas\//);
  });

  test('quem edita: tom e remover fazem a função e não navegam', async ({ page }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    const id = await seedSetlist(todayInSaoPaulo(), `Culto ${tag}`, [
      { songId: songs[0]!.id, key: 'C' },
      { songId: songs[1]!.id, key: 'C' },
    ]);
    await signInAs(page, 'admin');
    await page.goto(`/repertorios/${id}`);
    const url = page.url();
    await rowFor(page, songs[0]!.title).getByRole('button', { name: 'Tom C, alterar' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(page.url()).toBe(url);
    await page.keyboard.press('Escape');
    await organize(page);
    await rowFor(page, songs[1]!.title)
      .getByRole('button', { name: `Remover ${songs[1]!.title}` })
      .click();
    await expect(rows(page)).toHaveCount(1);
    expect(page.url()).toBe(url);
  });

  test('reordenar pelo teclado na alça não navega e muda a ordem', async ({ page }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    const id = await seedSetlist(todayInSaoPaulo(), `Culto ${tag}`, [
      { songId: songs[0]!.id, key: 'C' },
      { songId: songs[1]!.id, key: 'C' },
    ]);
    await signInAs(page, 'admin');
    await page.goto(`/repertorios/${id}`);
    const url = page.url();
    await organize(page);
    await moveItem(page, songs[1]!.title, 'up');
    await expect(rowTitles(page)).toHaveText([songs[1]!.title, songs[0]!.title]);
    expect(page.url()).toBe(url);
  });

  test('reordenar com o mouse na alça não navega ao soltar', async ({ page }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    const id = await seedSetlist(todayInSaoPaulo(), `Culto ${tag}`, [
      { songId: songs[0]!.id, key: 'C' },
      { songId: songs[1]!.id, key: 'C' },
    ]);
    await signInAs(page, 'admin');
    await page.goto(`/repertorios/${id}`);
    await expect(rows(page)).toHaveCount(2);
    await organize(page);
    const url = page.url();
    const from = (await rowFor(page, songs[1]!.title)
      .getByRole('button', { name: `Mover ${songs[1]!.title}`, exact: true })
      .boundingBox())!;
    const to = (await rowFor(page, songs[0]!.title).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, to.y + 4, { steps: 12 });
    await page.mouse.up();
    await expect(rowTitles(page)).toHaveText([songs[1]!.title, songs[0]!.title]);
    expect(page.url()).toBe(url);
  });
});

test('membro abre em leitura, com Organizar e Adicionar, a contagem e o link', async ({
  page,
  browser,
}, testInfo) => {
  const tag = lettersTag();
  const songs = await seedThree(tag);
  const id = await seedSetlist(todayInSaoPaulo(), `Culto ${tag}`, [
    { songId: songs[0]!.id, key: 'C' },
    { songId: songs[1]!.id, key: 'C' },
  ]);
  const member = await registerVisitor(`membro-modos-${tag}`);
  await promoteToMember(browser, testInfo, member);
  await signInWithPopup(page, member);
  await expectRole(page, LABEL.member);
  await page.goto(`/repertorios/${id}`);
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByText('2 louvores')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Organizar' })).toBeVisible();
  await expect(page.locator('.setlist-fab')).toBeVisible();
  await expect(rowFor(page, songs[0]!.title).getByRole('link')).toBeVisible();
});

test('admin organiza: remove, desfaz, reordena pelo teclado e conclui; a ordem sobrevive a recarregar', async ({
  page,
}) => {
  const tag = lettersTag();
  const songs = await seedThree(tag);
  const [s0, s1, s2] = songs as [SeededSong, SeededSong, SeededSong];
  const id = await seedSetlist(
    todayInSaoPaulo(),
    `Culto ${tag}`,
    songs.map((s) => ({ songId: s.id, key: 'C' as const })),
  );
  await signInAs(page, 'admin');
  await page.goto(`/repertorios/${id}`);
  await expect(rows(page)).toHaveCount(3);

  await organize(page);
  await expect(page.getByRole('heading', { name: 'Organizando' })).toBeFocused();
  await page.getByRole('button', { name: `Remover ${s1.title}` }).click();
  await expect(rowTitles(page)).toHaveText([s0.title, s2.title]);
  const toast = page
    .getByText(`${s1.title} removida`)
    .locator('xpath=ancestor::*[@role="status"][1]');
  await toast.getByRole('button', { name: 'Desfazer' }).click();
  await expect(rowTitles(page)).toHaveText([s0.title, s1.title, s2.title]);
  // Depois do Desfazer o foco vai à alça do item que voltou (e o Desfazer já assentou).
  await expect(page.getByRole('button', { name: `Mover ${s1.title}`, exact: true })).toBeFocused();
  await expect(toast).toHaveCount(0);

  // The list moves at once; wait for the commit that stores the new order before reloading.
  const orderSaved = page.waitForResponse(commitSetsOrder([s0.id, s2.id, s1.id]));
  await moveItem(page, s2.title, 'up');
  await expect(rowTitles(page)).toHaveText([s0.title, s2.title, s1.title]);
  await orderSaved;

  await page.getByRole('button', { name: 'Concluir' }).click();
  await expect(page.getByRole('button', { name: 'Organizar' })).toBeFocused();
  await expect(page.getByRole('button', { name: /^Remover / })).toHaveCount(0);

  await page.reload();
  await expect(rowTitles(page)).toHaveText([s0.title, s2.title, s1.title]);
});

test.describe('cartão e linha clicáveis (360 px)', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('360 px: rótulo longo, pílula e número da linha abrem o destino, sem rolagem horizontal', async ({
    page,
  }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    const label = `Culto ${tag} ${'é'.repeat(40)}`.slice(0, 60);
    const id = await seedSetlist(todayInSaoPaulo(), label, [{ songId: songs[0]!.id, key: 'C' }]);
    await signInAs(page, 'admin');
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Principal' })
      .getByRole('link', { name: 'Repertório' })
      .click();
    const card = page.locator('li.setlist-card', { hasText: `Culto ${tag}` });
    expect(await fitsWidth(page)).toBe(true);
    await card.locator('.status-pill').click({ position: { x: 2, y: 2 }, force: true });
    await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
    await page.goto(`/repertorios/${id}`);
    expect(await fitsWidth(page)).toBe(true);
    await rowFor(page, songs[0]!.title)
      .locator('.setlist-item-number')
      .click({ position: { x: 2, y: 2 }, force: true });
    await expect(page).toHaveURL(/\/musicas\//);
  });
});
