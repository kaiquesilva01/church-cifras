import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/useAuth';
import { SongsProvider } from '../catalog/SongsProvider';
import { PadContext, type PadContextValue } from '../pad/usePad';
import { fakeCatalogApi, sampleSongs } from '../test/fakeCatalogApi';
import { authStateFor } from '../test/authState';
import { fakeSetlistApi, makeSetlist } from '../test/fakeSetlistApi';
import { ActiveSetlistProvider } from './ActiveSetlistProvider';
import { SetlistPage } from './SetlistPage';

const pad: PadContextValue = {
  status: 'playing',
  note: 'G',
  owner: { kind: 'setlist', setlistId: 'r1' },
  volume: 0.5,
  notice: null,
  toggle: vi.fn(),
  follow: vi.fn(),
  setVolume: vi.fn(),
  cachedNotes: new Set(),
  prefetch: vi.fn(),
};

function mount(padValue: PadContextValue | null) {
  const api = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'Culto de domingo', items: [] })]);
  const auth = authStateFor('admin');
  const Pad = ({ children }: { children: ReactNode }) => (
    <PadContext.Provider value={padValue}>{children}</PadContext.Provider>
  );
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/repertorios/r1']}>
        <SongsProvider api={fakeCatalogApi(sampleSongs)}>
          <ActiveSetlistProvider api={api}>
            <Pad>
              <Routes>
                <Route path="/repertorios/:id" element={<SetlistPage api={api} />} />
              </Routes>
            </Pad>
          </ActiveSetlistProvider>
        </SongsProvider>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('SetlistPage pad control', () => {
  it('shows the pad block right under the title and the rehearsal line', () => {
    mount(pad);
    const blocks = document.querySelector('.playback') as HTMLElement;
    expect(blocks).not.toBeNull();
    expect(blocks.previousElementSibling).toHaveClass('setlist-head');
    expect(blocks.previousElementSibling?.querySelector('.rehearsal-line')).not.toBeNull();
    expect(within(blocks).getByRole('button', { name: 'Pad G' })).toBeInTheDocument();
    expect(within(blocks).getByRole('button', { name: 'Parar pad' })).toBeInTheDocument();
  });

  it('does not show it without a provider', () => {
    mount(null);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Parar pad' })).not.toBeInTheDocument();
  });
});
