import {
  type Accent,
  type Denominator,
  isDenominator,
  type Pattern,
  SUBDIVISIONS,
  type Subdivision,
} from './pattern';

export interface Preset {
  name: string;
  bpm: number;
  numerator: number;
  denominator: Denominator;
  accents: Accent[];
  subdivision: Subdivision;
}

/** Só no aparelho. Os presets da pessoa ficam aqui; os de fábrica não vão para o storage. */
export const PRESETS_KEY = 'cifras.metronome.presets.v1';
export const PRESET_NAME_MAX = 30;

export const FACTORY_PRESETS: readonly Preset[] = [
  {
    name: 'Padrão Estúdio',
    bpm: 120,
    numerator: 4,
    denominator: 4,
    accents: [3, 1, 1, 1],
    subdivision: 'quarter',
  },
  {
    name: 'Groove 5/8',
    bpm: 136,
    numerator: 5,
    denominator: 8,
    accents: [3, 1, 1, 2, 1],
    subdivision: 'quarter',
  },
  {
    name: 'Valsa 3/4',
    bpm: 108,
    numerator: 3,
    denominator: 4,
    accents: [3, 1, 1],
    subdivision: 'quarter',
  },
  {
    name: 'Progressivo 7/8',
    bpm: 148,
    numerator: 7,
    denominator: 8,
    accents: [3, 1, 2, 1, 2, 1, 1],
    subdivision: 'quarter',
  },
];

export function cleanPresetName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, PRESET_NAME_MAX);
}

function fold(name: string): string {
  return cleanPresetName(name).toLocaleLowerCase('pt-BR');
}

export function isPresetNameTaken(name: string, presets: readonly Preset[]): boolean {
  const key = fold(name);
  return key !== '' && presets.some((preset) => fold(preset.name) === key);
}

function isPreset(value: unknown): value is Preset {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.name === 'string' &&
    typeof p.bpm === 'number' &&
    typeof p.numerator === 'number' &&
    typeof p.denominator === 'number' &&
    isDenominator(p.denominator) &&
    Array.isArray(p.accents) &&
    typeof p.subdivision === 'string' &&
    (SUBDIVISIONS as readonly string[]).includes(p.subdivision)
  );
}

export function parsePersonalPresets(raw: string | null): Preset[] {
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPreset) : [];
  } catch {
    return [];
  }
}

export function presetFromPattern(name: string, pattern: Pattern): Preset {
  return {
    name: cleanPresetName(name),
    bpm: pattern.bpm,
    numerator: pattern.numerator,
    denominator: pattern.denominator,
    accents: [...pattern.accents],
    subdivision: pattern.subdivision,
  };
}

/** "Preset N" com o menor N livre entre todos os presets (de fábrica e da pessoa). */
export function suggestPresetName(all: readonly Preset[]): string {
  for (let n = all.length + 1; ; n += 1) {
    const name = `Preset ${n}`;
    if (!isPresetNameTaken(name, all)) return name;
  }
}
