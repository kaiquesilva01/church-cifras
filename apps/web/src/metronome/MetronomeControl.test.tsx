import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MetronomeContext, type MetronomeContextValue } from './MetronomeContext';
import { MetronomeControl } from './MetronomeControl';
import type { Anchor } from './beats';
import { METRONOME_ERROR, type MetronomeStatus } from './useMetronome';
import { metronomeFake } from './testing/metronomeFake';

const SONG = { songId: 's1', title: 'Aurora', bpm: 120 };
const ANCHOR: Anchor = {
  start: 0,
  pattern: {
    bpm: 120,
    numerator: 4,
    denominator: 4,
    accents: [3, 1, 1, 1],
    subdivision: 'quarter',
  },
};

function value(
  overrides: Partial<MetronomeContextValue> & { status?: MetronomeStatus } = {},
): MetronomeContextValue {
  return metronomeFake(overrides);
}

function renderControl(v: MetronomeContextValue | null) {
  return render(
    <MetronomeContext.Provider value={v}>
      <MetronomeControl songId={SONG.songId} title={SONG.title} bpm={SONG.bpm} />
    </MetronomeContext.Provider>,
  );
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
  });

  it('renders nothing without a provider', () => {
    const { container } = renderControl(null);

    expect(container).toBeEmptyDOMElement();
  });

  it('sets the current track on mount', () => {
    const v = value();
    renderControl(v);

    expect(v.setTrack).toHaveBeenCalledWith({ songId: 's1', title: 'Aurora', bpm: 120 });
  });

  it('off: shows Ligar, not pressed, no light', () => {
    renderControl(value());

    const button = screen.getByRole('button', { name: 'Ligar metrônomo' });
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(document.querySelector('.metronome-light')).toBeNull();
    expect(screen.queryByRole('slider', { name: 'Volume do metrônomo' })).toBeNull();
  });

  it('click while off starts following this song', () => {
    const v = value();
    renderControl(v);

    fireEvent.click(screen.getByRole('button', { name: 'Ligar metrônomo' }));

    expect(v.toggleFromSong).toHaveBeenCalledWith(SONG);
    expect(v.toggle).not.toHaveBeenCalled();
  });

  it('lit by this song: Parar, pressed, light and beats 1234; click calls toggle', () => {
    const v = value({
      status: 'playing',
      anchor: ANCHOR,
      playingSongId: 's1',
      track: { songId: 's1', title: 'Aurora', bpm: 120 },
    });
    renderControl(v);

    const button = screen.getByRole('button', { name: 'Parar metrônomo' });
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('.metronome-light')).not.toBeNull();
    expect(document.querySelector('.metronome-beats')).toHaveTextContent('1234');
    expect(screen.getByRole('slider', { name: 'Volume do metrônomo' })).toHaveValue('60');

    fireEvent.click(button);
    expect(v.toggle).toHaveBeenCalledTimes(1);
    expect(v.toggleFromSong).not.toHaveBeenCalled();
  });

  it('the beats follow the numerator: 5 beats for 5/4', () => {
    renderControl(
      value({
        status: 'playing',
        anchor: {
          ...ANCHOR,
          pattern: { ...ANCHOR.pattern, numerator: 5, accents: [3, 1, 1, 1, 1] },
        },
        pattern: { ...ANCHOR.pattern, numerator: 5, accents: [3, 1, 1, 1, 1] },
        playingSongId: 's1',
        track: { songId: 's1', title: 'Aurora', bpm: 120 },
      }),
    );

    expect(document.querySelector('.metronome-beats')).toHaveTextContent('12345');
    expect(document.querySelectorAll('.metronome-beats > span')).toHaveLength(5);
  });

  it('volume slider calls setVolume', () => {
    const v = value({
      status: 'playing',
      anchor: ANCHOR,
      playingSongId: 's1',
      track: { songId: 's1', title: 'Aurora', bpm: 120 },
    });
    renderControl(v);

    fireEvent.change(screen.getByRole('slider', { name: 'Volume do metrônomo' }), {
      target: { value: '30' },
    });

    expect(v.setVolume).toHaveBeenCalledWith(0.3);
  });

  it('playing from the Banda (not by this song): shows Ligar, no light', () => {
    renderControl(
      value({
        status: 'playing',
        anchor: ANCHOR,
        playingSongId: null,
        track: { songId: 's1', title: 'Aurora', bpm: 120 },
      }),
    );

    expect(screen.getByRole('button', { name: 'Ligar metrônomo' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(document.querySelector('.metronome-light')).toBeNull();
  });

  it('playing for another song: shows Ligar, no panel', () => {
    renderControl(
      value({
        status: 'playing',
        anchor: ANCHOR,
        playingSongId: 'outra',
        track: { songId: 'outra', title: 'Outra', bpm: 90 },
      }),
    );

    expect(screen.getByRole('button', { name: 'Ligar metrônomo' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(document.querySelector('.metronome-panel')).toBeNull();
  });

  it('same song with another BPM: shows Ligar, no light', () => {
    renderControl(
      value({
        status: 'playing',
        anchor: ANCHOR,
        playingSongId: 's1',
        track: { songId: 's1', title: 'Aurora', bpm: 96 },
      }),
    );

    expect(screen.getByRole('button', { name: 'Ligar metrônomo' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(document.querySelector('.metronome-light')).toBeNull();
  });

  it('error for this song shows the alert', () => {
    renderControl(
      value({
        status: 'error',
        track: { songId: 's1', title: 'Aurora', bpm: 120 },
      }),
    );

    expect(screen.getByRole('alert')).toHaveTextContent(METRONOME_ERROR);
  });

  it('error for this song offers a visible retry that calls toggleFromSong', () => {
    const toggleFromSong = vi.fn();
    renderControl(
      value({
        status: 'error',
        toggleFromSong,
        track: { songId: 's1', title: 'Aurora', bpm: 120 },
      }),
    );

    const retry = screen.getByRole('button', { name: 'Tentar de novo' });
    expect(retry).toHaveTextContent('Tentar de novo');
    expect(retry).not.toHaveAttribute('aria-pressed');
    fireEvent.click(retry);
    expect(toggleFromSong).toHaveBeenCalledTimes(1);
  });

  it('error for another song shows no retry', () => {
    renderControl(
      value({
        status: 'error',
        track: { songId: 'outra', title: 'Outra', bpm: 90 },
      }),
    );

    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
  });

  it('error for another song shows no alert', () => {
    renderControl(
      value({
        status: 'error',
        track: { songId: 'outra', title: 'Outra', bpm: 90 },
      }),
    );

    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('loading for this song marks the button busy', () => {
    renderControl(
      value({
        status: 'loading',
        track: { songId: 's1', title: 'Aurora', bpm: 120 },
      }),
    );

    expect(screen.getByRole('button', { name: 'Ligar metrônomo' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });
});
