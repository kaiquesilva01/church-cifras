import {
  ADMIN,
  expect,
  expectRole,
  LABEL,
  registerVisitor,
  shot,
  signInToAccessScreen,
  signInWithPopup,
  test,
} from './fixtures/app';

test('admin signs in through the emulator popup and signs out', async ({ page }, testInfo) => {
  await signInWithPopup(page, ADMIN);
  await expectRole(page, LABEL.admin);
  await shot(page, testInfo, 'auth-admin-home');

  // Mais: the admin entries (Pessoas do ministério for the Haja Luz admin, Gestão for the app
  // admin) are there, and so is Sair.
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Mais' })
    .click();
  await expect(page.getByRole('link', { name: 'Pessoas do ministério' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Gestão' })).toBeVisible();
  await page.getByRole('button', { name: /Sair/ }).click();
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible();
});

test('login sem vínculo cai em "Escolha seu ministério", com a nota nova do login', async ({
  page,
}) => {
  await page.goto('/login');
  await expect(
    page.getByText(
      'Quem entra pela primeira vez escolhe o ministério e pede para entrar. Um admin aprova.',
    ),
  ).toBeVisible();

  const visitor = await registerVisitor('login-sem-vinculo');
  await signInToAccessScreen(page, visitor);
  await expect(page.getByRole('heading', { name: 'Escolha seu ministério' })).toBeVisible();
});

test('the login screen warms the popup resolver iframe before the click', async ({ page }) => {
  await page.goto('/login');
  const iframe = page.locator('iframe[src*="auth/iframe"]');
  await expect(iframe).toBeAttached();
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible();
});
