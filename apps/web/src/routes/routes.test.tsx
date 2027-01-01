import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { reloadPage } from '../lib/reloadPage';
import { signInAs, type Scenario } from '../test/authState';
import { fakeCatalogApi } from '../test/fakeCatalogApi';
import { createFakeGateway, testUser } from '../test/fakeGateway';
import { fakeSetlistApi, makeSetlist } from '../test/fakeSetlistApi';
import { createFakeMinistriesApi } from '../test/fakeMinistriesApi';
import { fakeStatsApi } from '../test/fakeStatsApi';
import { createSetlistApi } from '../setlists/setlistApi';
import type { FirebaseServices } from '../lib/firebase';

vi.mock('../setlists/setlistApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../setlists/setlistApi')>()),
  createSetlistApi: vi.fn(() => fakeSetlistApi()),
}));

vi.mock('../agenda/agendaApi', () => ({
  createAgendaApi: () => ({
    listSchedules: async () => [],
    listRoles: async () => [],
    watchMyAssignments: () => () => undefined,
  }),
}));

const services = {} as FirebaseServices;

vi.mock('../lib/reloadPage', () => ({ reloadPage: vi.fn() }));

/** Papéis da tabela de rotas: sem acesso, membro, admin do ministério e admin da app (sem vínculo). */
type Role = 'viewer' | 'member' | 'admin' | 'appAdmin';

function scenarioOf(role: Role): Scenario {
  if (role === 'viewer') return {};
  if (role === 'appAdmin') return { appAdmin: true };
  return { ministry: { role } };
}

/** Os claims do token são a fonte do gate: o login os traz junto com o vínculo (`signInAs`). */
async function setup(path: string, signedIn?: Role) {
  const gateway = createFakeGateway();
  render(
    <App
      gateway={gateway}
      statsApi={fakeStatsApi()}
      catalogApi={fakeCatalogApi()}
      services={services}
      ministriesApi={createFakeMinistriesApi()}
      initialPath={path}
    />,
  );
  if (signedIn) signInAs(gateway, scenarioOf(signedIn));
  else await act(async () => gateway.emitUser(null));
  // Deixa as páginas lazy carregarem (o fallback "Carregando…" sai depois de uma volta de microtarefas).
  await act(async () => undefined);
  return gateway;
}

