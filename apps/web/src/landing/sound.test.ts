import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSound } from './sound';

/** Canal falso: `works` diz se o relógio anda quando ele está "running". */
class FakeContext {
  static all: FakeContext[] = [];
  static works: boolean[] = [];
  state = 'suspended';
  closed = false;
  works = FakeContext.works.shift() ?? true;
  onstatechange: (() => void) | null = null;
  private born = performance.now();
  constructor() {
    FakeContext.all.push(this);
  }
  get currentTime() {
    return this.works && this.state === 'running' ? (performance.now() - this.born) / 1000 : 0;
  }
  resume = async () => this.become('running');
  close = async () => void (this.closed = true);
  become(state: string) {
    this.state = state;
    this.onstatechange?.();
  }
}

describe('canal de som da página', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    FakeContext.all = [];
    FakeContext.works = [];
    vi.stubGlobal('AudioContext', FakeContext);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const started = async (sound: ReturnType<typeof createSound>) => {
    const result = sound.start().catch((error: Error) => error);
    await vi.advanceTimersByTimeAsync(5000);
    return result;
  };

  it('usa um canal só para todos os sons', async () => {
    const sound = createSound(() => undefined);
    const first = await started(sound);
    expect(await started(sound)).toBe(first);
    expect(sound.open(false)).toBe(first);
    expect(FakeContext.all).toHaveLength(1);
  });

  it('abre outro canal quando o primeiro diz que toca, mas está parado', async () => {
    FakeContext.works = [false, true];
    const sound = createSound(() => undefined);
    expect(await started(sound)).toBe(FakeContext.all[1]);
    expect(FakeContext.all[0]!.closed).toBe(true);
  });

  it('rejeita depois de duas falhas, e o toque seguinte começa do zero', async () => {
    FakeContext.works = [false, false, true];
    const sound = createSound(() => undefined);
    expect(await started(sound)).toBeInstanceOf(Error);
    expect(sound.live()).toBeNull();
    expect(await started(sound)).toBe(FakeContext.all[2]);
  });

  it('avisa quando o aparelho interrompe o som, e o toque seguinte abre outro', async () => {
    const lost = vi.fn();
    const sound = createSound(lost);
    await started(sound);
    FakeContext.all[0]!.become('interrupted');
    expect(lost).toHaveBeenCalledTimes(1);
    expect(await started(sound)).toBe(FakeContext.all[1]);
  });

  it('percebe, ao voltar para a página, que o relógio travou', async () => {
    const lost = vi.fn();
    const sound = createSound(lost);
    await started(sound);
    FakeContext.all[0]!.works = false;
    const checking = sound.check();
    await vi.advanceTimersByTimeAsync(1500);
    await checking;
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it('só muda a sessão do iPhone quando a pessoa manda tocar, e com um canal novo', async () => {
    const session = { type: 'auto' };
    vi.stubGlobal('navigator', { audioSession: session });
    const sound = createSound(() => undefined);
    const quiet = sound.open(false);
    await vi.advanceTimersByTimeAsync(10);
    expect(session.type).toBe('auto');
    expect(await started(sound)).not.toBe(quiet);
    expect(session.type).toBe('playback');
  });
});
