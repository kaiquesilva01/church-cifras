import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SongsProvider } from '../catalog/SongsProvider';
import { SetlistsProvider } from '../setlists/SetlistsProvider';
import { fakeCatalogApi, sampleSongs } from '../test/fakeCatalogApi';
import { fakeSetlistApi, makeSetlist } from '../test/fakeSetlistApi';
import { MetronomeContext, type MetronomeContextValue } from '../metronome/MetronomeContext';
import { metronomeFake } from '../metronome/testing/metronomeFake';
import { PadPage } from './PadPage';
import { PadContext, type PadContextValue } from './usePad';

beforeEach(() => localStorage.clear());

function fake(over: Partial<PadContextValue> = {}): PadContextValue {
  return {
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
    ...over,
  };
}

function metronomeFakeWithTrack(over: Partial<MetronomeContextValue> = {}): MetronomeContextValue {
  return metronomeFake({ track: { songId: 's1', title: 'Aurora', bpm: 120 }, ...over });
}

function renderPage(pad: PadContextValue | null, metronome: MetronomeContextValue | null = null) {
  const setlistApi = fakeSetlistApi([
    makeSetlist({
      id: 'r1',
      label: 'Domingo',
      date: '2026-11-22',
      items: [
        { id: 'i1', songId: 's1', key: 'D' },
        { id: 'i2', songId: 's3', key: 'Bb' },
        { id: 'i3', songId: 's1', key: 'G' },
      ],
    }),
  ]);
  return render(
    <MemoryRouter>
      <SongsProvider api={fakeCatalogApi(sampleSongs)}>
        <SetlistsProvider api={setlistApi}>
          <PadContext.Provider value={pad}>
            <MetronomeContext.Provider value={metronome}>
              <PadPage />
            </MetronomeContext.Provider>
          </PadContext.Provider>
        </SetlistsProvider>
      </SongsProvider>
    </MemoryRouter>,
  );
}

