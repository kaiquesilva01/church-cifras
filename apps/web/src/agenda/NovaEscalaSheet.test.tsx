import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { NovaEscalaSheet } from './NovaEscalaSheet';
import type { TeamEntry } from './presence';
import type { Role, Schedule, Unavailability } from './types';

const role = (id: string, name: string): Role => ({ id, name, createdAt: null, createdBy: 'u' });
const member = (uid: string, displayName: string, roles: string[] = []): MemberEntry => ({
  uid,
  displayName,
  email: null,
  photoURL: null,
  roles,
});
const away = (memberId: string, date: string, reason?: string): Unavailability => ({
  id: `${memberId}_${date}`,
  memberId,
  date,
  ...(reason ? { reason } : {}),
  createdAt: null,
  createdBy: memberId,
});

const DOMINGO = '2026-12-27';
const NATAL = '2026-12-25';

function renderSheet(overrides: Partial<AgendaApi> = {}) {
  const api = {
    listRoles: vi.fn(async () => [role('guitarra', 'Guitarra'), role('vocal', 'Vocal')]),
    listMembers: vi.fn(async () => [
      member('ana', 'Ana'),
      member('bia', 'Bia', ['vocal']),
      member('caio', 'Caio', ['guitarra']),
    ]),
    // Bia viaja no domingo; Ana não pode no Natal.
    listUnavailabilityOn: vi.fn(async (_mid: string, date: string) =>
      date === DOMINGO ? [away('bia', DOMINGO, 'Viagem')] : [away('ana', NATAL)],
    ),
    listSchedules: vi.fn(async () => [] as Schedule[]),
    listAssignments: vi.fn(async () => [] as TeamEntry[]),
    createRole: vi.fn(async () => undefined),
    createScheduleWithAssignments: vi.fn(async () => 's9'),
    deleteSchedule: vi.fn(async () => undefined),
    ...overrides,
  };
  const onClose = vi.fn();
  const onCreated = vi.fn();
  const onOpen = vi.fn();
  render(
    <NovaEscalaSheet
      api={api as unknown as AgendaApi}
      ministryId="hajaluz"
      createdBy="uid-admin"
      onClose={onClose}
      onCreated={onCreated}
      onOpen={onOpen}
    />,
  );
  return { api, onClose, onCreated, onOpen };
}

const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.click(button(name));
const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function fillSchedule(date = DOMINGO) {
  fill('Título', '  Culto de domingo  ');
  fill('Data', date);
  fill('Horário', '19:30');
}

async function goToTeam(date = DOMINGO) {
  fillSchedule(date);
  press('Continuar');
  await screen.findByRole('button', { name: 'Adicionar em Vocal' });
}

const picker = (roleName: string) =>
  screen.getByRole('dialog', { name: `Adicionar em ${roleName}` });

