import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgendaApi } from './agendaApi';
import { MinhaEscala } from './MinhaEscala';
import type { MyAssignment } from './presence';
import type { AssignmentStatus, Role, Schedule } from './types';

const role = (id: string, name: string): Role => ({ id, name, createdAt: null, createdBy: 'u' });
const schedule = (id: string, title: string, date: string): Schedule => ({
  id,
  title,
  date,
  time: '19:30',
  createdAt: null,
  createdBy: 'u',
});
const mine = (
  scheduleId: string,
  roleId: string,
  status: AssignmentStatus = 'pending',
): MyAssignment => ({ scheduleId, memberId: 'ana', roleId, status });

const schedules: Record<string, Schedule> = {
  natal: schedule('natal', 'Culto de Natal', '2099-12-25'),
  culto: schedule('culto', 'Culto de domingo', '2099-12-20'),
};

function renderList(overrides: Partial<AgendaApi> = {}) {
  const api = {
    listMyAssignments: vi.fn<AgendaApi['listMyAssignments']>(async () => [
      mine('natal', 'vocal', 'confirmed'),
      mine('culto', 'vocal'),
      mine('culto', 'guitarra'),
    ]),
    listRoles: vi.fn(async () => [role('guitarra', 'Guitarra'), role('vocal', 'Vocal')]),
    getSchedule: vi.fn<AgendaApi['getSchedule']>(async (_mid, id) => schedules[id] ?? null),
    respondAssignment: vi.fn<AgendaApi['respondAssignment']>(async () => undefined),
    ...overrides,
  };
  render(
    <MemoryRouter>
      <MinhaEscala
        api={api as unknown as AgendaApi}
        ministryId="hajaluz"
        userId="ana"
        today="2099-12-01"
      />
    </MemoryRouter>,
  );
  return api;
}

const card = async (title: string) =>
  within((await screen.findByRole('link', { name: title })).closest('li')!);
