import {
  expect,
  openSession,
  promoteToMember,
  registerVisitor,
  shot,
  signInAs,
  signInWithPopup,
  test,
} from './fixtures/app';
import { lettersTag } from './fixtures/names';

// Um único teste, em ordem: o E2E compartilha o emulador (workers: 1).
test('admin cria uma escala; membro vê a lista, a aba Minha Escala e nenhum botão de criar', async ({
  page,
  browser,
}, testInfo) => {
  const musico = await registerVisitor('musico');
  await promoteToMember(browser, testInfo, musico);
  // Título único por execução: mobile e desktop compartilham o emulador e as escalas
  // criadas não são apagadas entre execuções (sem cascata, decisão do módulo).
  const titulo = `Culto de domingo ${lettersTag()}`;

  await signInAs(page, 'admin');
  await page.goto('/agenda');
  await expect(page.getByRole('heading', { name: 'Escala', exact: true })).toBeVisible();
  // Barra inferior escopada: "Agenda" é o nome da aba interna da própria tela (não muda).
  const barra = page.getByRole('navigation', { name: 'Principal' });
  await expect(barra.getByRole('link', { name: 'Escala' })).toHaveAttribute('aria-current', 'page');

  await page.getByRole('button', { name: '＋ Nova escala' }).click();
  await page.getByLabel('Título').fill(titulo);
  await page.getByLabel('Data').fill('2026-12-27');
  await page.getByLabel('Horário').fill('19:30');
  await page.getByRole('button', { name: 'Criar escala' }).click();
  const card = page.locator('.agenda-card').filter({ hasText: titulo });
  await expect(card.getByText(titulo, { exact: true })).toBeVisible();
  await expect(card.getByText('Domingo · 19:30')).toBeVisible();
  await expect(card.getByText('Sem repertório')).toBeVisible();
  await shot(page, testInfo, 'agenda-1-criada');

  // Aba Minha Escala: estado fixo nesta entrega
  await page.getByRole('link', { name: 'Minha Escala' }).click();
  await expect(page.getByText('Nenhuma escala ainda.')).toBeVisible();

  // Membro: sessão própria (o admin continua logado na sua), vê a escala e não vê o botão de criar
  const membro = await openSession(browser, testInfo);
  try {
    await signInWithPopup(membro.page, musico);
    await membro.page.goto('/agenda');
    await expect(
      membro.page.locator('.agenda-card').filter({ hasText: titulo }).getByText(titulo, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(membro.page.getByRole('button', { name: '＋ Nova escala' })).toHaveCount(0);
    await expect(membro.page.getByRole('link', { name: 'Minha indisponibilidade' })).toBeVisible();
    await expect(membro.page.getByRole('link', { name: 'Funções da escala' })).toHaveCount(0);
    await shot(membro.page, testInfo, 'agenda-2-membro');
  } finally {
    await membro.context.close();
  }
});
