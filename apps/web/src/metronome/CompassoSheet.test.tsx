import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CompassoSheet } from './CompassoSheet';
import type { Accent, Denominator } from './pattern';

type ConfirmValue = { numerator: number; denominator: Denominator; accents: Accent[] };

interface Props {
  open?: boolean;
  numerator?: number;
  denominator?: Denominator;
  accents?: readonly Accent[];
}

function renderSheet(over: Props = {}) {
  const onConfirm = vi.fn<(value: ConfirmValue) => void>();
  const onClose = vi.fn<() => void>();
  render(
    <CompassoSheet
      open={over.open ?? true}
      numerator={over.numerator ?? 4}
      denominator={over.denominator ?? 4}
      accents={over.accents ?? [3, 1, 1, 1]}
      onConfirm={onConfirm}
      onClose={onClose}
    />,
  );
  return { onConfirm, onClose };
}

describe('CompassoSheet', () => {
  it('renders nothing when closed', () => {
    renderSheet({ open: false });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('adding a beat adds a normal block and keeps the existing accents', () => {
    const { onConfirm } = renderSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Mais tempos' }));

    expect(screen.getByRole('button', { name: 'Tempo 5: normal. Toque para mudar' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tempo 1: forte. Toque para mudar' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(onConfirm).toHaveBeenCalledWith({
      numerator: 5,
      denominator: 4,
      accents: [3, 1, 1, 1, 1],
    });
  });

  it('removing a beat drops the last block', () => {
    const { onConfirm } = renderSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Menos tempos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(onConfirm).toHaveBeenCalledWith({ numerator: 3, denominator: 4, accents: [3, 1, 1] });
  });

  it('numerator stays within 1 and 16', () => {
    renderSheet({ numerator: 16, accents: Array.from({ length: 16 }, () => 1) as Accent[] });
    expect(screen.getByRole('button', { name: 'Mais tempos' })).toBeDisabled();
  });

  it('numerator cannot go below 1', () => {
    renderSheet({ numerator: 1, accents: [3] });
    expect(screen.getByRole('button', { name: 'Menos tempos' })).toBeDisabled();
  });

  it('denominator follows 2, 4, 8, 16 with the seguinte and anterior buttons', () => {
    const { onConfirm } = renderSheet({ denominator: 4 });

    fireEvent.click(screen.getByRole('button', { name: 'Denominador seguinte' }));
    fireEvent.click(screen.getByRole('button', { name: 'Denominador seguinte' }));
    expect(screen.getByRole('button', { name: 'Denominador seguinte' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Denominador anterior' }));
    fireEvent.click(screen.getByRole('button', { name: 'Denominador anterior' }));
    fireEvent.click(screen.getByRole('button', { name: 'Denominador anterior' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ denominator: 2 }));
  });

  it('denominator cannot go before 2', () => {
    renderSheet({ denominator: 2 });
    expect(screen.getByRole('button', { name: 'Denominador anterior' })).toBeDisabled();
  });

  it('tapping a block cycles its accent', () => {
    const { onConfirm } = renderSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Tempo 1: forte. Toque para mudar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));

    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ accents: [2, 1, 1, 1] }));
  });

  it('shows the hint about the blocks', () => {
    renderSheet();
    expect(screen.getByText('Toque num bloco para mudar o acento')).toBeInTheDocument();
  });

  it('Cancelar closes without confirming', () => {
    const { onConfirm, onClose } = renderSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Mais tempos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(onConfirm).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
