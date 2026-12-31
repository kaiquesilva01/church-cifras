import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthState } from '../auth/useAuth';
import { authStateFor } from '../test/authState';
import type { AgendaApi } from './agendaApi';
import { AgendaPage } from './AgendaPage';
import type { Schedule } from './types';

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
    createScheduleWithAssignments: vi.fn(async () => undefined),
    listRoles: vi.fn(async () => []),
    listMembers: vi.fn(async () => []),
    listUnavailabilityOn: vi.fn(async () => []),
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
        <AgendaPage
          api={api}
          ministryId="hajaluz"
          createdBy="uid-admin"
          isAdmin={role === 'admin'}
        />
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

  it('depois de criar, a folha fecha e a lista é lida de novo', async () => {
    const listSchedules = vi.fn(async () => [] as Schedule[]);
    const createScheduleWithAssignments = vi.fn(async () => undefined);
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
    fireEvent.click(screen.getByRole('button', { name: 'Criar escala' }));
    await waitFor(() => expect(listSchedules).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(createScheduleWithAssignments).toHaveBeenCalledTimes(1);
  });

  it('a aba Minha Escala mostra o estado fixo e não lê as escalas', () => {
    const listSchedules = vi.fn(async () => [] as Schedule[]);
    renderPage(fakeApi({ listSchedules }), { role: 'admin', path: '/agenda?aba=minha-escala' });
    expect(screen.getByText('Em breve: suas escalas aqui')).toBeInTheDocument();
    expect(
      screen.getByText('Para ver a equipe, abra a aba Agenda e toque na escala.'),
    ).toBeInTheDocument();
    expect(listSchedules).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: '＋ Nova escala' })).toBeNull();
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
          <AgendaPage api={fakeApi()} ministryId="hajaluz" createdBy="uid-admin" isAdmin />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    const notice = screen.getByText('Escala excluída.');
    expect(notice).toHaveFocus();
    await screen.findByText('Nenhuma escala ainda.');
    expect(notice).toBeInTheDocument();
  });
});