function assign(roleName: string, ...people: string[]) {
  press(`Adicionar em ${roleName}`);
  const dialog = within(picker(roleName));
  for (const person of people) {
    fireEvent.click(dialog.getByRole('button', { name: new RegExp(`${person}`) }));
  }
  fireEvent.click(dialog.getByRole('button', { name: 'Concluir' }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('NovaEscalaSheet, passo 1', () => {
  it('foca o campo Título ao abrir', () => {
    renderSheet();
    expect(screen.getByRole('dialog', { name: 'Nova escala' })).toHaveTextContent('Passo 1 de 2');
    expect(screen.getByLabelText('Título')).toHaveFocus();
  });

  it('campos vazios: um erro por campo e não avança', () => {
    const { api } = renderSheet();
    press('Continuar');
    expect(screen.getByText('Digite o título da escala.')).toBeInTheDocument();
    expect(screen.getByText('Escolha a data.')).toBeInTheDocument();
    expect(screen.getByText('Escolha o horário.')).toBeInTheDocument();
    expect(api.listRoles).not.toHaveBeenCalled();
  });

  it('Fechar no canto fecha sem criar', () => {
    const { api, onClose } = renderSheet();
    press('Fechar');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(api.createScheduleWithAssignments).not.toHaveBeenCalled();
  });

  it('sugestões e atalhos preenchem os campos e ficam marcados', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-31T15:00:00Z') });
    try {
      renderSheet();
    } finally {
      vi.useRealTimers();
    }
    press('Santa Ceia');
    press('Domingo');
    press('19:30');
    expect(screen.getByLabelText('Título')).toHaveValue('Santa Ceia');
    expect(screen.getByLabelText('Data')).toHaveValue('2027-01-03');
    expect(screen.getByLabelText('Horário')).toHaveValue('19:30');
    expect(button('Santa Ceia')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Culto de Quinta')).toHaveAttribute('aria-pressed', 'false');
    press('Hoje');
    expect(screen.getByLabelText('Data')).toHaveValue('2026-12-31');
    expect(button('Domingo')).toHaveAttribute('aria-pressed', 'false');
  });

  it('num domingo, Domingo é o da semana que vem', () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-03T15:00:00Z') });
    try {
      renderSheet();
    } finally {
      vi.useRealTimers();
    }
    press('Domingo');
    expect(screen.getByLabelText('Data')).toHaveValue('2027-01-10');
  });

  it('preencher um campo tira só o erro dele', () => {
    renderSheet();
    press('Continuar');
    press('Domingo Noite');
    expect(screen.queryByText('Digite o título da escala.')).toBeNull();
    expect(screen.getByText('Escolha a data.')).toBeInTheDocument();
    fill('Horário', '20:00');
    expect(screen.queryByText('Escolha o horário.')).toBeNull();
  });

  it('título com mais de 80 caracteres: erro no campo', () => {
    renderSheet();
    fillSchedule();
    fill('Título', 'a'.repeat(81));
    press('Continuar');
    expect(screen.getByText('Use até 80 caracteres.')).toBeInTheDocument();
  });

  it('Esc fecha sem criar', () => {
    const { api, onClose } = renderSheet();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(api.createScheduleWithAssignments).not.toHaveBeenCalled();
  });
});

describe('NovaEscalaSheet, passo 2', () => {
  it('Continuar não grava nada, troca o conteúdo da mesma folha e foca nela', async () => {
    const { api } = renderSheet();
    await goToTeam();
    const sheet = screen.getByRole('dialog', { name: 'Quem vai servir' });
    expect(sheet).toHaveTextContent('Passo 2 de 2');
    expect(sheet).toHaveFocus();
    expect(document.querySelectorAll('.sheet-scrim')).toHaveLength(1);
    expect(api.listUnavailabilityOn).toHaveBeenCalledWith('hajaluz', DOMINGO);
    expect(api.createScheduleWithAssignments).not.toHaveBeenCalled();
  });

  it('enquanto carrega: esqueleto e Criar escala desabilitado', () => {
    renderSheet({ listMembers: vi.fn(() => new Promise<MemberEntry[]>(() => {})) });
    fillSchedule();
    press('Continuar');
    expect(document.querySelector('[aria-busy="true"] .skeleton')).not.toBeNull();
    expect(button('Criar escala')).toBeDisabled();
  });

  it('erro ao carregar: Tentar de novo recarrega', async () => {
    const listMembers = vi
      .fn<AgendaApi['listMembers']>()
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce([member('ana', 'Ana')]);
    renderSheet({ listMembers });
    fillSchedule();
    press('Continuar');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar a equipe',
    );
    expect(button('Criar escala')).toBeDisabled();
    press('Tentar de novo');
    expect(screen.getByRole('dialog', { name: 'Quem vai servir' })).toHaveFocus();
    expect(await screen.findByRole('button', { name: 'Adicionar em Vocal' })).toBeInTheDocument();
  });

  it('sem função cadastrada: explica onde criar e ainda deixa criar a escala', async () => {
    const { api, onCreated } = renderSheet({ listRoles: vi.fn(async () => []) });
    fillSchedule();
    press('Continuar');
    expect(await screen.findByText('Nenhuma função cadastrada')).toBeInTheDocument();
    press('Criar vazia');
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(api.createScheduleWithAssignments).toHaveBeenCalledWith(
      'hajaluz',
      { title: 'Culto de domingo', date: DOMINGO, time: '19:30', createdBy: 'uid-admin' },
      [],
    );
  });

  it('o seletor põe primeiro quem tem a função no perfil e mostra as funções de cada um', async () => {
    renderSheet();
    await goToTeam();
    press('Adicionar em Vocal');
    const options = within(picker('Vocal')).getAllByRole('listitem');
    expect(options.map((o) => o.querySelector('.seletor-nome')?.textContent)).toEqual([
      'Bia',
      'Ana',
      'Caio',
    ]);
    expect(options[0]).toHaveTextContent('Vocal');
    expect(options[1]).toHaveTextContent('Sem função no perfil');
    expect(options[1]).toHaveTextContent('Disponível');
    expect(options[2]).toHaveTextContent('Guitarra');
  });

  it('escolhe várias pessoas de uma vez; o contador acompanha', async () => {
    renderSheet();
    await goToTeam();
    press('Adicionar em Vocal');
    const dialog = within(picker('Vocal'));
    fireEvent.click(dialog.getByRole('button', { name: /^Ana/ }));
    fireEvent.click(dialog.getByRole('button', { name: /^Caio/ }));
    expect(dialog.getByRole('status')).toHaveTextContent('2 sel.');
    expect(screen.queryByRole('button', { name: 'Remover Ana de Vocal' })).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Concluir' }));
    expect(button('Remover Ana de Vocal')).toBeInTheDocument();
    expect(button('Remover Caio de Vocal')).toBeInTheDocument();
    expect(screen.getByText('2 pessoas em 1/2 funções')).toBeInTheDocument();
  });

  it('a busca do seletor ignora acento e caixa', async () => {
    renderSheet({ listMembers: vi.fn(async () => [member('j', 'João'), member('ana', 'Ana')]) });
    await goToTeam();
    press('Adicionar em Vocal');
    fill('Buscar por nome…', 'JOAO');
    expect(within(picker('Vocal')).getAllByRole('listitem')).toHaveLength(1);
    fill('Buscar por nome…', 'zzz');
    expect(within(picker('Vocal')).getByText('Nada encontrado para “zzz”.')).toBeInTheDocument();
  });

  it('escolher põe o chip, fecha o seletor e devolve o foco a + Adicionar', async () => {
    renderSheet();
    await goToTeam();
    button('Adicionar em Vocal').focus();
    assign('Vocal', 'Ana');
    expect(screen.queryByRole('dialog', { name: 'Adicionar em Vocal' })).toBeNull();
    expect(button('Remover Ana de Vocal')).toBeInTheDocument();
    expect(button('Adicionar em Vocal')).toHaveFocus();
  });

  it('a mesma pessoa não repete na função, mas pode servir em outra', async () => {
    const { api } = renderSheet();
    await goToTeam();
    assign('Vocal', 'Ana');
    press('Adicionar em Vocal');
    const again = within(picker('Vocal')).getByRole('button', { name: /Ana/ });
    expect(again).toBeDisabled();
    expect(again).toHaveTextContent('Já escalado');
    fireEvent.keyDown(picker('Vocal'), { key: 'Escape' });
    assign('Guitarra', 'Ana');
    press('Criar escala');
    await waitFor(() =>
      expect(api.createScheduleWithAssignments).toHaveBeenCalledWith('hajaluz', expect.anything(), [
        { memberId: 'ana', roleId: 'guitarra' },
        { memberId: 'ana', roleId: 'vocal' },
      ]),
    );
  });

  it('o chip remove a pessoa e o foco vai para + Adicionar da função', async () => {
    renderSheet();
    await goToTeam();
    assign('Vocal', 'Ana');
    press('Remover Ana de Vocal');
    expect(screen.queryByRole('button', { name: 'Remover Ana de Vocal' })).toBeNull();
    expect(button('Adicionar em Vocal')).toHaveFocus();
  });

  it('indisponível: o seletor mostra o motivo, avisa ao escalar e deixa criar', async () => {
    const { api } = renderSheet();
    await goToTeam();
    press('Adicionar em Vocal');
    const bia = within(picker('Vocal')).getByRole('button', { name: /Bia/ });
    expect(bia).toHaveTextContent('Indisponível');
    expect(bia).toHaveTextContent('Viagem');
    expect(bia).toBeEnabled();
    fireEvent.click(bia);
    fireEvent.click(within(picker('Vocal')).getByRole('button', { name: 'Concluir' }));
    expect(screen.getAllByRole('alert')).toHaveLength(1);
    expect(screen.getByRole('alert')).toHaveTextContent(
      '1 pessoa escalada está indisponível nessa data: Bia (Viagem). Você pode criar a escala mesmo assim.',
    );
    expect(button('Remover Bia de Vocal, indisponível nessa data')).toHaveTextContent(
      'Indisponível',
    );
    press('Criar escala');
    await waitFor(() =>
      expect(api.createScheduleWithAssignments).toHaveBeenCalledWith('hajaluz', expect.anything(), [
        { memberId: 'bia', roleId: 'vocal' },
      ]),
    );
  });

  it('Esc no seletor fecha só o seletor', async () => {
    const { onClose } = renderSheet();
    await goToTeam();
    press('Adicionar em Vocal');
    fireEvent.keyDown(picker('Vocal'), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Adicionar em Vocal' })).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Quem vai servir' })).toBeInTheDocument();
  });

  it('Voltar e trocar a data preserva as escolhas e foca o aviso do novo conflito', async () => {
    renderSheet();
    await goToTeam();
    assign('Vocal', 'Ana');
    expect(screen.queryByRole('alert')).toBeNull();
    press('Voltar');
    expect(screen.getByLabelText('Título')).toHaveValue('  Culto de domingo  ');
    expect(screen.getByLabelText('Data')).toHaveFocus();
    fill('Data', NATAL);
    press('Continuar');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Ana');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(button('Remover Ana de Vocal, indisponível nessa data')).toBeInTheDocument();
  });

  it('erro ao gravar: alerta, folha aberta e escolhas intactas para tentar de novo', async () => {
    const { onCreated } = renderSheet({
      createScheduleWithAssignments: vi.fn(async () => Promise.reject(new Error('rede'))),
    });
    await goToTeam();
    assign('Vocal', 'Ana');
    press('Criar escala');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível criar a escala. Tente de novo.',
    );
    expect(onCreated).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Remover Ana de Vocal' })).toBeEnabled();
    expect(button('Criar escala')).toBeEnabled();
  });

  it('recusa por função excluída no meio: recarrega a equipe e a nova tentativa não a reenvia', async () => {
    const listRoles = vi
      .fn<AgendaApi['listRoles']>()
      .mockResolvedValueOnce([role('guitarra', 'Guitarra'), role('vocal', 'Vocal')])
      .mockResolvedValue([role('guitarra', 'Guitarra')]);
    const createScheduleWithAssignments = vi
      .fn<AgendaApi['createScheduleWithAssignments']>()
      .mockRejectedValueOnce(new Error('permission-denied'))
      .mockResolvedValue('s9');
    const { onCreated } = renderSheet({ listRoles, createScheduleWithAssignments });
    await goToTeam();
    assign('Vocal', 'Ana');
    assign('Guitarra', 'Caio');
    press('Criar escala');
    await waitFor(() => expect(listRoles).toHaveBeenCalledTimes(2));
    await screen.findByRole('button', { name: 'Remover Caio de Guitarra' });
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível criar a escala.');
    expect(screen.queryByRole('button', { name: 'Adicionar em Vocal' })).toBeNull();
    press('Criar escala');
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(createScheduleWithAssignments).toHaveBeenLastCalledWith('hajaluz', expect.anything(), [
      { memberId: 'caio', roleId: 'guitarra' },
    ]);
  });

  it('com funções e ninguém escolhido, cria a escala sem equipe', async () => {
    const { api, onCreated } = renderSheet();
    await goToTeam();
    press('Criar vazia');
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(api.createScheduleWithAssignments).toHaveBeenCalledWith(
      'hajaluz',
      expect.anything(),
      [],
    );
  });

  it('toque fora da folha não descarta a equipe escolhida', async () => {
    const { onClose } = renderSheet();
    await goToTeam();
    assign('Vocal', 'Ana');
    const tapOutside = () => fireEvent.click(document.querySelector('.sheet-scrim')!);
    tapOutside();
    press('Voltar');
    tapOutside();
    expect(onClose).not.toHaveBeenCalled();
    press('Continuar');
    expect(await screen.findByRole('button', { name: 'Remover Ana de Vocal' })).toBeInTheDocument();
  });

  it('sem ninguém escolhido, o toque fora fecha a folha', async () => {
    const { onClose } = renderSheet();
    await goToTeam();
    fireEvent.click(document.querySelector('.sheet-scrim')!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('quem saiu do ministério no meio não é reenviado', async () => {
    const listMembers = vi
      .fn<AgendaApi['listMembers']>()
      .mockResolvedValueOnce([member('ana', 'Ana'), member('caio', 'Caio')])
      .mockResolvedValue([member('caio', 'Caio')]);
    const { api } = renderSheet({ listMembers });
    await goToTeam();
    assign('Vocal', 'Ana');
    assign('Vocal', 'Caio');
    press('Voltar');
    press('Continuar');
    await screen.findByRole('button', { name: 'Remover Caio de Vocal' });
    press('Criar escala');
    await waitFor(() =>
      expect(api.createScheduleWithAssignments).toHaveBeenCalledWith('hajaluz', expect.anything(), [
        { memberId: 'caio', roleId: 'vocal' },
      ]),
    );
  });

  it('Shift+Tab no aviso fica dentro da folha', async () => {
    renderSheet();
    await goToTeam();
    assign('Vocal', 'Ana');
    press('Voltar');
    fill('Data', NATAL);
    press('Continuar');
    const alert = await screen.findByRole('alert');
    await waitFor(() => expect(alert).toHaveFocus());
    fireEvent.keyDown(alert, { key: 'Tab', shiftKey: true });
    expect(button('Criar escala')).toHaveFocus();
  });

  it('sem conexão: avisa em vez de ficar salvando para sempre', async () => {
    const { api } = renderSheet();
    await goToTeam();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    press('Criar vazia');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Sem conexão. Conecte-se à internet para criar a escala.',
    );
    expect(api.createScheduleWithAssignments).not.toHaveBeenCalled();
  });

  it('remover com o chip dá para desfazer', async () => {
    renderSheet();
    await goToTeam();
    assign('Vocal', 'Ana');
    press('Remover Ana de Vocal');
    press('Desfazer');
    expect(button('Remover Ana de Vocal')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
  });

  it('Editar título, data e horário volta ao passo 1 com os dados', async () => {
    renderSheet();
    await goToTeam();
    press('Editar título, data e horário');
    expect(screen.getByLabelText('Horário')).toHaveValue('19:30');
  });

  it('depois de criar: mostra a equipe; Continuar editando abre a escala, Fechar só fecha', async () => {
    const { onClose, onOpen } = renderSheet();
    await goToTeam();
    assign('Vocal', 'Ana', 'Caio');
    press('Criar escala');
    const dialog = await screen.findByRole('dialog', { name: 'Escala criada!' });
    expect(dialog).toHaveTextContent('Culto de domingo');
    expect(dialog).toHaveTextContent('Vocal: Ana, Caio');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continuar editando' }));
    expect(onOpen).toHaveBeenCalledWith('s9');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('nova função criada ali mesmo já aparece para escalar', async () => {
    const { api } = renderSheet();
    await goToTeam();
    press('+ Nova função');
    fill('Nome', 'Teclado');
    press('Criar função');
    expect(await screen.findByRole('button', { name: 'Adicionar em Teclado' })).toBeInTheDocument();
    expect(api.createRole).toHaveBeenCalledWith(
      'hajaluz',
      expect.objectContaining({ id: 'teclado', section: 'banda', icon: 'teclado' }),
    );
  });

  describe('Replicar no mês', () => {
    // Domingos de janeiro de 2027 a partir do dia 17: 17, 24 e 31. Bia não pode no 24.
    const BASE = '2027-01-17';
    const listUnavailabilityOn = vi.fn(async (_mid: string, date: string) =>
      date === '2027-01-24' ? [away('bia', date, 'Viagem')] : [],
    );
    const checkbox = () =>
      screen.getByRole('checkbox', { name: 'Replicar para todos os domingos deste mês' });

    async function goReplicated(overrides: Partial<AgendaApi> = {}) {
      const view = renderSheet({ listUnavailabilityOn, ...overrides });
      fillSchedule(BASE);
      fireEvent.click(checkbox());
      press('Continuar');
      await screen.findByRole('button', { name: 'Adicionar em Vocal' });
      return view;
    }

    it('só aparece com data que se repete no mês, e a prévia traz quantidade e dias', () => {
      renderSheet();
      expect(screen.queryByRole('checkbox')).toBeNull();
      fill('Data', DOMINGO);
      expect(screen.queryByRole('checkbox')).toBeNull();
      fill('Data', BASE);
      expect(checkbox()).not.toBeChecked();
      expect(screen.queryByText(/^Serão/)).toBeNull();
      fireEvent.click(checkbox());
      expect(checkbox()).toHaveAccessibleDescription(
        /Serão 3 escalas no mesmo horário: 17, 24 e 31 jan\./,
      );
    });

    it('avisa quem fica fora em cada data e cria uma escala por data', async () => {
      const { api, onCreated, onOpen } = await goReplicated();
      assign('Vocal', 'Ana', 'Bia');
      const dates = within(screen.getByRole('region', { name: 'Também nestas datas' }));
      expect(dates.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
        expect.stringMatching(/^Dom, 24 jan.* sem Bia \(indisponível\)$/),
        expect.stringMatching(/^Dom, 31 jan[^a-z]*$/),
      ]);
      expect(
        screen.getByText(/2 pessoas em 1\/2 funções · 3 escalas · equipe incompleta em 1 data/),
      ).toBeInTheDocument();
      press('Criar 3 escalas');
      const dialog = await screen.findByRole('dialog', { name: '3 escalas criadas!' });
      expect(dialog).toHaveTextContent(/24 jan.* sem Bia \(indisponível\)/);
      const ana = { memberId: 'ana', roleId: 'vocal' };
      const bia = { memberId: 'bia', roleId: 'vocal' };
      const schedule = { title: 'Culto de domingo', time: '19:30', createdBy: 'uid-admin' };
      expect(vi.mocked(api.createScheduleWithAssignments).mock.calls).toEqual([
        ['hajaluz', { ...schedule, date: BASE }, [bia, ana]],
        ['hajaluz', { ...schedule, date: '2027-01-24' }, [ana]],
        ['hajaluz', { ...schedule, date: '2027-01-31' }, [bia, ana]],
      ]);
      expect(onCreated).toHaveBeenCalledTimes(1);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Continuar editando' }));
      expect(onOpen).toHaveBeenCalledWith('s9');
    });

    it('data em que ninguém pode: diz que fica sem equipe', async () => {
      await goReplicated();
      assign('Vocal', 'Bia');
      expect(screen.getByText(/sem Bia \(indisponível\) · fica sem equipe/)).toBeInTheDocument();
    });

    it('o aviso de conflito da data escolhida fica acima das outras datas', async () => {
      await goReplicated({
        listUnavailabilityOn: vi.fn(async (_mid: string, date: string) => [away('bia', date)]),
      });
      assign('Vocal', 'Bia');
      const dates = screen.getByRole('region', { name: 'Também nestas datas' });
      expect(
        screen.getByRole('alert').compareDocumentPosition(dates) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('desmarcar volta a criar uma só', async () => {
      const { api } = await goReplicated();
      press('Voltar');
      fireEvent.click(checkbox());
      press('Continuar');
      await screen.findByRole('button', { name: 'Adicionar em Vocal' });
      expect(screen.queryByRole('region', { name: 'Também nestas datas' })).toBeNull();
      press('Criar vazia');
      await screen.findByRole('dialog', { name: 'Escala criada!' });
      expect(api.createScheduleWithAssignments).toHaveBeenCalledTimes(1);
    });

    it('falha no meio: desfaz as criadas e avisa', async () => {
      const { api, onCreated } = await goReplicated({
        createScheduleWithAssignments: vi
          .fn<AgendaApi['createScheduleWithAssignments']>()
          .mockResolvedValueOnce('s1')
          .mockRejectedValueOnce(new Error('rede')),
      });
      press('Criar 3 vazias');
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Não foi possível criar as escalas. Tente de novo.',
      );
      expect(api.deleteSchedule).toHaveBeenCalledWith('hajaluz', 's1');
      expect(onCreated).not.toHaveBeenCalled();
    });

    it('falha no meio sem conseguir desfazer: diz a data que ficou', async () => {
      const { onCreated } = await goReplicated({
        createScheduleWithAssignments: vi
          .fn<AgendaApi['createScheduleWithAssignments']>()
          .mockResolvedValueOnce('s1')
          .mockRejectedValueOnce(new Error('rede')),
        deleteSchedule: vi.fn(async () => Promise.reject(new Error('rede'))),
      });
      press('Criar 3 vazias');
      expect(await screen.findByRole('alert')).toHaveTextContent('ficou escala criada em 17 jan');
      expect(onCreated).toHaveBeenCalledTimes(1);
    });
  });

  describe('Repetir última equipe', () => {
    const past: Schedule = {
      id: 'p1',
      title: 'Culto anterior',
      date: '2026-12-20',
      time: '19:30',
      createdAt: null,
      createdBy: 'u',
    };
    const entry = (memberId: string, roleId: string): TeamEntry => ({
      memberId,
      roleId,
      status: 'confirmed',
    });

    it('preenche só as funções vazias, sem quem saiu, e dá para desfazer', async () => {
      const { api } = renderSheet({
        listSchedules: vi.fn(async () => [past]),
        listAssignments: vi.fn(async () => [
          entry('bia', 'vocal'),
          entry('caio', 'guitarra'),
          entry('saiu', 'guitarra'),
        ]),
      });
      await goToTeam();
      assign('Vocal', 'Ana');
      press('Repetir última equipe');
      expect(
        await screen.findByRole('button', { name: 'Remover Caio de Guitarra' }),
      ).toBeInTheDocument();
      expect(api.listAssignments).toHaveBeenCalledWith('hajaluz', 'p1');
      expect(screen.queryByRole('button', { name: /^Remover Bia de Vocal/ })).toBeNull();
      expect(screen.getByText(/Equipe de “Culto anterior” .*repetida/)).toBeInTheDocument();
      press('Desfazer');
      expect(screen.queryByRole('button', { name: 'Remover Caio de Guitarra' })).toBeNull();
      expect(button('Remover Ana de Vocal')).toBeInTheDocument();
    });

    it('sem escala anterior com equipe: diz isso', async () => {
      renderSheet();
      await goToTeam();
      press('Repetir última equipe');
      expect(
        await screen.findByText('Nenhuma escala anterior tem equipe para repetir.'),
      ).toBeInTheDocument();
    });

    it('erro ao buscar: avisa e não muda a equipe', async () => {
      renderSheet({ listSchedules: vi.fn(async () => Promise.reject(new Error('rede'))) });
      await goToTeam();
      assign('Vocal', 'Ana');
      press('Repetir última equipe');
      expect(await screen.findByText(/^Não foi possível buscar a última equipe/)).toBeVisible();
      expect(button('Remover Ana de Vocal')).toBeEnabled();
      expect(screen.getAllByRole('button', { name: /^Remover/ })).toHaveLength(1);
    });

    it('enquanto busca: não há Desfazer para se perder, e Esc ainda fecha', async () => {
      const { onClose } = renderSheet({ listSchedules: vi.fn(() => new Promise<never>(() => {})) });
      await goToTeam();
      assign('Vocal', 'Ana');
      press('Remover Ana de Vocal');
      expect(button('Desfazer')).toBeInTheDocument();
      press('Repetir última equipe');
      expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
      expect(button('Criar vazia')).toBeDisabled();
      const sheet = screen.getByRole('dialog', { name: 'Quem vai servir' });
      expect(sheet).toHaveFocus();
      fireEvent.keyDown(sheet, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
