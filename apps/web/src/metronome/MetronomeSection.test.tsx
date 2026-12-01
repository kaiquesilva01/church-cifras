import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MetronomeContext, type MetronomeContextValue } from './MetronomeContext';
import { MetronomeSection } from './MetronomeSection';
import { METRONOME_ERROR } from './useMetronome';
import { metronomeFake } from './testing/metronomeFake';

function fake(over: Partial<MetronomeContextValue> = {}): MetronomeContextValue {
  return metronomeFake({
    track: { songId: 's1', title: 'Aurora', bpm: 120 },
    pattern: {
      bpm: 120,
      numerator: 4,
      denominator: 4,
      accents: [3, 1, 1, 1],
      subdivision: 'quarter',
    },
    ...over,
  });
}

function renderSection(value: MetronomeContextValue | null) {
  return render(
    <MetronomeContext.Provider value={value}>
      <MetronomeSection />
    </MetronomeContext.Provider>,
  );
}

describe('MetronomeSection', () => {
  it('without a provider says the metronome is off and hints at a cifra with BPM', () => {
    renderSection(null);
    expect(screen.getByRole('heading', { level: 2, name: 'Metrônomo' })).toBeInTheDocument();
    expect(screen.getByText('Metrônomo desligado')).toBeInTheDocument();
    expect(screen.getByText('Abra uma cifra com BPM')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  });

  it('without a track shows the same hint and no controls', () => {
    renderSection(fake({ track: null, status: 'off' }));
    expect(screen.getByText('Abra uma cifra com BPM')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  });

  it('off with a track shows the song, Ligar and the volume', () => {
    renderSection(fake());
    expect(screen.getByText('Metrônomo desligado')).toBeInTheDocument();
    expect(screen.getByText('Aurora')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Ligar metrônomo' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('slider', { name: 'Volume do metrônomo' })).toHaveValue('60');
  });

  it('playing shows the BPM and Parar on a playing card', () => {
    const { container } = renderSection(
      fake({
        status: 'playing',
        anchor: {
          start: 0,
          pattern: {
            bpm: 120,
            numerator: 4,
            denominator: 4,
            accents: [3, 1, 1, 1],
            subdivision: 'quarter',
          },
        },
      }),
    );
    expect(screen.getByText('120 BPM')).toBeInTheDocument();
    const stop = screen.getByRole('button', { name: 'Parar metrônomo' });
    expect(stop).toHaveAttribute('aria-pressed', 'true');
    expect(stop).toHaveClass('met-toggle', 'is-stop');
    expect(container.querySelector('.pad-card')).toHaveClass('is-playing');
  });

  it('loading shows the loading title and a busy Ligar', () => {
    renderSection(fake({ status: 'loading' }));
    expect(screen.getByText('Carregando metrônomo…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ligar metrônomo' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('error shows the failure title, the alert with the error copy and a visible retry', () => {
    const toggle = vi.fn();
    const { container } = renderSection(fake({ status: 'error', toggle }));
    expect(screen.getByText('Metrônomo indisponível')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(METRONOME_ERROR);
    const retry = screen.getByRole('button', { name: 'Tentar de novo' });
    expect(retry).toHaveTextContent('Tentar de novo');
    expect(retry).toHaveClass('met-toggle');
    expect(retry).not.toHaveAttribute('aria-pressed');
    expect(screen.queryByRole('button', { name: 'Ligar metrônomo' })).not.toBeInTheDocument();
    fireEvent.click(retry);
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.met-card')).toHaveClass('is-error');
    expect(container.querySelector('.met-box')).toHaveClass('is-error');
  });

  it('the error message is a single alert paragraph (wraps, not truncated by a shared class)', () => {
    renderSection(fake({ status: 'error' }));
    expect(screen.getByRole('alert')).toHaveClass('met-error');
  });

  it('Ligar calls toggle and the volume calls setVolume', () => {
    const toggle = vi.fn();
    const setVolume = vi.fn();
    renderSection(fake({ toggle, setVolume }));
    fireEvent.click(screen.getByRole('button', { name: 'Ligar metrônomo' }));
    expect(toggle).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole('slider', { name: 'Volume do metrônomo' }), {
      target: { value: '30' },
    });
    expect(setVolume).toHaveBeenCalledWith(0.3);
  });
});
