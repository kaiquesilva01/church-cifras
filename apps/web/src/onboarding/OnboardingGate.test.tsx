import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { Link, MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgendaContext } from '../agenda/AgendaContext';
import type { AgendaApi } from '../agenda/agendaApi';
import { AuthContext, type AuthState, type MinistryRole } from '../auth/useAuth';
import { AVISOS_RECORD_KEY } from '../push/avisosPolicy';
import { avisosSession } from '../push/avisosSession';
import { PushContext, type PushService } from '../push/types';
import { SetlistsProvider } from '../setlists/SetlistsProvider';
import { authStateFor } from '../test/authState';
import { fakePushService } from '../test/fakePushService';
import { fakeSetlistApi } from '../test/fakeSetlistApi';
import { testUser } from '../test/fakeGateway';
import { OnboardingGate, READ_TIMEOUT_MS } from './OnboardingGate';
import { SLOW_MS } from './OnboardingLoading';
import type { OnboardingProgress, OnboardingStore } from './types';

const role = (id: string, name: string) => ({ id, name, createdAt: null, createdBy: 'x' });

function fakeAgenda(overrides: Partial<AgendaApi> = {}): AgendaApi {
  return {
    listRoles: vi.fn(async () => [role('violao', 'Violão'), role('vocal', 'Vocal')]),
    listMembers: vi.fn(async () => [{ ...testUser, roles: ['vocal'] }]),
    setMemberRoles: vi.fn(async () => {}),
    listMyAssignments: vi.fn(async () => []),
    getSchedule: vi.fn(async () => null),
    ...overrides,
  } as unknown as AgendaApi;
}

function fakeStore(progress: OnboardingProgress = { step: 'welcome', done: false }) {
  return {
    isDoneHere: vi.fn(() => false),
    read: vi.fn(async () => progress),
    save: vi.fn(),
  } satisfies OnboardingStore;
}

interface Options {
  store?: OnboardingStore;
  papel?: MinistryRole | null;
  auth?: Partial<AuthState>;
  path?: string;
  api?: AgendaApi;
  push?: PushService | null;
}

function setup({
  store = fakeStore(),
  papel = 'member',
  auth,
  path = '/',
  api = fakeAgenda(),
  push = null,
}: Options = {}) {
  const setlistApi = fakeSetlistApi();
  render(
    <AuthContext.Provider value={{ ...authStateFor(papel), ...auth }}>
      <PushContext.Provider value={push}>
        <MemoryRouter initialEntries={[path]}>
          <AgendaContext.Provider
            value={{
              api,
              ministryId: 'hajaluz',
              userId: testUser.uid,
              isAdmin: papel === 'admin',
            }}
          >
            <SetlistsProvider api={setlistApi}>
              <OnboardingGate store={store}>
                <p>app aberto</p>
                <Link to="/">Início</Link>
              </OnboardingGate>
            </SetlistsProvider>
          </AgendaContext.Provider>
        </MemoryRouter>
      </PushContext.Provider>
    </AuthContext.Provider>,
  );
  return { store, api };
}

const title = (name: string) => screen.findByRole('heading', { level: 1, name });
const tap = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const WELCOME = 'Tudo do louvor em um só app';

// A primeira carga do módulo é lenta e não faz parte do que se mede aqui.
beforeAll(() => import('./OnboardingFlow'));

beforeEach(() => {
  localStorage.clear();
  avisosSession.reset();
});

