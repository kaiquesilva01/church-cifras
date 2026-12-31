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
  assignmentNoticesOf,
  assignmentsOf,
  clearSetlists,
  deleteRole,
  deleteSchedulesTitled,
  scheduleIdsOfSetlists,
  seedRole,
  seedSetlist,
  seedSong,
  TEAM,
  todayInSaoPaulo,
} from './fixtures/emulator';
import { lettersTag } from './fixtures/names';

// O próximo domingo, nunca hoje: a presença só se responde em escala que ainda não passou.
const hoje = todayInSaoPaulo();
const DOMINGO = addDays(hoje, 7 - new Date(`${hoje}T12:00:00Z`).getUTCDay());
/** Como a tela de indisponibilidade escreve um domingo: `Dom, 3 jan 2027`. */
const dateLabel = (date: string) => {
  const months = [
    'jan',
    'fev',
    'mar',
    'abr',
    'mai',
    'jun',
    'jul',
    'ago',
    'set',
    'out',
    'nov',
    'dez',
  ];
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return `Dom, ${d} ${months[m - 1]} ${y}`;
};
const DOMINGO_BR = dateLabel(DOMINGO);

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
    await membro.page.getByRole('button', { name: 'Nova indisponibilidade' }).click();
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
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByText('Escolha o horário.')).toBeVisible();
    await shot(page, testInfo, 'agenda-1-passo-1-erros');
    await page.getByLabel('Título').fill(titulo);
    await page.getByLabel('Data').fill(DOMINGO);
    await page.getByLabel('Horário').fill('19:30');
    // Data e Horário lado a lado, sem passar da folha
    const folha = (await page.getByRole('dialog', { name: 'Nova escala' }).boundingBox())!;
    const dia = (await page.getByLabel('Data').boundingBox())!;
    const hora = (await page.getByLabel('Horário').boundingBox())!;
    expect(hora.y).toBe(dia.y);
    expect(dia.x + dia.width).toBeLessThan(hora.x);
    expect(hora.x + hora.width).toBeLessThan(folha.x + folha.width);
    await shot(page, testInfo, 'agenda-1-passo-1');
    await page.getByRole('button', { name: 'Continuar' }).click();

    // Passo 2: quem vai servir
    await expect(page.getByRole('dialog', { name: 'Quem vai servir' })).toBeVisible();
    await page.getByRole('button', { name: `Adicionar em ${funcao}` }).click();
    const seletor = page.getByRole('dialog', { name: `Adicionar em ${funcao}` });
    await shot(page, testInfo, 'agenda-2-seletor-aberto');
    await seletor.getByLabel('Buscar por nome…').fill(musico.name);
    const pessoa = seletor.getByRole('button', { name: new RegExp(`^${musico.name}`) });
    await expect(pessoa).toContainText('Indisponível');
    await expect(pessoa).toContainText('Viagem');
    await pessoa.click();
    await shot(page, testInfo, 'agenda-2-seletor');
    await seletor.getByRole('button', { name: 'Concluir' }).click();

    // O aviso não impede criar (decisão 3-A)
    await expect(page.getByRole('alert')).toContainText(`${musico.name} (Viagem)`);
    await shot(page, testInfo, 'agenda-3-passo-2-aviso');
    // O rodapé fica na tela sem rolar
    await expect(page.getByRole('button', { name: 'Criar escala' })).toBeInViewport();
    await page.getByRole('button', { name: 'Criar escala' }).click();
    const criada = page.getByRole('dialog', { name: 'Escala criada!' });
    await expect(criada).toContainText(`${funcao}: ${musico.name}`);
    await shot(page, testInfo, 'agenda-3-escala-criada');
    await criada.getByRole('button', { name: 'Continuar editando' }).click();
    // Já abre editando; concluído, recarregar abre lendo
    await expect(page.getByRole('button', { name: 'Excluir escala' })).toBeVisible();
    await page.getByRole('button', { name: 'Concluir' }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Editar', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Excluir escala' })).toHaveCount(0);
    await page.getByRole('link', { name: 'Voltar' }).click();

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
    // Abre lendo: a equipe por seção, sem nada para mudar
    const equipeLida = page.getByRole('region', { name: 'Voz & Liderança' });
    await expect(equipeLida.getByRole('listitem')).toHaveText([
      new RegExp(`${funcao}.*${musico.name}.*Viagem`),
    ]);
    await expect(page.getByRole('button', { name: 'Excluir escala' })).toHaveCount(0);
    await shot(page, testInfo, 'agenda-5-admin-leitura');
    await page.getByRole('button', { name: 'Compartilhar escala' }).click();
    const compartilhar = page.getByRole('dialog', { name: 'Compartilhar escala' });
    await expect(compartilhar).toContainText(`• *${funcao}:* ${musico.name}`);
    await shot(page, testInfo, 'agenda-5-compartilhar');
    await compartilhar.getByRole('button', { name: 'Fechar' }).click();

    // Membro: abre a mesma escala, vê os nomes da equipe e nada para mudar
    await membro.page.goto('/agenda');
    await expect(membro.page.getByRole('button', { name: '＋ Nova escala' })).toHaveCount(0);
    await expect(membro.page.getByRole('link', { name: 'Minha indisponibilidade' })).toBeVisible();
    await expect(membro.page.getByRole('link', { name: 'Funções da escala' })).toHaveCount(0);
    await membro.page.getByRole('link', { name: titulo }).click();
    await expect(
      membro.page.getByRole('region', { name: 'Sua participação' }).getByText(funcao),
    ).toBeVisible();
    const equipeDoMembro = membro.page.getByRole('region', { name: 'Voz & Liderança' });
    await expect(equipeDoMembro).toContainText(musico.name);
    await expect(membro.page.getByText('Indisponível nessa data')).toHaveCount(0);
    // Só compartilhar e responder a própria presença: nenhuma ação de admin
    await expect(membro.page.getByRole('main').getByRole('button')).toHaveText([
      '',
      'Confirmar presença',
      'Marcar ausente',
    ]);
    await shot(membro.page, testInfo, 'agenda-5-membro');

    // Minha Escala: responde, os botões somem e a resposta fica depois de recarregar
    await membro.page.goto('/agenda?aba=minha-escala');
    const minha = membro.page.getByRole('listitem').filter({ hasText: titulo });
    await expect(minha.getByText('Pendente')).toBeVisible();
    // A indicação na barra e na aba, e o aviso marcado uma vez pelas Functions
    const barraDoMembro = membro.page.getByRole('navigation', { name: 'Principal' });
    await expect(
      barraDoMembro.getByRole('link', { name: 'Escala, 1 escala para responder' }),
    ).toBeVisible();
    await expect(
      membro.page.getByRole('link', { name: 'Minha Escala, 1 escala para responder' }),
    ).toBeVisible();
    await expect.poll(() => assignmentNoticesOf(scheduleId), { timeout: 40_000 }).toBe(1);
    await shot(membro.page, testInfo, 'agenda-11-minha-escala');
    await minha.getByRole('button', { name: `Confirmar presença em ${funcao}` }).click();
    await expect(minha.getByRole('button')).toHaveCount(0);
    await expect(minha.getByText('Confirmado')).toBeVisible();
    await expect(minha.getByText('Salvando…')).toHaveCount(0);
    await expect(barraDoMembro.getByRole('link', { name: 'Escala', exact: true })).toBeVisible();
    await membro.page.reload();
    await expect(minha.getByText('Confirmado')).toBeVisible();
    await expect(minha.getByRole('button')).toHaveCount(0);
    await shot(membro.page, testInfo, 'agenda-12-respondida');
    expect(await assignmentsOf(scheduleId)).toEqual([
      { roleId, date: DOMINGO, status: 'confirmed' },
    ]);

    // O admin vê a resposta na equipe
    await page.reload();
    await expect(equipeLida.getByRole('listitem')).toContainText('Confirmado');

    // Ajustar: adicionar, remover e desfazer
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    const vocal = page.getByRole('group', { name: funcao, exact: true });
    await page.getByRole('button', { name: `Adicionar em ${funcao}` }).click();
    await seletor.getByRole('button', { name: new RegExp(`^${TEAM.admin.name}`) }).click();
    await seletor.getByRole('button', { name: 'Concluir' }).click();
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
    await expect(equipeDoMembro).toContainText(TEAM.admin.name);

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

    // Indisponibilidade: o admin vê a da equipe, sem poder mudar o que a pessoa registrou
    await page.goto('/agenda/indisponibilidade');
    const equipe = page.getByRole('region', { name: 'Indisponibilidade da equipe' });
    const linha = equipe.getByRole('listitem').filter({ hasText: musico.name });
    await expect(linha).toContainText(DOMINGO_BR);
    await expect(linha).toContainText('Viagem');
    await expect(linha.getByRole('button')).toHaveCount(0);
    await shot(page, testInfo, 'agenda-10-indisponibilidade');

    // O admin registra para o membro: gerencia só esse cartão
    await page.getByRole('button', { name: 'Nova indisponibilidade' }).click();
    await page.getByLabel('Pessoa').selectOption({ label: musico.name });
    await page.getByLabel('Data').fill('2030-01-03');
    await shot(page, testInfo, 'agenda-10b-indisponibilidade-pessoa');
    await page.getByRole('button', { name: 'Registrar' }).click();
    const doAdmin = linha.filter({ hasText: 'Registrada por você' });
    await expect(doAdmin).toContainText('Qui, 3 jan 2030');
    await expect(linha).toHaveCount(2);
    await expect(linha.getByRole('button')).toHaveCount(2);
    await doAdmin.getByRole('button', { name: /^Editar/ }).click();
    await page.getByLabel('Motivo (opcional)').fill('Trabalho');
    await page.getByRole('button', { name: 'Salvar' }).click();
    await expect(doAdmin).toContainText('Trabalho');
    await doAdmin.scrollIntoViewIfNeeded();
    await shot(page, testInfo, 'agenda-10c-indisponibilidade-do-admin');
    await doAdmin.getByRole('button', { name: /^Remover/ }).click();
    await expect(linha).toHaveCount(1);
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect(linha).toHaveCount(2);

    // A pessoa vê quem registrou e pode remover
    await membro.page.goto('/agenda/indisponibilidade');
    const recebida = membro.page.getByRole('listitem').filter({ hasText: 'Registrada pelo admin' });
    await expect(recebida).toContainText('Trabalho');
    await shot(membro.page, testInfo, 'agenda-10d-indisponibilidade-recebida');
    await recebida.getByRole('button', { name: /^Remover/ }).click();
    await expect(recebida).toHaveCount(0);
    await page.reload();
    await expect(linha).toHaveCount(1);
  } finally {
    await deleteRole(roleId);
    await membro.context.close();
  }
});

