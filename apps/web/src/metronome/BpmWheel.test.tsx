import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BpmWheel } from './BpmWheel';

describe('BpmWheel', () => {
  it('is a slider with the BPM range and value', () => {
    render(<BpmWheel bpm={120} onChange={() => {}} />);
    const wheel = screen.getByRole('slider', { name: 'Ajustar o BPM' });
    expect(wheel).toHaveAttribute('aria-valuemin', '40');
    expect(wheel).toHaveAttribute('aria-valuemax', '240');
    expect(wheel).toHaveAttribute('aria-valuenow', '120');
    expect(wheel).toHaveAttribute('aria-valuetext', '120 BPM');
    expect(wheel).toHaveClass('met-wheel');
  });

  it('is focusable', () => {
    render(<BpmWheel bpm={120} onChange={() => {}} />);
    expect(screen.getByRole('slider')).toHaveAttribute('tabindex', '0');
  });

  it('moves one BPM with the arrow keys', () => {
    const onChange = vi.fn();
    render(<BpmWheel bpm={120} onChange={onChange} />);
    const wheel = screen.getByRole('slider');
    fireEvent.keyDown(wheel, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(121);
    fireEvent.keyDown(wheel, { key: 'ArrowUp' });
    expect(onChange).toHaveBeenLastCalledWith(121);
    fireEvent.keyDown(wheel, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(119);
    fireEvent.keyDown(wheel, { key: 'ArrowDown' });
    expect(onChange).toHaveBeenLastCalledWith(119);
  });

  it('moves ten BPM with Shift', () => {
    const onChange = vi.fn();
    render(<BpmWheel bpm={120} onChange={onChange} />);
    const wheel = screen.getByRole('slider');
    fireEvent.keyDown(wheel, { key: 'ArrowUp', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(130);
    fireEvent.keyDown(wheel, { key: 'ArrowDown', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(110);
  });

  it('stops at 40 and 240', () => {
    const onChange = vi.fn();
    const { unmount } = render(<BpmWheel bpm={240} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowUp', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(240);
    unmount();

    render(<BpmWheel bpm={40} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowDown', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(40);
  });

  it('ignores other keys', () => {
    const onChange = vi.fn();
    render(<BpmWheel bpm={120} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'a' });
    expect(onChange).not.toHaveBeenCalled();
  });
});
