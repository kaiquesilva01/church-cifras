import {
  expect,
  promoteToMember,
  registerVisitor,
  shot,
  signInWithPopup,
  test,
} from './fixtures/app';

// Um único teste, em ordem: o E2E compartilha o emulador (workers: 1).
test('membro registra um dia e um período, edita, remove e desfaz', async ({
  page,
  browser,
}, testInfo) => {
  // Membro comum (não admin) é o caso que a especificação quer provar.
  const musico = await registerVisitor('musico');
  await promoteToMember(browser, testInfo, musico);

  // Login do visitante recém-promovido: a conta é a criada acima, não uma conta fixa (signInAs não serve aqui).
  await signInWithPopup(page, musico);
  await page.goto('/agenda/indisponibilidade');
  await expect(
    page.getByRole('heading', { name: 'Minha indisponibilidade', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Nenhuma data bloqueada')).toBeVisible();
  await shot(page, testInfo, 'indisponibilidade-1-vazia');
  const nova = page.getByRole('button', { name: 'Nova indisponibilidade' });
  const salvar = page.getByRole('button', { name: 'Registrar' });

  // Um dia, com o motivo pela sugestão
  await nova.click();
  const folha = page.getByRole('dialog', { name: 'Nova indisponibilidade' });
  await expect(folha).toContainText(musico.name);
  await page.getByLabel('Data').fill('2030-01-03');
  await folha.getByRole('button', { name: 'Viagem' }).click();
  await shot(page, testInfo, 'indisponibilidade-2-folha');
  await salvar.click();
  await expect(page.getByText('Qui, 3 jan 2030')).toBeVisible();

  // Período na virada do mês, com os dois campos dentro da folha
  await nova.click();
  await folha.getByRole('button', { name: 'Período' }).click();
  await page.getByLabel('De', { exact: true }).fill('2030-01-30');
  await page.getByLabel('Até', { exact: true }).fill('2030-02-02');
  const limite = (await folha.boundingBox())!;
  const ate = (await page.getByLabel('Até', { exact: true }).boundingBox())!;
  expect(ate.x + ate.width).toBeLessThan(limite.x + limite.width);
  await shot(page, testInfo, 'indisponibilidade-3-periodo');
  await salvar.click();
  await expect(page.getByText('30 jan – 2 fev 2030')).toBeVisible();

  // Data repetida: aviso ao escolher; não grava
  await nova.click();
  await page.getByLabel('Data').fill('2030-01-03');
  await salvar.click();
  await expect(page.getByLabel('Data')).toHaveAttribute('aria-invalid', 'true');
  await shot(page, testInfo, 'indisponibilidade-4-repetida');
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // Editar só o motivo
  await page.getByRole('button', { name: 'Editar indisponibilidade de Qui, 3 jan 2030' }).click();
  await page.getByLabel('Motivo (opcional)').fill('Consulta');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Consulta', { exact: true })).toBeVisible();

  // Encurtar o período
  await page.getByRole('button', { name: 'Editar indisponibilidade de 30 jan' }).click();
  await page.getByLabel('Até', { exact: true }).fill('2030-01-31');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('30 – 31 jan 2030')).toBeVisible();

  // Remover e desfazer; depois confere no servidor
  await page.getByRole('button', { name: 'Remover indisponibilidade de 30 – 31 jan 2030' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await shot(page, testInfo, 'indisponibilidade-5-desfazer');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(2);
  await page.reload();
  await expect(page.getByText('30 – 31 jan 2030')).toBeVisible();
  await expect(page.getByText('Consulta', { exact: true })).toBeVisible();
});
