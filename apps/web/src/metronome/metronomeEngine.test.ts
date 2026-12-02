import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, type FakeGainNode } from '../pad/testing/fakeAudio';
import type { Pattern } from './pattern';
import { createMetronomeEngine, FADE, GIVE_UP_MS } from './metronomeEngine';

const P = (over: Partial<Pattern> = {}): Pattern => ({
  bpm: 120,
  numerator: 4,
  denominator: 4,
  accents: [3, 1, 1, 1],
  subdivision: 'quarter',
  ...over,
});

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

const roundTimes = (fake: FakeAudioContext, from = 0) =>
  fake.oscillators.slice(from).map((o) => Math.round((o.startedAt ?? -1) * 100) / 100);

describe('metronomeEngine (padrão, ao vivo, timbres)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('clicks at the anchor, accent (wood, forte) on tempo 1 and normal (wood, normal) after', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    const anchor = engine.start(P(), 0.05);
    expect(anchor).toEqual({ start: 0.05, pattern: P() });
    run(fake, 1.1);
    const first = fake.oscillators.slice(0, 3);
    expect(first.map((o) => Math.round((o.startedAt ?? -1) * 1000) / 1000)).toEqual([
      0.05, 0.55, 1.05,
    ]);
    expect(first.map((o) => o.frequency.value)).toEqual([1380, 820, 820]);
    engine.dispose();
  });

  it('adds the subdivision clicks at the subdivision offsets, at the subdivision pitch', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(P({ subdivision: 'eighth' }), 0);
    run(fake, 0.6);
    expect(roundTimes(fake).slice(0, 4)).toEqual([0, 0.25, 0.5, 0.75]);
    expect(fake.oscillators[1]?.frequency.value).toBe(580);
    engine.dispose();
  });

  it('muted tempo 1 gives no main click; its subdivisions still sound', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(P({ accents: [0, 1, 1, 1], subdivision: 'eighth' }), 0);
    run(fake, 0.3);
    expect(fake.oscillators.map((o) => o.frequency.value)).toEqual([580]);
    engine.dispose();
  });

  it('update changes tempo without stopping, keeping the next tempo at the same instant', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(P(), 0);
    run(fake, 0.6);
    const anchor = engine.update(P({ bpm: 60 }));
    expect(anchor).not.toBeNull();
    run(fake, 2.5); // 0.6 s + 2.5 s = 3.1 s: the tempo at 3.0 s is scheduled too
    expect(roundTimes(fake)).toEqual([0, 0.5, 1, 2, 3]);
    engine.dispose();
  });

  it('update returns null when the engine is not playing', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    expect(engine.update(P())).toBeNull();
    engine.dispose();
  });

  it('the detent is a short triangle blip, only while playing', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.playDetent();
    expect(fake.oscillators).toHaveLength(0);
    engine.start(P(), 0);
    engine.playDetent();
    const blip = fake.oscillators.at(-1);
    expect(blip?.type).toBe('triangle');
    expect(blip?.frequency.value).toBe(1850);
    engine.dispose();
  });

  it('switches the timbre for the next clicks', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.setTimbre('digital');
    engine.start(P(), 0);
    run(fake, 0.1);
    expect(fake.oscillators[0]?.type).toBe('square');
    expect(fake.oscillators[0]?.frequency.value).toBe(1760);
    engine.dispose();
  });

  it('stop fades out over the fade time, without a cut', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(P(), 0);
    run(fake, 0.2);
    engine.stop();
    expect(masterOf(fake).gain.valueAt(fake.currentTime + FADE.outSec)).toBeCloseTo(0, 5);
    engine.dispose();
  });

  it('fades the master in and out', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.setVolume(0.6);
    engine.start(P(), 0);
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
    engine.start(P(), 0);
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
    engine.start(P(), 0);
    fake.setState('suspended');
    expect(fake.resumeCalls).toBeGreaterThan(0);

    vi.advanceTimersByTime(GIVE_UP_MS);
    expect(onGiveUp).toHaveBeenCalledTimes(1);
    engine.dispose();
  });

  it('does not click in the past after a stalled tick, and resumes on time', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(P(), 0);
    const before = fake.oscillators.length;

    // Travada: o relógio anda 1 s sem nenhum tick rodar.
    fake.advanceBy(1);
    vi.advanceTimersByTime(25);
    expect(fake.oscillators.slice(before).map((o) => o.startedAt)).toEqual([1]);

    run(fake, 1.6);
    expect(roundTimes(fake, before)).toEqual([1, 1.5, 2, 2.5]);
    engine.dispose();
  });

  it('gives up when a context born suspended never resumes', () => {
    const fake = new FakeAudioContext();
    fake.state = 'suspended';
    fake.resumeSucceeds = false;
    const onGiveUp = vi.fn();
    const engine = createMetronomeEngine({ ctx: fake.asContext(), onGiveUp });
    engine.start(P(), 0);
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
    engine.start(P(), 0);
    engine.dispose();
    expect(masterOf(fake).disconnected).toBe(true);
  });
});
