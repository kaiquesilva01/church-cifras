import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { EscalaPage, type EscalaPageProps } from './EscalaPage';
import type { TeamEntry } from './presence';
import { fakeCatalogApi } from '../test/fakeCatalogApi';
import { fakeSetlistApi, makeSetlist } from '../test/fakeSetlistApi';
import { SongsProvider } from '../catalog/SongsProvider';
import { SetlistApiProvider } from '../setlists/SetlistApiContext';
import { SetlistsProvider, useSetlistsContext } from '../setlists/SetlistsProvider';
import type { Setlist } from '../setlists/types';
import type { AssignmentStatus, Role, Schedule, Unavailability } from './types';

const role = (id: string, name: string): Role => ({ id, name, createdAt: null, createdBy: 'u' });
const member = (uid: string, displayName: string): MemberEntry => ({
  uid,
  displayName,
  email: null,
  photoURL: null,
  roles: [],
});
const culto: Schedule = {
  id: 's1',
  title: 'Culto de domingo',
  date: '2026-12-27',
  time: '19:30',
  createdAt: null,
  createdBy: 'uid-admin',
};
const futuro: Schedule = { ...culto, date: '2099-12-27' };
const pair = (memberId: string, roleId: string) => ({ memberId, roleId });
const entry = (
  memberId: string,
  roleId: string,
  status: AssignmentStatus = 'pending',
): TeamEntry => ({ memberId, roleId, status });
const biaViaja: Unavailability = {
  id: 'bia_2026-12-27',
  memberId: 'bia',
  date: '2026-12-27',
  reason: 'Viagem',
  createdAt: null,
  createdBy: 'bia',
};

function RouteState() {
  return <output data-testid="state">{JSON.stringify(useLocation().state)}</output>;
}

function WithSetlists(props: Omit<EscalaPageProps, 'repertoire'>) {
  return <EscalaPage {...props} repertoire={useSetlistsContext()} />;
}

function Agenda() {
  const state = useLocation().state as { notice?: string } | null;
  return <p>Agenda: {state?.notice}</p>;
}

/** O admin entra já editando, como quem vem de "Continuar editando"; `editing: false` abre lendo. */
function renderPage(
  overrides: Partial<AgendaApi> = {},
  {
    isAdmin = true,
    userId = 'ana',
    editing = isAdmin,
    setlists = [],
    search = '',
  }: {
    isAdmin?: boolean;
    userId?: string;
    editing?: boolean;
    setlists?: Setlist[];
    search?: string;
  } = {},
) {
  const api = {
    getSchedule: vi.fn(async () => culto),
    listAssignments: vi.fn(async () => [entry('bia', 'vocal'), entry('ana', 'vocal')]),
    listRoles: vi.fn(async () => [role('guitarra', 'Guitarra'), role('vocal', 'Vocal')]),
    listMembers: vi.fn(async () => [
      member('ana', 'Ana'),
      member('bia', 'Bia'),
      member('caio', 'Caio'),
    ]),
    listUnavailabilityOn: vi.fn(async () => [biaViaja]),
    addAssignment: vi.fn(async () => undefined),
    removeAssignment: vi.fn(async () => undefined),
    deleteSchedule: vi.fn(async () => undefined),
    respondAssignment: vi.fn(async () => undefined),
    createRole: vi.fn(async () => undefined),
    ...overrides,
  };
  const setlistApi = fakeSetlistApi(setlists);
  render(
    <MemoryRouter initialEntries={[{ pathname: '/agenda/s1', search, state: { editing } }]}>
      <SongsProvider api={fakeCatalogApi()}>
        <SetlistApiProvider api={setlistApi}>
          <SetlistsProvider api={setlistApi}>
            <RouteState />
            <Routes>
              <Route path="/agenda" element={<Agenda />} />
              <Route
                path="/agenda/:id"
                element={
                  <WithSetlists
                    api={api as unknown as AgendaApi}
                    ministryId="hajaluz"
                    scheduleId="s1"
                    userId={userId}
                    isAdmin={isAdmin}
                  />
                }
              />
            </Routes>
          </SetlistsProvider>
        </SetlistApiProvider>
      </SongsProvider>
    </MemoryRouter>,
  );
  return { ...api, setlistApi };
}

const heading = () => screen.findByRole('heading', { level: 1, name: 'Culto de domingo' });
const group = (name: string) => screen.getByRole('group', { name });
const names = (groupName: string) =>
  within(group(groupName))
    .queryAllByRole('listitem')
    .map((li) => li.querySelector('.equipe-pessoa-nome')?.textContent);
