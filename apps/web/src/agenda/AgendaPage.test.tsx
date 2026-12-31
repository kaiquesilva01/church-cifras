import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthState } from '../auth/useAuth';
import { todayLocal } from '../setlists/dates';
import { authStateFor } from '../test/authState';
import type { AgendaApi } from './agendaApi';
import { AgendaPage } from './AgendaPage';
import type { Schedule } from './types';

const VOCAL = { id: 'vocal', name: 'Vocal', createdAt: null, createdBy: 'u' };
const ensaio: Schedule = {
  id: 's2',
  title: 'Ensaio',
  date: '2026-12-24',
  time: '19:00',
  createdAt: null,
  createdBy: 'uid-admin',
};
const culto: Schedule = {
  id: 's1',
  title: 'Culto de domingo',
  date: '2026-12-27',
  time: '19:30',
  createdAt: null,
  createdBy: 'uid-admin',
};

function fakeApi(overrides: Partial<AgendaApi> = {}): AgendaApi {
  return {
    listSchedules: vi.fn(async () => []),
    createScheduleWithAssignments: vi.fn(async () => 's9'),
    listRoles: vi.fn(async () => []),
    listMembers: vi.fn(async () => []),
    listUnavailabilityOn: vi.fn(async () => []),
    listAssignments: vi.fn(async () => []),
    listMyAssignments: vi.fn(async () => []),
    ...overrides,
  } as unknown as AgendaApi;
}

function renderPage(
  api: AgendaApi,
  { role = 'member', path = '/agenda' }: { role?: 'admin' | 'member'; path?: string } = {},
) {
  const auth: AuthState = authStateFor(role);
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <AgendaPage api={api} ministryId="hajaluz" userId="uid-admin" isAdmin={role === 'admin'} />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  vi.useRealTimers();
});

