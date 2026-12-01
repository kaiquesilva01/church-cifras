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

  it('drops garbage personal presets one by one, keeping the valid ones', () => {
    const good = { ...FACTORY_PRESETS[2]!, name: 'Boa' };
    const garbage = [
      { ...good, name: 'Blocos fora da faixa', accents: [9, 1, 1] },
      { ...good, name: 'Blocos a mais', accents: [3, 1, 1, 1] },
      { ...good, name: '   ' },
      { ...good, name: 'Andamento absurdo', bpm: 500 },
      { ...good, name: 'Andamento quebrado', bpm: 100.5 },
      { ...good, name: 'Compasso zero', numerator: 0, accents: [] },
      { ...good, name: 'Divisão torta', denominator: 3 },
      { ...good, name: 'Subdivisão nova', subdivision: 'quintuplet' },
      { ...good, name: 'Texto no lugar', bpm: '120' },
    ];
    const raw = JSON.stringify([...garbage, good]);
    expect(parsePersonalPresets(raw)).toEqual([good]);
  });

  it('keeps only the first of two presets with the same name, factory names included', () => {
    const first = { ...FACTORY_PRESETS[2]!, name: 'Ensaio' };
    const twin = { ...FACTORY_PRESETS[1]!, name: 'ensaio  ' };
    const factoryTwin = { ...FACTORY_PRESETS[1]!, name: 'valsa 3/4' };
    expect(parsePersonalPresets(JSON.stringify([first, twin, factoryTwin]))).toEqual([first]);
  });

  it('normalizes the name of a stored preset (spaces, 30 characters at most)', () => {
    const long = { ...FACTORY_PRESETS[2]!, name: `  ${'x'.repeat(40)}  ` };
    const [kept] = parsePersonalPresets(JSON.stringify([long]));
    expect(kept?.name).toHaveLength(30);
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
