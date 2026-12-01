/** Timbres do clique (síntese, sem arquivo de áudio). Valores da referência, em tabela. */
import type { Accent } from './pattern';

export type Timbre = 'wood' | 'digital' | 'drum' | 'soft';

export const TIMBRES: readonly { id: Timbre; name: string; desc: string }[] = [
  { id: 'wood', name: 'Madeira', desc: 'Clássico orgânico' },
  { id: 'digital', name: 'Digital', desc: 'Pulso eletrônico' },
  { id: 'drum', name: 'Bateria', desc: 'Bumbo e caixa' },
  { id: 'soft', name: 'Suave', desc: 'Estúdio silencioso' },
];

export interface ClickSpec {
  wave: OscillatorType;
  freq: number;
  peak: number;
  decay: number;
}

const spec = (wave: OscillatorType, freq: number, peak: number, decay: number): ClickSpec => ({
  wave,
  freq,
  peak,
  decay,
});

interface TimbreTable {
  sub: ClickSpec;
  1: ClickSpec;
  2: ClickSpec;
  3: ClickSpec;
}

const TABLE: Record<Timbre, TimbreTable> = {
  wood: {
    sub: spec('triangle', 580, 0.28, 0.028),
    1: spec('triangle', 820, 0.55, 0.042),
    2: spec('triangle', 1040, 0.74, 0.048),
    3: spec('triangle', 1380, 0.92, 0.055),
  },
  digital: {
    sub: spec('square', 660, 0.14, 0.025),
    1: spec('square', 880, 0.25, 0.035),
    2: spec('square', 1320, 0.34, 0.04),
    3: spec('square', 1760, 0.42, 0.045),
  },
  drum: {
    sub: spec('sine', 420, 0.32, 0.035),
    1: spec('sine', 520, 0.65, 0.05),
    2: spec('sine', 340, 0.8, 0.07),
    3: spec('sine', 240, 0.98, 0.09),
  },
  soft: {
    sub: spec('sine', 480, 0.22, 0.04),
    1: spec('sine', 600, 0.48, 0.055),
    2: spec('sine', 760, 0.62, 0.06),
    3: spec('sine', 960, 0.78, 0.07),
  },
};

/** Clique de um tempo (`accent` 1 a 3) ou de um subtempo (`sub`). Acento 0 é mudo: quem chama não toca. */
export function clickSpec(timbre: Timbre, accent: Accent, sub: boolean): ClickSpec {
  const table = TABLE[timbre];
  if (sub || accent === 0) return table.sub;
  return table[accent];
}

/** Clique mecânico da roda giratória (catraca), só com o metrônomo ligado. */
export const DETENT = {
  wave: 'triangle' as OscillatorType,
  fromHz: 1850,
  toHz: 380,
  peak: 0.15,
  decaySec: 0.008,
};