describe('AgendaPage', () => {
  it('mostra Carregando… enquanto lê as escalas', () => {
    const api = fakeApi({ listSchedules: vi.fn(() => new Promise<Schedule[]>(() => undefined)) });
    renderPage(api);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando…');
  });

  it('sem escalas, o admin vê o convite para criar; o membro vê o texto neutro', async () => {
    const { unmount } = renderPage(fakeApi(), { role: 'admin' });
    expect(
      await screen.findByText('Toque em ＋ Nova escala para criar a primeira.'),
    ).toBeInTheDocument();
    unmount();
    renderPage(fakeApi(), { role: 'member' });
    expect(
      await screen.findByText('As escalas aparecem aqui quando forem criadas.'),
    ).toBeInTheDocument();
  });

  it('lista as escalas na ordem da API, com dia da semana e horário', async () => {
    const api = fakeApi({ listSchedules: vi.fn(async () => [ensaio, culto]) });
    const { container } = renderPage(api);
    await screen.findByText('Ensaio');
    const titles = [...container.querySelectorAll('.agenda-card-title')].map((n) => n.textContent);
    expect(titles).toEqual(['Ensaio', 'Culto de domingo']);
    expect(screen.getByText('Quinta · 19:00')).toBeInTheDocument();
    expect(screen.getByText('Domingo · 19:30')).toBeInTheDocument();
  });

  it('erro ao carregar: alerta e Tentar de novo recarrega', async () => {
    const listSchedules = vi
      .fn<AgendaApi['listSchedules']>()
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce([ensaio]);
    renderPage(fakeApi({ listSchedules }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as escalas. Tente de novo.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Ensaio')).toBeInTheDocument();
    expect(listSchedules).toHaveBeenCalledTimes(2);
  });

  it('só o admin vê ＋ Nova escala; o admin abre a folha', async () => {
    const { unmount } = renderPage(fakeApi(), { role: 'member' });
    await screen.findByText('As escalas aparecem aqui quando forem criadas.');
    expect(screen.queryByRole('button', { name: '＋ Nova escala' })).toBeNull();
    unmount();

    renderPage(fakeApi(), { role: 'admin' });
    fireEvent.click(await screen.findByRole('button', { name: '＋ Nova escala' }));
    expect(screen.getByRole('dialog', { name: 'Nova escala' })).toBeInTheDocument();
  });

  it('depois de criar, confirma, a lista é lida de novo e Fechar volta a ela', async () => {
    const listSchedules = vi.fn(async () => [] as Schedule[]);
    const createScheduleWithAssignments = vi.fn(async () => 's9');
    renderPage(fakeApi({ listSchedules, createScheduleWithAssignments }), { role: 'admin' });
    fireEvent.click(await screen.findByRole('button', { name: '＋ Nova escala' }));
    const dialog = screen.getByRole('dialog', { name: 'Nova escala' });
    fireEvent.change(within(dialog).getByLabelText('Título'), {
      target: { value: 'Culto de domingo' },
    });
    fireEvent.change(within(dialog).getByLabelText('Data'), { target: { value: '2026-12-27' } });
    fireEvent.change(within(dialog).getByLabelText('Horário'), { target: { value: '19:30' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continuar' }));
    await screen.findByText('Nenhuma função cadastrada');
    fireEvent.click(screen.getByRole('button', { name: 'Criar vazia' }));
    const created = await screen.findByRole('dialog', { name: 'Escala criada!' });
    await waitFor(() => expect(listSchedules).toHaveBeenCalledTimes(2));
    fireEvent.click(within(created).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(createScheduleWithAssignments).toHaveBeenCalledTimes(1);
  });

  it('a aba Minha Escala lê as atribuições da pessoa, não a lista geral', async () => {
    const api = fakeApi();
    renderPage(api, { role: 'admin', path: '/agenda?aba=minha-escala' });
    expect(
      await screen.findByText('Você não está em nenhuma escala por enquanto.'),
    ).toBeInTheDocument();
    expect(api.listMyAssignments).toHaveBeenCalledWith(
      'hajaluz',
      'uid-admin',
      todayLocal(new Date()),
    );
    expect(api.listSchedules).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: '＋ Nova escala' })).toBeNull();
  });

  it('o cartão conta a presença das escalas de hoje em diante; as passadas não são lidas', async () => {
    const listAssignments = vi.fn<AgendaApi['listAssignments']>(async () => [
      { memberId: 'ana', roleId: 'vocal', status: 'confirmed' },
      { memberId: 'bia', roleId: 'vocal', status: 'pending' },
      // Função excluída: ninguém a vê para responder.
      { memberId: 'bia', roleId: 'excluida', status: 'pending' },
    ]);
    const passada = { ...ensaio, date: '2020-01-05' };
    const futura = { ...culto, date: '2099-12-27' };
    renderPage(
      fakeApi({
        listSchedules: vi.fn(async () => [passada, futura]),
        listRoles: vi.fn(async () => [VOCAL]),
        listAssignments,
      }),
    );
    const counts = await screen.findByRole('list', { name: 'Presença' });
    expect(
      within(counts)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['1 confirmado', '1 pendente']);
    expect(listAssignments).toHaveBeenCalledTimes(1);
    expect(listAssignments).toHaveBeenCalledWith('hajaluz', 's1');
  });

  it('se a contagem falha, a lista continua e só o cartão fica sem ela', async () => {
    const listAssignments = vi.fn(async () => Promise.reject(new Error('rede')));
    const futura = { ...culto, date: '2099-12-27' };
    renderPage(fakeApi({ listSchedules: vi.fn(async () => [futura]), listAssignments }));
    expect(await screen.findByText('Culto de domingo')).toBeInTheDocument();
    await waitFor(() => expect(listAssignments).toHaveBeenCalled());
    expect(screen.queryByRole('list', { name: 'Presença' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('o atalho de indisponibilidade aparece para membro; a engrenagem só para admin', async () => {
    const { unmount } = renderPage(fakeApi(), { role: 'member' });
    expect(
      await screen.findByRole('link', { name: 'Minha indisponibilidade' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Funções da escala' })).toBeNull();
    unmount();

    renderPage(fakeApi(), { role: 'admin' });
    expect(
      await screen.findByRole('link', { name: 'Minha indisponibilidade' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Funções da escala' })).toBeInTheDocument();
  });

  it('a aba ativa tem aria-current=page', async () => {
    const { unmount } = renderPage(fakeApi());
    expect(await screen.findByRole('link', { name: 'Agenda' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Minha Escala' })).not.toHaveAttribute('aria-current');
    unmount();

    renderPage(fakeApi(), { path: '/agenda?aba=minha-escala' });
    expect(screen.getByRole('link', { name: 'Minha Escala' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('depois de excluir uma escala, mostra o aviso com foco', async () => {
    render(
      <AuthContext.Provider value={authStateFor('admin')}>
        <MemoryRouter
          initialEntries={[{ pathname: '/agenda', state: { notice: 'Escala excluída.' } }]}
        >
          <AgendaPage api={fakeApi()} ministryId="hajaluz" userId="uid-admin" isAdmin />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    const notice = screen.getByText('Escala excluída.');
    expect(notice).toHaveFocus();
    await screen.findByText('Nenhuma escala ainda.');
    expect(notice).toBeInTheDocument();
  });
});
