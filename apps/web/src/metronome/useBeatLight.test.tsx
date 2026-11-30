import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRef } from 'react';
import { useBeatLight } from './useBeatLight';

let frame: FrameRequestCallback | undefined;

/** Runs the pending animation frame, like the browser would. */
function runFrame(): void {
  const cb = frame;
  frame = undefined;
  cb?.(0);
}

interface HarnessProps {
  active: boolean;
  start: number | null;
  bpm: number;
  now: () => number;
}

function Harness({ active, start, bpm, now }: HarnessProps) {
  const light = useRef<HTMLSpanElement>(null);
  const beats = useRef<HTMLSpanElement>(null);
  useBeatLight({ active, start, bpm, now, light, beats });
  return (
    <>
      <span data-testid="light" ref={light} />
      <span data-testid="beats" ref={beats} />
    </>
  );
}

describe('useBeatLight', () => {
  beforeEach(() => {
    frame = undefined;
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        frame = cb;
        return 1;
      }),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sets the light from the clock, peaking on the beat', () => {
    let t = 1.0;
    const { getByTestId } = render(<Harness active start={1} bpm={120} now={() => t} />);
    const light = getByTestId('light');

    runFrame();
    expect(light.style.opacity).toBe('1');

    t = 1.06;
    runFrame();
    expect(light.style.opacity).toBe('0.5');
  });

  it('marks the current beat in the bar', () => {
    const { getByTestId } = render(<Harness active start={1} bpm={120} now={() => 1.5} />);
    runFrame();
    expect(getByTestId('beats').dataset.beat).toBe('1');
  });

  it('runs without a beats element (the Banda shows no 1 2 3 4)', () => {
    const light = { current: document.createElement('span') };
    function Bare() {
      useBeatLight({ active: true, start: 1, bpm: 120, now: () => 1.0, light });
      return null;
    }
    render(<Bare />);
    runFrame();
    expect(light.current.style.opacity).toBe('1');
  });

  it('turns the light off and clears the beat when inactive', () => {
    const { getByTestId, rerender } = render(
      <Harness active start={1} bpm={120} now={() => 1.0} />,
    );
    runFrame();
    expect(getByTestId('light').style.opacity).toBe('1');

    rerender(<Harness active={false} start={1} bpm={120} now={() => 1.0} />);

    // Sem valor inline: a luz volta ao repouso do CSS (.met-light, .metronome-light), não a 0.
    expect(getByTestId('light').style.opacity).toBe('');
    expect(getByTestId('beats').dataset.beat).toBeUndefined();
  });
});
