import { describe, expect, it } from 'vitest';
import type { Pattern } from './pattern';
import {
  cleanPresetName,
  FACTORY_PRESETS,
  isPresetNameTaken,
  parsePersonalPresets,
  presetFromPattern,
  suggestPresetName,
} from './presets';

describe('presets', () => {
  it('has the four factory presets of the reference, with names in pt-BR', () => {
    expect(FACTORY_PRESETS.map((p) => p.name)).toEqual([
      'Padrão Estúdio',
      'Groove 5/8',
      'Valsa 3/4',
      'Progressivo 7/8',
    ]);
    expect(FACTORY_PRESETS[1]).toMatchObject({
      bpm: 136,
      numerator: 5,
      denominator: 8,
      accents: [3, 1, 1, 2, 1],
    });
  });

  it('cleans names: spaces collapse, trims, 30 characters at most', () => {
    expect(cleanPresetName('  Culto   da noite ')).toBe('Culto da noite');
    expect(cleanPresetName('x'.repeat(40))).toHaveLength(30);
  });

  it('refuses a duplicate name, ignoring case and spacing, factory names included', () => {
    const mine = [{ ...FACTORY_PRESETS[0]!, name: 'Ensaio  Sábado' }];
    expect(isPresetNameTaken('ensaio sábado', mine)).toBe(true);
    expect(isPresetNameTaken('valsa 3/4', FACTORY_PRESETS)).toBe(true);
    expect(isPresetNameTaken('Ensaio', mine)).toBe(false);
    expect(isPresetNameTaken('   ', mine)).toBe(false);
  });

  it('reads only valid personal presets from storage', () => {
    expect(parsePersonalPresets(null)).toEqual([]);
    expect(parsePersonalPresets('não é json')).toEqual([]);
    const valid = { ...FACTORY_PRESETS[2]!, name: 'Minha' };
    const raw = JSON.stringify([valid, { name: 'quebrado' }, 7]);
    expect(parsePersonalPresets(raw)).toEqual([valid]);
  });

  it('takes a pattern into a preset and suggests the next free name', () => {
    const pattern: Pattern = {
      bpm: 90,
      numerator: 3,
      denominator: 4,
      accents: [3, 1, 2],
      subdivision: 'eighth',
    };
    expect(presetFromPattern('  Valsa  ', pattern)).toEqual({
      name: 'Valsa',
      bpm: 90,
      numerator: 3,
      denominator: 4,
      accents: [3, 1, 2],
      subdivision: 'eighth',
    });
    expect(suggestPresetName([])).toBe('Preset 1');
    expect(suggestPresetName([{ ...FACTORY_PRESETS[0]!, name: 'Preset 1' }])).toBe('Preset 2');
  });
});
