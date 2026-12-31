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
import {
  addDays,
  assignmentsOf,
  deleteRole,
  seedRole,
  TEAM,
  todayInSaoPaulo,
} from './fixtures/emulator';
import { lettersTag } from './fixtures/names';

// O próximo domingo, nunca hoje: a presença só se responde em escala que ainda não passou.
const hoje = todayInSaoPaulo();
const DOMINGO = addDays(hoje, 7 - new Date(`${hoje}T12:00:00Z`).getUTCDay());
const DOMINGO_BR = `dom · ${DOMINGO.split('-').reverse().join('/')}`;

// Um único teste, em ordem: o E2E compartilha o emulador (workers: 1).
test('admin cria, abre, ajusta e exclui a escala; membro responde a presença e só vê a equipe', async ({
  page,
  browser,
}, testInfo) => {
  // Duas pessoas e duas telas cada: não cabe no limite padrão em máquina lenta.
  test.slow();
  const musico = await registerVisitor('musico');
  await promoteToMember(browser, testInfo, musico);
  // Título e função únicos por execução: mobile e desktop compartilham o emulador e uma
  // execução que falha no meio deixa a escala para trás.
  const tag = lettersTag();
  const titulo = `Culto de domingo ${tag}`;
  const funcao = `Vocal ${tag}`;
  const roleId = `vocal-${tag.toLowerCase()}`;
  await seedRole(roleId, funcao);

  const membro = await openSession(browser, testInfo);
  try {
    // Membro: registra que não pode no domingo
    await signInWithPopup(membro.page, musico);
    await membro.page.goto('/agenda/indisponibilidade');
    await membro.page.getByRole('button', { name: '+ Nova indisponibilidade' }).click();
    await membro.page.getByLabel('Data').fill(DOMINGO);
    await membro.page.getByLabel('Motivo (opcional)').fill('Viagem');
    await membro.page.getByRole('button', { name: 'Registrar' }).click();
    await expect(membro.page.getByText(DOMINGO_BR)).toBeVisible();
    await expect(
      membro.page.getByRole('region', { name: 'Indisponibilidade da equipe' }),
    ).toHaveCount(0);

    await signInAs(page, 'admin');
    await page.goto('/agenda');
    await expect(page.getByRole('heading', { name: 'Escala', exact: true })).toBeVisible();
    // Barra inferior escopada: "Agenda" é o nome da aba interna da própria tela (não muda).
    const barra = page.getByRole('navigation', { name: 'Principal' });
    await expect(barra.getByRole('link', { name: 'Escala' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    // Passo 1: os dados
    await page.getByRole('button', { name: '＋ Nova escala' }).click();
    await page.getByLabel('Título').fill(titulo);
    await page.getByLabel('Data').fill(DOMINGO);
    await page.getByLabel('Horário').fill('19:30');
    await shot(page, testInfo, 'agenda-1-passo-1');
    await page.getByRole('button', { name: 'Continuar' }).click();

    // Passo 2: quem vai servir
    await expect(page.getByRole('dialog', { name: 'Quem vai servir' })).toBeVisible();
    await page.getByRole('button', { name: `Adicionar em ${funcao}` }).click();
    const seletor = page.getByRole('dialog', { name: `Escalar em ${funcao}` });
    await seletor.getByLabel('Buscar pessoa…').fill(musico.name);
    const pessoa = seletor.getByRole('button', { name: new RegExp(`^${musico.name}`) });
    await expect(pessoa).toContainText('Indisponível nessa data');
    await expect(pessoa).toContainText('Viagem');
    await shot(page, testInfo, 'agenda-2-seletor');
    await pessoa.click();

    // O aviso não impede criar (decisão 3-A)
    await expect(page.getByRole('alert')).toContainText(`${musico.name} (Viagem)`);
    await shot(page, testInfo, 'agenda-3-passo-2-aviso');
    await page.getByRole('button', { name: 'Criar escala' }).click();

    const card = page.locator('.agenda-card').filter({ hasText: titulo });
    await expect(card.getByText(titulo, { exact: true })).toBeVisible();
    await expect(card.getByText('Domingo · 19:30')).toBeVisible();
    await expect(card.getByText('Sem repertório')).toBeVisible();
    await expect(card.getByRole('list', { name: 'Presença' })).toHaveText(
      /0 confirmados\s*1 pendente$/,
    );
    await shot(page, testInfo, 'agenda-4-criada');

    // Abrir: o cartão leva à equipe
    await card.getByRole('link', { name: titulo }).click();
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
    const scheduleId = new URL(page.url()).pathname.split('/').pop()!;
    expect(await assignmentsOf(scheduleId)).toEqual([{ roleId, date: DOMINGO, status: 'pending' }]);
    const vocal = page.getByRole('group', { name: funcao, exact: true });
    await expect(vocal.getByRole('listitem')).toHaveText([new RegExp(`${musico.name}.*Viagem`)]);

    // Membro: abre a mesma escala, vê os nomes da equipe e nada para mudar
    await membro.page.goto('/agenda');
    await expect(membro.page.getByRole('button', { name: '＋ Nova escala' })).toHaveCount(0);
    await expect(membro.page.getByRole('link', { name: 'Minha indisponibilidade' })).toBeVisible();
    await expect(membro.page.getByRole('link', { name: 'Funções da escala' })).toHaveCount(0);
    await membro.page.getByRole('link', { name: titulo }).click();
    await expect(
      membro.page.getByRole('region', { name: 'Sua participação' }).getByText(funcao),
    ).toBeVisible();
    await expect(membro.page.getByRole('group', { name: funcao, exact: true })).toContainText(
      musico.name,
    );
    await expect(membro.page.getByText('Indisponível nessa data')).toHaveCount(0);
    // Só responder a própria presença: nenhuma ação de admin
    await expect(membro.page.getByRole('main').getByRole('button')).toHaveText([
      'Confirmar presença',
      'Marcar ausente',
    ]);
    await shot(membro.page, testInfo, 'agenda-5-membro');

    // Minha Escala: responde, os botões somem e a resposta fica depois de recarregar
    await membro.page.goto('/agenda?aba=minha-escala');
    const minha = membro.page.getByRole('listitem').filter({ hasText: titulo });
    await expect(minha.getByText('Pendente')).toBeVisible();
    await shot(membro.page, testInfo, 'agenda-11-minha-escala');
    await minha.getByRole('button', { name: `Confirmar presença em ${funcao}` }).click();
    await expect(minha.getByRole('button')).toHaveCount(0);
    await expect(minha.getByText('Confirmado')).toBeVisible();
    await expect(minha.getByText('Salvando…')).toHaveCount(0);
    await membro.page.reload();
    await expect(minha.getByText('Confirmado')).toBeVisible();
    await expect(minha.getByRole('button')).toHaveCount(0);
    await shot(membro.page, testInfo, 'agenda-12-respondida');
    expect(await assignmentsOf(scheduleId)).toEqual([
      { roleId, date: DOMINGO, status: 'confirmed' },
    ]);

    // O admin vê a resposta na equipe
    await page.reload();
    await expect(vocal.getByRole('listitem')).toContainText('Confirmado');

    // Ajustar: adicionar, remover e desfazer
    await page.getByRole('button', { name: `Adicionar em ${funcao}` }).click();
    await page
      .getByRole('dialog', { name: `Escalar em ${funcao}` })
      .getByRole('button', { name: new RegExp(`^${TEAM.admin.name}`) })
      .click();
    await expect(vocal.getByRole('listitem')).toHaveCount(2);
    await shot(page, testInfo, 'agenda-6-equipe-admin');
    await page.getByRole('button', { name: new RegExp(`^Remover ${musico.name} de`) }).click();
    await expect(vocal.getByRole('listitem')).toHaveCount(1);
    await expect(page.getByText('Se desfizer, a presença volta a pendente.')).toBeVisible();
    await shot(page, testInfo, 'agenda-7-desfazer');
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(vocal.getByRole('listitem')).toHaveCount(2);
    // Quem volta precisa responder de novo
    await expect(vocal.getByRole('listitem').filter({ hasText: musico.name })).toContainText(
      'Pendente',
    );

    // O membro vê o colega pelo nome (Rule de leitura de members)
    await membro.page.goto(`/agenda/${scheduleId}`);
    await expect(membro.page.getByRole('group', { name: funcao, exact: true })).toContainText(
      TEAM.admin.name,
    );

    // Excluir: leva a equipe junto
    await page.getByRole('button', { name: 'Excluir escala' }).click();
    const confirmar = page.getByRole('dialog', { name: 'Excluir escala' });
    await expect(confirmar).toContainText(titulo);
    await shot(page, testInfo, 'agenda-8-excluir');
    await confirmar.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(page.getByText('Escala excluída.')).toBeVisible();
    await expect(card).toHaveCount(0);
    expect(await assignmentsOf(scheduleId)).toEqual([]);
    await membro.page.reload();
    await expect(membro.page.getByRole('heading', { name: 'Escala não encontrada' })).toBeVisible();
    await shot(membro.page, testInfo, 'agenda-9-nao-encontrada');

    // Minha Escala: com a escala excluída, ela some da lista
    await page.getByRole('link', { name: 'Minha Escala' }).click();
    await expect(
      page
        .getByText('Você não está em nenhuma escala por enquanto.')
        .or(page.locator('.minha-escala-item'))
        .first(),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: titulo })).toHaveCount(0);

    // Indisponibilidade: o admin vê a da equipe, sem poder remover
    await page.goto('/agenda/indisponibilidade');
    const equipe = page.getByRole('region', { name: 'Indisponibilidade da equipe' });
    const linha = equipe.getByRole('listitem').filter({ hasText: musico.name });
    await expect(linha).toContainText(DOMINGO_BR);
    await expect(linha).toContainText('Viagem');
    await expect(equipe.getByRole('button')).toHaveCount(0);
    await shot(page, testInfo, 'agenda-10-indisponibilidade');
  } finally {
    await deleteRole(roleId);
    await membro.context.close();
  }
});
