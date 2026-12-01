import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MetronomeBpmSheet } from './MetronomeBpmSheet';

function setup(bpm = 100, open = true) {
  const handlers = { onConfirm: vi.fn(), onClose: vi.fn() };
  render(
    <MetronomeBpmSheet
      open={open}
      bpm={bpm}
      onConfirm={handlers.onConfirm}
      onClose={handlers.onClose}
    />,
  );
  return handlers;
}

const press = (key: string) => fireEvent.click(screen.getByRole('button', { name: key }));
const display = () => screen.getByLabelText('BPM digitado');

describe('MetronomeBpmSheet', () => {
  it('renders nothing while closed', () => {
    setup(100, false);
    expect(screen.queryByRole('dialog', { name: 'Digitar o BPM' })).toBeNull();
  });

  it('is a dialog with the support text and the current value', () => {
    setup(100);
    expect(screen.getByRole('dialog', { name: 'Digitar o BPM' })).toBeInTheDocument();
    expect(screen.getByText('Digite entre 40 e 240 BPM')).toBeInTheDocument();
    expect(display()).toHaveTextContent('100');
  });

  it('replaces the current value with the typed digits and confirms the number', () => {
    const { onConfirm, onClose } = setup(100);
    press('1');
    press('3');
    press('2');
    expect(display()).toHaveTextContent('132');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).toHaveBeenCalledWith(132);
    expect(onClose).toHaveBeenCalled();
  });

  it('accepts at most three digits', () => {
    setup(100);
    press('1');
    press('2');
    press('3');
    press('4');
    expect(display()).toHaveTextContent('123');
  });

  it('erases the last digit with Apagar', () => {
    setup(100);
    press('1');
    press('2');
    fireEvent.click(screen.getByRole('button', { name: 'Apagar' }));
    expect(display()).toHaveTextContent('1');
  });

  it('shows the range message and does not confirm a value above 240', () => {
    const { onConfirm, onClose } = setup(100);
    press('3');
    press('0');
    press('0');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Use um valor de 40 a 240.');
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('does not confirm a value below 40', () => {
    const { onConfirm } = setup(100);
    press('1');
    press('2');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Use um valor de 40 a 240.');
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('closes without saving on Cancelar', () => {
    const { onConfirm, onClose } = setup(100);
    press('5');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('closes without saving on Esc', () => {
    const { onConfirm, onClose } = setup(100);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
