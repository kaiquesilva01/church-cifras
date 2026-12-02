/**
 * Padrão do metrônomo: andamento, compasso, acentos e subdivisão. Só dados e funções puras (sem
 * Web Audio e sem React). BPM conta semínimas por minuto; um tempo vale 4/denominador semínimas.
 */

export const BPM_MIN = 40;
export const BPM_MAX = 240;
export const DEFAULT_MANUAL_BPM = 100;
export const NUMERATOR_MIN = 1;
export const NUMERATOR_MAX = 16;
export const DENOMINATORS = [2, 4, 8, 16] as const;
export type Denominator = (typeof DENOMINATORS)[number];

/** 0 mudo, 1 normal, 2 médio, 3 forte. */
export type Accent = 0 | 1 | 2 | 3;

export const SUBDIVISIONS = [
  'quarter',
  'eighth',
  'triplet',
  'sixteenth',
  'dotted',
  'offbeat',
] as const;
export type Subdivision = (typeof SUBDIVISIONS)[number];

export interface Pattern {
  bpm: number;
  numerator: number;
  denominator: Denominator;
  accents: readonly Accent[];
  subdivision: Subdivision;
}

export interface SubStep {
  /** Posição dentro do tempo, em fração (0 a 1). */
  offset: number;
  /** `true` é o clique do tempo; `false` é um subtempo (sempre com o timbre de subtempo). */
  main: boolean;
}

const STEPS: Record<Subdivision, readonly SubStep[]> = {
  quarter: [{ offset: 0, main: true }],
  eighth: [
    { offset: 0, main: true },
    { offset: 0.5, main: false },
  ],
  triplet: [
    { offset: 0, main: true },
    { offset: 1 / 3, main: false },
    { offset: 2 / 3, main: false },
  ],
  sixteenth: [
    { offset: 0, main: true },
    { offset: 0.25, main: false },
    { offset: 0.5, main: false },
    { offset: 0.75, main: false },
  ],
  dotted: [
    { offset: 0, main: true },
    { offset: 0.75, main: false },
  ],
  offbeat: [{ offset: 0.5, main: false }],
};

export function subdivisionSteps(subdivision: Subdivision): readonly SubStep[] {
  return STEPS[subdivision];
}

export function clampBpm(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MANUAL_BPM;
  return Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value)));
}

export function isDenominator(value: number): value is Denominator {
  return (DENOMINATORS as readonly number[]).includes(value);
}

export function isSubdivision(value: unknown): value is Subdivision {
  return (SUBDIVISIONS as readonly unknown[]).includes(value);
}

export function isAccent(value: unknown): value is Accent {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

/** Acento de um valor vindo de fora (armazenamento, preset): o que não é 0 a 3 vira normal. */
export function toAccent(value: unknown): Accent {
  return isAccent(value) ? value : 1;
}

/** Inteiro entre `min` e `max` (inclusive). Valor que não é número ou é fracionado: não passa. */
export function isIntegerIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

export function defaultAccents(numerator: number): Accent[] {
  return Array.from({ length: numerator }, (_, index): Accent => (index === 0 ? 3 : 1));
}

/** Ajusta os blocos ao novo compasso: os existentes ficam; os novos entram como normal. */
export function resizeAccents(accents: readonly Accent[], numerator: number): Accent[] {
  return Array.from({ length: numerator }, (_, index): Accent => accents[index] ?? 1);
}

/** Toque no bloco: forte → médio → normal → mudo → forte. */
export function cycleAccent(accent: Accent): Accent {
  return accent === 0 ? 3 : ((accent - 1) as Accent);
}

/** Nome italiano do andamento (as faixas da referência). */
export function tempoMarking(bpm: number): string {
  if (bpm < 60) return 'Largo';
  if (bpm < 76) return 'Adagio';
  if (bpm < 108) return 'Andante';
  if (bpm < 120) return 'Moderato';
  if (bpm < 156) return 'Allegro';
  if (bpm < 176) return 'Vivace';
  return 'Presto';
}
