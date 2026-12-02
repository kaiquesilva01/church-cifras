import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFS, type MetronomePrefs } from './prefs';
import { TimbreSheet } from './TimbreSheet';

function setup(prefs: MetronomePrefs = DEFAULT_PREFS, open = true) {
  const handlers = { onPrefs: vi.fn(), onClose: vi.fn() };
  render(
    <TimbreSheet open={open} prefs={prefs} onPrefs={handlers.onPrefs} onClose={handlers.onClose} />,
  );
  return handlers;
}

describe('TimbreSheet', () => {
  it('renders nothing while closed', () => {
    setup(DEFAULT_PREFS, false);
    expect(screen.queryByRole('dialog', { name: 'Timbre e tátil' })).toBeNull();
  });

  it('shows the four timbres and marks the chosen one', () => {
    setup({ ...DEFAULT_PREFS, timbre: 'drum' });
    expect(screen.getByRole('button', { name: /Bateria/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Madeira/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByRole('button', { name: /Digital/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Suave/ })).toBeInTheDocument();
  });

  it('applies a timbre at once', () => {
    const { onPrefs } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Digital/ }));
    expect(onPrefs).toHaveBeenCalledWith({ timbre: 'digital' });
  });

  it('toggles the mechanical click and the flash as switches', () => {
    const { onPrefs } = setup({ ...DEFAULT_PREFS, tick: true, flash: true });
    const tick = screen.getByRole('switch', { name: 'Clique mecânico na roda' });
    const flash = screen.getByRole('switch', { name: 'Piscar os blocos na batida' });
    expect(tick).toHaveAttribute('aria-checked', 'true');
    expect(flash).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(tick);
    expect(onPrefs).toHaveBeenLastCalledWith({ tick: false });
    fireEvent.click(flash);
    expect(onPrefs).toHaveBeenLastCalledWith({ flash: false });
  });

  it('shows switches off when the preference is off', () => {
    setup({ ...DEFAULT_PREFS, tick: false, flash: false });
    expect(screen.getByRole('switch', { name: 'Clique mecânico na roda' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    expect(screen.getByRole('switch', { name: 'Piscar os blocos na batida' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  it('describes each switch with its short text, outside the name', () => {
    setup();
    expect(
      screen.getByRole('switch', { name: 'Clique mecânico na roda' }),
    ).toHaveAccessibleDescription('Um estalo curto a cada passo do BPM');
    expect(
      screen.getByRole('switch', { name: 'Piscar os blocos na batida' }),
    ).toHaveAccessibleDescription('Acima de 180 BPM, só o tempo 1 pisca');
  });

  it('draws a track with a knob, hidden from assistive tech, in each switch', () => {
    const { container } = render(
      <TimbreSheet open prefs={DEFAULT_PREFS} onPrefs={vi.fn()} onClose={vi.fn()} />,
    );
    const tracks = container.querySelectorAll('.met-switch .met-switch-track');
    expect(tracks).toHaveLength(2);
    for (const track of tracks) {
      expect(track).toHaveAttribute('aria-hidden', 'true');
      expect(track.querySelector('.met-switch-knob')).not.toBeNull();
    }
  });

  it('closes with Concluir', () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    expect(onClose).toHaveBeenCalled();
  });
});
