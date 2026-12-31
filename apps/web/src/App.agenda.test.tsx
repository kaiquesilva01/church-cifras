import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { fakeStatsApi } from './test/fakeStatsApi';
import type { FirebaseServices } from './lib/firebase';
import { fakeCatalogApi } from './test/fakeCatalogApi';
import { createFakeGateway } from './test/fakeGateway';
import { signInAs, type Scenario } from './test/authState';
import { fakeSetlistApi } from './test/fakeSetlistApi';
import { createFakeMinistriesApi } from './test/fakeMinistriesApi';

vi.mock('./setlists/setlistApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./setlists/setlistApi')>()),
  createSetlistApi: vi.fn(() => fakeSetlistApi()),
}));

vi.mock('./agenda/agendaApi', () => ({
  createAgendaApi: vi.fn(() => fakeAgendaApi()),
}));

function fakeAgendaApi() {
  return {
    watchMyAssignments: () => () => undefined,
    listRoles: async () => [],
    listMembers: async () => [],
    createRole: async () => {},
    deleteRole: async () => {},
    setMemberRoles: async () => {},
    listUnavailability: async () => [],
    createUnavailability: async () => {},
    deleteUnavailability: async () => {},
    listSchedules: async () => [],
    createScheduleWithAssignments: async () => {},
    getSchedule: async () => ({
      id: 's1',
      title: 'Culto de domingo',
      date: '2026-12-27',
      time: '19:30',
      createdAt: null,
      createdBy: 'uid-admin',
    }),
    listAssignments: async () => [],
    listUnavailabilityOn: async () => [],
    listMyAssignments: async () => [],
  };
}

const services = {} as FirebaseServices;

function setup(scenario: Scenario, initialPath = '/agenda') {
  const gateway = createFakeGateway();
  render(
    <App
      gateway={gateway}
      statsApi={fakeStatsApi()}
      catalogApi={fakeCatalogApi()}
      services={services}
      ministriesApi={createFakeMinistriesApi()}
      initialPath={initialPath}
    />,
  );
  signInAs(gateway, scenario);
}

describe('/agenda route', () => {
  it('membro vê a Escala com a aba ativa na barra inferior', async () => {
    setup({ ministry: { role: 'member' } });
    expect(await screen.findByRole('heading', { level: 1, name: 'Escala' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(within(nav).getByRole('link', { name: 'Escala' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('membro não vê + Nova escala', async () => {
    setup({ ministry: { role: 'member' } });
    await screen.findByRole('heading', { level: 1, name: 'Escala' });
    expect(screen.queryByRole('button', { name: '＋ Nova escala' })).toBeNull();
  });

  it('admin vê + Nova escala', async () => {
    setup({ ministry: { role: 'admin' } });
    expect(await screen.findByRole('button', { name: '＋ Nova escala' })).toBeInTheDocument();
  });

  it('a aba Minha Escala abre', async () => {
    setup({ ministry: { role: 'member' } });
    fireEvent.click(await screen.findByRole('link', { name: 'Minha Escala' }));
    expect(
      await screen.findByText('Você não está em nenhuma escala por enquanto.'),
    ).toBeInTheDocument();
  });

  it('membro abre uma escala pelo endereço, sem barra inferior e sem ações de admin', async () => {
    setup({ ministry: { role: 'member' } }, '/agenda/s1');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Culto de domingo' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Principal' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Excluir escala' })).toBeNull();
  });

  it('admin abre a mesma escala com a ação de excluir', async () => {
    setup({ ministry: { role: 'admin' } }, '/agenda/s1');
    fireEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    expect(screen.getByRole('button', { name: 'Excluir escala' })).toBeInTheDocument();
  });

  it('Funções volta para a Escala', async () => {
    setup({ ministry: { role: 'admin' } }, '/agenda/funcoes');
    expect(await screen.findByRole('link', { name: /Voltar/ })).toHaveAttribute('href', '/agenda');
  });

  it('Minha indisponibilidade volta para a Escala', async () => {
    setup({ ministry: { role: 'member' } }, '/agenda/indisponibilidade');
    expect(await screen.findByRole('link', { name: /Voltar/ })).toHaveAttribute('href', '/agenda');
  });
});
