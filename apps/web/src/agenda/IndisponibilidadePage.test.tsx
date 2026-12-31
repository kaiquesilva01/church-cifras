import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgendaApi } from './agendaApi';
import { IndisponibilidadePage } from './IndisponibilidadePage';
import type { Unavailability } from './types';

const item = (
  date: string,
  reason?: string,
  memberId = 'ana',
  createdBy = memberId,
): Unavailability => ({
  id: `${memberId}_${date}`,
  memberId,
  date,
  ...(reason !== undefined ? { reason } : {}),
  createdAt: null,
  createdBy,
});
const schedule = (id: string, date: string) => ({
  id,
  title: 'Culto',
  date,
  time: '19:00',
  createdAt: null,
  createdBy: 'adm',
});

/** Api falsa; cada método pode ser sobrescrito pelo teste. */
function renderPage(overrides: Partial<AgendaApi> = {}, isAdmin = false) {
  const api = {
    listUnavailability: vi.fn(async () => [] as Unavailability[]),
    saveUnavailability: vi.fn(async () => undefined),
    listRoles: vi.fn(async () => []),
    listSchedules: vi.fn(async () => []),
    listMyAssignments: vi.fn(async () => []),
    listAssignments: vi.fn(async () => []),
    ...overrides,
  } as unknown as AgendaApi;
  render(
    <MemoryRouter>
      <IndisponibilidadePage
        api={api}
        ministryId="hajaluz"
        memberId="ana"
        memberName="Ana"
        isAdmin={isAdmin}
      />
    </MemoryRouter>,
  );
  return { api };
}

const lista = (...items: Unavailability[]) => ({ listUnavailability: vi.fn(async () => items) });
const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-20T15:00:00Z') });
});
afterEach(() => vi.useRealTimers());

