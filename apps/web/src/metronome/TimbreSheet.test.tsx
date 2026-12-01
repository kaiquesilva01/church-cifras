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
    const tick = screen.getByRole('switch', { name: 'Clique mecânico na roda giratória' });
    const flash = screen.getByRole('switch', { name: 'Piscar no tempo' });
    expect(tick).toHaveAttribute('aria-checked', 'true');
    expect(flash).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(tick);
    expect(onPrefs).toHaveBeenLastCalledWith({ tick: false });
    fireEvent.click(flash);
    expect(onPrefs).toHaveBeenLastCalledWith({ flash: false });
  });

  it('shows switches off when the preference is off', () => {
    setup({ ...DEFAULT_PREFS, tick: false, flash: false });
    expect(
      screen.getByRole('switch', { name: 'Clique mecânico na roda giratória' }),
    ).toHaveAttribute('aria-checked', 'false');
  });

  it('closes with Concluir', () => {
    const { onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    expect(onClose).toHaveBeenCalled();
  });
});
