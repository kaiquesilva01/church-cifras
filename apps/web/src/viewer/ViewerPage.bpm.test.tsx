import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams, useSearchParams } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthState } from '../auth/useAuth';
import { MetronomeContext, type MetronomeContextValue } from '../metronome/MetronomeContext';
import { SongsProvider } from '../catalog/SongsProvider';
import { fakeCatalogApi, makeSong } from '../test/fakeCatalogApi';
import { authStateFor } from '../test/authState';
import { ViewerPage } from './ViewerPage';

vi.mock('./PdfPages', () => ({
  PdfPages: () => <div data-testid="pdf-pages" />,
}));

vi.mock('../metronome/MetronomeControl', () => ({
  MetronomeControl: ({ bpm }: { bpm: number }) => (
    <div data-testid="metronome">{`metronomo ${bpm}`}</div>
  ),
}));

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Page({ api }: { api: ReturnType<typeof fakeCatalogApi> }) {
  const { songId = '' } = useParams();
  const [params] = useSearchParams();
  return (
    <ViewerPage
      api={api}
      songId={songId}
      tomSlug={params.get('tom')}
      openPdf={vi.fn(() => Promise.resolve({ numPages: 1, destroy: vi.fn() })) as never}
      readLines={() => Promise.resolve([])}
    />
  );
}

const appAdmin = (): AuthState => ({ ...authStateFor('admin'), appAdmin: true });

function tree(
  api: ReturnType<typeof fakeCatalogApi>,
  auth: AuthState,
  metronome: MetronomeContextValue | null,
) {
  return (
    <AuthContext.Provider value={auth}>
      <MetronomeContext.Provider value={metronome}>
        <MemoryRouter initialEntries={['/musicas/s1?tom=G']}>
          <Routes>
            <Route
              path="/musicas/:songId"
              element={
                <SongsProvider api={api}>
                  <Page api={api} />
                </SongsProvider>
              }
            />
          </Routes>
        </MemoryRouter>
      </MetronomeContext.Provider>
    </AuthContext.Provider>
  );
}

function setup(
  song: ReturnType<typeof makeSong>,
  auth: AuthState,
  overrides: Parameters<typeof fakeCatalogApi>[1] = {},
  metronome: MetronomeContextValue | null = null,
) {
  const build = (next: ReturnType<typeof makeSong>) =>
    fakeCatalogApi([next], {
      updateSongBpm: vi.fn(() => Promise.resolve()),
      ...overrides,
    });
  const api = build(song);
  const { rerender } = render(tree(api, auth, metronome));
  // Next catalog snapshot (e.g. the song without its BPM); the provider resubscribes to the new api.
  const update = (next: ReturnType<typeof makeSong>) =>
    rerender(tree(build(next), auth, metronome));
  return Object.assign(api, { update });
}

const baseSong = {
  id: 's1',
  title: 'Sonda-me',
  titleNormalized: 'sonda me',
  artistId: 'aline-barros',
  artistName: 'Aline Barros',
  keys: ['G'],
  handmadeKeys: ['G'],
};

const openMenu = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Gerenciar' }));
  return screen.getByRole('group', { name: 'Gerenciar música' });
};

