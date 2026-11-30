import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, type FakeGainNode } from '../pad/testing/fakeAudio';
import { createMetronomeEngine, FADE, GIVE_UP_MS } from './metronomeEngine';

/** The master gain is the first node the engine creates. */
function masterOf(fake: FakeAudioContext): FakeGainNode {
  const master = fake.gains[0];
  if (!master) throw new Error('no master gain');
  return master;
}

/** Advances the fake clock and the engine's timer in 25 ms steps, like a real tick loop. */
function run(fake: FakeAudioContext, seconds: number): void {
  const steps = Math.round(seconds / 0.025);
  for (let i = 0; i < steps; i += 1) {
    fake.advanceBy(0.025);
    vi.advanceTimersByTime(25);
  }
}

describe('metronomeEngine', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts clicks at the given instant, accent on tempo 1', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(120, 0.05);
    run(fake, 2.1);

    const first = fake.oscillators.slice(0, 5);
    expect(first.map((o) => Math.round((o.startedAt ?? -1) * 1000) / 1000)).toEqual([
      0.05, 0.55, 1.05, 1.55, 2.05,
    ]);
    expect(first.map((o) => o.frequency.value)).toEqual([1500, 1000, 1000, 1000, 1500]);
    engine.dispose();
  });

  it('fades the master in and out', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.setVolume(0.6);
    engine.start(120, 0);
    const master = masterOf(fake);
    expect(master.gain.valueAt(0 + FADE.inSec)).toBeCloseTo(0.36, 5);

    run(fake, 1);
    const t2 = fake.currentTime;
    engine.stop();
    expect(master.gain.valueAt(t2 + FADE.outSec)).toBeCloseTo(0, 5);

    const count = fake.oscillators.length;
    run(fake, 1);
    expect(fake.oscillators.length).toBe(count);
    engine.dispose();
  });

  it('volume ramps while playing', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(120, 0);
    run(fake, 0.5);
    engine.setVolume(0.2);
    const now = fake.currentTime;
    expect(masterOf(fake).gain.valueAt(now + FADE.volumeSec)).toBeCloseTo(0.04, 5);
    engine.dispose();
  });

  it('resumes on statechange and gives up after 3 s', () => {
    const fake = new FakeAudioContext();
    fake.resumeSucceeds = false;
    const onGiveUp = vi.fn();
    const engine = createMetronomeEngine({ ctx: fake.asContext(), onGiveUp });
    engine.start(120, 0);
    fake.setState('suspended');
    expect(fake.resumeCalls).toBeGreaterThan(0);

    vi.advanceTimersByTime(GIVE_UP_MS);
    expect(onGiveUp).toHaveBeenCalledTimes(1);
    engine.dispose();
  });

  it('does not click in the past after a stalled tick, and resumes on time', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(120, 0);
    const before = fake.oscillators.length;

    // Travada: o relógio anda 1 s sem nenhum tick rodar.
    fake.advanceBy(1);
    vi.advanceTimersByTime(25);
    const late = fake.oscillators.slice(before).map((o) => o.startedAt);
    expect(late).toEqual([1]);

    run(fake, 1.6);
    const times = fake.oscillators
      .slice(before)
      .map((o) => Math.round((o.startedAt ?? -1) * 1000) / 1000);
    expect(times).toEqual([1, 1.5, 2, 2.5]);
    engine.dispose();
  });

  it('gives up when a context born suspended never resumes', () => {
    const fake = new FakeAudioContext();
    fake.state = 'suspended';
    fake.resumeSucceeds = false;
    const onGiveUp = vi.fn();
    const engine = createMetronomeEngine({ ctx: fake.asContext(), onGiveUp });
    engine.start(120, 0);
    expect(fake.resumeCalls).toBeGreaterThan(0);

    run(fake, GIVE_UP_MS / 1000 - 0.1);
    expect(onGiveUp).not.toHaveBeenCalled();
    run(fake, 0.2);
    expect(onGiveUp).toHaveBeenCalledTimes(1);
    engine.dispose();
  });

  it('dispose disconnects the master and stops listening', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(120, 0);
    engine.dispose();
    expect(masterOf(fake).disconnected).toBe(true);
  });
});
