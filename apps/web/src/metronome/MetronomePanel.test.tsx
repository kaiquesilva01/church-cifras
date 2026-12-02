import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Anchor } from './beats';
import { MetronomeContext, type MetronomeContextValue } from './MetronomeContext';
import { MetronomePanel } from './MetronomePanel';
import { METRONOME_ERROR, type MetronomeStatus } from './useMetronome';
import { metronomeFake } from './testing/metronomeFake';
import { PRESETS_KEY } from './presets';
import { DEFAULT_PREFS } from './prefs';

const TRACK = { songId: 's1', title: 'Aurora', bpm: 120 };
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
  over: Partial<MetronomeContextValue> & { status?: MetronomeStatus } = {},
): MetronomeContextValue {
  return metronomeFake(over);
}

function renderPanel(v: MetronomeContextValue | null) {
  return render(
    <MetronomeContext.Provider value={v}>
      <MetronomePanel />
    </MetronomeContext.Provider>,
  );
}

describe('MetronomePanel', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('renders nothing without a provider', () => {
    const { container } = renderPanel(null);
    expect(container).toBeEmptyDOMElement();
  });

  it('starts on 100 BPM, Manual, without "Usar da cifra"', () => {
    renderPanel(value());

    expect(screen.getByText('Manual')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Digitar o BPM' })).toHaveTextContent('100');
    expect(screen.queryByRole('button', { name: /Usar da cifra/ })).toBeNull();
  });

  it('follows the song: shows "Da cifra · título" and no "Usar da cifra"', () => {
    renderPanel(value({ origin: 'cifra', track: TRACK, pattern: { ...ANCHOR.pattern } }));

    expect(screen.getByText('Da cifra · Aurora')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Usar da cifra/ })).toBeNull();
  });

  it('manual with a song: offers "Usar da cifra" and calls followTrack', () => {
    const v = value({ origin: 'manual', track: TRACK });
    renderPanel(v);

    fireEvent.click(screen.getByRole('button', { name: 'Usar da cifra · Aurora · 120 BPM' }));

    expect(v.followTrack).toHaveBeenCalledTimes(1);
  });

  it('play button calls toggle and shows Parar while playing', () => {
    const v = value();
    const { unmount } = renderPanel(v);
    fireEvent.click(screen.getByRole('button', { name: 'Ligar metrônomo' }));
    expect(v.toggle).toHaveBeenCalledTimes(1);
    unmount();

    renderPanel(value({ status: 'playing', anchor: ANCHOR }));
    const stop = screen.getByRole('button', { name: 'Parar metrônomo' });
    expect(stop).toHaveAttribute('aria-pressed', 'true');
  });

  it('loading marks the play button busy', () => {
    renderPanel(value({ status: 'loading' }));
    expect(screen.getByRole('status')).toHaveTextContent('Carregando metrônomo…');
    expect(screen.getByRole('button', { name: 'Parar metrônomo' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('two taps 500 ms apart set 120 BPM', () => {
    const v = value();
    renderPanel(v);
    const now = vi.spyOn(performance, 'now');

    now.mockReturnValueOnce(1000);
    fireEvent.click(screen.getByRole('button', { name: 'Tap tempo' }));
    now.mockReturnValueOnce(1500);
    fireEvent.click(screen.getByRole('button', { name: 'Tap tempo' }));

    expect(v.setBpm).toHaveBeenLastCalledWith(120);
  });

  it('the wheel buttons move the BPM by one', () => {
    const v = value();
    renderPanel(v);

    fireEvent.click(screen.getByRole('button', { name: 'Aumentar 1 BPM' }));
    expect(v.setBpm).toHaveBeenLastCalledWith(101);
    fireEvent.click(screen.getByRole('button', { name: 'Diminuir 1 BPM' }));
    expect(v.setBpm).toHaveBeenLastCalledWith(99);
  });

  it('reset button calls reset', () => {
    const v = value();
    renderPanel(v);

    fireEvent.click(screen.getByRole('button', { name: 'Parar e restaurar padrão' }));

    expect(v.reset).toHaveBeenCalledTimes(1);
  });

  it('volume slider calls setVolume, mute calls setMuted and shows Mudo', () => {
    const v = value();
    const { unmount } = renderPanel(v);

    fireEvent.change(screen.getByRole('slider', { name: 'Volume do metrônomo' }), {
      target: { value: '30' },
    });
    expect(v.setVolume).toHaveBeenCalledWith(0.3);
    fireEvent.click(screen.getByRole('button', { name: 'Silenciar o metrônomo' }));
    expect(v.setMuted).toHaveBeenCalledWith(true);
    unmount();

    renderPanel(value({ muted: true }));
    expect(screen.getByText('Mudo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Silenciar o metrônomo' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('the mute button keeps one fixed label and states muted only through aria-pressed', () => {
    const { unmount } = renderPanel(value());
    expect(screen.getByRole('button', { name: 'Silenciar o metrônomo' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    unmount();
    renderPanel(value({ muted: true }));
    expect(screen.queryByRole('button', { name: 'Reativar o som' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Silenciar o metrônomo' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('the volume pill has the speaker icon as the mute button and the label "Volume"', () => {
    renderPanel(value());
    const mute = screen.getByRole('button', { name: 'Silenciar o metrônomo' });
    expect(mute.querySelector('svg')).not.toBeNull();
    expect(mute.textContent).toBe('');
    expect(screen.getByText('Volume')).toBeInTheDocument();
    expect(screen.getByText('60%')).toBeInTheDocument();
  });

  it('the dock play button is a round SVG icon, without a text glyph', () => {
    renderPanel(value());
    const play = screen.getByRole('button', { name: 'Ligar metrônomo' });
    expect(play.querySelector('svg')).not.toBeNull();
    expect(play.textContent).toBe('');
  });

  it('the wheel steps, reset and the more button are SVG icons, keeping their labels', () => {
    renderPanel(value());
    for (const name of [
      'Diminuir 1 BPM',
      'Aumentar 1 BPM',
      'Parar e restaurar padrão',
      'Timbre e tátil',
    ]) {
      const button = screen.getByRole('button', { name });
      expect(button.querySelector('svg'), name).not.toBeNull();
      expect(button.textContent, name).toBe('');
    }
    expect(
      screen.getByRole('button', { name: 'Timbre e tátil' }).querySelectorAll('circle'),
    ).toHaveLength(3);
  });

  it('the preset button shows a plus icon and the word Preset', () => {
    renderPanel(value());
    const preset = screen.getByRole('button', { name: 'Gerenciar presets' });
    expect(preset.querySelector('svg')).not.toBeNull();
    expect(preset).toHaveTextContent('Preset');
  });

  it('error shows the alert and a retry that calls toggle', () => {
    const v = value({ status: 'error' });
    renderPanel(v);

    expect(screen.getByRole('alert')).toHaveTextContent(METRONOME_ERROR);
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(v.toggle).toHaveBeenCalledTimes(1);
  });

  it('blocks cycle the accent of their beat', () => {
    const v = value();
    renderPanel(v);

    fireEvent.click(screen.getByRole('button', { name: 'Tempo 2: normal. Toque para mudar' }));

    expect(v.cycleAccent).toHaveBeenCalledWith(1);
  });

  it('the BPM sheet opens and confirms the typed value', () => {
    const v = value();
    renderPanel(v);

    fireEvent.click(screen.getByRole('button', { name: 'Digitar o BPM' }));
    const dialog = screen.getByRole('dialog', { name: 'Digitar o BPM' });
    fireEvent.click(within(dialog).getByRole('button', { name: '1' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '3' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '2' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));

    expect(v.setBpm).toHaveBeenCalledWith(132);
  });

  it('the compasso sheet confirms through setMeter', () => {
    const v = value();
    renderPanel(v);

    fireEvent.click(screen.getByRole('button', { name: 'Fórmula de compasso' }));
    const dialog = screen.getByRole('dialog', { name: 'Fórmula de compasso' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Mais tempos' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));

    expect(v.setMeter).toHaveBeenCalledWith(5, 4, [3, 1, 1, 1, 1]);
  });

  it('the subdivision sheet opens from its button', () => {
    renderPanel(value());

    fireEvent.click(screen.getByRole('button', { name: 'Subdivisão' }));

    expect(screen.getByRole('dialog', { name: 'Subdivisão' })).toBeInTheDocument();
  });

  it('the timbre sheet opens from the more button and writes prefs', () => {
    const v = value({ prefs: { ...DEFAULT_PREFS } });
    renderPanel(v);

    fireEvent.click(screen.getByRole('button', { name: 'Timbre e tátil' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Piscar os blocos na batida' }));

    expect(v.setPrefs).toHaveBeenCalledWith({ flash: false });
  });

  it('the presets sheet lists the factory presets and applies one', () => {
    const v = value();
    renderPanel(v);

    fireEvent.click(screen.getByRole('button', { name: 'Gerenciar presets' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getAllByRole('button', { name: 'Carregar' })[0]!);

    expect(v.applyPreset).toHaveBeenCalledTimes(1);
  });

  it('saves a personal preset to this device', () => {
    renderPanel(value());

    fireEvent.click(screen.getByRole('button', { name: 'Gerenciar presets' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Nome do preset'), {
      target: { value: 'Louvor lento' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar preset atual' }));

    const saved = JSON.parse(window.localStorage.getItem(PRESETS_KEY) ?? '[]') as {
      name: string;
    }[];
    expect(saved.map((p) => p.name)).toEqual(['Louvor lento']);
  });

  it('the origin pill is amber with a border when it follows the song, neutral when manual', () => {
    const { unmount } = renderPanel(value({ origin: 'cifra', track: TRACK }));
    expect(screen.getByText('Da cifra · Aurora')).toHaveClass('met-origin', 'is-cifra');
    unmount();
    renderPanel(value({ origin: 'manual' }));
    const manual = screen.getByText('Manual');
    expect(manual).toHaveClass('met-origin');
    expect(manual).not.toHaveClass('is-cifra');
  });

  it('the Tap button is soft amber and carries the "toque no ritmo" hint line', () => {
    renderPanel(value());
    const tap = screen.getByRole('button', { name: 'Tap tempo' });
    expect(tap).toHaveClass('met-tap');
    expect(tap).toHaveTextContent('Tap');
    expect(tap).toHaveTextContent('toque no ritmo');
  });

  it('the BPM display ends with a decorative pencil icon after the BPM label', () => {
    renderPanel(value());
    const display = screen.getByRole('button', { name: 'Digitar o BPM' });
    const pencil = display.querySelector('svg');
    expect(pencil).not.toBeNull();
    expect(pencil).toHaveAttribute('aria-hidden', 'true');
    expect(pencil).toHaveAttribute('width', '10');
    expect(pencil?.previousElementSibling).toHaveTextContent('BPM');
  });
});

describe('MetronomePanel tap feedback', () => {
  afterEach(() => vi.unstubAllGlobals());

  function stubReducedMotion(reduce: boolean) {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: reduce && query.includes('reduce'),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
    }));
  }

  it('lights the Tap button for a moment after a tap', () => {
    stubReducedMotion(false);
    renderPanel(value({ status: 'off', anchor: null }));
    fireEvent.click(screen.getByRole('button', { name: 'Tap tempo' }));
    expect(screen.getByRole('button', { name: 'Tap tempo' })).toHaveClass('tap-active');
  });

  it('with reduced motion a tap does not change the colour of the Tap button', () => {
    stubReducedMotion(true);
    renderPanel(value({ status: 'off', anchor: null }));
    fireEvent.click(screen.getByRole('button', { name: 'Tap tempo' }));
    expect(screen.getByRole('button', { name: 'Tap tempo' })).not.toHaveClass('tap-active');
  });
});

describe('MetronomePanel layout (issue 166, Paper 58b)', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    window.localStorage.clear();
  });

  it('has no loose beat light above the wheel: the beats carry the beat', () => {
    const { container } = renderPanel(value());
    expect(container.querySelector('.met-light')).toBeNull();
  });

  it('shows the "Usar da cifra" block as two lines, keeping the full accessible name', () => {
    renderPanel(value({ origin: 'manual', track: TRACK }));
    const use = screen.getByRole('button', { name: 'Usar da cifra · Aurora · 120 BPM' });
    expect(use).toHaveClass('met-use-song');
    expect(use).toHaveTextContent('Usar da cifra');
    expect(use).toHaveTextContent('Aurora · 120');
  });

  it('keeps the BPM number and the "Usar da cifra" block in the same 84 px display', () => {
    renderPanel(value({ origin: 'manual', track: TRACK }));
    const bpm = screen.getByRole('button', { name: 'Digitar o BPM' });
    expect(bpm.parentElement).toHaveClass('met-display');
    expect(bpm.parentElement).toContainElement(
      screen.getByRole('button', { name: 'Usar da cifra · Aurora · 120 BPM' }),
    );
  });

  it('gives the wheel the playing state only while the metronome plays', () => {
    const { unmount } = renderPanel(value({ status: 'playing' }));
    expect(screen.getByRole('slider', { name: 'Ajustar o BPM' })).toHaveClass('is-playing');
    unmount();
    renderPanel(value({ status: 'off' }));
    expect(screen.getByRole('slider', { name: 'Ajustar o BPM' })).not.toHaveClass('is-playing');
  });

  it('shows the muted volume at 0 with the fixed "Mudo" label', () => {
    renderPanel(value({ muted: true }));
    const slider = screen.getByRole('slider', { name: 'Volume do metrônomo' });
    expect(slider).toHaveValue('0');
    expect(screen.getByText('Mudo')).toBeInTheDocument();
  });

  it('moving the volume while muted also unmutes, so the slider is never stuck at 0', () => {
    const v = value({ muted: true });
    renderPanel(v);
    fireEvent.change(screen.getByRole('slider', { name: 'Volume do metrônomo' }), {
      target: { value: '30' },
    });
    expect(v.setMuted).toHaveBeenCalledWith(false);
    expect(v.setVolume).toHaveBeenCalledWith(0.3);
  });
});
