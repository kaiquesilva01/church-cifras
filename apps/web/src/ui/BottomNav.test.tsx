import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { MetronomeContext, type MetronomeContextValue } from '../metronome/MetronomeContext';
import { metronomeFake } from '../metronome/testing/metronomeFake';
import { PadContext, type PadContextValue } from '../pad/usePad';
import { BottomNav } from './BottomNav';

function pad(status: PadContextValue['status']): PadContextValue {
  return {
    status,
    note: status === 'playing' ? 'G' : null,
    owner: null,
    volume: 0.6,
    notice: null,
    cachedNotes: new Set(),
    toggle: vi.fn(),
    follow: vi.fn(),
    setVolume: vi.fn(),
    prefetch: vi.fn(),
  };
}

function renderNav(value: PadContextValue | null, metronome: MetronomeContextValue | null = null) {
  return render(
    <MemoryRouter>
      <MetronomeContext.Provider value={metronome}>
        <PadContext.Provider value={value}>
          <BottomNav active="musicas" showRepertorio />
        </PadContext.Provider>
      </MetronomeContext.Provider>
    </MemoryRouter>,
  );
}

describe('BottomNav', () => {
  it('links the five tabs and marks the active one', () => {
    render(
      <MemoryRouter>
        <BottomNav active="pad" showRepertorio />
      </MemoryRouter>,
    );
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    const links = nav.querySelectorAll('a');
    expect([...links].map((a) => a.getAttribute('href'))).toEqual([
      '/',
      '/?aba=repertorios',
      '/agenda',
      '/pad',
      '/mais',
    ]);
    expect(screen.getByRole('link', { name: 'Banda' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Músicas' })).not.toHaveAttribute('aria-current');
  });

  it('hides the Repertório tab without a ministry', () => {
    render(
      <MemoryRouter>
        <BottomNav active="musicas" showRepertorio={false} />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('link', { name: 'Repertório' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(4);
  });

  it('shows a green dot on the Banda tab while the pad plays, on any screen', () => {
    const { container } = renderNav(pad('playing'));
    const tab = screen.getByRole('link', { name: 'Banda, tocando' });
    expect(tab).toHaveAttribute('href', '/pad');
    expect(tab.querySelector('.bottom-nav-dot')).not.toBeNull();
    expect(container.querySelectorAll('.bottom-nav-dot')).toHaveLength(1);
  });

  it.each(['off', 'loading', 'error'] as const)('has no dot while the pad is %s', (status) => {
    const { container } = renderNav(pad(status));
    expect(container.querySelector('.bottom-nav-dot')).toBeNull();
    expect(screen.getByRole('link', { name: 'Banda' })).toBeInTheDocument();
  });

  it('has no dot without a pad provider', () => {
    const { container } = renderNav(null);
    expect(container.querySelector('.bottom-nav-dot')).toBeNull();
  });

  it('shows the same dot on the Banda tab while the metronome plays, on any screen', () => {
    const { container } = renderNav(pad('off'), metronomeFake({ status: 'playing' }));
    const tab = screen.getByRole('link', { name: 'Banda, tocando' });
    expect(tab).toHaveAttribute('href', '/pad');
    expect(tab.querySelector('.bottom-nav-dot')).not.toBeNull();
    expect(container.querySelectorAll('.bottom-nav-dot')).toHaveLength(1);
  });

  it('keeps a single dot when the pad and the metronome both play', () => {
    const { container } = renderNav(pad('playing'), metronomeFake({ status: 'playing' }));
    expect(screen.getByRole('link', { name: 'Banda, tocando' })).toBeInTheDocument();
    expect(container.querySelectorAll('.bottom-nav-dot')).toHaveLength(1);
  });

  it.each(['off', 'loading', 'error'] as const)(
    'has no dot while the metronome is %s',
    (status) => {
      const { container } = renderNav(null, metronomeFake({ status }));
      expect(container.querySelector('.bottom-nav-dot')).toBeNull();
      expect(screen.getByRole('link', { name: 'Banda' })).toBeInTheDocument();
    },
  );
});
