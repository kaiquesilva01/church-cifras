import { expect, promoteToMember, registerVisitor, shot, signInAs, test } from './fixtures/app';

// Um único teste, em ordem: o E2E compartilha o emulador (workers: 1).
test('admin cria, escala e exclui uma função; nome repetido mostra erro no campo', async ({
  page,
  browser,
}, testInfo) => {
  // Membro de teste no ministério antes de abrir Funções (ver people.spec.ts e promoteToMember).
  const musico = await registerVisitor('musico');
  await promoteToMember(browser, testInfo, musico);

  await signInAs(page, 'admin');
  // Entrada pela URL: a engrenagem só aparece na raiz Agenda (#194, decisão D1).
  await page.goto('/agenda/funcoes');
  await expect(page.getByRole('heading', { name: 'Funções', exact: true })).toBeVisible();

  // Criar
  await page.getByRole('button', { name: '+ Nova função' }).click();
  await page.getByLabel('Nome').fill('Guitarra');
  // O ícone acompanha o nome
  await expect(page.getByRole('radio', { name: 'Guitarra' })).toBeChecked();
  await shot(page, testInfo, 'funcoes-0-nova');
  await page.getByRole('button', { name: 'Criar função' }).click();
  const funcaoList = page.locator('.funcao-list');
  await expect(funcaoList.getByText('Guitarra', { exact: true })).toBeVisible();
  await shot(page, testInfo, 'funcoes-1-criada');

  // Mudar o ícone de uma função que já existe
  await page.getByRole('button', { name: 'Mudar seção e ícone de Guitarra' }).click();
  await page
    .locator('label')
    .filter({ has: page.getByRole('radio', { name: 'Violão' }) })
    .click();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Mudar seção e ícone de Guitarra' }).click();
  await expect(page.getByRole('radio', { name: 'Violão' })).toBeChecked();
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // Duplicata (sem acento e caixa): erro no campo, a folha continua aberta
  await page.getByRole('button', { name: '+ Nova função' }).click();
  await page.getByLabel('Nome').fill('GUITARRA');
  await page.getByRole('button', { name: 'Criar função' }).click();
  await expect(page.getByText('Já existe uma função com esse nome.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // Escalar: marcar a função para o membro
  await page.getByRole('button', { name: new RegExp(`Funções de ${musico.name}`) }).click();
  await page.getByRole('switch', { name: 'Guitarra' }).click();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(
    page.getByRole('button', { name: new RegExp(`Funções de ${musico.name}: Guitarra`) }),
  ).toBeVisible();
  await shot(page, testInfo, 'funcoes-2-atribuida');

  // Excluir: a confirmação cita o nome
  await page.getByRole('button', { name: 'Excluir função Guitarra' }).click();
  await expect(page.getByRole('heading', { name: 'Excluir função "Guitarra"?' })).toBeVisible();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(funcaoList.getByText('Guitarra', { exact: true })).toHaveCount(0);
  await shot(page, testInfo, 'funcoes-3-excluida');
});