/** Na leitura: seção, função e pessoa de cada linha. */
const readRows = (section: string) =>
  within(screen.getByRole('region', { name: section }))
    .getAllByRole('listitem')
    .map((li) => [
      li.querySelector('.equipe-pessoa-funcao')?.textContent,
      li.querySelector('.equipe-pessoa-nome')?.textContent,
    ]);
/** Sem nada para mudar na tela: só compartilhar. */
const expectOnlyShare = () =>
  expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
    'Compartilhar escala',
  ]);
const button = (name: string) => screen.getByRole('button', { name });
/** O admin só adiciona depois que a indisponibilidade da data carrega. */
const ready = () => waitFor(() => expect(button('Adicionar em Vocal')).toBeEnabled());

async function add(people: string | string[], roleName = 'Vocal') {
  await ready();
  fireEvent.click(button(`Adicionar em ${roleName}`));
  const picker = within(screen.getByRole('dialog', { name: `Adicionar em ${roleName}` }));
  for (const person of [people].flat()) {
    fireEvent.click(picker.getByRole('button', { name: new RegExp(person) }));
  }
  fireEvent.click(picker.getByRole('button', { name: 'Concluir' }));
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('EscalaPage, para qualquer membro', () => {
  it('mostra título, dia, data e horário, e foca o título', async () => {
    renderPage({}, { isAdmin: false });
    const h1 = await heading();
    await waitFor(() => expect(h1).toHaveFocus());
    expect(screen.getByText(/^Dom, 27 dez/)).toBeInTheDocument();
    expect(screen.getByText('19:30')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/agenda');
  });

  it('o membro vê a equipe por nome, só das funções com gente, e nada para mudar', async () => {
    const api = renderPage({}, { isAdmin: false });
    await heading();
    expect(readRows('Voz & Liderança')).toEqual([
      ['Vocal', 'Ana (você)'],
      ['Vocal', 'Bia'],
    ]);
    expect(screen.getByText('2 escalados')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Banda' })).toBeNull();
    expectOnlyShare();
    expect(screen.queryByText(/Indisponível/)).toBeNull();
    expect(api.listUnavailabilityOn).not.toHaveBeenCalled();
  });

  it('Sua participação lista cada função da pessoa, com a presença', async () => {
    renderPage(
      {
        listAssignments: vi.fn(async () => [
          entry('ana', 'vocal', 'confirmed'),
          entry('ana', 'guitarra', 'absent'),
        ]),
      },
      { isAdmin: false },
    );
    await heading();
    const mine = within(screen.getByRole('region', { name: 'Sua participação' }));
    expect(mine.getByRole('group', { name: 'Sua presença em Vocal' })).toHaveTextContent(
      'Confirmado',
    );
    expect(mine.getByRole('group', { name: 'Sua presença em Guitarra' })).toHaveTextContent(
      'Ausente',
    );
    expect(mine.queryAllByRole('button')).toEqual([]);
  });

  it('a equipe mostra a presença de cada pessoa', async () => {
    renderPage(
      {
        listAssignments: vi.fn(async () => [
          entry('ana', 'vocal', 'absent'),
          entry('bia', 'vocal', 'confirmed'),
          entry('caio', 'vocal'),
        ]),
      },
      { isAdmin: false, userId: 'outra' },
    );
    await heading();
    const items = [...document.querySelectorAll('.equipe-pessoa')];
    expect(items.map((li) => li.querySelector('.pill')?.textContent)).toEqual([
      'Ausente',
      'Confirmado',
      'Pendente',
    ]);
  });

  it('responder: os botões somem na hora e a equipe mostra a resposta', async () => {
    const api = renderPage(
      {
        getSchedule: vi.fn(async () => futuro),
        listAssignments: vi.fn(async () => [entry('ana', 'vocal')]),
      },
      { isAdmin: false },
    );
    await heading();
    fireEvent.click(button('Confirmar presença em Vocal, Culto de domingo, 27 Dez, 19:30'));
    expectOnlyShare();
    await waitFor(() => expect(screen.getAllByText('Confirmado')).toHaveLength(2));
    expect(api.respondAssignment).toHaveBeenCalledWith(
      'hajaluz',
      's1',
      entry('ana', 'vocal'),
      'confirmed',
    );
    expect(screen.getByText(/Peça a um admin para remover e adicionar/)).toBeInTheDocument();
  });

  it('resposta recusada: mostra o que vale e diz que a nova não foi salva', async () => {
    const listAssignments = vi
      .fn<AgendaApi['listAssignments']>()
      .mockResolvedValueOnce([entry('ana', 'vocal')])
      .mockResolvedValue([entry('ana', 'vocal', 'absent')]);
    renderPage(
      {
        getSchedule: vi.fn(async () => futuro),
        listAssignments,
        respondAssignment: vi.fn(async () => Promise.reject(new Error('negado'))),
      },
      { isAdmin: false },
    );
    await heading();
    fireEvent.click(button('Confirmar presença em Vocal, Culto de domingo, 27 Dez, 19:30'));
    await waitFor(() => expect(screen.getAllByText('Ausente')).toHaveLength(2));
    expectOnlyShare();
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(
      'Sua resposta em Vocal não foi salva: já havia outra, “Ausente”.',
    );
    await waitFor(() => expect(alert).toHaveFocus());
  });

  it.each([
    ['a pessoa foi removida', { listAssignments: [entry('bia', 'vocal')] }],
    ['a função foi excluída', { listRoles: [role('guitarra', 'Guitarra')] }],
  ])('resposta recusada porque %s: diz isso', async (_caso, fresh) => {
    const pairs = [entry('ana', 'vocal')];
    renderPage(
      {
        getSchedule: vi.fn(async () => futuro),
        listAssignments: vi
          .fn<AgendaApi['listAssignments']>()
          .mockResolvedValueOnce(pairs)
          .mockResolvedValue('listAssignments' in fresh ? fresh.listAssignments : pairs),
        listRoles: vi
          .fn<AgendaApi['listRoles']>()
          .mockResolvedValueOnce([role('vocal', 'Vocal')])
          .mockResolvedValue('listRoles' in fresh ? fresh.listRoles : [role('vocal', 'Vocal')]),
        respondAssignment: vi.fn(async () => Promise.reject(new Error('negado'))),
      },
      { isAdmin: false },
    );
    await heading();
    fireEvent.click(button('Confirmar presença em Vocal, Culto de domingo, 27 Dez, 19:30'));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Sua resposta não foi salva: você não está mais em Vocal.');
    await waitFor(() => expect(alert).toHaveFocus());
    expect(screen.queryByRole('region', { name: 'Sua participação' })).toBeNull();
  });

  it('resposta recusada porque a escala foi excluída: vira Escala não encontrada', async () => {
    renderPage(
      {
        getSchedule: vi
          .fn<AgendaApi['getSchedule']>()
          .mockResolvedValueOnce(futuro)
          .mockResolvedValue(null),
        respondAssignment: vi.fn(async () => Promise.reject(new Error('negado'))),
      },
      { isAdmin: false },
    );
    await heading();
    fireEvent.click(button('Confirmar presença em Vocal, Culto de domingo, 27 Dez, 19:30'));
    const h1 = await screen.findByRole('heading', { name: 'Escala não encontrada' });
    await waitFor(() => expect(h1).toHaveFocus());
  });

  it('escala que já passou não pede resposta', async () => {
    renderPage(
      { getSchedule: vi.fn(async () => ({ ...culto, date: '2020-01-05' })) },
      { isAdmin: false },
    );
    await heading();
    expect(screen.getByRole('region', { name: 'Sua participação' })).toHaveTextContent('Pendente');
    expectOnlyShare();
  });

  it('sem participação, sem cartão', async () => {
    renderPage({}, { isAdmin: false, userId: 'caio' });
    await heading();
    expect(screen.queryByRole('region', { name: 'Sua participação' })).toBeNull();
  });

  it('atribuição órfã não aparece para o membro', async () => {
    renderPage(
      { listAssignments: vi.fn(async () => [entry('saiu', 'vocal'), entry('bia', 'teclado')]) },
      { isAdmin: false },
    );
    await heading();
    expect(screen.getByText('Ninguém na escala ainda.')).toBeInTheDocument();
    expect(screen.getByText('A equipe aparece aqui quando for montada.')).toBeInTheDocument();
  });

  it('a única função da pessoa foi excluída: não diz que ela está na escala', async () => {
    renderPage(
      { listAssignments: vi.fn(async () => [entry('ana', 'teclado')]) },
      { isAdmin: false },
    );
    await heading();
    expect(screen.getByText('Ninguém na escala ainda.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Sua participação' })).toBeNull();
  });

  it('sem conexão para ler a equipe: dá erro, não diz que está vazia', async () => {
    const api = renderPage({ listAssignments: vi.fn(async () => Promise.reject(new Error())) });
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar');
    expect(screen.queryByText('Ninguém na escala ainda.')).toBeNull();
    expect(api.listRoles).toHaveBeenCalledWith('hajaluz', 'server');
    expect(api.listMembers).toHaveBeenCalledWith('hajaluz', 'server');
  });

  it('enquanto carrega, mostra o esqueleto e não diz que está vazia', () => {
    renderPage({ listAssignments: vi.fn(() => new Promise<never>(() => {})) });
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryByText('Ninguém na escala ainda.')).toBeNull();
  });

  it('erro de carga: Tentar de novo recarrega', async () => {
    const getSchedule = vi
      .fn<AgendaApi['getSchedule']>()
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValue(culto);
    renderPage({ getSchedule });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar a escala. Tente de novo.',
    );
    fireEvent.click(button('Tentar de novo'));
    expect(await heading()).toBeInTheDocument();
  });

  it('escala inexistente: avisa e leva às escalas', async () => {
    renderPage({ getSchedule: vi.fn(async () => null) });
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Escala não encontrada' });
    await waitFor(() => expect(h1).toHaveFocus());
    fireEvent.click(screen.getByRole('link', { name: 'Ver escalas' }));
    expect(screen.getByText(/^Agenda:/)).toBeInTheDocument();
  });
});