// O primeiro domingo do mês que vem: sempre há mais três ou quatro no mesmo mês.
const [ano, mes] = hoje.split('-').map(Number) as [number, number];
const PRIMEIRO = new Date(Date.UTC(ano, mes, 1)).toISOString().slice(0, 10);
const BASE = addDays(PRIMEIRO, (7 - new Date(`${PRIMEIRO}T12:00:00Z`).getUTCDay()) % 7);
const DOMINGOS = [0, 7, 14, 21, 28]
  .map((days) => addDays(BASE, days))
  .filter((date) => date.slice(0, 7) === BASE.slice(0, 7));

test('admin replica a escala no mês; quem não pode fica fora só daquela data', async ({
  page,
  browser,
}, testInfo) => {
  test.slow();
  const musico = await registerVisitor('musico');
  await promoteToMember(browser, testInfo, musico);
  const tag = lettersTag();
  const titulo = `Culto mensal ${tag}`;
  const funcao = `Vocal ${tag}`;
  const roleId = `vocal-${tag.toLowerCase()}`;
  await seedRole(roleId, funcao);
  const membro = await openSession(browser, testInfo);
  try {
    await signInWithPopup(membro.page, musico);
    await membro.page.goto('/agenda/indisponibilidade');
    await membro.page.getByRole('button', { name: 'Nova indisponibilidade' }).click();
    await membro.page.getByLabel('Data').fill(DOMINGOS[1]!);
    await membro.page.getByRole('button', { name: 'Registrar' }).click();
    await expect(membro.page.getByText(dateLabel(DOMINGOS[1]!))).toBeVisible();

    await signInAs(page, 'admin');
    await page.goto('/agenda');
    await page.getByRole('button', { name: '＋ Nova escala' }).click();
    await page.getByLabel('Título').fill(titulo);
    await page.getByLabel('Data').fill(BASE);
    await page.getByLabel('Horário').fill('19:30');
    await page.getByLabel('Replicar para todos os domingos deste mês').check();
    await expect(page.getByText(`Serão ${DOMINGOS.length} escalas`)).toBeVisible();
    await shot(page, testInfo, 'agenda-13-replicar');
    await page.getByRole('button', { name: 'Continuar' }).click();

    await page.getByRole('button', { name: `Adicionar em ${funcao}` }).click();
    const seletor = page.getByRole('dialog', { name: `Adicionar em ${funcao}` });
    for (const nome of [musico.name, TEAM.admin.name]) {
      await seletor.getByRole('button', { name: new RegExp(`^${nome}`) }).click();
    }
    await seletor.getByRole('button', { name: 'Concluir' }).click();
    const datas = page.getByRole('region', { name: 'Também nestas datas' }).getByRole('listitem');
    await expect(datas).toHaveCount(DOMINGOS.length - 1);
    await expect(datas.nth(0)).toContainText(`sem ${musico.name} (indisponível)`);
    await expect(datas.nth(1)).not.toContainText('sem');
    await datas.nth(0).scrollIntoViewIfNeeded();
    await shot(page, testInfo, 'agenda-14-replicar-equipe');
    await page.getByRole('button', { name: `Criar ${DOMINGOS.length} escalas` }).click();
    const criadas = page.getByRole('dialog', { name: `${DOMINGOS.length} escalas criadas!` });
    await expect(criadas).toContainText(`sem ${musico.name} (indisponível)`);
    await shot(page, testInfo, 'agenda-15-escalas-criadas');
    await criadas.getByRole('button', { name: 'Fechar' }).click();

    const cards = page.locator('.agenda-card').filter({ hasText: titulo });
    await expect(cards).toHaveCount(DOMINGOS.length);
    const equipes: number[] = [];
    for (const card of await cards.getByRole('link', { name: titulo }).all()) {
      const id = (await card.getAttribute('href'))!.split('/').pop()!;
      equipes.push((await assignmentsOf(id)).length);
    }
    expect(equipes).toEqual(DOMINGOS.map((_, i) => (i === 1 ? 1 : 2)));
  } finally {
    await deleteSchedulesTitled(titulo);
    await deleteRole(roleId);
    await membro.context.close();
  }
});

