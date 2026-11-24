import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { fakeCatalogApi } from './test/fakeCatalogApi';
import { createFakeGateway } from './test/fakeGateway';
import { fakeSetlistApi } from './test/fakeSetlistApi';
import { createFakeMinistriesApi } from './test/fakeMinistriesApi';
import { fakeStatsApi } from './test/fakeStatsApi';
import type { FirebaseServices } from './lib/firebase';

vi.mock('./setlists/setlistApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./setlists/setlistApi')>()),
  createSetlistApi: vi.fn(() => fakeSetlistApi()),
}));

const services = {} as FirebaseServices;

describe('App', () => {
  it('shows nothing but a loading state until session resolves, then login', () => {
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
    expect(screen.getByText('Carregando…')).toBeInTheDocument();
    act(() => gateway.emitUser(null));
    expect(screen.getByText('Cifras · Louvor')).toBeInTheDocument();
  });
});
