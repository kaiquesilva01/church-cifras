import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PadContext, type PadContextValue } from '../pad/usePad';
import { MetronomeContext, type MetronomeContextValue } from '../metronome/MetronomeContext';
import { PlaybackBlocks } from './PlaybackBlocks';

function fakePad(over: Partial<PadContextValue> = {}): PadContextValue {
  return {
    status: 'playing',
    note: 'G',
    owner: { kind: 'song', songId: 's1' },
    volume: 0.6,
    notice: null,
    toggle: vi.fn(),
    follow: vi.fn(),
    setVolume: vi.fn(),
    cachedNotes: new Set(),
    prefetch: vi.fn(),
    ...over,
  } as PadContextValue;
}

function fakeMetronome(over: Partial<MetronomeContextValue> = {}): MetronomeContextValue {
  return {
    status: 'off',
    volume: 0.6,
    toggle: vi.fn(),
    setVolume: vi.fn(),
    pattern: { bpm: 72, numerator: 4, denominator: 4, accents: [], subdivision: 'quarter' },
    track: null,
    ...over,
  } as unknown as MetronomeContextValue;
}

function Providers({
  pad,
  metronome,
  children,
}: {
  pad: PadContextValue | null;
  metronome: MetronomeContextValue | null;
  children: ReactNode;
}) {
  return (
    <PadContext.Provider value={pad}>
      <MetronomeContext.Provider value={metronome}>{children}</MetronomeContext.Provider>
    </PadContext.Provider>
  );
}

const ui = (pad: PadContextValue | null, metronome: MetronomeContextValue | null) => (
  <Providers pad={pad} metronome={metronome}>
    <PlaybackBlocks />
  </Providers>
);