describe('IndisponibilidadePage', () => {
  it('mostra esqueleto enquanto carrega', () => {
    renderPage({ listUnavailability: vi.fn(() => new Promise<Unavailability[]>(() => {})) });
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('sem registros: diz que a pessoa está disponível', async () => {
    renderPage();
    expect(await screen.findByText('Nenhuma data bloqueada')).toBeInTheDocument();
  });

  it('um cartão por período, com data, quando e motivo; passadas no fim', async () => {
    renderPage(
      lista(
        item('2026-12-01'),
        item('2026-12-21', 'Viagem'),
        item('2026-12-22', 'Viagem'),
        item('2027-01-10'),
      ),
    );
    await screen.findByText('21 – 22 dez 2026');
    const cards = screen.getAllByRole('listitem');
    expect(cards).toHaveLength(3);
    expect(cards[0]).toHaveTextContent('Amanhã');
    expect(cards[0]).toHaveTextContent('Viagem');
    expect(cards[1]).toHaveTextContent('Dom, 10 jan 2027');
    expect(cards[2]).toHaveTextContent('Passou');
  });

  it('avisa no cartão quando a pessoa está escalada, menos se marcou ausência', async () => {
    renderPage({
      ...lista(item('2026-12-21'), item('2026-12-27')),
      listSchedules: vi.fn(async () => [
        schedule('s1', '2026-12-21'),
        schedule('s2', '2026-12-27'),
      ]),
      listMyAssignments: vi.fn(async () => [
        { memberId: 'ana', roleId: 'voz', status: 'pending' as const, scheduleId: 's1' },
        { memberId: 'ana', roleId: 'voz', status: 'absent' as const, scheduleId: 's2' },
      ]),
    });
    expect(await screen.findAllByText('Você está escalado')).toHaveLength(1);
    expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('Você está escalado');
  });

  it('falha ao ler as escalas não esconde as datas', async () => {
    renderPage({
      ...lista(item('2026-12-21')),
      listSchedules: vi.fn(() => Promise.reject(new Error('rede'))),
    });
    expect(
      await screen.findByText(/^Não foi possível conferir todas as escalas/),
    ).toBeInTheDocument();
    expect(screen.getByText('Seg, 21 dez 2026')).toBeInTheDocument();
  });

  it('erro ao carregar: alerta e Tentar de novo recarrega', async () => {
    const listUnavailability = vi
      .fn<AgendaApi['listUnavailability']>()
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce([item('2026-12-21')]);
    renderPage({ listUnavailability });
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar.');
    await press('Tentar de novo');
    expect(await screen.findByText('Seg, 21 dez 2026')).toBeInTheDocument();
  });

  it('remover tira o período inteiro e Desfazer registra de novo', async () => {
    const { api } = renderPage(lista(item('2026-12-21', 'Viagem'), item('2026-12-22', 'Viagem')));
    await press('Remover indisponibilidade de 21 – 22 dez 2026');
    const dates = ['2026-12-21', '2026-12-22'];
    expect(await screen.findByText('Nenhuma data bloqueada')).toBeInTheDocument();
    expect(api.saveUnavailability).toHaveBeenLastCalledWith('hajaluz', 'ana', { remove: dates });
    await press('Desfazer');
    expect(await screen.findByText('21 – 22 dez 2026')).toBeInTheDocument();
    expect(api.saveUnavailability).toHaveBeenLastCalledWith('hajaluz', 'ana', {
      add: dates,
      reason: 'Viagem',
    });
  });

  it('erro ao remover: alerta e o cartão continua', async () => {
    renderPage({
      ...lista(item('2026-12-21')),
      saveUnavailability: vi.fn(() => Promise.reject(new Error('rede'))),
    });
    await press('Remover indisponibilidade de Seg, 21 dez 2026');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível remover.');
    expect(screen.getByText('Seg, 21 dez 2026')).toBeInTheDocument();
  });

  it('erro ao remover e ao reler: a lista já carregada continua na tela', async () => {
    const listUnavailability = vi
      .fn<AgendaApi['listUnavailability']>()
      .mockResolvedValueOnce([item('2026-12-21')])
      .mockRejectedValue(new Error('rede'));
    renderPage({
      listUnavailability,
      saveUnavailability: vi.fn(() => Promise.reject(new Error('rede'))),
    });
    await press('Remover indisponibilidade de Seg, 21 dez 2026');
    await waitFor(() => expect(listUnavailability).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível remover.');
    expect(screen.getByText('Seg, 21 dez 2026')).toBeInTheDocument();
  });

  it('erro ao desfazer: avisa que a data não voltou', async () => {
    const saveUnavailability = vi
      .fn<AgendaApi['saveUnavailability']>()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce(undefined);
    renderPage({ ...lista(item('2026-12-21')), saveUnavailability });
    await press('Remover indisponibilidade de Seg, 21 dez 2026');
    await press('Desfazer');
    expect(await screen.findByRole('alert')).toHaveTextContent('Seg, 21 dez 2026');
    await press('Tentar de novo');
    expect(await screen.findByText('Seg, 21 dez 2026')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('registrar: recarrega, anuncia e põe o foco no título', async () => {
    const listUnavailability = vi
      .fn<AgendaApi['listUnavailability']>()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([item('2026-12-21')]);
    renderPage({ listUnavailability });
    await press('Nova indisponibilidade');
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-21' } });
    await press('Registrar');
    expect(await screen.findByText('Seg, 21 dez 2026')).toBeInTheDocument();
    expect(screen.getByText('Indisponibilidade registrada.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  });

  it('mostra o que o admin registrou, e a pessoa pode mudar', async () => {
    renderPage(lista(item('2026-12-21', 'Viagem', 'ana', 'adm'), item('2026-12-22', 'Viagem')));
    await screen.findByText('Registrada pelo admin');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /^Remover/ })).toHaveLength(2);
  });

  it('editar abre a folha preenchida', async () => {
    renderPage(lista(item('2026-12-21', 'Viagem')));
    await press('Editar indisponibilidade de Seg, 21 dez 2026');
    expect(screen.getByLabelText('Data')).toHaveValue('2026-12-21');
    expect(screen.getByLabelText('Motivo (opcional)')).toHaveValue('Viagem');
  });
});

describe('IndisponibilidadePage do admin', () => {
  const member = (uid: string, displayName: string, roles: string[] = []) => ({
    uid,
    displayName,
    email: null,
    photoURL: null,
    roles,
  });
  const adminApi = (...items: Unavailability[]) => ({
    listAllUnavailability: vi.fn(async () => items),
    listMembers: vi.fn(async () => [member('ana', 'Ana'), member('bia', 'Bia', ['voz', 'velha'])]),
    listRoles: vi.fn(async () => [{ id: 'voz', name: 'Backing', createdAt: null, createdBy: 'x' }]),
  });
  const team = () => screen.findByRole('region', { name: 'Indisponibilidade da equipe' });

  it('mostra de quem é cada data, com função e motivo, sem botões no que a pessoa registrou', async () => {
    renderPage(adminApi(item('2026-12-21', 'Viagem', 'bia'), item('2027-01-10')), true);
    const region = await team();
    const [bia, ana] = within(region).getAllByRole('listitem');
    expect(bia).toHaveTextContent('Bia');
    expect(bia).toHaveTextContent('Backing');
    expect(bia).toHaveTextContent('Seg, 21 dez 2026');
    expect(bia).toHaveTextContent('Viagem');
    expect(ana).toHaveTextContent('Você');
    expect(within(region).queryByRole('button')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Remover indisponibilidade de Dom, 10 jan 2027' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Remover/ })).toHaveLength(1);
  });

  it('marca quem está escalado na data', async () => {
    const listAssignments = vi.fn(async () => [
      { memberId: 'bia', roleId: 'voz', status: 'confirmed' as const },
    ]);
    renderPage(
      {
        ...adminApi(item('2026-12-21', undefined, 'bia')),
        listSchedules: vi.fn(async () => [
          schedule('s1', '2026-12-21'),
          schedule('s2', '2026-12-28'),
        ]),
        listAssignments,
      },
      true,
    );
    expect(await within(await team()).findByText('Está na escala')).toBeInTheDocument();
    expect(listAssignments).toHaveBeenCalledTimes(1);
  });

  it('uma equipe que não carrega não apaga o aviso da própria pessoa', async () => {
    renderPage(
      {
        ...adminApi(item('2026-12-21'), item('2026-12-21', undefined, 'bia')),
        listSchedules: vi.fn(async () => [schedule('s1', '2026-12-21')]),
        listMyAssignments: vi.fn(async () => [
          { memberId: 'ana', roleId: 'voz', status: 'pending' as const, scheduleId: 's1' },
        ]),
        listAssignments: vi.fn(() => Promise.reject(new Error('rede'))),
      },
      true,
    );
    expect(await screen.findByText('Você está escalado')).toBeInTheDocument();
    expect(screen.getByText(/^Não foi possível conferir todas as escalas/)).toBeInTheDocument();
  });

  it('com muitos registros, busca por pessoa ou motivo sem ligar para acento', async () => {
    const days = ['21', '23', '25', '27', '29'].map((d) => item(`2026-12-${d}`, undefined, 'bia'));
    renderPage(adminApi(...days, item('2027-01-10', 'Saúde')), true);
    const region = await team();
    fireEvent.change(within(region).getByRole('searchbox'), { target: { value: 'saude' } });
    expect(within(region).getAllByRole('listitem')).toHaveLength(1);
    fireEvent.change(within(region).getByRole('searchbox'), { target: { value: 'zzz' } });
    expect(region).toHaveTextContent('Nada encontrado');
  });

  it('data de outra pessoa não impede o admin de registrar a própria', async () => {
    const { api } = renderPage(adminApi(item('2026-12-21', undefined, 'bia')), true);
    await press('Nova indisponibilidade');
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-21' } });
    await press('Registrar');
    await waitFor(() => expect(api.saveUnavailability).toHaveBeenCalledTimes(1));
  });

  it('registra para outra pessoa e destaca o cartão dela, não o próprio', async () => {
    const mine = item('2026-12-21');
    const all = adminApi(mine);
    all.listAllUnavailability
      .mockResolvedValueOnce([mine])
      .mockResolvedValue([mine, item('2026-12-21', undefined, 'bia', 'ana')]);
    const { api } = renderPage(all, true);
    await press('Nova indisponibilidade');
    fireEvent.change(screen.getByLabelText('Pessoa'), { target: { value: 'bia' } });
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-21' } });
    await press('Registrar');
    expect(await screen.findByText('Indisponibilidade de Bia registrada.')).toBeInTheDocument();
    expect(await screen.findByText('Registrada por você')).toBeInTheDocument();
    expect(api.saveUnavailability).toHaveBeenCalledWith(
      'hajaluz',
      'bia',
      expect.objectContaining({ add: ['2026-12-21'], createdBy: 'ana' }),
    );
    const fresh = document.querySelectorAll('.indisp-card--novo');
    expect(fresh).toHaveLength(1);
    expect(fresh[0]).toHaveTextContent('Bia');
  });

  it('avisa que a pessoa escolhida está na escala, mesmo em data sem nenhum registro', async () => {
    renderPage(
      {
        ...adminApi(),
        listSchedules: vi.fn(async () => [schedule('s1', '2026-12-21')]),
        listAssignments: vi.fn(async () => [
          { memberId: 'bia', roleId: 'voz', status: 'pending' as const },
        ]),
      },
      true,
    );
    await press('Nova indisponibilidade');
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-21' } });
    expect(await screen.findByText('Há escala nesse dia: Culto.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Pessoa'), { target: { value: 'bia' } });
    expect(await screen.findByText('Bia está na escala: Culto.')).toBeInTheDocument();
  });

  it('edita, remove e desfaz só o que ele registrou para alguém', async () => {
    const { api } = renderPage(
      adminApi(
        item('2026-12-21', 'Viagem', 'bia', 'ana'),
        item('2026-12-23', undefined, 'bia'),
        item('2026-12-25', undefined, 'bia', 'adm2'),
      ),
      true,
    );
    const region = await team();
    expect(within(region).getAllByRole('button')).toHaveLength(2);
    await press('Editar indisponibilidade de Bia, Seg, 21 dez 2026');
    expect(screen.getByRole('dialog')).toHaveTextContent('Bia');
    await press('Cancelar');
    await press('Remover indisponibilidade de Bia, Seg, 21 dez 2026');
    await screen.findByRole('button', { name: 'Desfazer' });
    expect(api.saveUnavailability).toHaveBeenLastCalledWith('hajaluz', 'bia', {
      remove: ['2026-12-21'],
    });
    expect(within(region).getAllByRole('listitem')).toHaveLength(2);
    await press('Desfazer');
    await waitFor(() => expect(within(region).getAllByRole('listitem')).toHaveLength(3));
    expect(api.saveUnavailability).toHaveBeenLastCalledWith('hajaluz', 'bia', {
      add: ['2026-12-21'],
      reason: 'Viagem',
      createdBy: 'ana',
    });
  });

  it('erro ao remover a de outra pessoa aparece na seção da equipe', async () => {
    renderPage(
      {
        ...adminApi(item('2026-12-21', undefined, 'bia', 'ana')),
        saveUnavailability: vi.fn(() => Promise.reject(new Error('rede'))),
      },
      true,
    );
    await press('Remover indisponibilidade de Bia, Seg, 21 dez 2026');
    expect(await within(await team()).findByRole('alert')).toHaveTextContent(
      'Não foi possível remover.',
    );
  });

  it('quem saiu do ministério aparece sem nome, sem quebrar a lista', async () => {
    renderPage(adminApi(item('2026-12-21', undefined, 'saiu')), true);
    expect(within(await team()).getByRole('listitem')).toHaveTextContent(
      'Pessoa fora do ministério',
    );
  });

  it('equipe sem registros mostra o vazio', async () => {
    renderPage(adminApi(), true);
    expect(await team()).toHaveTextContent('Ninguém da equipe registrou indisponibilidade.');
  });

  it('o membro não vê a seção nem lê a dos outros', async () => {
    const all = adminApi();
    renderPage(all);
    await screen.findByText('Nenhuma data bloqueada');
    expect(screen.queryByRole('region', { name: 'Indisponibilidade da equipe' })).toBeNull();
    expect(all.listAllUnavailability).not.toHaveBeenCalled();
  });
});