describe('PadPage', () => {
  it('says the pad is off and explains the tones, with the saved volume', () => {
    renderPage(fake());
    expect(screen.getByRole('heading', { level: 1, name: 'Banda' })).toBeInTheDocument();
    expect(screen.getByText('Fundo musical')).toBeInTheDocument();
    expect(screen.getByText('Pad desligado')).toBeInTheDocument();
    expect(screen.getByText('Toque em um tom para tocar')).toBeInTheDocument();
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Parar' })).not.toBeInTheDocument();
  });

  it('shows the note, the song and a stop button while it plays a cifra', () => {
    const toggle = vi.fn();
    const owner = { kind: 'song', songId: 's1' } as const;
    renderPage(fake({ status: 'playing', note: 'G', owner, toggle }));
    expect(screen.getByText('Tocando em G')).toBeInTheDocument();
    expect(screen.getByText('Sonda-me · Aline Barros')).toBeInTheDocument();
    expect(screen.queryByText('Toque em um tom para tocar')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Parar' }));
    expect(toggle).toHaveBeenCalledWith('G', owner);
  });

  it('shows the setlist and its key sequence, highlighting the current note', async () => {
    const owner = { kind: 'setlist', setlistId: 'r1' } as const;
    renderPage(fake({ status: 'playing', note: 'A#', owner }));
    expect(await screen.findByText(/Domingo · /)).toBeInTheDocument();
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['D', 'Bb', 'G']);
    expect(screen.getByText('Bb', { selector: 'li' })).toHaveClass('is-current');
  });

  it('adjusts the volume', () => {
    const setVolume = vi.fn();
    renderPage(fake({ setVolume }));
    fireEvent.change(screen.getByRole('slider', { name: 'Volume do pad' }), {
      target: { value: '30' },
    });
    expect(setVolume).toHaveBeenCalledWith(0.3);
  });

  it('shows the failure and the notice without a stop button', () => {
    renderPage(fake({ status: 'error', notice: 'Não foi possível trocar o tom do pad.' }));
    expect(screen.getByText('Pad indisponível')).toBeInTheDocument();
    expect(screen.getByText('Não foi possível trocar o tom do pad.')).toBeInTheDocument();
    expect(screen.queryByText('Toque em um tom para tocar')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Parar' })).not.toBeInTheDocument();
  });

  it('shows the group label above the tones whether the pad is off or playing', () => {
    const { unmount } = renderPage(fake());
    expect(screen.getByText('Tons · toque para trocar')).toBeInTheDocument();
    unmount();
    renderPage(fake({ status: 'playing', note: 'G', owner: { kind: 'free' } }));
    expect(screen.getByText('Tons · toque para trocar')).toBeInTheDocument();
  });

  it('renders without a pad provider', () => {
    renderPage(null);
    expect(screen.getByText('Pad desligado')).toBeInTheDocument();
  });

  it('keeps the pad content in the Pad tab, with no Metrônomo inside it', () => {
    renderPage(fake());
    expect(screen.getByRole('tab', { name: 'Pad' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('id', 'banda-panel');
    expect(screen.getByText('Tons · toque para trocar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ligar metrônomo' })).not.toBeInTheDocument();
  });

  it('opens on Pad the first time, with the Metrônomo tab next to it', () => {
    renderPage(fake(), metronomeFakeWithTrack());
    expect(screen.getByRole('tab', { name: 'Metrônomo' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
    expect(screen.getByRole('tab', { name: 'Pad' })).toHaveAttribute('aria-selected', 'true');
  });

  it('opens on Metrônomo when only the metronome plays', async () => {
    renderPage(
      fake(),
      metronomeFakeWithTrack({ status: 'playing', playingSongId: 's1', origin: 'cifra' }),
    );
    expect(screen.getByRole('tab', { name: 'Metrônomo, tocando' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(await screen.findByRole('button', { name: 'Parar metrônomo' })).toBeInTheDocument();
  });

  it('the metronome loading counts as playing, like the pad loading does', () => {
    renderPage(fake(), metronomeFakeWithTrack({ status: 'loading' }));
    expect(screen.getByRole('tab', { name: 'Metrônomo, tocando' })).toBeInTheDocument();
  });

  it('opens on Metrônomo when both play', () => {
    renderPage(
      fake({ status: 'playing', note: 'G', owner: { kind: 'free' } }),
      metronomeFakeWithTrack({ status: 'playing' }),
    );
    expect(screen.getByRole('tab', { name: 'Metrônomo, tocando' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('tab', { name: 'Pad, tocando' })).toHaveAttribute(
      'aria-selected',
      'false',
    );
  });

  it('opens on the Pad tab when it plays and the metronome does not', () => {
    renderPage(
      fake({ status: 'playing', note: 'G', owner: { kind: 'free' } }),
      metronomeFakeWithTrack(),
    );
    expect(screen.getByRole('tab', { name: 'Pad, tocando' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('remembers the tab the person chose and opens it next time', async () => {
    localStorage.setItem('cifras.banda.aba.v1', 'metronomo');
    renderPage(fake(), metronomeFakeWithTrack());
    expect(screen.getByRole('tab', { name: 'Metrônomo' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('button', { name: 'Ligar metrônomo' })).toBeInTheDocument();
  });

  it('saves the tab chosen by the person', async () => {
    renderPage(fake(), metronomeFakeWithTrack());
    fireEvent.click(screen.getByRole('tab', { name: 'Metrônomo' }));
    expect(localStorage.getItem('cifras.banda.aba.v1')).toBe('metronomo');
    await screen.findByRole('button', { name: 'Ligar metrônomo' });
  });

  it('moves between the tabs with the arrow keys', async () => {
    renderPage(fake(), metronomeFakeWithTrack());
    const pad = screen.getByRole('tab', { name: 'Pad' });
    pad.focus();
    fireEvent.keyDown(pad, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Metrônomo' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Metrônomo' })).toHaveFocus();
    expect(await screen.findByRole('button', { name: 'Ligar metrônomo' })).toBeInTheDocument();
  });

  it('shows the metronome panel of the current track (manual, with the song to use)', async () => {
    renderPage(fake(), metronomeFakeWithTrack());
    fireEvent.click(screen.getByRole('tab', { name: 'Metrônomo' }));
    expect(await screen.findByRole('button', { name: 'Ligar metrônomo' })).toBeInTheDocument();
    expect(screen.getByText('Manual')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Usar da cifra · Aurora · 120 BPM' }),
    ).toBeInTheDocument();
  });

  it('shows the metronome panel without a track (manual, 100 BPM)', async () => {
    renderPage(fake(), metronomeFakeWithTrack({ track: null }));
    fireEvent.click(screen.getByRole('tab', { name: 'Metrônomo' }));
    expect(await screen.findByRole('button', { name: 'Digitar o BPM' })).toHaveTextContent('100');
    expect(screen.getByText('Manual')).toBeInTheDocument();
  });
});

describe('PadPage tone grid', () => {
  const free = { kind: 'free' } as const;
  const TONES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

  function grid() {
    return screen.getByRole('group', { name: 'Tons do pad' });
  }

  it('shows the 12 tones as buttons', () => {
    renderPage(fake());
    const buttons = within(grid()).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(TONES);
  });

  it('starts the pad from the Pad tab when it is off', () => {
    const toggle = vi.fn();
    const follow = vi.fn();
    renderPage(fake({ toggle, follow }));
    fireEvent.click(within(grid()).getByRole('button', { name: 'Tocar tom D' }));
    expect(toggle).toHaveBeenCalledWith('D', free);
    expect(follow).not.toHaveBeenCalled();
  });

  it('starts again after an error', () => {
    const toggle = vi.fn();
    renderPage(fake({ status: 'error', toggle }));
    fireEvent.click(within(grid()).getByRole('button', { name: 'Tocar tom D' }));
    expect(toggle).toHaveBeenCalledWith('D', free);
  });

  it('stops the pad when the tone that is playing is tapped', () => {
    const toggle = vi.fn();
    const follow = vi.fn();
    renderPage(
      fake({ status: 'playing', note: 'G', owner: { kind: 'song', songId: 's1' }, toggle, follow }),
    );
    fireEvent.click(within(grid()).getByRole('button', { name: 'Tocar tom G' }));
    expect(toggle).toHaveBeenCalledWith('G', free);
    expect(follow).not.toHaveBeenCalled();
  });

  it('crossfades to another tone without stopping or changing the owner', () => {
    const toggle = vi.fn();
    const follow = vi.fn();
    renderPage(
      fake({ status: 'playing', note: 'G', owner: { kind: 'song', songId: 's1' }, toggle, follow }),
    );
    fireEvent.click(within(grid()).getByRole('button', { name: 'Tocar tom D' }));
    expect(follow).toHaveBeenCalledWith('D');
    expect(toggle).not.toHaveBeenCalled();
  });

  it('while loading, a tap goes to toggle (stops the pad) as before', () => {
    const toggle = vi.fn();
    const follow = vi.fn();
    renderPage(fake({ status: 'loading', toggle, follow }));
    fireEvent.click(within(grid()).getByRole('button', { name: 'Tocar tom D' }));
    expect(toggle).toHaveBeenCalledWith('D', free);
    expect(follow).not.toHaveBeenCalled();
  });

  it('marks the playing tone with aria-pressed', () => {
    renderPage(fake({ status: 'playing', note: 'G', owner: free }));
    expect(within(grid()).getByRole('button', { name: 'Tocar tom G' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(grid()).getByRole('button', { name: 'Tocar tom D' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('shows the ATIVO tag only on the playing tone', () => {
    renderPage(fake({ status: 'playing', note: 'A#', owner: free }));
    const active = within(grid()).getByRole('button', { name: 'Tocar tom Bb' });
    expect(active).toHaveAttribute('aria-pressed', 'true');
    expect(active).toHaveTextContent('ATIVO');
    expect(within(grid()).getAllByText('ATIVO')).toHaveLength(1);
  });

  it('marks no tone when the pad is off', () => {
    renderPage(fake());
    for (const button of within(grid()).getAllByRole('button')) {
      expect(button).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('outlines the tones that are saved on the device, but not the one that plays', () => {
    renderPage(
      fake({
        status: 'playing',
        note: 'G',
        owner: free,
        cachedNotes: new Set(['D', 'G', 'A#'] as const),
      }),
    );
    expect(within(grid()).getByRole('button', { name: 'Tocar tom D' })).toHaveClass('is-cached');
    expect(within(grid()).getByRole('button', { name: 'Tocar tom Bb' })).toHaveClass('is-cached');
    const playing = within(grid()).getByRole('button', { name: 'Tocar tom G' });
    expect(playing).toHaveClass('is-current');
    expect(playing).not.toHaveClass('is-cached');
    expect(within(grid()).getByRole('button', { name: 'Tocar tom C' })).not.toHaveClass(
      'is-cached',
    );
  });

  it('outlines the saved tones while the pad is off', () => {
    renderPage(fake({ cachedNotes: new Set(['F#'] as const) }));
    const cached = within(grid())
      .getAllByRole('button')
      .filter((b) => b.classList.contains('is-cached'));
    expect(cached.map((b) => b.textContent)).toEqual(['F#']);
  });
});
