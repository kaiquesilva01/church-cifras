import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BpmSheet, type BpmSheetProps } from './BpmSheet';

function setup(props: Partial<BpmSheetProps> = {}) {
  const handlers = { onSave: vi.fn(), onCancel: vi.fn() };
  render(
    <BpmSheet
      current={null}
      busy={false}
      error={null}
      onSave={handlers.onSave}
      onCancel={handlers.onCancel}
      {...props}
    />,
  );
  return handlers;
}

const input = () => screen.getByLabelText('BPM') as HTMLInputElement;

describe('BpmSheet', () => {
  it('is a dialog titled "Definir BPM" when the song has no BPM', () => {
    setup({ current: null });
    expect(screen.getByRole('dialog', { name: 'Definir BPM' })).toBeInTheDocument();
    expect(input().value).toBe('');
  });

  it('is titled "Editar BPM" and fills the current value', () => {
    setup({ current: 120 });
    expect(screen.getByRole('dialog', { name: 'Editar BPM' })).toBeInTheDocument();
    expect(input().value).toBe('120');
  });

  it('shows "Remover BPM" only when there is a value', () => {
    setup({ current: null });
    expect(screen.queryByRole('button', { name: 'Remover BPM' })).not.toBeInTheDocument();
  });

  it('saves a valid value', () => {
    const { onSave } = setup({ current: 120 });
    fireEvent.change(input(), { target: { value: '130' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(onSave).toHaveBeenCalledWith(130);
  });

  it('refuses an out-of-range value without calling the server', () => {
    const { onSave } = setup({ current: 120 });
    fireEvent.change(input(), { target: { value: '300' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('Use um valor de 40 a 220.')).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('the + button steps the value up by one', () => {
    setup({ current: 120 });
    fireEvent.click(screen.getByRole('button', { name: 'Aumentar BPM' }));
    expect(input().value).toBe('121');
  });

  it('shows the server error in an alert', () => {
    setup({ current: 120, error: 'Não foi possível salvar o BPM. Tente de novo.' });
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Não foi possível salvar o BPM. Tente de novo.',
    );
  });

  it('while busy shows "Salvando…" and disables the actions', () => {
    setup({ current: 120, busy: true });
    const save = screen.getByRole('button', { name: 'Salvando…' });
    expect(save).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  });

  it('shows the range hint under the field when there is no error', () => {
    setup({ current: 120 });
    expect(screen.getByText('De 40 a 220.')).toBeInTheDocument();
    expect(input()).toHaveAccessibleDescription('De 40 a 220.');
  });

  it('hides the range hint while the field shows an error', () => {
    setup({ current: 120 });
    fireEvent.change(input(), { target: { value: '300' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(screen.queryByText('De 40 a 220.')).not.toBeInTheDocument();
    expect(input()).toHaveAccessibleDescription('Use um valor de 40 a 220.');
  });

  it('puts "Remover BPM" below the Salvar button', () => {
    setup({ current: 120 });
    const save = screen.getByRole('button', { name: 'Salvar' });
    const remove = screen.getByRole('button', { name: 'Remover BPM' });
    expect(save.compareDocumentPosition(remove) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('"Remover BPM" saves null', () => {
    const { onSave } = setup({ current: 120 });
    fireEvent.click(screen.getByRole('button', { name: 'Remover BPM' }));
    expect(onSave).toHaveBeenCalledWith(null);
  });

  it('Cancelar calls onCancel', () => {
    const { onCancel } = setup({ current: 120 });
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalled();
  });
});
