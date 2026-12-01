import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BpmWheel, wheelProgress } from './BpmWheel';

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

  it('stops at 40 and 240 without reporting a change that did not happen', () => {
    const onChange = vi.fn();
    const onDetent = vi.fn();
    const { unmount } = render(<BpmWheel bpm={240} onChange={onChange} onDetent={onDetent} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowUp', shiftKey: true });
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(onChange).not.toHaveBeenCalled();
    expect(onDetent).not.toHaveBeenCalled();
    unmount();

    render(<BpmWheel bpm={40} onChange={onChange} onDetent={onDetent} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowDown', shiftKey: true });
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowLeft' });
    expect(onChange).not.toHaveBeenCalled();
    expect(onDetent).not.toHaveBeenCalled();
  });

  it('ignores other keys', () => {
    const onChange = vi.fn();
    render(<BpmWheel bpm={120} onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'a' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('draws the progress arc and the value dot from the top, clockwise', () => {
    const { container } = render(<BpmWheel bpm={140} onChange={() => {}} />);
    const dot = container.querySelector('.met-dot');
    expect(dot).not.toBeNull();
    // 140 BPM = metade da faixa 40-240: a bolinha fica embaixo, no centro.
    expect(Number(dot?.getAttribute('cx'))).toBeCloseTo(50, 5);
    expect(Number(dot?.getAttribute('cy'))).toBeCloseTo(84, 5);
    expect(container.querySelector('.met-arc')).not.toBeNull();
  });
});

describe('wheelProgress', () => {
  it('goes from 0 at 40 BPM to the full ring at 240 BPM, clamped outside the range', () => {
    expect(wheelProgress(40).fraction).toBe(0);
    expect(wheelProgress(140).fraction).toBeCloseTo(0.5, 5);
    expect(wheelProgress(240).fraction).toBe(1);
    expect(wheelProgress(10).fraction).toBe(0);
    expect(wheelProgress(300).fraction).toBe(1);
  });

  it('places the dot at the top for the minimum, at the right for a quarter, and at the bottom for half', () => {
    const top = wheelProgress(40);
    expect(top.dotX).toBeCloseTo(50, 5);
    expect(top.dotY).toBeCloseTo(16, 5);
    const right = wheelProgress(90);
    expect(right.fraction).toBeCloseTo(0.25, 5);
    expect(right.dotX).toBeCloseTo(84, 5);
    expect(right.dotY).toBeCloseTo(50, 5);
    const bottom = wheelProgress(140);
    expect(bottom.dotX).toBeCloseTo(50, 5);
    expect(bottom.dotY).toBeCloseTo(84, 5);
  });

  it('dashes the arc in proportion to the fraction of its circumference', () => {
    const { dasharray, circumference } = wheelProgress(140);
    const [drawn, gap] = dasharray.split(' ').map(Number);
    expect(drawn).toBeCloseTo(circumference / 2, 5);
    expect(gap).toBeCloseTo(circumference, 5);
  });
});