describe('routes', () => {
  beforeEach(() => {
    // Mocks de módulo não vazam entre testes (ex.: o repertório de um teste não serve ao seguinte).
    vi.mocked(createSetlistApi).mockReset();
    vi.mocked(reloadPage).mockReset();
  });

  it('admin da app sem ministério abre /repertorios/:id: "Repertório não encontrado", sem ir para Início', async () => {
    await setup('/repertorios/r1', 'appAdmin');
    expect(screen.getByRole('heading', { name: 'Repertório não encontrado' })).toBeInTheDocument();
    expect(
      screen.queryByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }),
    ).not.toBeInTheDocument();
  });

  it('admin da app cuja leitura de vínculos falha: vê o erro com "Tentar de novo", sem Início', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const failing = createFakeGateway();
    failing.onMemberships = (_uid, _cb, onError) => {
      onError(new Error('rede'));
      return () => undefined;
    };
    render(
      <App
        gateway={failing}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/pessoas"
      />,
    );
    failing.claims = { appAdmin: true, hasMinistry: false, canUploadSong: true };
    await act(async () => failing.emitUser(testUser));
    await act(async () => failing.emitProfile({ appAdmin: true }));
    await act(async () => undefined);
    expect(screen.getByRole('alert')).toHaveTextContent('Tentar de novo');
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
    expect(
      screen.queryByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }),
    ).not.toBeInTheDocument();
    warn.mockRestore();
  });

  it('redirects signed-out user to login', async () => {
    await setup('/');
    expect(screen.getByText('Entrar com Google')).toBeInTheDocument();
  });

  it('login explains that the first access chooses a ministry and waits for an admin', async () => {
    await setup('/login');
    expect(
      screen.getByText(
        'Quem entra pela primeira vez escolhe o ministério e pede para entrar. Um admin aprova.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Cifras · Louvor' })).toBeInTheDocument();
  });

  it('login screen warms the sign-in popup on mount', async () => {
    const gateway = await setup('/login');
    expect(gateway.prepareSignIn).toHaveBeenCalledTimes(1);
  });

  it('login button calls signIn', async () => {
    const gateway = await setup('/login');
    fireEvent.click(screen.getByText('Entrar com Google'));
    expect(gateway.signIn).toHaveBeenCalledTimes(1);
  });

  it('shows error when signIn fails', async () => {
    const gateway = createFakeGateway();
    gateway.signIn = () => Promise.reject(new Error('popup'));
    render(
      <App
        gateway={gateway}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/login"
      />,
    );
    act(() => gateway.emitUser(null));
    fireEvent.click(screen.getByText('Entrar com Google'));
    expect(await screen.findByText('Não foi possível entrar. Tente de novo.')).toBeInTheDocument();
  });

  it.each(['auth/popup-closed-by-user', 'auth/cancelled-popup-request'])(
    'shows no error when the popup is dismissed (%s)',
    async (code) => {
      const gateway = createFakeGateway();
      gateway.signIn = () => Promise.reject(Object.assign(new Error('popup'), { code }));
      render(
        <App
          gateway={gateway}
          statsApi={fakeStatsApi()}
          catalogApi={fakeCatalogApi()}
          services={services}
          ministriesApi={createFakeMinistriesApi()}
          initialPath="/login"
        />,
      );
      act(() => gateway.emitUser(null));
      fireEvent.click(screen.getByText('Entrar com Google'));
      await waitFor(() => expect(screen.getByText('Entrar com Google')).toBeEnabled());
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('shows home for a signed-in member without Pessoas link', async () => {
    await setup('/', 'member');
    expect(
      screen.getByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pessoas' })).not.toBeInTheDocument();
  });

  it('shows Pessoas do ministério (to Pessoas) in Mais for ministry admin only', async () => {
    await setup('/mais', 'admin');
    expect(screen.getByRole('link', { name: /^Pessoas do ministério/ })).toHaveAttribute(
      'href',
      '/pessoas',
    );
    cleanup();
    await setup('/mais', 'member');
    expect(screen.queryByRole('link', { name: /Pessoas do ministério/ })).not.toBeInTheDocument();
  });

  it('redirects non-admin away from /pessoas', async () => {
    await setup('/pessoas', 'member');
    expect(
      screen.getByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }),
    ).toBeInTheDocument();
  });

  it('RequireRole allows listed roles and redirects others', async () => {
    await setup('/pessoas', 'admin');
    expect(screen.getByRole('heading', { name: 'Pessoas' })).toBeInTheDocument();
    cleanup();
    await setup('/pessoas', 'member');
    expect(screen.queryByRole('heading', { name: 'Pessoas' })).not.toBeInTheDocument();
    expect(
      screen.getByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }),
    ).toBeInTheDocument();
  });

  it('RequireRole sends non-admins from /estatisticas to home and lets admins in', async () => {
    await setup('/estatisticas', 'member');
    expect(
      screen.getByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Estatísticas' })).not.toBeInTheDocument();
    cleanup();
    await setup('/estatisticas', 'admin');
    expect(screen.getByRole('heading', { level: 1, name: 'Estatísticas' })).toBeInTheDocument();
  });

  it('waits for the role before deciding on /pessoas', async () => {
    const gateway = createFakeGateway();
    gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: true };
    render(
      <App
        gateway={gateway}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/pessoas"
      />,
    );
    await act(async () => gateway.emitUser(testUser));
    expect(screen.getByText('Carregando…')).toBeInTheDocument();
    await act(async () => gateway.emitProfile({ appAdmin: false }));
    await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'admin' }]));
    act(() => gateway.emitMinistry({ name: 'Haja Luz', city: 'São Paulo' }));
    await act(async () => undefined);
    expect(screen.getByRole('heading', { name: 'Pessoas' })).toBeInTheDocument();
  });

  it('shows a retry error instead of waiting forever when the ministry fails to load', async () => {
    await setup('/pessoas', 'admin');
    expect(screen.getByRole('heading', { name: 'Pessoas' })).toBeInTheDocument();
    cleanup();
    const failing = createFakeGateway();
    render(
      <App
        gateway={failing}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/pessoas"
      />,
    );
    failing.claims = { appAdmin: false, hasMinistry: true, canUploadSong: true };
    await act(async () => failing.emitUser(testUser));
    await act(async () => failing.emitProfile({ appAdmin: false }));
    await act(async () => failing.emitMemberships([{ ministryId: 'hajaluz', role: 'admin' }]));
    act(() => failing.failMinistry());
    await act(async () => undefined);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não foi possível carregar o ministério. Tente de novo.',
    );
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pessoas' })).not.toBeInTheDocument();
    expect(failing.signOut).not.toHaveBeenCalled();
  });

  it('Tentar de novo no erro do ministério recarrega a página', async () => {
    vi.mocked(reloadPage).mockClear();
    const failing = createFakeGateway();
    render(
      <App
        gateway={failing}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/mais"
      />,
    );
    failing.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
    await act(async () => failing.emitUser(testUser));
    await act(async () => failing.emitProfile({ appAdmin: false }));
    await act(async () => failing.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
    act(() => failing.failMinistry());
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(reloadPage).toHaveBeenCalledTimes(1);
  });

  it('ministério que não existe: mensagem própria, sem botão de tentar de novo', async () => {
    const missing = createFakeGateway();
    render(
      <App
        gateway={missing}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/mais"
      />,
    );
    missing.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
    await act(async () => missing.emitUser(testUser));
    await act(async () => missing.emitProfile({ appAdmin: false }));
    await act(async () => missing.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
    act(() => missing.emitMinistry(null));
    await act(async () => undefined);
    expect(screen.getByText('Ministério não encontrado.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).not.toBeInTheDocument();
  });

  it('Mais shows the ministry error instead of the Visitante label when the ministry fails', async () => {
    const failing = createFakeGateway();
    render(
      <App
        gateway={failing}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/mais"
      />,
    );
    failing.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
    await act(async () => failing.emitUser(testUser));
    await act(async () => failing.emitProfile({ appAdmin: false }));
    await act(async () => failing.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
    act(() => failing.failMinistry());
    await act(async () => undefined);
    expect(
      screen.getByText('Não foi possível carregar o ministério. Tente de novo.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Visitante')).not.toBeInTheDocument();
  });

  it('disables the login button while the popup is open', async () => {
    const gateway = createFakeGateway();
    gateway.signIn = () => new Promise(() => undefined);
    render(
      <App
        gateway={gateway}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/login"
      />,
    );
    act(() => gateway.emitUser(null));
    fireEvent.click(screen.getByText('Entrar com Google'));
    expect(screen.getByRole('button', { name: 'Entrar com Google' })).toBeDisabled();
  });

  it('Mais shows the role label and Sair', async () => {
    const gateway = await setup('/mais', 'member');
    expect(screen.getByText('Haja Luz · Membro')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sair/ }));
    expect(gateway.signOut).toHaveBeenCalledTimes(1);
  });

  it('returns to the protected screen after signing in, not to home', async () => {
    const gateway = createFakeGateway();
    const setlistApi = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'Culto de domingo' })]);
    vi.mocked(createSetlistApi).mockReturnValue(setlistApi);
    render(
      <App
        gateway={gateway}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/repertorios/r1"
      />,
    );
    act(() => gateway.emitUser(null));
    expect(screen.getByText('Entrar com Google')).toBeInTheDocument();

    signInAs(gateway, { ministry: { role: 'member' } });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Culto de domingo' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }),
    ).not.toBeInTheDocument();
  });

  it('shows the bottom bar on the root screens and hides it on details', async () => {
    await setup('/', 'member');
    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeInTheDocument();
    cleanup();
    await setup('/nova', 'admin');
    expect(screen.queryByRole('navigation', { name: 'Principal' })).not.toBeInTheDocument();
  });
});

