import { fireEvent, render, screen } from '@testing-library/react';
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
import { signInAs } from './test/authState';
import { fakeSetlistApi } from './test/fakeSetlistApi';
import { createFakeMinistriesApi } from './test/fakeMinistriesApi';

vi.mock('./upload/UploadRoute', () => {
  throw new Error('chunk failed');
});

describe('/nova route failure', () => {
  it('shows the boundary message and reloads on retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onReload = vi.fn();
    const gateway = createFakeGateway();
    render(
      <App
        gateway={gateway}
        statsApi={fakeStatsApi()}
        catalogApi={fakeCatalogApi()}
        services={services}
        ministriesApi={createFakeMinistriesApi()}
        initialPath="/nova"
        onReload={onReload}
      />,
    );
    signInAs(gateway, { ministry: { role: 'admin' } });
    expect(await screen.findByText('Não foi possível carregar a página.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(onReload).toHaveBeenCalledTimes(1);
  });
});
