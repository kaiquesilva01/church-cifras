import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { SongsProvider } from '../catalog/SongsProvider';
import { SetlistsProvider } from '../setlists/SetlistsProvider';
import { fakeCatalogApi, sampleSongs } from '../test/fakeCatalogApi';
import { fakeSetlistApi } from '../test/fakeSetlistApi';
import { MetronomeContext } from '../metronome/MetronomeContext';
import { metronomeFake } from '../metronome/testing/metronomeFake';
import { PadContext, type PadContextValue } from './usePad';
import { PadPage } from './PadPage';

// Own file: the lazy panel loads once per module, so the first open here is the real first load.

const pad: PadContextValue = {
  status: 'off',
  note: null,
  owner: null,
  volume: 0.6,
  notice: null,
  cachedNotes: new Set(),
  toggle: vi.fn(),
  follow: vi.fn(),
  setVolume: vi.fn(),
  prefetch: vi.fn(),
};

describe('PadPage metronome tab, first load', () => {
  it('shows a loading state while the metronome panel loads, then the panel', async () => {
    localStorage.clear();
    render(
      <MemoryRouter>
        <SongsProvider api={fakeCatalogApi(sampleSongs)}>
          <SetlistsProvider api={fakeSetlistApi([])}>
            <PadContext.Provider value={pad}>
              <MetronomeContext.Provider value={metronomeFake()}>
                <PadPage />
              </MetronomeContext.Provider>
            </PadContext.Provider>
          </SetlistsProvider>
        </SongsProvider>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Metrônomo' }));
    expect(screen.getByText('Carregando metrônomo…')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Ligar metrônomo' })).toBeInTheDocument();
    expect(screen.queryByText('Carregando metrônomo…')).not.toBeInTheDocument();
  });
});