describe('tabela de rotas por papel (C7)', () => {
  /** Marcador de destino: a Início (busca de músicas). Redirecionamento prova-se por ela. */
  const homeMarker = () =>
    screen.queryByRole('searchbox', { name: 'Buscar música, cantor ou letra…' });

  it.each([
    ['/', 'member'],
    ['/', 'appAdmin'],
    ['/agenda', 'member'],
    ['/mais', 'member'],
    ['/mais', 'appAdmin'],
  ] as const)('%s renderiza para %s (sem tela de acesso)', async (path, role) => {
    await setup(path, role);
    expect(screen.queryByRole('heading', { name: 'Escolha seu ministério' })).toBeNull();
    if (path === '/') expect(homeMarker()).toBeInTheDocument();
    if (path === '/agenda')
      expect(screen.getByRole('heading', { level: 1, name: 'Escala' })).toBeInTheDocument();
    if (path === '/mais')
      expect(screen.getByRole('heading', { level: 1, name: 'Mais' })).toBeInTheDocument();
  });

  it('/agenda: admin da app sem ministério é redirecionado para a Início', async () => {
    // AgendaRoute sem ministério faz <Navigate to="/">: prova-se pela Início, não pelo heading da Escala.
    await setup('/agenda', 'appAdmin');
    expect(homeMarker()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Escala' })).toBeNull();
  });

  it('/gestao: admin da app abre a Gestão; membro cai na Início', async () => {
    await setup('/gestao', 'appAdmin');
    expect(screen.getByRole('heading', { level: 1, name: 'Gestão' })).toBeInTheDocument();
    cleanup();
    await setup('/gestao', 'member');
    expect(homeMarker()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Gestão' })).toBeNull();
  });

  it.each([
    ['/gestao/ministerios', 'Ministérios'],
    ['/gestao/admins', 'Admins da app'],
    ['/gestao/estatisticas', 'Estatísticas'],
  ])('%s: admin da app abre a tela certa; membro cai na Início', async (path, title) => {
    await setup(path, 'appAdmin');
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    cleanup();
    await setup(path, 'member');
    expect(homeMarker()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: title })).toBeNull();
  });

  it('/pessoas: admin do ministério abre; membro e admin da app sem ministério caem na Início', async () => {
    await setup('/pessoas', 'admin');
    expect(screen.getByRole('heading', { name: 'Pessoas' })).toBeInTheDocument();
    cleanup();
    await setup('/pessoas', 'member');
    expect(homeMarker()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pessoas' })).toBeNull();
    cleanup();
    await setup('/pessoas', 'appAdmin');
    expect(homeMarker()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pessoas' })).toBeNull();
  });

  it('/estatisticas: admin do ministério abre; membro e admin da app sem ministério caem na Início', async () => {
    await setup('/estatisticas', 'admin');
    expect(screen.getByRole('heading', { level: 1, name: 'Estatísticas' })).toBeInTheDocument();
    cleanup();
    await setup('/estatisticas', 'member');
    expect(homeMarker()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Estatísticas' })).toBeNull();
    cleanup();
    await setup('/estatisticas', 'appAdmin');
    expect(homeMarker()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Estatísticas' })).toBeNull();
  });

  it('/nova: quem tem canUploadSong (admin do ministério) abre; membro cai na Início', async () => {
    await setup('/nova', 'admin');
    // A rota é lazy e a árvore de import ficou funda: espera até o heading aparecer, sem depender de voltas de microtarefa.
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Nova cifra' }),
    ).toBeInTheDocument();
    cleanup();
    await setup('/nova', 'member');
    expect(homeMarker()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Nova cifra' })).toBeNull();
  });

  /** Admin da app, direto numa rota, antes de os vínculos chegarem (o claim vem primeiro). */
  async function openAppAdminBeforeMemberships(path: string, ministry: boolean) {
    const gateway = createFakeGateway();
    gateway.claims = { appAdmin: true, hasMinistry: ministry, canUploadSong: true };
    render(
      <App
        gateway={gateway}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath={path}
      />,
    );
    await act(async () => gateway.emitUser(testUser));
    await act(async () => gateway.emitProfile({ appAdmin: true }));
    return gateway;
  }

  it.each([
    ['/pessoas', 'Pessoas'],
    ['/repertorios/r1', 'Culto de domingo'],
  ])(
    '%s: admin da app que é admin do ministério espera "Carregando…" e abre a página depois dos vínculos',
    async (path, title) => {
      vi.mocked(createSetlistApi).mockReturnValue(
        fakeSetlistApi([makeSetlist({ id: 'r1', label: 'Culto de domingo' })]),
      );
      const gateway = await openAppAdminBeforeMemberships(path, true);
      expect(screen.getByText('Carregando…')).toBeInTheDocument();
      expect(homeMarker()).toBeNull();
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'admin' }]));
      act(() => gateway.emitMinistry({ name: 'Haja Luz', city: 'São Paulo' }));
      await act(async () => undefined);
      expect(homeMarker()).toBeNull();
      if (path === '/pessoas') {
        expect(screen.getByRole('heading', { name: 'Pessoas' })).toBeInTheDocument();
      } else {
        expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
      }
    },
  );

  it('/repertorios/:id: admin da app sem ministério espera os vínculos e vê "Repertório não encontrado"', async () => {
    const gateway = await openAppAdminBeforeMemberships('/repertorios/r1', false);
    expect(screen.getByText('Carregando…')).toBeInTheDocument();
    await act(async () => gateway.emitMemberships([]));
    await act(async () => undefined);
    expect(homeMarker()).toBeNull();
    expect(screen.getByRole('heading', { name: 'Repertório não encontrado' })).toBeInTheDocument();
    expect(screen.queryByText('Carregando…')).toBeNull();
  });

  it('/gestao: admin da app abre na hora, antes de os vínculos chegarem', async () => {
    await openAppAdminBeforeMemberships('/gestao', false);
    expect(screen.getByRole('heading', { level: 1, name: 'Gestão' })).toBeInTheDocument();
    expect(screen.queryByText('Carregando…')).toBeNull();
  });

  it('/repertorios/:id: membro abre o repertório; admin da app sem ministério vê "Repertório não encontrado"', async () => {
    const setlistApi = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'Culto de domingo' })]);
    vi.mocked(createSetlistApi).mockReturnValue(setlistApi);
    await setup('/repertorios/r1', 'member');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Culto de domingo' }),
    ).toBeInTheDocument();
    cleanup();
    await setup('/repertorios/r1', 'appAdmin');
    expect(homeMarker()).toBeNull();
    expect(screen.getByRole('heading', { name: 'Repertório não encontrado' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Culto de domingo' })).toBeNull();
  });
});
describe('visitante sem acesso (#126)', () => {
  it.each([
    '/',
    '/agenda',
    '/pad',
    '/mais',
    '/musicas/s1',
    '/repertorios/r1',
    '/pessoas',
    '/nova',
    '/importar',
  ])('visitor sees only the access screen at %s', async (path) => {
    await setup(path, 'viewer');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Escolha seu ministério' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Principal' })).not.toBeInTheDocument();
  });

  it('visitor does not start any data provider', async () => {
    const subscribeSongs = vi.fn(() => () => undefined);
    const subscribeSetlists = vi.fn(() => () => undefined);
    vi.mocked(createSetlistApi).mockReturnValue(fakeSetlistApi([], { subscribeSetlists }));
    const gateway = createFakeGateway();
    render(
      <App
        gateway={gateway}
        services={services}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi(undefined, { subscribeSongs })}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/"
      />,
    );
    signInAs(gateway);
    await act(async () => undefined);
    expect(createSetlistApi).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Escolha seu ministério' })).toBeInTheDocument();
    expect(subscribeSongs).not.toHaveBeenCalled();
    expect(subscribeSetlists).not.toHaveBeenCalled();
  });

  it('member is redirected to the app after the claim arrives', async () => {
    const gateway = createFakeGateway();
    render(
      <App
        gateway={gateway}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/"
      />,
    );
    signInAs(gateway);
    await act(async () => undefined);
    expect(screen.getByRole('heading', { name: 'Escolha seu ministério' })).toBeInTheDocument();
    // O vínculo chega e o token é renovado com o claim novo (o fake copia nextClaims no refresh).
    gateway.nextClaims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
    await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
    act(() => gateway.emitMinistry({ name: 'Haja Luz', city: 'São Paulo' }));
    expect(
      await screen.findByRole('searchbox', { name: 'Buscar música, cantor ou letra…' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Escolha seu ministério' })).toBeNull();
  });
});
