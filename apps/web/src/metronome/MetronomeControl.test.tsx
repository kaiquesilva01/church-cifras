import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MetronomeStatus, UseMetronome } from './useMetronome';
import { useMetronome, METRONOME_ERROR } from './useMetronome';
import { MetronomeControl } from './MetronomeControl';

vi.mock('./useMetronome', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./useMetronome')>();
  return { ...actual, useMetronome: vi.fn() };
});

const mockedUse = vi.mocked(useMetronome);

function metronome(overrides: Partial<UseMetronome> & { status?: MetronomeStatus } = {}) {
  const value: UseMetronome = {
    status: 'off',
    startTime: null,
    volume: 0.6,
    now: () => 0,
    toggle: vi.fn(),
    setVolume: vi.fn(),
    ...overrides,
  };
  mockedUse.mockReturnValue(value);
  return value;
}

describe('MetronomeControl', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    mockedUse.mockReset();
  });

  it('shows the off button with aria-pressed false and no light', () => {
    metronome();
    render(<MetronomeControl bpm={120} />);

    const button = screen.getByRole('button', { name: 'Ligar metrônomo' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelector('.metronome-light')).toBeNull();
    expect(screen.queryByRole('slider', { name: 'Volume do metrônomo' })).toBeNull();
  });

  it('calls toggle when the button is pressed', () => {
    const m = metronome();
    render(<MetronomeControl bpm={120} />);

    fireEvent.click(screen.getByRole('button', { name: 'Ligar metrônomo' }));

    expect(m.toggle).toHaveBeenCalledTimes(1);
  });

  it('shows the playing state with light, beat count and volume', () => {
    const m = metronome({ status: 'playing', startTime: 0 });
    render(<MetronomeControl bpm={120} />);

    const button = screen.getByRole('button', { name: 'Parar metrônomo' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('.metronome-light')).not.toBeNull();
    const beats = document.querySelector('.metronome-beats');
    expect(beats).toHaveTextContent('1234');
    expect(beats).toHaveAttribute('aria-hidden', 'true');

    const slider = screen.getByRole('slider', { name: 'Volume do metrônomo' });
    expect(slider).toHaveValue('60');
    fireEvent.change(slider, { target: { value: '30' } });
    expect(m.setVolume).toHaveBeenCalledWith(0.3);
  });

  it('shows the visible VOLUME label and groups light, label and slider in one panel', () => {
    metronome({ status: 'playing', startTime: 0 });
    render(<MetronomeControl bpm={120} />);

    expect(screen.getByText('VOLUME')).toBeInTheDocument();
    const panel = document.querySelector('.metronome-panel');
    expect(panel).not.toBeNull();
    expect(panel).toContainElement(screen.getByRole('slider', { name: 'Volume do metrônomo' }));
    expect(panel?.querySelector('.metronome-light')).not.toBeNull();
  });

  it('keeps the volume panel out of the off state', () => {
    metronome();
    render(<MetronomeControl bpm={120} />);

    expect(document.querySelector('.metronome-panel')).toBeNull();
    expect(screen.queryByText('VOLUME')).toBeNull();
  });

  it('marks the button busy while loading', () => {
    metronome({ status: 'loading' });
    render(<MetronomeControl bpm={120} />);

    expect(screen.getByRole('button', { name: 'Ligar metrônomo' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('announces the error', () => {
    metronome({ status: 'error' });
    render(<MetronomeControl bpm={120} />);

    expect(screen.getByRole('alert')).toHaveTextContent(METRONOME_ERROR);
  });
});
