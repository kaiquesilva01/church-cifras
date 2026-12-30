import { describe, expect, it } from 'vitest';
import { parseHeader } from './cifraclubHeader';
import { CAPO, TONE } from './__tests__/cifraclubFixtures';

describe('parseHeader', () => {
  it('parses the fixture tone and capo', () => {
    const result = parseHeader({ tone: TONE, capo: CAPO });
    expect(result.tone).toBe('Bb (com forma de G)');
    expect(result.key?.name).toBe('Bb');
    expect(result.key?.minor).toBe(false);
    expect(result.capo).toBe('3ª casa');
    expect(result.warnings).toEqual([]);
  });

  it('treats a missing, empty or blank capo as null without warning', () => {
    expect(parseHeader({ tone: 'G' }).capo).toBeNull();
    expect(parseHeader({ tone: 'G' }).warnings).toEqual([]);
    expect(parseHeader({ tone: 'G', capo: '' }).capo).toBeNull();
    expect(parseHeader({ tone: 'G', capo: '   ' }).capo).toBeNull();
    expect(parseHeader({ tone: 'G', capo: '   ' }).warnings).toEqual([]);
  });

  it('strips invisible characters and normalizes nbsp in the tone', () => {
    const result = parseHeader({ tone: '\u200BBb\u00A0(com forma de G)\u200B' });
    expect(result.tone).toBe('Bb (com forma de G)');
    expect(result.key?.name).toBe('Bb');
  });

  it('strips residual HTML from the tone', () => {
    const result = parseHeader({ tone: '<b>Bb</b> (com forma de G)' });
    expect(result.tone).toBe('Bb (com forma de G)');
    expect(result.key?.name).toBe('Bb');
  });

  it('recognizes a minor tone', () => {
    const result = parseHeader({ tone: 'Am' });
    expect(result.key?.minor).toBe(true);
    expect(result.key?.name).toBe('Am');
    expect(result.warnings).toEqual([]);
  });

  it('warns missing-tone when the tone is null, omitted or empty', () => {
    for (const result of [
      parseHeader({ tone: null }),
      parseHeader({}),
      parseHeader({ tone: '   ' }),
    ]) {
      expect(result.tone).toBeNull();
      expect(result.key).toBeNull();
      expect(result.warnings).toEqual(['missing-tone']);
    }
  });

  it('warns unknown-key for an unrecognized tone and keeps the raw text', () => {
    const result = parseHeader({ tone: 'Xyz' });
    expect(result.tone).toBe('Xyz');
    expect(result.key).toBeNull();
    expect(result.warnings).toEqual(['unknown-key']);
  });
});