describe('ViewerPage BPM', () => {
  it('opens the song in the metronome provider, with or without BPM', async () => {
    const metronome = {
      status: 'off',
      track: null,
      startTime: null,
      volume: 0.6,
      now: () => 0,
      toggle: vi.fn(),
      setVolume: vi.fn(),
      setTrack: vi.fn(),
      openSong: vi.fn(),
    } satisfies MetronomeContextValue;
    setup(makeSong(baseSong), authStateFor('member'), {}, metronome);

    await screen.findByTestId('pdf-pages');
    expect(metronome.openSong).toHaveBeenCalledWith('s1', undefined);
  });

  it('tells the metronome the BPM, and tells it again without one when the BPM is removed', async () => {
    const metronome = {
      status: 'off',
      track: null,
      startTime: null,
      volume: 0.6,
      now: () => 0,
      toggle: vi.fn(),
      setVolume: vi.fn(),
      setTrack: vi.fn(),
      openSong: vi.fn(),
    } satisfies MetronomeContextValue;
    const api = setup(makeSong({ ...baseSong, bpm: 120 }), authStateFor('member'), {}, metronome);

    await screen.findByText('120 BPM');
    expect(metronome.openSong).toHaveBeenLastCalledWith('s1', 120);

    api.update(makeSong(baseSong));
    await waitFor(() => expect(metronome.openSong).toHaveBeenLastCalledWith('s1', undefined));
  });

  it('member sees the BPM pill and the metronome when the song has BPM', async () => {
    setup(makeSong({ ...baseSong, bpm: 120 }), authStateFor('member'));

    expect(await screen.findByText('120 BPM')).toBeInTheDocument();
    expect(screen.getByTestId('metronome')).toHaveTextContent('metronomo 120');
    expect(screen.queryByRole('button', { name: 'Gerenciar' })).not.toBeInTheDocument();
  });

  it('member sees no BPM, no pill and no metronome when the song has none', async () => {
    setup(makeSong(baseSong), authStateFor('member'));

    await screen.findByTestId('pdf-pages');
    expect(screen.queryByText(/BPM/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('metronome')).not.toBeInTheDocument();
  });

  it('ministry admin gets only "Definir BPM" in the menu', async () => {
    setup(makeSong(baseSong), authStateFor('admin'));

    const group = await openMenu();
    const items = within(group)
      .getAllByRole('button')
      .map((i) => i.textContent);
    expect(items).toEqual(['Definir BPM']);
  });

  it('saves a valid BPM from the sheet', async () => {
    const api = setup(makeSong(baseSong), appAdmin());

    const group = await openMenu();
    fireEvent.click(within(group).getByRole('button', { name: 'Definir BPM' }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText('BPM'), { target: { value: '130' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Salvar' }));

    expect(await screen.findByText('BPM salvo.')).toBeInTheDocument();
    expect(api.updateSongBpm).toHaveBeenCalledWith('s1', 130);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('refuses an out-of-range value without calling the server', async () => {
    const api = setup(makeSong(baseSong), appAdmin());

    const group = await openMenu();
    fireEvent.click(within(group).getByRole('button', { name: 'Definir BPM' }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText('BPM'), { target: { value: '300' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Salvar' }));

    expect(await within(sheet).findByText('Use um valor de 40 a 220.')).toBeInTheDocument();
    expect(api.updateSongBpm).not.toHaveBeenCalled();
  });

  it('removes the BPM from the edit sheet', async () => {
    const api = setup(makeSong({ ...baseSong, bpm: 120 }), appAdmin());

    const group = await openMenu();
    fireEvent.click(within(group).getByRole('button', { name: 'Editar BPM' }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Remover BPM' }));

    expect(await screen.findByText('BPM removido.')).toBeInTheDocument();
    expect(api.updateSongBpm).toHaveBeenCalledWith('s1', null);
  });

  it('shows the range message inside the sheet when the server rejects the value', async () => {
    const invalid = Object.assign(new Error('x'), { code: 'functions/invalid-argument' });
    setup(makeSong(baseSong), appAdmin(), {
      updateSongBpm: vi.fn(() => Promise.reject(invalid)),
    });

    const group = await openMenu();
    fireEvent.click(within(group).getByRole('button', { name: 'Definir BPM' }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText('BPM'), { target: { value: '130' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Salvar' }));

    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Use um valor de 40 a 220.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('shows a generic error when saving the BPM fails', async () => {
    const failure = Object.assign(new Error('x'), { code: 'functions/internal' });
    setup(makeSong(baseSong), appAdmin(), {
      updateSongBpm: vi.fn(() => Promise.reject(failure)),
    });

    const group = await openMenu();
    fireEvent.click(within(group).getByRole('button', { name: 'Definir BPM' }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.change(within(sheet).getByLabelText('BPM'), { target: { value: '130' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(within(sheet).getByRole('alert')).toHaveTextContent(
        'Não foi possível salvar o BPM. Tente de novo.',
      ),
    );
  });
});
