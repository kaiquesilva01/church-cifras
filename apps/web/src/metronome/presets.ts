import {
  type Accent,
  BPM_MAX,
  BPM_MIN,
  type Denominator,
  isAccent,
  isDenominator,
  isIntegerIn,
  isSubdivision,
  NUMERATOR_MAX,
  NUMERATOR_MIN,
  type Pattern,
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

/**
 * Preset válido ou `null`. Todos os campos são conferidos contra a mesma faixa do padrão: BPM
 * inteiro de 40 a 240, compasso de 1 a 16 com um acento de 0 a 3 por tempo, denominador e
 * subdivisão da lista. Nome: sem espaços sobrando e com até 30 caracteres; vazio não passa.
 */
function validPreset(value: unknown): Preset | null {
  if (typeof value !== 'object' || value === null) return null;
  const p = value as Record<string, unknown>;
  if (typeof p.name !== 'string') return null;
  const name = cleanPresetName(p.name);
  if (name === '') return null;
  if (!isIntegerIn(p.bpm, BPM_MIN, BPM_MAX)) return null;
  if (!isIntegerIn(p.numerator, NUMERATOR_MIN, NUMERATOR_MAX)) return null;
  if (typeof p.denominator !== 'number' || !isDenominator(p.denominator)) return null;
  if (!Array.isArray(p.accents) || p.accents.length !== p.numerator) return null;
  if (!p.accents.every(isAccent)) return null;
  if (!isSubdivision(p.subdivision)) return null;
  return {
    name,
    bpm: p.bpm,
    numerator: p.numerator,
    denominator: p.denominator,
    accents: [...p.accents],
    subdivision: p.subdivision,
  };
}

/**
 * Presets da pessoa lidos do aparelho. O que não passa na validação sai; o nome repetido (de
 * outro preset da pessoa ou de fábrica, sem diferença de caixa) fica só na primeira ocorrência.
 */
export function parsePersonalPresets(raw: string | null): Preset[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const kept: Preset[] = [];
  for (const item of parsed) {
    const preset = validPreset(item);
    if (preset !== null && !isPresetNameTaken(preset.name, [...FACTORY_PRESETS, ...kept])) {
      kept.push(preset);
    }
  }
  return kept;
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