describe('OnboardingGate: quando aparece', () => {
  it('na primeira abertura pela Início, com as cinco funções e o ministério', async () => {
    setup();
    await title(WELCOME);
    for (const name of ['Escala', 'Repertório', 'Cifras', 'Pad', 'Metrônomo', 'Haja Luz'])
      expect(screen.getByText(name)).toBeInTheDocument();
    expect(screen.queryByText('app aberto')).toBeNull();
  });

  it('concluído neste aparelho: abre o app sem ler a conta', () => {
    const store = { ...fakeStore(), isDoneHere: () => true };
    setup({ store });
    expect(screen.getByText('app aberto')).toBeInTheDocument();
    expect(store.read).not.toHaveBeenCalled();
  });

  it('concluído em outro aparelho: abre o app', async () => {
    setup({ store: fakeStore({ step: 'next', done: true }) });
    expect(await screen.findByText('app aberto')).toBeInTheDocument();
  });

  it.each(['/?aba=repertorios', '/?aba=cantores', '/agenda', '/pad', '/mais'])(
    'sessão que começa na aba %s também vê, e termina na Início',
    async (path) => {
      setup({ path });
      await title(WELCOME);
      tap('Pular');
      expect(screen.getByText('app aberto')).toBeInTheDocument();
    },
  );

  it('começando em outra aba, retoma até o último passo', async () => {
    setup({ path: '/mais', store: fakeStore({ step: 'next', done: false }) });
    await title('Seu próximo culto');
  });

  it('admin que começa na Escala: o atalho para a Escala abre a tela', async () => {
    setup({ path: '/agenda', papel: 'admin', store: fakeStore({ step: 'first', done: false }) });
    await title('Prepare o ministério');
    fireEvent.click(screen.getByRole('link', { name: /Criar uma escala/ }));
    expect(screen.getByText('app aberto')).toBeInTheDocument();
  });

  it.each(['/musicas/s1', '/repertorios/r1', '/agenda/e1', '/agenda?aba=minha-escala'])(
    'link direto %s abre o destino',
    (path) => {
      const { store } = setup({ path });
      expect(screen.getByText('app aberto')).toBeInTheDocument();
      expect(store.read).not.toHaveBeenCalled();
    },
  );

  it('sem ministério (admin da app) não aparece', () => {
    setup({ papel: null });
    expect(screen.getByText('app aberto')).toBeInTheDocument();
  });

  it('ministério carregando: espera, sem piscar o app', () => {
    setup({ papel: null, auth: { ministryPending: true } });
    expect(screen.getByRole('status')).toHaveTextContent('Preparando o app…');
    expect(screen.queryByText('app aberto')).toBeNull();
  });

  it('falha ou demora na leitura abre o app', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    setup({ store: { ...fakeStore(), read: () => Promise.reject(new Error('offline')) } });
    expect(await screen.findByText('app aberto')).toBeInTheDocument();
    warn.mockRestore();
  });

  it('leitura que não responde abre o app no limite de tempo', () => {
    vi.useFakeTimers();
    try {
      setup({ store: { ...fakeStore(), read: () => new Promise(() => {}) } });
      expect(screen.queryByText('app aberto')).toBeNull();
      act(() => vi.advanceTimersByTime(READ_TIMEOUT_MS));
      expect(screen.getByText('app aberto')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('OnboardingGate: espera e falha', () => {
  const never = () => new Promise<never>(() => {});

  it('demorando, oferece abrir o app sem esperar o limite', () => {
    vi.useFakeTimers();
    try {
      setup({ store: { ...fakeStore(), read: never } });
      expect(screen.getByRole('status')).toHaveTextContent('Preparando o app…');
      expect(screen.queryByRole('button', { name: 'Abrir o app' })).toBeNull();
      act(() => vi.advanceTimersByTime(SLOW_MS));
      tap('Abrir o app');
      expect(screen.getByText('app aberto')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('link direto aberto durante a leitura vence o onboarding', async () => {
    let answer: (value: OnboardingProgress) => void = () => {};
    const read = () => new Promise<OnboardingProgress>((resolve) => (answer = resolve));
    let go: (path: string) => void = () => {};
    const Nav = () => {
      const navigate = useNavigate();
      useEffect(() => {
        go = (path) => void navigate(path);
      }, [navigate]);
      return null;
    };
    render(
      <AuthContext.Provider value={authStateFor('member')}>
        <MemoryRouter initialEntries={['/mais']}>
          <Nav />
          <OnboardingGate store={{ ...fakeStore(), read }}>
            <Routes>
              <Route path="/musicas/s1" element={<p>cifra aberta</p>} />
            </Routes>
          </OnboardingGate>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    act(() => go('/musicas/s1'));
    await act(async () => answer({ step: 'welcome', done: false }));
    expect(screen.getByText('cifra aberta')).toBeInTheDocument();
  });

  it('no site de teste, a falha mostra o motivo e deixa abrir o app', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const read = () => Promise.reject({ code: 'unavailable' });
    setup({ store: { ...fakeStore(), explainFailures: true, read } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Motivo: unavailable');
    tap('Abrir o app');
    expect(screen.getByText('app aberto')).toBeInTheDocument();
    warn.mockRestore();
  });
});

describe('OnboardingFlow', () => {
  it('Pular leva ao app em um toque e grava a conclusão', async () => {
    const { store } = setup();
    await title(WELCOME);
    tap('Pular');
    expect(screen.getByText('app aberto')).toBeInTheDocument();
    expect(store.save).toHaveBeenCalledWith(testUser.uid, { step: 'welcome', done: true });
  });

  it('membro: escolhe funções, grava só as próprias e chega ao próximo culto', async () => {
    const { store, api } = setup();
    await title(WELCOME);
    tap('Começar');
    expect(await title('O que você faz?')).toHaveFocus();
    expect(await screen.findByRole('checkbox', { name: 'Vocal' })).toBeChecked();
    // Sem avisos nem instalação neste aparelho, o passo do meio sai da conta.
    expect(screen.getByText('Passo 1 de 2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Violão' }));
    tap('Continuar');

    await title('Seu próximo culto');
    expect(api.setMemberRoles).toHaveBeenCalledWith('hajaluz', testUser.uid, ['vocal', 'violao']);
    expect(screen.getByText('Violão · Vocal')).toBeInTheDocument();
    expect(
      await screen.findByText('Você não está em nenhuma escala por enquanto.'),
    ).toBeInTheDocument();
    expect(store.save).toHaveBeenLastCalledWith(testUser.uid, { step: 'next', done: true });
    tap('Ir para o app');
    expect(screen.getByText('app aberto')).toBeInTheDocument();
  });

  it('sem mudar nada, Continuar não grava funções', async () => {
    const { api } = setup({ store: fakeStore({ step: 'first', done: false }) });
    await screen.findByRole('checkbox', { name: 'Vocal' });
    tap('Continuar');
    await title('Seu próximo culto');
    expect(api.setMemberRoles).not.toHaveBeenCalled();
  });

  it('falha ao salvar mantém a escolha e deixa seguir', async () => {
    const api = fakeAgenda({ setMemberRoles: vi.fn(() => Promise.reject(new Error('negado'))) });
    setup({ api, store: fakeStore({ step: 'first', done: false }) });
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Violão' }));
    tap('Continuar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar');
    expect(screen.getByRole('checkbox', { name: 'Violão' })).toBeChecked();
    tap('Agora não');
    await title('Seu próximo culto');
  });

  it.each(['Pular', 'Agora não', '‹ Voltar'])(
    '"%s" durante a gravação: a resposta atrasada não muda a tela',
    async (exit) => {
      let finish = () => {};
      const setMemberRoles = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
      const { store } = setup({
        api: fakeAgenda({ setMemberRoles }),
        push: fakePushService(),
        store: fakeStore({ step: 'first', done: false }),
      });
      fireEvent.click(await screen.findByRole('checkbox', { name: 'Violão' }));
      tap('Continuar');
      await screen.findByRole('button', { name: 'Salvando…' });
      tap(exit);
      const saves = vi.mocked(store.save).mock.calls.length;
      await act(async () => finish());
      expect(store.save).toHaveBeenCalledTimes(saves);
      if (exit === 'Pular') {
        expect(screen.getByText('app aberto')).toBeInTheDocument();
        expect(store.save).toHaveBeenLastCalledWith(testUser.uid, { step: 'first', done: true });
      } else await title(exit === 'Agora não' ? 'Fique sabendo' : WELCOME);
    },
  );

  it('falha ao carregar as funções oferece tentar de novo', async () => {
    const listRoles = vi
      .fn<AgendaApi['listRoles']>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([role('violao', 'Violão')]);
    setup({ api: fakeAgenda({ listRoles }), store: fakeStore({ step: 'first', done: false }) });
    await screen.findByRole('alert');
    tap('Tentar de novo');
    expect(await screen.findByRole('checkbox', { name: 'Violão' })).toBeInTheDocument();
  });

  it('ministério sem funções pula o passo', async () => {
    setup({
      api: fakeAgenda({ listRoles: async () => [] }),
      store: fakeStore({ step: 'first', done: false }),
    });
    await title('Seu próximo culto');
  });

  it('avisos: só pede depois do toque, confirma e segue', async () => {
    const push = fakePushService();
    setup({ push, store: fakeStore({ step: 'notices', done: false }) });
    await screen.findByRole('button', { name: 'Ativar avisos' });
    expect(push.enable).not.toHaveBeenCalled();
    tap('Ativar avisos');
    expect(await screen.findByText('✓ Avisos ativados')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continuar' })).toHaveFocus();
    expect(push.sendTest).toHaveBeenCalledOnce();
    tap('Continuar');
    await title('Seu próximo culto');
  });

  it('avisos: falha mostra o erro e deixa tentar de novo ou seguir', async () => {
    const push = fakePushService({ enable: vi.fn(() => Promise.reject(new Error('rede'))) });
    setup({ push, store: fakeStore({ step: 'notices', done: false }) });
    await screen.findByRole('button', { name: 'Ativar avisos' });
    tap('Ativar avisos');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível ativar');
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
    tap('Agora não');
    await title('Seu próximo culto');
  });

  it('"Agora não" nos avisos dispensa também o convite da aba Músicas', async () => {
    setup({ push: fakePushService(), store: fakeStore({ step: 'notices', done: false }) });
    await screen.findByRole('button', { name: 'Ativar avisos' });
    tap('Agora não');
    await title('Seu próximo culto');
    expect(localStorage.getItem(AVISOS_RECORD_KEY)).not.toBeNull();
    expect(avisosSession.isClosed()).toBe(true);
  });

  it('admin: atalhos no lugar das funções; Voltar retorna às boas-vindas', async () => {
    const { api } = setup({ papel: 'admin' });
    await title(WELCOME);
    tap('Começar');
    await title('Prepare o ministério');
    expect(screen.getByRole('link', { name: /Criar uma escala/ })).toHaveAttribute(
      'href',
      '/agenda',
    );
    expect(api.listRoles).not.toHaveBeenCalled();
    tap('‹ Voltar');
    await title(WELCOME);
  });

  it('admin: o atalho abre a tela, e a Início retoma o mesmo passo', async () => {
    setup({ papel: 'admin', store: fakeStore({ step: 'first', done: false }) });
    await title('Prepare o ministério');
    fireEvent.click(screen.getByRole('link', { name: /Ver a equipe/ }));
    expect(screen.getByText('app aberto')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Início' }));
    await title('Prepare o ministério');
  });

  it('voltar do último passo não desfaz a conclusão', async () => {
    const { store } = setup({ store: fakeStore({ step: 'first', done: false }) });
    await screen.findByRole('checkbox', { name: 'Vocal' });
    tap('Agora não');
    await title('Seu próximo culto');
    tap('‹ Voltar');
    await title('O que você faz?');
    expect(store.save).toHaveBeenLastCalledWith(testUser.uid, { step: 'first', done: true });
  });

  it('sair do último passo por um link encerra o onboarding', async () => {
    const date = '2999-01-03';
    const api = fakeAgenda({
      listMyAssignments: async () => [
        { memberId: 'x', roleId: 'vocal', status: 'pending', scheduleId: 's1' },
      ],
      getSchedule: async () => ({
        id: 's1',
        title: 'Culto de domingo',
        date,
        time: '19:00',
        createdAt: null,
        createdBy: 'x',
      }),
    });
    setup({ api, store: fakeStore({ step: 'next', done: false }) });
    expect(await screen.findByRole('button', { name: /Confirmar presença/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Culto de domingo' }));
    fireEvent.click(screen.getByRole('link', { name: 'Início' }));
    expect(screen.getByText('app aberto')).toBeInTheDocument();
  });
});