const CONFIRMAR = 'Confirmar presença em Vocal, Culto de domingo, 20 Dez, 19:30';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('MinhaEscala', () => {
  it('lista por data, um cartão por escala, com as funções e a presença de cada uma', async () => {
    const api = renderList();
    const culto = await card('Culto de domingo');
    expect(screen.getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Culto de domingo',
      'Culto de Natal',
    ]);
    expect(screen.getByRole('link', { name: 'Culto de domingo' })).toHaveAttribute(
      'href',
      '/agenda/culto',
    );
    expect(culto.getByText('Domingo · 19:30')).toBeInTheDocument();
    expect(culto.getAllByRole('group').map((g) => g.getAttribute('aria-label'))).toEqual([
      'Sua presença em Guitarra',
      'Sua presença em Vocal',
    ]);
    expect(culto.getAllByText('Pendente')).toHaveLength(2);
    expect((await card('Culto de Natal')).getByText('Confirmado')).toBeInTheDocument();
    expect(api.listMyAssignments).toHaveBeenCalledWith('hajaluz', 'ana', '2099-12-01');
    // Duas funções na mesma escala: uma leitura só.
    expect(api.getSchedule).toHaveBeenCalledTimes(2);
  });

  it('só o pendente tem botões', async () => {
    renderList();
    expect((await card('Culto de Natal')).queryAllByRole('button')).toEqual([]);
    expect((await card('Culto de domingo')).getAllByRole('button')).toHaveLength(4);
  });

  it('responder: os botões daquela função somem na hora, com o foco no selo', async () => {
    let finish = () => {};
    const respondAssignment = vi.fn<AgendaApi['respondAssignment']>(
      () => new Promise((resolve) => (finish = () => resolve())),
    );
    const api = renderList({ respondAssignment });
    const culto = await card('Culto de domingo');
    fireEvent.click(culto.getByRole('button', { name: CONFIRMAR }));
    const vocal = within(culto.getByRole('group', { name: 'Sua presença em Vocal' }));
    expect(vocal.queryAllByRole('button')).toEqual([]);
    expect(vocal.getByText('Salvando…')).toBeInTheDocument();
    await waitFor(() => expect(vocal.getByText('Confirmado').parentElement).toHaveFocus());
    finish();
    await waitFor(() => expect(vocal.queryByText('Salvando…')).toBeNull());
    expect(vocal.getByText('Confirmado')).toBeInTheDocument();
    expect(api.respondAssignment).toHaveBeenCalledWith(
      'hajaluz',
      'culto',
      mine('culto', 'vocal'),
      'confirmed',
    );
    // A outra função continua esperando a resposta dela.
    expect(
      within(culto.getByRole('group', { name: 'Sua presença em Guitarra' })).getAllByRole('button'),
    ).toHaveLength(2);
  });

  it('marcar ausente grava absent', async () => {
    const api = renderList();
    const culto = await card('Culto de domingo');
    fireEvent.click(
      culto.getByRole('button', {
        name: 'Marcar ausente em Vocal, Culto de domingo, 20 Dez, 19:30',
      }),
    );
    expect(await culto.findByText('Ausente')).toBeInTheDocument();
    expect(api.respondAssignment).toHaveBeenCalledWith(
      'hajaluz',
      'culto',
      mine('culto', 'vocal'),
      'absent',
    );
  });

  it('falha ao gravar: os botões voltam, com o erro e o foco', async () => {
    renderList({ respondAssignment: vi.fn(async () => Promise.reject(new Error('rede'))) });
    const culto = await card('Culto de domingo');
    fireEvent.click(culto.getByRole('button', { name: CONFIRMAR }));
    expect(await culto.findByRole('alert')).toHaveTextContent(
      'Não foi possível salvar sua resposta. Tente de novo.',
    );
    await waitFor(() => expect(culto.getByRole('button', { name: CONFIRMAR })).toHaveFocus());
  });

  it('já respondida em outro aparelho: mostra a resposta que vale e diz que a nova não foi salva', async () => {
    const listMyAssignments = vi
      .fn<AgendaApi['listMyAssignments']>()
      .mockResolvedValueOnce([mine('culto', 'vocal')])
      .mockResolvedValue([mine('culto', 'vocal', 'absent')]);
    renderList({
      listMyAssignments,
      respondAssignment: vi.fn(async () => Promise.reject(new Error('negado'))),
    });
    const culto = await card('Culto de domingo');
    fireEvent.click(culto.getByRole('button', { name: CONFIRMAR }));
    expect(await culto.findByText('Ausente')).toBeInTheDocument();
    expect(culto.queryAllByRole('button')).toEqual([]);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(
      'Sua resposta em Vocal, Culto de domingo, 20 Dez, 19:30 não foi salva: já havia outra, “Ausente”.',
    );
    await waitFor(() => expect(alert).toHaveFocus());
  });

  it('removida da escala com a tela aberta: diz por que o cartão sumiu', async () => {
    const listMyAssignments = vi
      .fn<AgendaApi['listMyAssignments']>()
      .mockResolvedValueOnce([mine('culto', 'vocal')])
      .mockResolvedValue([]);
    renderList({
      listMyAssignments,
      respondAssignment: vi.fn(async () => Promise.reject(new Error('negado'))),
    });
    fireEvent.click((await card('Culto de domingo')).getByRole('button', { name: CONFIRMAR }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Sua resposta não foi salva: você não está mais em Vocal, Culto de domingo, 20 Dez, 19:30.',
    );
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.getByText('Você não está em nenhuma escala por enquanto.')).toBeInTheDocument();
  });

  it('a gravação valeu mas a confirmação se perdeu: não diz que falhou', async () => {
    const listMyAssignments = vi
      .fn<AgendaApi['listMyAssignments']>()
      .mockResolvedValueOnce([mine('culto', 'vocal')])
      .mockResolvedValue([mine('culto', 'vocal', 'confirmed')]);
    renderList({
      listMyAssignments,
      respondAssignment: vi.fn(async () => Promise.reject(new Error('rede'))),
    });
    const culto = await card('Culto de domingo');
    fireEvent.click(culto.getByRole('button', { name: CONFIRMAR }));
    await waitFor(() => expect(culto.queryByText('Salvando…')).toBeNull());
    expect(culto.getByText('Confirmado')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('nem gravar nem reler deu certo: os botões voltam com o erro', async () => {
    const listMyAssignments = vi
      .fn<AgendaApi['listMyAssignments']>()
      .mockResolvedValueOnce([mine('culto', 'vocal')])
      .mockRejectedValue(new Error('rede'));
    renderList({
      listMyAssignments,
      respondAssignment: vi.fn(async () => Promise.reject(new Error('rede'))),
    });
    const culto = await card('Culto de domingo');
    fireEvent.click(culto.getByRole('button', { name: CONFIRMAR }));
    expect(await culto.findByRole('alert')).toHaveTextContent('Tente de novo.');
    expect(culto.getByRole('button', { name: CONFIRMAR })).toBeInTheDocument();
  });

  it('o dia vira com a tela aberta: o toque não grava e diz por quê', async () => {
    const api = renderList({ listMyAssignments: vi.fn(async () => [mine('culto', 'vocal')]) });
    const culto = await card('Culto de domingo');
    const confirmar = culto.getByRole('button', { name: CONFIRMAR });
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2099-12-21T12:00:00Z') });
    fireEvent.click(confirmar);
    expect(culto.getByRole('alert')).toHaveTextContent('Esta escala já passou');
    expect(culto.queryAllByRole('button')).toEqual([]);
    expect(culto.getByText('Pendente').parentElement).toHaveFocus();
    expect(api.respondAssignment).not.toHaveBeenCalled();
  });

  it('escala que já passou: sem botões', async () => {
    renderList({
      listMyAssignments: vi.fn(async () => [mine('ontem', 'vocal')]),
      getSchedule: vi.fn(async () => schedule('ontem', 'Culto de ontem', '2020-01-05')),
    });
    expect((await card('Culto de ontem')).queryAllByRole('button')).toEqual([]);
  });

  it('sem conexão: avisa e não tenta gravar', async () => {
    const api = renderList();
    const culto = await card('Culto de domingo');
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    fireEvent.click(culto.getByRole('button', { name: CONFIRMAR }));
    expect(culto.getByRole('alert')).toHaveTextContent('Sem conexão.');
    expect(api.respondAssignment).not.toHaveBeenCalled();
  });

  it('diz como mudar só quando há resposta', async () => {
    renderList({ listMyAssignments: vi.fn(async () => [mine('culto', 'vocal')]) });
    const culto = await card('Culto de domingo');
    expect(screen.queryByText(/Precisa mudar a resposta/)).toBeNull();
    fireEvent.click(culto.getByRole('button', { name: CONFIRMAR }));
    expect(await screen.findByText(/Precisa mudar a resposta/)).toBeInTheDocument();
  });

  it('função ou escala excluída não aparece', async () => {
    renderList({
      listMyAssignments: vi.fn(async () => [mine('culto', 'teclado'), mine('sumiu', 'vocal')]),
    });
    expect(
      await screen.findByText('Você não está em nenhuma escala por enquanto.'),
    ).toBeInTheDocument();
  });

  it('erro de carga: Tentar de novo recarrega', async () => {
    const listMyAssignments = vi
      .fn<AgendaApi['listMyAssignments']>()
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValue([mine('culto', 'vocal')]);
    renderList({ listMyAssignments });
    expect(screen.getByRole('status')).toHaveTextContent('Carregando…');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar suas escalas. Tente de novo.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('link', { name: 'Culto de domingo' })).toBeInTheDocument();
  });
});