describe('EscalaPage, ajustes do admin', () => {
  it('vê todas as funções e quem está indisponível, com o motivo', async () => {
    renderPage();
    await heading();
    expect(names('Guitarra')).toEqual([]);
    await ready();
    const bia = within(group('Vocal')).getAllByRole('listitem')[1]!;
    expect(bia).toHaveTextContent('Indisponível nessa data');
    expect(bia).toHaveTextContent('Viagem');
  });

  it('abre lendo; Editar mostra os ajustes e Concluir volta, com o foco no mesmo botão', async () => {
    renderPage({}, { editing: false });
    const h1 = await heading();
    await waitFor(() => expect(h1).toHaveFocus());
    expect(screen.queryByRole('group', { name: 'Vocal' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Excluir escala' })).toBeNull();
    expect(screen.getByText(/para gerenciar integrantes/)).toBeInTheDocument();
    const toggle = button('Editar');
    toggle.focus();
    fireEvent.click(toggle);
    expect(names('Vocal')).toEqual(['Ana (você)', 'Bia']);
    expect(button('Excluir escala')).toBeInTheDocument();
    expect(button('Concluir')).toHaveFocus();
    fireEvent.click(button('Concluir'));
    expect(readRows('Voz & Liderança')).toHaveLength(2);
    expect(button('Editar')).toHaveFocus();
  });

  it('quem veio de "Continuar editando" e concluiu não reabre editando', async () => {
    renderPage();
    await heading();
    expect(screen.getByTestId('state')).toHaveTextContent('{"editing":true}');
    fireEvent.click(button('Concluir'));
    expect(screen.getByTestId('state')).toHaveTextContent('null');
    expect(button('Editar')).toBeInTheDocument();
  });

  it('lendo, o admin também vê quem está indisponível, com o motivo', async () => {
    renderPage({}, { editing: false });
    await heading();
    expect(await screen.findByText('Indisponível nessa data')).toBeInTheDocument();
    expect(screen.getByText('Viagem')).toBeInTheDocument();
  });

  it('a mesma pessoa em duas funções conta uma vez', async () => {
    renderPage(
      { listAssignments: vi.fn(async () => [entry('ana', 'vocal'), entry('ana', 'guitarra')]) },
      { editing: false },
    );
    await heading();
    expect(screen.getByText('1 escalado')).toBeInTheDocument();
    expect(readRows('Voz & Liderança')).toEqual([['Vocal', 'Ana (você)']]);
    expect(readRows('Banda')).toEqual([['Guitarra', 'Ana (você)']]);
  });

  it('adiciona várias pessoas de uma vez, uma gravação por pessoa', async () => {
    const api = renderPage({ listAssignments: vi.fn(async () => []) });
    await heading();
    await add(['Ana', 'Caio']);
    await waitFor(() => expect(names('Vocal')).toEqual(['Ana (você)', 'Caio']));
    expect(api.addAssignment).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Ana e Caio entraram em Vocal.')).toBeInTheDocument();
  });

  it('a segunda pessoa falha: avisa e mostra só quem entrou', async () => {
    // Nem a releitura funciona: quem já entrou não pode sumir da tela.
    const listAssignments = vi
      .fn<AgendaApi['listAssignments']>()
      .mockResolvedValueOnce([])
      .mockRejectedValue(new Error('rede'));
    const addAssignment = vi
      .fn<AgendaApi['addAssignment']>()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValue(new Error('negado'));
    renderPage({ listAssignments, addAssignment });
    await heading();
    await add(['Ana', 'Caio']);
    expect(await within(group('Vocal')).findByRole('alert')).toHaveTextContent(
      'Não foi possível salvar.',
    );
    await waitFor(() => expect(names('Vocal')).toEqual(['Ana (você)']));
  });

  it('nova função criada ali mesmo já aparece para escalar', async () => {
    const api = renderPage();
    await heading();
    fireEvent.click(button('+ Nova função'));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Teclado' } });
    fireEvent.click(button('Criar função'));
    expect(await screen.findByRole('group', { name: 'Teclado' })).toBeInTheDocument();
    expect(api.createRole).toHaveBeenCalledWith(
      'hajaluz',
      expect.objectContaining({ id: 'teclado', icon: 'teclado' }),
    );
  });

  it('adiciona na hora, anuncia e devolve o foco a + Adicionar', async () => {
    const api = renderPage();
    await heading();
    await add('Caio');
    await waitFor(() => expect(names('Vocal')).toEqual(['Ana (você)', 'Bia', 'Caio']));
    expect(api.addAssignment).toHaveBeenCalledWith('hajaluz', culto, 'ana', pair('caio', 'vocal'));
    expect(screen.getByText('Caio entrou em Vocal.')).toBeInTheDocument();
    await waitFor(() => expect(button('Adicionar em Vocal')).toHaveFocus());
  });

  it('pode escalar quem está indisponível; quem já está na função fica bloqueado', async () => {
    const api = renderPage({ listAssignments: vi.fn(async () => [entry('ana', 'vocal')]) });
    await heading();
    await ready();
    fireEvent.click(button('Adicionar em Vocal'));
    const picker = screen.getByRole('dialog', { name: 'Adicionar em Vocal' });
    expect(within(picker).getByRole('button', { name: /Ana/ })).toBeDisabled();
    fireEvent.click(within(picker).getByRole('button', { name: /Bia/ }));
    fireEvent.click(within(picker).getByRole('button', { name: 'Concluir' }));
    await waitFor(() => expect(names('Vocal')).toEqual(['Ana (você)', 'Bia']));
    expect(api.addAssignment).toHaveBeenCalledTimes(1);
  });

  it('remove só aquele par, foca Desfazer, e desfazer põe de volta', async () => {
    const api = renderPage();
    await heading();
    await ready();
    fireEvent.click(button('Remover Bia de Vocal, indisponível nessa data'));
    await waitFor(() => expect(names('Vocal')).toEqual(['Ana (você)']));
    expect(api.removeAssignment).toHaveBeenCalledWith('hajaluz', 's1', entry('bia', 'vocal'));
    // O foco chega num efeito, depois de o aviso aparecer.
    await waitFor(() => expect(button('Desfazer')).toHaveFocus());
    fireEvent.click(button('Desfazer'));
    await waitFor(() => expect(names('Vocal')).toEqual(['Ana (você)', 'Bia']));
    expect(screen.getByText('Bia voltou para Vocal.')).toBeInTheDocument();
    await waitFor(() => expect(button('Adicionar em Vocal')).toHaveFocus());
  });

  it('desfazer a remoção de quem já respondeu avisa que a presença volta a pendente', async () => {
    const api = renderPage({
      listAssignments: vi.fn(async () => [entry('caio', 'vocal', 'confirmed')]),
    });
    await heading();
    fireEvent.click(button('Remover Caio de Vocal'));
    const undo = await screen.findByRole('button', { name: 'Desfazer' });
    // À vista, antes do toque; o anúncio de depois é só para leitor de tela.
    expect(undo.closest('.undo-toast')).toHaveTextContent(
      'Caio saiu de Vocal. Se desfizer, a presença volta a pendente.',
    );
    fireEvent.click(undo);
    expect(
      await screen.findByText('Caio voltou para Vocal, com a presença pendente.'),
    ).toBeInTheDocument();
    expect(within(group('Vocal')).getByText('Pendente')).toBeInTheDocument();
    expect(api.addAssignment).toHaveBeenCalledWith('hajaluz', culto, 'ana', pair('caio', 'vocal'));
  });

  it('a pessoa respondeu depois que a tela abriu: o Desfazer também avisa', async () => {
    const listAssignments = vi
      .fn<AgendaApi['listAssignments']>()
      .mockResolvedValueOnce([entry('caio', 'vocal')])
      .mockResolvedValue([entry('caio', 'vocal', 'confirmed')]);
    renderPage({ listAssignments });
    await heading();
    fireEvent.click(button('Remover Caio de Vocal'));
    expect(
      await screen.findByText('Se desfizer, a presença volta a pendente.'),
    ).toBeInTheDocument();
  });

  it('quem não tinha respondido: o Desfazer não fala de presença', async () => {
    renderPage();
    await heading();
    fireEvent.click(button('Remover Ana de Vocal'));
    await screen.findByRole('button', { name: 'Desfazer' });
    expect(screen.queryByText(/presença volta/)).toBeNull();
  });

  it('toque duplo em remover grava uma vez', async () => {
    const api = renderPage({ removeAssignment: vi.fn(() => new Promise<never>(() => {})) });
    await heading();
    const remove = button('Remover Ana de Vocal');
    fireEvent.click(remove);
    fireEvent.click(remove);
    await waitFor(() => expect(api.removeAssignment).toHaveBeenCalled());
    expect(api.removeAssignment).toHaveBeenCalledTimes(1);
  });

  it('órfãs aparecem com rótulo e podem ser removidas, sem Desfazer', async () => {
    const api = renderPage({
      listAssignments: vi.fn(async () => [entry('saiu', 'vocal'), entry('bia', 'teclado')]),
    });
    await heading();
    expect(names('Vocal')).toEqual(['Saiu do ministério']);
    expect(names('Função excluída')).toEqual(['Bia']);
    const remove = button('Remover de Vocal quem saiu do ministério');
    remove.focus();
    fireEvent.click(remove);
    await waitFor(() => expect(names('Vocal')).toEqual([]));
    expect(api.removeAssignment).toHaveBeenCalledWith('hajaluz', 's1', entry('saiu', 'vocal'));
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    const h1 = await heading();
    await waitFor(() => expect(h1).toHaveFocus());
  });

  it('falha ao gravar: avisa na função e mostra a equipe real', async () => {
    const listAssignments = vi
      .fn<AgendaApi['listAssignments']>()
      .mockResolvedValueOnce([entry('ana', 'vocal')])
      .mockResolvedValue([entry('ana', 'vocal'), entry('bia', 'vocal')]);
    renderPage({ listAssignments, addAssignment: vi.fn(async () => Promise.reject(new Error())) });
    await heading();
    await add('Caio');
    expect(await within(group('Vocal')).findByRole('alert')).toHaveTextContent(
      'Não foi possível salvar. Tente de novo.',
    );
    await waitFor(() => expect(names('Vocal')).toEqual(['Ana (você)', 'Bia']));
  });

  it('falha porque outro admin excluiu a escala: vira Escala não encontrada', async () => {
    const getSchedule = vi
      .fn<AgendaApi['getSchedule']>()
      .mockResolvedValueOnce(culto)
      .mockResolvedValue(null);
    renderPage({ getSchedule, addAssignment: vi.fn(async () => Promise.reject(new Error())) });
    await heading();
    await add('Caio');
    expect(
      await screen.findByRole('heading', { name: 'Escala não encontrada' }),
    ).toBeInTheDocument();
  });

  it('falha porque a função foi excluída por outro admin: o aviso aparece mesmo sem o grupo', async () => {
    const listRoles = vi
      .fn<AgendaApi['listRoles']>()
      .mockResolvedValueOnce([role('guitarra', 'Guitarra'), role('vocal', 'Vocal')])
      .mockResolvedValue([role('vocal', 'Vocal')]);
    renderPage({ listRoles, addAssignment: vi.fn(async () => Promise.reject(new Error())) });
    await heading();
    await add('Caio', 'Guitarra');
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Guitarra' })).toBeNull());
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível salvar.');
  });

  it('desfazer que falha continua disponível', async () => {
    const api = renderPage();
    await heading();
    await ready();
    fireEvent.click(button('Remover Ana de Vocal'));
    await waitFor(() => expect(button('Desfazer')).toHaveFocus());
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    fireEvent.click(button('Desfazer'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sem conexão.');
    expect(button('Desfazer')).toBeInTheDocument();
    onLine.mockReturnValue(true);
    fireEvent.click(button('Desfazer'));
    await waitFor(() => expect(names('Vocal')).toEqual(['Ana (você)', 'Bia']));
    expect(api.addAssignment).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
  });

  it('desfazer durante outra gravação não fecha o aviso nem grava', async () => {
    const removeAssignment = vi
      .fn<AgendaApi['removeAssignment']>()
      .mockResolvedValueOnce(undefined)
      .mockReturnValue(new Promise<never>(() => {}));
    const api = renderPage({ removeAssignment });
    await heading();
    await ready();
    fireEvent.click(button('Remover Ana de Vocal'));
    const undo = await screen.findByRole('button', { name: 'Desfazer' });
    fireEvent.click(button('Remover Bia de Vocal, indisponível nessa data'));
    fireEvent.click(undo);
    expect(undo).toBeInTheDocument();
    expect(undo).toHaveFocus();
    expect(api.addAssignment).not.toHaveBeenCalled();
  });

  it('com + Adicionar desabilitado, desfazer leva o foco ao título', async () => {
    renderPage({ listUnavailabilityOn: vi.fn(async () => Promise.reject(new Error())) });
    const h1 = await heading();
    fireEvent.click(button('Remover Ana de Vocal'));
    await waitFor(() => expect(button('Desfazer')).toHaveFocus());
    fireEvent.click(button('Desfazer'));
    await waitFor(() => expect(names('Vocal')).toEqual(['Ana (você)', 'Bia']));
    await waitFor(() => expect(h1).toHaveFocus());
  });

  it('sem conexão: avisa e não tenta gravar', async () => {
    const api = renderPage();
    await heading();
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    fireEvent.click(button('Remover Ana de Vocal'));
    expect(within(group('Vocal')).getByRole('alert')).toHaveTextContent(
      'Sem conexão. Conecte-se à internet para mudar a escala.',
    );
    expect(api.removeAssignment).not.toHaveBeenCalled();
  });

  it('sem ler a indisponibilidade, a equipe aparece e adicionar espera por Tentar de novo', async () => {
    const listUnavailabilityOn = vi
      .fn<AgendaApi['listUnavailabilityOn']>()
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValue([]);
    renderPage({ listUnavailabilityOn });
    expect(
      await screen.findByText('Não foi possível ver quem está indisponível.'),
    ).toBeInTheDocument();
    expect(names('Vocal')).toEqual(['Ana (você)', 'Bia']);
    expect(button('Adicionar em Vocal')).toBeDisabled();
    fireEvent.click(button('Tentar de novo'));
    await ready();
  });

  it('equipe vazia convida a adicionar; sem função, leva a cadastrar', async () => {
    renderPage({ listAssignments: vi.fn(async () => []), listRoles: vi.fn(async () => []) });
    expect(await screen.findByText('Nenhuma função cadastrada')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cadastrar funções' })).toHaveAttribute(
      'href',
      '/agenda/funcoes',
    );
  });

  it('equipe vazia com funções', async () => {
    renderPage({ listAssignments: vi.fn(async () => []) }, { editing: false });
    expect(await screen.findByText('Ninguém na escala ainda.')).toBeInTheDocument();
    expect(screen.getByText('Toque em Editar para escolher quem vai servir.')).toBeInTheDocument();
  });
});

describe('EscalaPage, compartilhar', () => {
  it('mostra o texto pronto e copia; a função sem ninguém não entra', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal(
      'navigator',
      Object.assign(Object.create(navigator), { clipboard: { writeText } }),
    );
    try {
      renderPage({}, { isAdmin: false });
      await heading();
      fireEvent.click(button('Compartilhar escala'));
      const dialog = screen.getByRole('dialog', { name: 'Compartilhar escala' });
      expect(dialog).toHaveTextContent('• *Vocal:* Ana, Bia');
      expect(dialog).not.toHaveTextContent('Guitarra');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Copiar texto' }));
      expect(
        await within(dialog).findByRole('button', { name: 'Texto copiado!' }),
      ).toBeInTheDocument();
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('📅 *Culto de domingo*'));
      // O motivo da indisponibilidade não sai do app.
      expect(dialog).not.toHaveTextContent('Viagem');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('sem permissão para copiar: diz para copiar à mão', async () => {
    renderPage({}, { isAdmin: false });
    await heading();
    fireEvent.click(button('Compartilhar escala'));
    // O jsdom não tem área de transferência.
    fireEvent.click(button('Copiar texto'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Selecione o texto acima e copie.');
  });
});

describe('EscalaPage, excluir', () => {
  const openConfirm = async () => {
    await heading();
    fireEvent.click(button('Excluir escala'));
    return screen.getByRole('dialog', { name: 'Excluir escala' });
  };

  it('a confirmação cita a escala, a equipe e que não dá para desfazer; cancelar não apaga', async () => {
    const api = renderPage();
    const dialog = await openConfirm();
    expect(dialog).toHaveTextContent('Culto de domingo');
    expect(dialog).toHaveTextContent('27 dez');
    expect(dialog).toHaveTextContent('A equipe desta escala também é removida.');
    expect(dialog).toHaveTextContent('Não dá para desfazer.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(api.deleteSchedule).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('confirmar apaga e volta à Agenda com o aviso', async () => {
    const api = renderPage();
    const dialog = await openConfirm();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText('Agenda: Escala excluída.')).toBeInTheDocument();
    expect(api.deleteSchedule).toHaveBeenCalledWith('hajaluz', 's1');
  });

  it('falha: o erro fica no diálogo e dá para tentar de novo', async () => {
    renderPage({ deleteSchedule: vi.fn(async () => Promise.reject(new Error('rede'))) });
    const dialog = await openConfirm();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Não foi possível excluir a escala. Tente de novo.',
    );
    expect(within(dialog).getByRole('button', { name: 'Excluir' })).toBeEnabled();
  });
});

describe('EscalaPage, aba Repertório', () => {
  const open = { search: '?aba=repertorio', editing: false };
  const futura = { getSchedule: vi.fn(async () => futuro) };
  const domingo = makeSetlist({ id: 'r1', label: 'Domingo', date: futuro.date });

  it('sem repertório: cria um já ligado a esta escala e continua na aba', async () => {
    const { setlistApi } = renderPage(futura, { ...open, isAdmin: false });
    fireEvent.click(await screen.findByRole('button', { name: '+ Criar repertório deste dia' }));
    const form = screen.getByRole('dialog', { name: 'Novo repertório' });
    expect(form).toHaveTextContent('Escala: Culto de domingo');
    expect(within(form).queryByRole('combobox')).toBeNull();
    expect(within(form).getByLabelText('Data')).toHaveValue(futuro.date);
    expect(within(form).getByLabelText('Data')).toHaveAttribute('readonly');
    fireEvent.change(within(form).getByLabelText('Hora'), { target: { value: '18:30' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('link', { name: 'Editar repertório' })).toHaveAttribute(
      'href',
      '/repertorios/new-1',
    );
    expect(setlistApi.createSetlist).toHaveBeenCalledWith({
      date: futuro.date,
      label: 'Culto de domingo',
      items: [],
      rehearsalAt: new Date(`${futuro.date}T18:30:00-03:00`),
      scheduleId: 's1',
    });
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 2, name: 'Repertório' })).toHaveFocus(),
    );
  });

  it('mostra os louvores do repertório ligado, e não os de outra escala', async () => {
    renderPage(futura, {
      ...open,
      setlists: [
        {
          ...domingo,
          scheduleId: 's1',
          items: [{ id: 'i1', songId: 'sumiu', key: 'G' }],
        },
        makeSetlist({ id: 'r2', label: 'Outro', date: futuro.date, scheduleId: 's2' }),
      ],
    });
    const region = await screen.findByRole('region', { name: 'Domingo' });
    expect(within(region).getAllByRole('listitem')).toHaveLength(1);
    expect(region).toHaveTextContent('1 louvor');
    expect(screen.queryByText('Outro')).toBeNull();
    expect(screen.queryByRole('button', { name: '+ Criar repertório deste dia' })).toBeNull();
  });

  it('repertório do mesmo dia sem escala: oferece ligar', async () => {
    const { setlistApi } = renderPage(futura, { ...open, setlists: [domingo] });
    fireEvent.click(await screen.findByRole('button', { name: 'Ligar “Domingo” a esta escala' }));
    expect(await screen.findByRole('region', { name: 'Domingo' })).toBeInTheDocument();
    expect(setlistApi.linkSchedule).toHaveBeenCalledWith('r1', 's1');
  });

  it('falha ao ligar: avisa e o botão continua', async () => {
    const { setlistApi } = renderPage(futura, { ...open, setlists: [domingo] });
    vi.mocked(setlistApi.linkSchedule).mockRejectedValueOnce(new Error('rede'));
    const button = await screen.findByRole('button', { name: 'Ligar “Domingo” a esta escala' });
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível ligar');
    expect(button).toBeEnabled();
  });

  it('a equipe e a edição ficam na outra aba', async () => {
    renderPage(futura, open);
    await screen.findByRole('button', { name: '+ Criar repertório deste dia' });
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: 'Equipe' }));
    expect(await screen.findByRole('button', { name: 'Editar' })).toBeInTheDocument();
  });

  it('excluir a escala diz que o repertório ligado vai junto', async () => {
    renderPage(futura, { setlists: [{ ...domingo, scheduleId: 's1' }] });
    await heading();
    fireEvent.click(screen.getByRole('button', { name: 'Excluir escala' }));
    const dialog = screen.getByRole('dialog', { name: 'Excluir escala' });
    expect(dialog).toHaveTextContent('O repertório “Domingo” (0 louvores) também é apagado.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));
    expect(await screen.findByText('Agenda: Escala e repertório excluídos.')).toBeInTheDocument();
  });
});
