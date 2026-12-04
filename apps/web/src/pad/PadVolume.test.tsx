import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PadVolume } from './PadVolume';

describe('PadVolume', () => {
  it('uses "Volume do pad" by default', () => {
    render(<PadVolume volume={0.6} onChange={vi.fn()} />);
    expect(screen.getByRole('slider', { name: 'Volume do pad' })).toHaveValue('60');
  });

  it('takes a custom label and reports 0 to 1', () => {
    const onChange = vi.fn();
    render(<PadVolume volume={0.6} onChange={onChange} label="Volume do metrônomo" />);
    fireEvent.change(screen.getByRole('slider', { name: 'Volume do metrônomo' }), {
      target: { value: '30' },
    });
    expect(onChange).toHaveBeenCalledWith(0.3);
  });
});
