import type { Page } from '@playwright/test';
import {
  expect,
  openSession,
  promoteToMember,
  registerVisitor,
  shot,
  signInWithPopup,
  test,
} from './fixtures/app';
import { deleteRole, seedRole } from './fixtures/emulator';
import { lettersTag } from './fixtures/names';

const title = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });
const nav = (page: Page) => page.getByRole('navigation', { name: 'Principal' });
const WELCOME = 'Tudo do louvor em um só app';

async function expectNoSidewaysScroll(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
}

// O Haja Luz dos testes nasce sem funções; sem nenhuma, o passo das funções é pulado.
const tag = lettersTag();
const ROLE = { id: `violao-${tag.toLowerCase()}`, name: `Violão ${tag}` };
test.beforeAll(() => seedRole(ROLE.id, ROLE.name));
test.afterAll(() => deleteRole(ROLE.id));

test('membro novo vai das boas-vindas ao próximo culto, uma só vez por conta', async ({
  page,
  browser,
}, testInfo) => {
  const person = await registerVisitor('onboarding');
  await promoteToMember(browser, testInfo, person);

  await signInWithPopup(page, person, 'onboarding');
  await expectNoSidewaysScroll(page);
  await shot(page, testInfo, 'onboarding-1-boas-vindas');

  await page.getByRole('button', { name: 'Começar' }).click();
  await expect(title(page, 'O que você faz?')).toBeFocused();
  const mine = page.getByRole('checkbox', { name: ROLE.name });
  await mine.check();
  await expectNoSidewaysScroll(page);
  await shot(page, testInfo, 'onboarding-2-funcoes');

  // Fechar no meio retoma no mesmo passo.
  await page.reload();
  await expect(title(page, 'O que você faz?')).toBeVisible();
  await mine.check();
  await page.getByRole('button', { name: 'Continuar' }).click();

  // O passo dos avisos só existe onde o aparelho permite.
  const next = title(page, 'Seu próximo culto');
  await expect(next.or(title(page, 'Fique sabendo'))).toBeVisible();
  if (!(await next.isVisible())) {
    await shot(page, testInfo, 'onboarding-3-avisos');
    await page.getByRole('button', { name: 'Agora não' }).click();
  }
  await expect(next).toBeVisible();
  // Só chega aqui depois de o servidor aceitar a gravação das funções.
  await expect(page.getByText(ROLE.name)).toBeVisible();
  await expectNoSidewaysScroll(page);
  await shot(page, testInfo, 'onboarding-4-proximo-culto');
  await page.getByRole('button', { name: 'Ir para o app' }).click();
  await expect(nav(page)).toBeVisible();

  // Outro aparelho, a mesma conta: não volta.
  const other = await openSession(browser, testInfo);
  try {
    await signInWithPopup(other.page, person, 'nav-only');
    await expect(title(other.page, WELCOME)).toHaveCount(0);
  } finally {
    await other.context.close();
  }
});

test('Pular leva ao app em um toque, e recarregar não traz o onboarding de volta', async ({
  page,
  browser,
}, testInfo) => {
  const person = await registerVisitor('onboarding-pular');
  await promoteToMember(browser, testInfo, person);
  await signInWithPopup(page, person, 'onboarding');
  await page.getByRole('button', { name: 'Pular' }).click();
  await expect(nav(page)).toBeVisible();
  await page.reload();
  await expect(nav(page)).toBeVisible();
  await expect(title(page, WELCOME)).toHaveCount(0);
});
