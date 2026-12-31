import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { fakeStatsApi } from './test/fakeStatsApi';
import type { FirebaseServices } from './lib/firebase';

vi.mock('./setlists/setlistApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./setlists/setlistApi')>()),
  createSetlistApi: vi.fn(() => fakeSetlistApi()),
}));

vi.mock('./agenda/agendaApi', () => ({
  createAgendaApi: () => ({
    listSchedules: async () => [],
    listRoles: async () => [],
    watchMyAssignments: () => () => undefined,
  }),
}));

const services = {} as FirebaseServices;
import { fakeCatalogApi } from './test/fakeCatalogApi';
import { createFakeGateway } from './test/fakeGateway';
import { signInAs, type Scenario } from './test/authState';
import { fakeSetlistApi } from './test/fakeSetlistApi';
import { createFakeMinistriesApi } from './test/fakeMinistriesApi';

vi.mock('./import/ImportRoute', () => ({
  default: () => <p>Importar (marker)</p>,
}));

function setup(scenario: Scenario) {
  const gateway = createFakeGateway();
  render(
    <App
      gateway={gateway}
      statsApi={fakeStatsApi()}
      catalogApi={fakeCatalogApi()}
      services={services}
      ministriesApi={createFakeMinistriesApi()}
      initialPath="/importar"
    />,
  );
  signInAs(gateway, scenario);
}

describe('/importar route', () => {
  it('route is admin only', async () => {
    setup({ ministry: { role: 'admin' } });
    expect(await screen.findByText('Importar (marker)')).toBeInTheDocument();
  });

  it('redirects member to the home page', async () => {
    setup({ ministry: { role: 'member' } });
    expect(await screen.findByRole('searchbox')).toBeInTheDocument();
    expect(screen.queryByText('Importar (marker)')).not.toBeInTheDocument();
  });

  it('shows only the access screen to visitors', async () => {
    setup({});
    expect(
      await screen.findByRole('heading', { name: 'Escolha seu ministério' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('Importar (marker)')).not.toBeInTheDocument();
  });
});
