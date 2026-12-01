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

  it('draws the value arc and the dot from the lower left (40 BPM) clockwise, 270 degrees to 240 BPM', () => {
    const { container } = render(<BpmWheel bpm={140} onChange={() => {}} />);
    const dot = container.querySelector('.met-dot');
    expect(dot).not.toBeNull();
    // 140 BPM = metade da faixa 40-240: 135 graus de 270, no topo do mostrador.
    expect(Number(dot?.getAttribute('cx'))).toBeCloseTo(96, 5);
    expect(Number(dot?.getAttribute('cy'))).toBeCloseTo(6, 5);
    expect(dot).toHaveAttribute('r', '6');
    expect(container.querySelector('.met-arc')).toHaveAttribute('d', wheelProgress(140).arc);
  });

  it('is an SVG of 192 units with the track, the plate, the marks and the dimple', () => {
    const { container } = render(<BpmWheel bpm={120} onChange={() => {}} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('viewBox', '0 0 192 192');
    expect(container.querySelector('.met-track')).not.toBeNull();
    expect(container.querySelector('.met-disc')).toHaveAttribute('r', '76');
    expect(container.querySelector('.met-plate')).toHaveAttribute('r', '46');
    expect(container.querySelector('.met-marks')).toHaveAttribute('stroke-dasharray', '1.6 7.04');
    expect(container.querySelectorAll('.met-marks')).toHaveLength(1);
    // a covinha fica dentro do prato, no rotor (gira com as marcas, não com o arco)
    const dimple = container.querySelector('.met-dimple');
    expect(dimple).toHaveAttribute('cy', '62');
    expect(dimple).toHaveAttribute('r', '9');
    expect(dimple?.parentElement).toHaveClass('met-rotor');
    expect(container.querySelector('.met-arc')?.parentElement).not.toHaveClass('met-rotor');
  });

  it('lights the dimple and the dot only while playing', () => {
    const { container, rerender } = render(<BpmWheel bpm={120} onChange={() => {}} />);
    expect(screen.getByRole('slider')).not.toHaveClass('is-playing');
    rerender(<BpmWheel bpm={120} onChange={() => {}} playing />);
    expect(screen.getByRole('slider')).toHaveClass('is-playing');
    expect(container.querySelector('.met-dimple')).not.toBeNull();
  });
});

describe('wheelProgress', () => {
  it('goes from 0 at 40 BPM to 270 degrees at 240 BPM, clamped outside the range', () => {
    expect(wheelProgress(40).fraction).toBe(0);
    expect(wheelProgress(140).fraction).toBeCloseTo(0.5, 5);
    expect(wheelProgress(240).fraction).toBe(1);
    expect(wheelProgress(10).fraction).toBe(0);
    expect(wheelProgress(300).fraction).toBe(1);
    expect(wheelProgress(240).sweep).toBeCloseTo(270, 5);
  });

  it('starts the arc at the lower left (32.36, 159.64) and ends the full sweep at the lower right', () => {
    const low = wheelProgress(40);
    expect(low.dotX).toBeCloseTo(32.36, 1);
    expect(low.dotY).toBeCloseTo(159.64, 1);
    expect(low.arc.startsWith('M 32.36 159.64 A 90 90 0 ')).toBe(true);
    const high = wheelProgress(240);
    expect(high.dotX).toBeCloseTo(159.64, 1);
    expect(high.dotY).toBeCloseTo(159.64, 1);
  });

  it('places the dot at the top for the middle of the range and at the left for a quarter', () => {
    const top = wheelProgress(140);
    expect(top.dotX).toBeCloseTo(96, 5);
    expect(top.dotY).toBeCloseTo(6, 5);
    const quarter = wheelProgress(90);
    expect(quarter.fraction).toBeCloseTo(0.25, 5);
    expect(quarter.sweep).toBeCloseTo(67.5, 5);
    expect(quarter.dotX).toBeCloseTo(12.85, 1);
    expect(quarter.dotY).toBeCloseTo(61.56, 1);
  });

  it('uses the large-arc flag only past 180 degrees (above about 173 BPM)', () => {
    expect(wheelProgress(120).arc).toMatch(/^M 32\.36 159\.64 A 90 90 0 0 1 /);
    expect(wheelProgress(200).arc).toMatch(/^M 32\.36 159\.64 A 90 90 0 1 1 /);
  });
});
