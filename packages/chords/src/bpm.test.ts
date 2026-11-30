import { describe, expect, it } from 'vitest';
import { BPM_MAX, BPM_MIN, isValidBpm } from './bpm';

describe('isValidBpm', () => {
  it('aceita inteiros de 40 a 220, nos dois limites', () => {
    expect(isValidBpm(40)).toBe(true);
    expect(isValidBpm(120)).toBe(true);
    expect(isValidBpm(220)).toBe(true);
  });

  it('recusa fora da faixa, fração, string, NaN, Infinity, null e ausência', () => {
    for (const value of [39, 221, 120.5, '120', NaN, Infinity, null, undefined]) {
      expect(isValidBpm(value)).toBe(false);
    }
  });

  it('exporta os limites 40 e 220', () => {
    expect([BPM_MIN, BPM_MAX]).toEqual([40, 220]);
  });
});
