import {
  expect,
  expectRole,
  LABEL,
  promoteToMember,
  registerVisitor,
  requestHajaluzAccess,
  shot,
  signInToAccessScreen,
  signInWithPopup,
  test,
} from './fixtures/app';
import { seedSetlist, seedSong, todayInSaoPaulo } from './fixtures/emulator';
import { lettersTag } from './fixtures/names';

const ACCESS_HEADING = 'Escolha seu ministério';
const PRINCIPAL = /^Principal$/;

// Any App route a visitor could type or follow (#126 criterion 1): none may open for them.
const appRoutes = (songId: string) => [
  '/',
  '/agenda',
  '/pad',
  '/mais',
  `/musicas/${songId}`,
  '/repertorios/inexistente',
  '/nova',
  '/pessoas',
  '/estatisticas',
  '/importar',
];

test('visitor sees only the access screen until an admin releases the account', async ({
  page,
  browser,
}, testInfo) => {
  const tag = lettersTag();
  const song = await seedSong(`Sol da Manha ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }]);
  const person = await registerVisitor(`visitante-${tag.toLowerCase()}`);

  // Criterion 8: no Firestore or Storage call may fail with a permission error before the
  // access screen. Collected from the first navigation of this page on.
  const permissionProblems: string[] = [];
  page.on('console', (message) => {
    if (/permission|permiss[aã]o|insufficient/i.test(message.text())) {
      permissionProblems.push(`console ${message.type()}: ${message.text()}`);
    }
  });
  page.on('response', (response) => {
    const url = response.url();
    if (/localhost:(8080|9199)/.test(url) && response.status() === 403) {
      permissionProblems.push(`HTTP ${response.status()}: ${url}`);
    }
  });

  // Criteria 1 and 8: the entry screen (Escolha seu ministério), with the account e-mail and Sair;
  // no navigation.
  await signInToAccessScreen(page, person);
  await expect(page.locator('.entry-footer-email')).toHaveText(person.email);
  await expect(page.getByRole('button', { name: 'Sair' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: PRINCIPAL })).toHaveCount(0);
  await shot(page, testInfo, 'visitor-1-access');

  // Criterion 1: every route, typed or from a direct link, falls on the same screen.
  for (const path of appRoutes(song.id)) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: ACCESS_HEADING })).toBeVisible();
    await expect(page.getByRole('navigation', { name: PRINCIPAL })).toHaveCount(0);
    // A busca de músicas não aparece; a de ministério (tela de entrada) é a única permitida.
    await expect(
      page.getByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }),
    ).toHaveCount(0);
    await expect(page.getByRole('searchbox', { name: 'Buscar ministério' })).toBeVisible();
  }
  await shot(page, testInfo, 'visitor-2-direct-link');
  expect(permissionProblems, permissionProblems.join('\n')).toEqual([]);

  // Sair works from the access screen and returns to the login screen.
  await page.getByRole('button', { name: 'Sair' }).click();
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible();
  await expect(page.getByRole('heading', { name: ACCESS_HEADING })).toHaveCount(0);

  // Criterion 6: an admin releases the account in Pessoas; the person enters again and sees the app.
  await promoteToMember(browser, testInfo, person);
  await signInWithPopup(page, person);
  await expectRole(page, LABEL.member);
  await expect(page.getByRole('heading', { name: ACCESS_HEADING })).toHaveCount(0);
  // Membro comum não cadastra música: a prova de acesso é o selo e a busca abaixo.
  await page.getByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }).fill(song.title);
  await expect(page.locator('a.list-main', { hasText: song.title })).toBeVisible();
  await shot(page, testInfo, 'visitor-3-released-member');
});

test('visitor on a setlist link lands on the access screen, not the setlist', async ({
  page,
}, testInfo) => {
  const tag = lettersTag();
  const song = await seedSong(`Aurora ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }]);
  const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [{ songId: song.id, key: 'C' }]);
  const person = await registerVisitor(`visitante-rep-${tag.toLowerCase()}`);

  await signInToAccessScreen(page, person);
  await page.goto(`/repertorios/${id}`);
  await expect(page.getByRole('heading', { name: ACCESS_HEADING })).toBeVisible();
  await expect(page.getByText(song.title)).toHaveCount(0);
  await shot(page, testInfo, 'visitor-4-setlist-link');
});

test('visitor asks to join Haja Luz, sees "Pedido enviado" and can cancel the request', async ({
  page,
}, testInfo) => {
  const person = await registerVisitor('visitante-pedido');
  await signInToAccessScreen(page, person);
  await requestHajaluzAccess(page);
  await expect(page.getByRole('button', { name: 'Cancelar pedido' })).toBeVisible();
  await shot(page, testInfo, 'visitor-5-request-sent');

  await page.getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect(page.getByRole('heading', { name: ACCESS_HEADING })).toBeVisible();
  await expect(page.getByText('Pedido enviado', { exact: true })).toHaveCount(0);
});
