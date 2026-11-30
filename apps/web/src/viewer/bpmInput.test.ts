import { describe, expect, it } from 'vitest';
import { BPM_RANGE_MESSAGE, parseBpmInput, stepBpm } from './bpmInput';

describe('parseBpmInput', () => {
  it('accepts whole numbers from 40 to 220, trimming spaces', () => {
    expect(parseBpmInput('120')).toEqual({ ok: true, value: 120 });
    expect(parseBpmInput(' 40 ')).toEqual({ ok: true, value: 40 });
    expect(parseBpmInput('220')).toEqual({ ok: true, value: 220 });
  });

  it.each(['39', '221', '12.5', '1e2', 'abc', ''])('refuses %j with the range message', (text) => {
    expect(parseBpmInput(text)).toEqual({ ok: false, message: BPM_RANGE_MESSAGE });
  });

  it('uses the exact pt-BR message', () => {
    expect(BPM_RANGE_MESSAGE).toBe('Use um valor de 40 a 220.');
  });
});

describe('stepBpm', () => {
  it('starts from 120 when the text is empty or not a number', () => {
    expect(stepBpm('', 1)).toBe(120);
    expect(stepBpm('abc', -1)).toBe(120);
  });

  it('adds the delta', () => {
    expect(stepBpm('120', 1)).toBe(121);
    expect(stepBpm('120', -1)).toBe(119);
  });

  it('clamps to the range', () => {
    expect(stepBpm('40', -1)).toBe(40);
    expect(stepBpm('220', 1)).toBe(220);
  });
});
