import { render, screen } from '@testing-library/react';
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
    listRoles: async () => [],
    listMembers: async () => [],
    createRole: async () => {},
    deleteRole: async () => {},
    setMemberRoles: async () => {},
    listUnavailability: async () => [],
    listAllUnavailability: async () => [],
    createUnavailability: async () => {},
    deleteUnavailability: async () => {},
    createScheduleWithAssignments: async () => ({ scheduleId: '' }),
    getMembersUnavailableByDate: async () => new Map(),
    listSchedules: async () => [],
    createSchedule: async () => {},
  };
}

const services = {} as FirebaseServices;

function setup(scenario: Scenario) {
  const gateway = createFakeGateway();
  render(
    <App
      gateway={gateway}
      statsApi={fakeStatsApi()}
      catalogApi={fakeCatalogApi()}
      services={services}
      ministriesApi={createFakeMinistriesApi()}
      initialPath="/agenda/indisponibilidade"
    />,
  );
  signInAs(gateway, scenario);
}

describe('/agenda/indisponibilidade route', () => {
  it('membro comum vê Minha indisponibilidade', async () => {
    setup({ ministry: { role: 'member' } });
    expect(
      await screen.findByRole('heading', { name: 'Minha indisponibilidade' }),
    ).toBeInTheDocument();
  });

  it('admin também vê a tela', async () => {
    setup({ ministry: { role: 'admin' } });
    expect(
      await screen.findByRole('heading', { name: 'Minha indisponibilidade' }),
    ).toBeInTheDocument();
  });

  it('a tela não mostra a barra inferior', async () => {
    setup({ ministry: { role: 'member' } });
    await screen.findByRole('heading', { name: 'Minha indisponibilidade' });
    expect(screen.queryByRole('navigation', { name: 'Principal' })).toBeNull();
  });
});
