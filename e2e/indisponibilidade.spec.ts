import {
  expect,
  promoteToMember,
  registerVisitor,
  shot,
  signInWithPopup,
  test,
} from './fixtures/app';

// Um único teste, em ordem: o E2E compartilha o emulador (workers: 1).
test('membro registra, vê a lista ordenada, repete a data e remove', async ({
  page,
  browser,
}, testInfo) => {
  // Membro comum (não admin) é o caso que a especificação quer provar.
  const musico = await registerVisitor('musico');
  await promoteToMember(browser, testInfo, musico);

  // Login do visitante recém-promovido: a conta é a criada acima, não uma conta fixa (signInAs não serve aqui).
  await signInWithPopup(page, musico);
  // Entrada pela URL: sem entrada visível até a #194 (D1).
  await page.goto('/agenda/indisponibilidade');
  await expect(
    page.getByRole('heading', { name: 'Minha indisponibilidade', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Nenhuma indisponibilidade registrada')).toBeVisible();

  // Registrar uma data (segunda-feira: o rótulo é calculado)
  await page.getByRole('button', { name: '+ Nova indisponibilidade' }).click();
  await expect(page.getByLabel('Músico')).toHaveValue(musico.name);
  await page.getByLabel('Data').fill('2026-12-21');
  await page.getByLabel('Motivo (opcional)').fill('Viagem');
  await page.getByRole('button', { name: 'Registrar' }).click();
  await expect(page.getByText('seg · 21/12/2026')).toBeVisible();
  await expect(page.getByText('Viagem', { exact: true })).toBeVisible();
  await shot(page, testInfo, 'indisponibilidade-1-registrada');

  // Mesma data de novo: erro no campo, a folha continua aberta
  await page.getByRole('button', { name: '+ Nova indisponibilidade' }).click();
  await page.getByLabel('Data').fill('2026-12-21');
  await page.getByRole('button', { name: 'Registrar' }).click();
  await expect(page.getByText('Você já registrou indisponibilidade nessa data.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // Remover direto, sem confirmação
  await page.getByRole('button', { name: 'Remover indisponibilidade de seg · 21/12/2026' }).click();
  await expect(page.getByText('seg · 21/12/2026')).toHaveCount(0);
  await shot(page, testInfo, 'indisponibilidade-2-removida');
});
