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
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(onConfirm).toHaveBeenCalledWith({
      numerator: 5,
      denominator: 4,
      accents: [3, 1, 1, 1, 1],
    });
  });

  it('removing a beat drops the last block', () => {
    const { onConfirm } = renderSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Menos tempos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));

    expect(onConfirm).toHaveBeenCalledWith({ numerator: 3, denominator: 4, accents: [3, 1, 1] });
  });

  it('numerator stays within 1 and 16: at 16 there is no value above to tap', () => {
    renderSheet({ numerator: 16, accents: Array.from({ length: 16 }, () => 1) as Accent[] });
    expect(screen.queryByRole('button', { name: 'Mais tempos' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Menos tempos' })).toHaveTextContent('15');
  });

  it('numerator cannot go below 1: at 1 there is no value below to tap', () => {
    renderSheet({ numerator: 1, accents: [3] });
    expect(screen.queryByRole('button', { name: 'Menos tempos' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mais tempos' })).toHaveTextContent('2');
  });

  it('the neighbouring values are tappable and select that value', () => {
    const { onConfirm } = renderSheet({ numerator: 4 });
    expect(screen.getByLabelText('Numerador')).toHaveTextContent('4');
    expect(screen.getByRole('button', { name: 'Menos tempos' })).toHaveTextContent('3');
    expect(screen.getByRole('button', { name: 'Mais tempos' })).toHaveTextContent('5');

    fireEvent.click(screen.getByRole('button', { name: 'Menos tempos' }));
    expect(screen.getByLabelText('Numerador')).toHaveTextContent('3');
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ numerator: 3 }));
  });

  it('shows the caption "ACENTO DE CADA TEMPO" above the blocks', () => {
    renderSheet();
    expect(screen.getByText('ACENTO DE CADA TEMPO')).toBeInTheDocument();
  });

  it('denominator follows 2, 4, 8, 16 with the seguinte and anterior buttons', () => {
    const { onConfirm } = renderSheet({ denominator: 4 });

    fireEvent.click(screen.getByRole('button', { name: 'Denominador seguinte' }));
    fireEvent.click(screen.getByRole('button', { name: 'Denominador seguinte' }));
    expect(screen.queryByRole('button', { name: 'Denominador seguinte' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Denominador anterior' }));
    fireEvent.click(screen.getByRole('button', { name: 'Denominador anterior' }));
    fireEvent.click(screen.getByRole('button', { name: 'Denominador anterior' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));

    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({ denominator: 2 }));
  });

  it('denominator cannot go before 2', () => {
    renderSheet({ denominator: 2 });
    expect(screen.queryByRole('button', { name: 'Denominador anterior' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Denominador seguinte' })).toHaveTextContent('4');
  });

  it('tapping a block cycles its accent', () => {
    const { onConfirm } = renderSheet();

    fireEvent.click(screen.getByRole('button', { name: 'Tempo 1: forte. Toque para mudar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));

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
