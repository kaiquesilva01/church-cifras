import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { NovaEscalaSheet } from './NovaEscalaSheet';
import type { Role, Unavailability } from './types';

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
    createScheduleWithAssignments: vi.fn(async () => undefined),
    ...overrides,
  };
  const onClose = vi.fn();
  const onCreated = vi.fn();
  render(
    <NovaEscalaSheet
      api={api as unknown as AgendaApi}
      ministryId="hajaluz"
      createdBy="uid-admin"
      onClose={onClose}
      onCreated={onCreated}
    />,
  );
  return { api, onClose, onCreated };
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

const picker = (roleName: string) => screen.getByRole('dialog', { name: `Escalar em ${roleName}` });

function assign(roleName: string, person: string) {
  press(`Adicionar em ${roleName}`);
  fireEvent.click(within(picker(roleName)).getByRole('button', { name: new RegExp(`^${person}`) }));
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
    press('Criar escala');
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(api.createScheduleWithAssignments).toHaveBeenCalledWith(
      'hajaluz',
      { title: 'Culto de domingo', date: DOMINGO, time: '19:30', createdBy: 'uid-admin' },
      [],
    );
  });

  it('o seletor põe primeiro, com ★, quem tem a função no perfil', async () => {
    renderSheet();
    await goToTeam();
    press('Adicionar em Vocal');
    const options = within(picker('Vocal')).getAllByRole('listitem');
    expect(options.map((o) => o.querySelector('.escala-nome')?.textContent)).toEqual([
      'Bia',
      'Ana',
      'Caio',
    ]);
    expect(options[0]).toHaveTextContent('★');
    expect(options[0]).toHaveTextContent('Tem esta função no perfil');
    expect(options[1]).not.toHaveTextContent('★');
  });

  it('a busca do seletor ignora acento e caixa', async () => {
    renderSheet({ listMembers: vi.fn(async () => [member('j', 'João'), member('ana', 'Ana')]) });
    await goToTeam();
    press('Adicionar em Vocal');
    fill('Buscar pessoa…', 'JOAO');
    expect(within(picker('Vocal')).getAllByRole('listitem')).toHaveLength(1);
    fill('Buscar pessoa…', 'zzz');
    expect(within(picker('Vocal')).getByText('Nada encontrado para “zzz”.')).toBeInTheDocument();
  });

  it('escolher põe o chip, fecha o seletor e devolve o foco a + Adicionar', async () => {
    renderSheet();
    await goToTeam();
    button('Adicionar em Vocal').focus();
    assign('Vocal', 'Ana');
    expect(screen.queryByRole('dialog', { name: 'Escalar em Vocal' })).toBeNull();
    expect(button('Remover Ana de Vocal')).toBeInTheDocument();
    expect(button('Adicionar em Vocal')).toHaveFocus();
  });

  it('a mesma pessoa não repete na função, mas pode servir em outra', async () => {
    const { api } = renderSheet();
    await goToTeam();
    assign('Vocal', 'Ana');
    press('Adicionar em Vocal');
    const again = within(picker('Vocal')).getByRole('button', { name: /^Ana/ });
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
    const bia = within(picker('Vocal')).getByRole('button', { name: /^Bia/ });
    expect(bia).toHaveTextContent('Indisponível nessa data');
    expect(bia).toHaveTextContent('Viagem');
    expect(bia).toBeEnabled();
    fireEvent.click(bia);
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
    expect(screen.queryByRole('dialog', { name: 'Escalar em Vocal' })).toBeNull();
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
      .mockResolvedValue(undefined);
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
    press('Criar escala');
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
    press('Criar escala');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Sem conexão. Conecte-se à internet para criar a escala.',
    );
    expect(api.createScheduleWithAssignments).not.toHaveBeenCalled();
  });
});
