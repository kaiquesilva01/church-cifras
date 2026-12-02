import { describe, expect, it } from 'vitest';
import { clickSpec, DETENT, TIMBRES } from './clickSpec';

describe('clickSpec', () => {
  it('lists the four timbres in the reference order', () => {
    expect(TIMBRES.map((t) => t.id)).toEqual(['wood', 'digital', 'drum', 'soft']);
    expect(TIMBRES[0]).toEqual({ id: 'wood', name: 'Madeira', desc: 'Clássico orgânico' });
  });

  it('gives the wood click by accent (forte, médio, normal)', () => {
    expect(clickSpec('wood', 3, false)).toEqual({
      wave: 'triangle',
      freq: 1380,
      peak: 0.92,
      decay: 0.055,
    });
    expect(clickSpec('wood', 2, false).freq).toBe(1040);
    expect(clickSpec('wood', 1, false).freq).toBe(820);
  });

  it('gives the subdivision click its own quieter spec for every timbre', () => {
    expect(clickSpec('wood', 3, true)).toEqual({
      wave: 'triangle',
      freq: 580,
      peak: 0.28,
      decay: 0.028,
    });
    expect(clickSpec('digital', 1, true).wave).toBe('square');
    expect(clickSpec('drum', 1, true).freq).toBe(420);
  });

  it('uses the subdivision spec for a muted tempo (only the subdivisions sound)', () => {
    expect(clickSpec('soft', 0, false)).toEqual(clickSpec('soft', 1, true));
  });

  it('has the mechanical detent: triangle from 1850 to 380 Hz in 8 ms', () => {
    expect(DETENT).toEqual({
      wave: 'triangle',
      fromHz: 1850,
      toHz: 380,
      peak: 0.15,
      decaySec: 0.008,
    });
  });
});
