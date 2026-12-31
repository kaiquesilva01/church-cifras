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
    watchMyAssignments: () => () => undefined,
    listRoles: async () => [],
    listMembers: async () => [],
    createRole: async () => {},
    deleteRole: async () => {},
    setMemberRoles: async () => {},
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
      initialPath="/agenda/funcoes"
    />,
  );
  signInAs(gateway, scenario);
}

describe('/agenda/funcoes route', () => {
  it('admin do ministério vê a tela Funções', async () => {
    setup({ ministry: { role: 'admin' } });
    expect(await screen.findByRole('heading', { name: 'Funções' })).toBeInTheDocument();
  });

  it('a tela não mostra a barra inferior', async () => {
    setup({ ministry: { role: 'admin' } });
    await screen.findByRole('heading', { name: 'Funções' });
    expect(screen.queryByRole('navigation', { name: 'Principal' })).toBeNull();
  });

  it('membro comum é levado de volta, sem ver a tela', async () => {
    setup({ ministry: { role: 'member' } });
    // Aguarda a decisão de acesso antes de afirmar a ausência.
    await screen.findByRole('navigation', { name: 'Principal' });
    expect(screen.queryByRole('heading', { name: 'Funções' })).toBeNull();
  });
});