describe('PlaybackBlocks', () => {
  it('renders nothing without providers (inactive)', () => {
    const { container } = render(ui(null, null));
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when neither sound is on', () => {
    const { container } = render(ui(fakePad({ status: 'off' }), fakeMetronome({ status: 'off' })));
    expect(container).toBeEmptyDOMElement();
  });

  it('shows only the pad block, full width, for a pad started by a song (any owner)', () => {
    render(ui(fakePad(), fakeMetronome()));
    expect(screen.getByRole('button', { name: 'Parar pad' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pad G' })).toBeInTheDocument();
    expect(document.querySelectorAll('.playback-row .playback-block')).toHaveLength(1);
  });

  it('o rótulo fica acima do valor: "PAD" e a nota, em colunas separadas', () => {
    render(ui(fakePad(), null));
    const body = screen.getByRole('button', { name: 'Pad G' });
    expect(body.querySelector('.playback-block-text > .playback-block-label')).toHaveTextContent(
      'Pad',
    );
    expect(body.querySelector('.playback-block-text > .playback-block-value')).toHaveTextContent(
      'G',
    );
  });

  it('cada bloco tem o círculo do ícone (decorativo) e o ■ é um quadrado, sem caractere', () => {
    render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
    expect(document.querySelectorAll('.playback-block .playback-block-icon svg')).toHaveLength(2);
    const stop = screen.getByRole('button', { name: 'Parar pad' });
    expect(stop.textContent).toBe('');
    expect(stop.querySelector('svg rect')).not.toBeNull();
  });

  it('o bloco carregando tem a aparência de aberto (is-loading) e o valor "…"', () => {
    render(ui(fakePad({ status: 'loading', note: null }), null));
    const block = document.querySelector('.playback-block')!;
    expect(block).toHaveClass('is-loading');
    expect(screen.getByRole('button', { name: 'Pad …' })).toHaveTextContent('…');
  });

  it('shows both blocks side by side when both play', () => {
    render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
    expect(document.querySelectorAll('.playback-block')).toHaveLength(2);
    expect(document.querySelector('.playback-block')).not.toHaveClass('is-full');
    expect(screen.getByRole('button', { name: 'Tempo 72 BPM' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Parar metrônomo' })).toBeInTheDocument();
  });

  it('metronome alone: rótulo "Metrônomo · 4/4" acima do valor "72 BPM"', () => {
    render(ui(null, fakeMetronome({ status: 'playing' })));
    const body = screen.getByRole('button', { name: 'Metrônomo · 4/4 72 BPM' });
    expect(body.querySelector('.playback-block-label')).toHaveTextContent('Metrônomo · 4/4');
    expect(body.querySelector('.playback-block-value')).toHaveTextContent('72 BPM');
  });

  it('"Parar pad" stops only the pad', () => {
    const toggle = vi.fn();
    const metToggle = vi.fn();
    render(ui(fakePad({ toggle }), fakeMetronome({ status: 'playing', toggle: metToggle })));
    fireEvent.click(screen.getByRole('button', { name: 'Parar pad' }));
    expect(toggle).toHaveBeenCalledWith('G', { kind: 'song', songId: 's1' });
    expect(metToggle).not.toHaveBeenCalled();
  });

  it('tapping a block opens its volume, the other switches it, the same one closes it', () => {
    render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
    const padBody = screen.getByRole('button', { name: 'Pad G' });
    const metBody = screen.getByRole('button', { name: 'Tempo 72 BPM' });
    fireEvent.click(padBody);
    expect(padBody).toHaveAttribute('aria-expanded', 'true');
    expect(padBody).toHaveAttribute('aria-controls', 'playback-volume');
    expect(screen.getByRole('slider', { name: 'Volume do pad' })).toBeInTheDocument();
    fireEvent.click(metBody);
    expect(screen.getByRole('slider', { name: 'Volume do metrônomo' })).toBeInTheDocument();
    expect(screen.queryByRole('slider', { name: 'Volume do pad' })).toBeNull();
    fireEvent.click(metBody);
    expect(screen.queryByRole('slider')).toBeNull();
    expect(metBody).not.toHaveAttribute('aria-controls');
  });

  it('the volume panel icon is a speaker for both sounds (not bars, not a metronome)', () => {
    const { container } = render(ui(fakePad(), null));
    fireEvent.click(screen.getByRole('button', { name: 'Pad G' }));
    const icon = container.querySelector('.playback-volume svg')!;
    expect(icon.querySelectorAll('rect')).toHaveLength(0);
    expect(icon.querySelectorAll('path')).toHaveLength(2);
  });

  it('tapping a loading block does nothing', () => {
    render(ui(fakePad({ status: 'loading', note: null }), fakeMetronome()));
    fireEvent.click(screen.getByRole('button', { name: 'Pad …' }));
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('the slider changes that sound only', () => {
    const setVolume = vi.fn();
    const metSet = vi.fn();
    render(ui(fakePad({ setVolume }), fakeMetronome({ status: 'playing', setVolume: metSet })));
    fireEvent.click(screen.getByRole('button', { name: 'Pad G' }));
    fireEvent.change(screen.getByRole('slider', { name: 'Volume do pad' }), {
      target: { value: '30' },
    });
    expect(setVolume).toHaveBeenCalledWith(0.3);
    expect(metSet).not.toHaveBeenCalled();
  });

  it('moving the metronome slider while muted also unmutes it (as in MetronomePanel)', () => {
    const metSet = vi.fn();
    const setMuted = vi.fn();
    render(
      ui(fakePad(), fakeMetronome({ status: 'playing', muted: true, setVolume: metSet, setMuted })),
    );
    fireEvent.click(screen.getByRole('button', { name: /Tempo/ }));
    fireEvent.change(screen.getByRole('slider', { name: 'Volume do metrônomo' }), {
      target: { value: '30' },
    });
    expect(setMuted).toHaveBeenCalledWith(false);
    expect(metSet).toHaveBeenCalledWith(0.3);
  });

  it('the volume panel closes when its sound starts loading', () => {
    const { rerender } = render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
    fireEvent.click(screen.getByRole('button', { name: 'Pad G' }));
    rerender(ui(fakePad({ status: 'loading' }), fakeMetronome({ status: 'playing' })));
    expect(screen.queryByRole('slider', { name: 'Volume do pad' })).toBeNull();
  });

  it('Esc closes the panel and returns focus to its block', () => {
    render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
    const padBody = screen.getByRole('button', { name: 'Pad G' });
    fireEvent.click(padBody);
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Volume do pad' }), { key: 'Escape' });
    expect(screen.queryByRole('slider')).toBeNull();
    expect(padBody).toHaveFocus();
  });

  it('loading shows … and ■ still cancels', () => {
    const toggle = vi.fn();
    render(ui(fakePad({ status: 'loading', note: null, toggle }), fakeMetronome()));
    fireEvent.click(screen.getByRole('button', { name: 'Parar pad' }));
    expect(toggle).toHaveBeenCalledTimes(1);
  });

  it('error shows "Falhou" with the retry label; a tap retries, no ■, no volume', () => {
    const toggle = vi.fn();
    render(ui(fakePad({ status: 'error', toggle }), fakeMetronome()));
    const body = screen.getByRole('button', { name: 'Pad falhou. Tentar de novo' });
    expect(within(body).getByText('Falhou')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Parar pad' })).toBeNull();
    fireEvent.click(body);
    expect(toggle).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('shows pad.notice as a status line below the blocks', () => {
    render(ui(fakePad({ notice: 'Sem conexão' }), fakeMetronome()));
    expect(screen.getByRole('status')).toHaveTextContent('Sem conexão');
  });

  it('retry after a pad error uses the last note seen (G), not C', () => {
    const toggle = vi.fn();
    const { rerender } = render(
      ui(fakePad({ status: 'playing', note: 'G', toggle }), fakeMetronome()),
    );
    // O provider zera `note` ao falhar: a nota pedida precisa vir da última vista.
    rerender(ui(fakePad({ status: 'error', note: null, toggle }), fakeMetronome()));
    fireEvent.click(screen.getByRole('button', { name: 'Pad falhou. Tentar de novo' }));
    expect(toggle).toHaveBeenCalledWith('G', expect.anything());
  });

  it('the volume panel closes when its sound goes from playing to off', () => {
    const { rerender } = render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
    fireEvent.click(screen.getByRole('button', { name: 'Pad G' }));
    expect(screen.getByRole('slider', { name: 'Volume do pad' })).toBeInTheDocument();
    rerender(ui(fakePad({ status: 'off', note: null }), fakeMetronome({ status: 'playing' })));
    expect(screen.queryByRole('slider', { name: 'Volume do pad' })).toBeNull();
  });

  it('"Parar metrônomo" calls only the metronome toggle', () => {
    const toggle = vi.fn();
    const metToggle = vi.fn();
    render(ui(fakePad({ toggle }), fakeMetronome({ status: 'playing', toggle: metToggle })));
    fireEvent.click(screen.getByRole('button', { name: 'Parar metrônomo' }));
    expect(metToggle).toHaveBeenCalledTimes(1);
    expect(toggle).not.toHaveBeenCalled();
  });
});
