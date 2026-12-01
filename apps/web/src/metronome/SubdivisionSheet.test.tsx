import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SubdivisionSheet } from './SubdivisionSheet';

function setup(value: 'quarter' | 'eighth' = 'quarter', open = true) {
  const handlers = { onConfirm: vi.fn(), onClose: vi.fn() };
  render(
    <SubdivisionSheet
      open={open}
      value={value}
      onConfirm={handlers.onConfirm}
      onClose={handlers.onClose}
    />,
  );
  return handlers;
}

describe('SubdivisionSheet', () => {
  it('renders nothing while closed', () => {
    setup('quarter', false);
    expect(screen.queryByRole('dialog', { name: 'Subdivisão' })).toBeNull();
  });

  it('lists the six subdivisions in reference order', () => {
    setup();
    const grid = screen.getByRole('group', { name: 'Subdivisões' });
    const options = within(grid).getAllByRole('button');
    expect(options.map((o) => o.querySelector('span')?.textContent)).toEqual([
      'Semínima',
      'Colcheias',
      'Tercina',
      'Semicolcheias',
      'Pontuada',
      'Contratempo',
    ]);
  });

  it('marks the current subdivision as pressed and selected', () => {
    setup('eighth');
    const chosen = screen.getByRole('button', { name: 'Colcheias' });
    expect(chosen).toHaveAttribute('aria-pressed', 'true');
    expect(chosen).toHaveClass('is-selected');
    expect(screen.getByRole('button', { name: 'Semínima' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('only marks on choose and confirms the marked option', () => {
    const { onConfirm, onClose } = setup('quarter');
    fireEvent.click(screen.getByRole('button', { name: 'Tercina' }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Tercina' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).toHaveBeenCalledWith('triplet');
    expect(onClose).toHaveBeenCalled();
  });

  it('closes without confirming on Cancelar', () => {
    const { onConfirm, onClose } = setup('quarter');
    fireEvent.click(screen.getByRole('button', { name: 'Pontuada' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