test('repertório e escala: liga, cria um pelo outro e exclui junto', async ({ page }, testInfo) => {
  test.slow();
  const tag = lettersTag();
  const titulo = `Culto ligado ${tag}`;
  const outra = `Vigilia ${tag}`;
  const solto = `Solto ${tag}`;
  const novo = `Novo ${tag}`;
  const song = await seedSong(`Aurora ${tag}`, `Cantor ${tag}`, [{ key: 'C' }]);
  await seedSetlist(DOMINGO, solto, [{ songId: song.id, key: 'C' }]);
  try {
    await signInAs(page, 'admin');
    await page.goto('/agenda');
    await page.getByRole('button', { name: '＋ Nova escala' }).click();
    await page.getByLabel('Título').fill(titulo);
    await page.getByLabel('Data').fill(DOMINGO);
    await page.getByLabel('Horário').fill('19:30');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Criar vazia' }).click();
    await page
      .getByRole('dialog', { name: 'Escala criada!' })
      .getByRole('button', { name: 'Fechar' })
      .click();
    const card = page.locator('.agenda-card').filter({ hasText: titulo });
    await expect(card.getByText('Sem repertório')).toBeVisible();

    // Aba Repertório: liga o que já existia no dia
    await card.getByRole('link', { name: titulo }).click();
    const abas = page.getByRole('navigation', { name: 'Seções da escala' });
    await abas.getByRole('link', { name: 'Repertório' }).click();
    await expect(page.getByRole('button', { name: '+ Criar repertório deste dia' })).toBeVisible();
    await shot(page, testInfo, 'agenda-16-repertorio-vazio');
    await page.getByRole('button', { name: `Ligar “${solto}” a esta escala` }).click();
    const lista = page.getByRole('region', { name: solto });
    await expect(lista.getByRole('link', { name: song.title })).toBeVisible();
    await shot(page, testInfo, 'agenda-17-repertorio-ligado');
    const scheduleId = new URL(page.url()).pathname.split('/').pop()!;
    expect(await scheduleIdsOfSetlists(solto)).toEqual([scheduleId]);

    // O louvor abre a cifra
    await lista.getByRole('link', { name: song.title }).click();
    await expect(page).toHaveURL(new RegExp(`/musicas/${song.id}`));
    await page.goto('/agenda');
    await expect(card.getByText('1 louvor', { exact: true })).toBeVisible();

    // Do repertório: cria a escala no meio e volta com ela escolhida
    await page.goto('/?aba=repertorios');
    await page.getByRole('button', { name: '＋ Novo repertório' }).click();
    const form = page.getByRole('dialog', { name: 'Novo repertório' });
    await form.getByLabel('Rótulo').fill(novo);
    await form.getByRole('button', { name: '+ Nova escala' }).click();
    await page.getByLabel('Título').fill(outra);
    await page.getByLabel('Data').fill(addDays(DOMINGO, 1));
    await page.getByLabel('Horário').fill('22:00');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Criar vazia' }).click();
    await expect(form.getByLabel('Escala')).toContainText(outra);
    await expect(form.getByLabel('Rótulo')).toHaveValue(novo);
    await expect(form.getByLabel('Data')).toHaveValue(addDays(DOMINGO, 1));
    await form.getByLabel('Hora', { exact: true }).fill('18:30');
    await shot(page, testInfo, 'agenda-18-repertorio-com-escala');
    await form.getByRole('button', { name: 'Salvar' }).click();
    await expect(page.getByRole('heading', { level: 1, name: novo })).toBeVisible();
    expect((await scheduleIdsOfSetlists(novo))[0]).toBeTruthy();

    // Excluir a escala leva o repertório ligado
    await page.goto(`/agenda/${scheduleId}`);
    await page.getByRole('button', { name: 'Editar', exact: true }).click();
    await page.getByRole('button', { name: 'Excluir escala' }).click();
    const confirmar = page.getByRole('dialog', { name: 'Excluir escala' });
    await expect(confirmar).toContainText(`O repertório “${solto}” (1 louvor) também é apagado.`);
    await shot(page, testInfo, 'agenda-19-excluir-com-repertorio');
    await confirmar.getByRole('button', { name: 'Excluir', exact: true }).click();
    await expect(page.getByText('Escala e repertório excluídos.')).toBeVisible();
    expect(await scheduleIdsOfSetlists(solto)).toEqual([]);
  } finally {
    await deleteSchedulesTitled(titulo);
    await deleteSchedulesTitled(outra);
    await clearSetlists();
  }
});
