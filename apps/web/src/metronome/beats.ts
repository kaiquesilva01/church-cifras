/**
 * Matemática pura do metrônomo: tempos, acentos, luz e relógio. Sem Web Audio e sem React.
 * `start` e `now` estão no mesmo relógio (segundos do AudioContext).
 */
import type { Accent, Pattern } from './pattern';

/** Clique e luz são agendados com esta antecedência, no relógio do AudioContext (s). */
export const LOOKAHEAD_SEC = 0.12;
export const FLASH_DECAY_SEC = 0.12;
/** Limite de piscadas por segundo (WCAG 2.3.1), para a luz e para o tempo 1. */
export const MAX_FLASHES_PER_SEC = 3;
const STRONG_LEVEL = 1;
const OTHER_LEVEL = 0.5;

export interface Anchor {
  /** Instante (relógio do AudioContext) do tempo de índice 0. */
  start: number;
  pattern: Pattern;
  /**
   * Só após um update ao vivo (`retime`): esta grade vale a partir de `from` (o próximo tempo já
   * agendado), e antes dele vale `prev`, a grade anterior. Sem `from`, vale desde `start`.
   */
  from?: number;
  prev?: Anchor;
  /**
   * Último piscar emitido antes de `from` (ou de `start`), em qualquer grade anterior. Um tempo
   * desta grade só pisca a até 1/MAX s dele: a troca de grade não empilha piscadas (WCAG 2.3.1).
   */
  lastFlash?: number;
}

export interface Tempo {
  index: number;
  time: number;
  bar: number;
  beatInBar: number;
  accent: Accent;
}

/** Segundos por tempo: 4/denominador semínimas, cada uma 60/bpm. */
export function tempoPeriod(bpm: number, denominator: number): number {
  return (60 / bpm) * (4 / denominator);
}

export function tempoAt(anchor: Anchor, index: number): Tempo {
  const { start, pattern } = anchor;
  const beatInBar = index % pattern.numerator;
  const accent: Accent = pattern.accents[beatInBar] ?? 1;
  return {
    index,
    time: start + index * tempoPeriod(pattern.bpm, pattern.denominator),
    bar: Math.floor(index / pattern.numerator),
    beatInBar,
    accent,
  };
}

/** Instante a partir do qual a grade vale: `from` após um retime, senão `start`. */
function validFrom(anchor: Anchor): number {
  return anchor.from ?? anchor.start;
}

/** A grade sem a anterior: a grade anterior já não vale depois do próprio `from`. */
function segment(anchor: Anchor): Anchor {
  return {
    start: anchor.start,
    pattern: anchor.pattern,
    ...(anchor.from === undefined ? {} : { from: anchor.from }),
    ...(anchor.lastFlash === undefined ? {} : { lastFlash: anchor.lastFlash }),
  };
}

/** Corta as grades anteriores que já não valem desde `now`: a luz só consulta o que ainda vale. */
export function pruneAnchor(anchor: Anchor, now: number): Anchor {
  if (anchor.prev === undefined) return anchor;
  if (now >= validFrom(anchor)) return segment(anchor);
  return { ...segment(anchor), prev: pruneAnchor(anchor.prev, now) };
}

/** Grade que vale em `now`, ou `null` se nenhuma já começou (antes do início da primeira). */
export function gridAt(anchor: Anchor, now: number): Anchor | null {
  for (let grid: Anchor | undefined = anchor; grid !== undefined; grid = grid.prev) {
    if (now >= validFrom(grid)) return grid;
  }
  return null;
}

function indexIn(grid: Anchor, now: number): number {
  const period = tempoPeriod(grid.pattern.bpm, grid.pattern.denominator);
  return Math.floor((now - grid.start) / period + 1e-9);
}

/** Índice do tempo em andamento em `now` pela grade que vale então; -1 se nenhuma vale. */
export function tempoIndexAt(anchor: Anchor, now: number): number {
  const grid = gridAt(anchor, now);
  return grid === null ? -1 : indexIn(grid, now);
}

/** Tempo em andamento em `now` (com compasso e acento da grade que vale); `null` se nenhuma vale. */
export function tempoNow(anchor: Anchor, now: number): Tempo | null {
  const grid = gridAt(anchor, now);
  return grid === null ? null : tempoAt(grid, indexIn(grid, now));
}

export interface FlashPlan {
  everyTempo: boolean;
  /** Só com `everyTempo` falso: o tempo 1 pisca a cada `barEvery` compassos. */
  barEvery: number;
}

/**
 * Quais tempos piscam, no máximo 3 piscadas por segundo. Enquanto a taxa de tempos cabe, todo
 * tempo pisca; acima, só o tempo 1, a cada `k` compassos quando nem o compasso cabe.
 */
export function flashPlan(bpm: number, numerator: number, denominator: number): FlashPlan {
  const tempoRate = (bpm / 60) * (denominator / 4);
  if (tempoRate <= MAX_FLASHES_PER_SEC) return { everyTempo: true, barEvery: 1 };
  const barRate = tempoRate / numerator;
  return {
    everyTempo: false,
    barEvery: Math.max(1, Math.ceil(barRate / MAX_FLASHES_PER_SEC)),
  };
}

/** Intervalo mínimo entre duas piscadas emitidas, inclusive na troca de grade. */
const MIN_FLASH_GAP_SEC = 1 / MAX_FLASHES_PER_SEC;

/**
 * Tolerância do portão: no limite exato (180 BPM em 1/4, por exemplo) o tempo novo cai a
 * 1/3 s do último piscar, e o arredondamento do ponto flutuante apagaria um tempo legítimo.
 * 1 µs é bem menor que qualquer passo de amostragem, então não cria violação do limite.
 */
const FLASH_GATE_EPSILON_SEC = 1e-6;

function gridPlan(grid: Anchor): FlashPlan {
  return flashPlan(grid.pattern.bpm, grid.pattern.numerator, grid.pattern.denominator);
}

function tempoFlashes(plan: FlashPlan, tempo: Tempo): boolean {
  return plan.everyTempo || (tempo.beatInBar === 0 && tempo.bar % plan.barEvery === 0);
}

/** Primeiro instante em que a grade pode piscar: 1/MAX s depois do último piscar anterior. */
function flashGate(grid: Anchor): number {
  return grid.lastFlash === undefined
    ? -Infinity
    : grid.lastFlash + MIN_FLASH_GAP_SEC - FLASH_GATE_EPSILON_SEC;
}

/**
 * Tempo que pisca mais recente de `grid` antes de `before` e dentro da grade (desde `from`), ou
 * `null`. Só consulta o que a própria grade cobre: o resto fica com `lastFlash`.
 */
function latestFlashingBefore(grid: Anchor, before: number): number | null {
  const plan = gridPlan(grid);
  const from = validFrom(grid);
  const period = tempoPeriod(grid.pattern.bpm, grid.pattern.denominator);
  let index = Math.floor((before - grid.start) / period);
  while (index >= 0 && tempoAt(grid, index).time >= before) index -= 1;
  // um piscar se repete em até `numerator * barEvery` tempos: a busca para aí
  const steps = grid.pattern.numerator * plan.barEvery + 1;
  for (let step = 0; step < steps && index >= 0; step += 1, index -= 1) {
    const tempo = tempoAt(grid, index);
    if (tempo.time < from) return null;
    if (tempoFlashes(plan, tempo)) return tempo.time;
  }
  return null;
}

/** Último piscar emitido de `grid` (e da história anterior) estritamente antes de `at`. */
function lastEmittedBefore(grid: Anchor, at: number): number {
  const latest = latestFlashingBefore(grid, at);
  if (latest !== null && latest >= flashGate(grid)) return latest;
  return grid.lastFlash ?? -Infinity;
}

/**
 * Tempo em andamento em `now` se ele pisca (plano de piscadas e portão após o último piscar), ou
 * `null`. Quem decide se o tempo pisca é só esta função; o decaimento da luz fica por conta de quem
 * chama.
 */
function flashingTempoAt(anchor: Anchor, now: number): { grid: Anchor; tempo: Tempo } | null {
  const grid = gridAt(anchor, now);
  if (grid === null) return null;
  const tempo = tempoAt(grid, indexIn(grid, now));
  // a tolerância de `indexIn` pode trazer o tempo até 1e-9 período antes do seu instante: ainda não começou
  if (tempo.time > now) return null;
  if (!tempoFlashes(gridPlan(grid), tempo)) return null;
  // o tempo novo cai logo depois do último piscar da grade anterior: fica só sem luz (o clique segue)
  if (tempo.time < flashGate(grid)) return null;
  return { grid, tempo };
}

function anchorFlashLevel(anchor: Anchor, now: number): number {
  const flashing = flashingTempoAt(anchor, now);
  if (flashing === null) return 0;
  const { tempo } = flashing;
  const peak = tempo.accent === 3 ? STRONG_LEVEL : OTHER_LEVEL;
  return Math.max(0, 1 - (now - tempo.time) / FLASH_DECAY_SEC) * peak;
}

/**
 * O tempo em andamento em `now` pisca? Vale para o tempo inteiro (até o próximo), e não só no
 * decaimento de 120 ms: é o que os blocos de acento usam para "acender" a coluna da batida.
 */
export function beatFlashesNow(anchor: Anchor, now: number): boolean {
  return flashingTempoAt(anchor, now) !== null;
}

/**
 * O tempo em andamento em `now` leva o anel (marcador de posição)? Segue o mesmo plano de piscadas
 * (`flashPlan`), sem o portão e sem a chave de piscar: acima do limite só o tempo 1 ganha o anel.
 */
export function beatRingsNow(anchor: Anchor, now: number): boolean {
  const grid = gridAt(anchor, now);
  if (grid === null) return false;
  return tempoFlashes(gridPlan(grid), tempoAt(grid, indexIn(grid, now)));
}

export interface TempoScheduler {
  /** Tempos ainda não agendados que começam antes de `horizon`, em ordem. Os anteriores a `notBefore` são pulados. */
  takeUntil(horizon: number, notBefore?: number): Tempo[];
  /**
   * Novo padrão a partir do próximo tempo, sem parar. Mesmo compasso: o próximo tempo mantém o
   * instante e o período muda daí em diante. Compasso diferente: o próximo tempo vira o tempo 1.
   * Antes desse instante a luz segue a grade anterior (já agendada), sem piscar em tempo novo.
   */
  retime(pattern: Pattern): Anchor;
  anchor(): Anchor;
}

function createTempoScheduler(start: number, pattern: Pattern): TempoScheduler {
  let current: Anchor = { start, pattern };
  let next = 0;
  /** Último instante em que o motor olhou o relógio (tique): a luz nunca consulta antes dele. */
  let lastNow = -Infinity;
  return {
    takeUntil(horizon, notBefore = -Infinity) {
      if (notBefore > lastNow) lastNow = notBefore;
      const out: Tempo[] = [];
      while (tempoAt(current, next).time < horizon) {
        const tempo = tempoAt(current, next);
        if (tempo.time >= notBefore) out.push(tempo);
        next += 1;
      }
      return out;
    },
    retime(pattern) {
      const old = current.pattern;
      const at = current.start + next * tempoPeriod(old.bpm, old.denominator);
      const sameMeter =
        old.numerator === pattern.numerator && old.denominator === pattern.denominator;
      // Dois arrastes antes do mesmo instante: a grade atual nunca vale (vale desde `at`, como a nova),
      // então a anterior dela é que segue na cadeia, sem elo sombreado empilhado.
      const shadowed = current.from === at ? current.prev : undefined;
      const prev = pruneAnchor(shadowed ?? current, lastNow);
      // a grade sombra nunca piscou: vale o último piscar que já vinha da história
      const lastFlash = current.from === at ? current.lastFlash : lastEmittedBefore(current, at);
      if (sameMeter) {
        current = {
          start: at - next * tempoPeriod(pattern.bpm, pattern.denominator),
          pattern,
          from: at,
          prev,
          lastFlash,
        };
      } else {
        current = { start: at, pattern, from: at, prev, lastFlash };
        next = 0;
      }
      return current;
    },
    anchor: () => current,
  };
}

export function createBeatScheduler(start: number, pattern: Pattern): TempoScheduler {
  return createTempoScheduler(start, pattern);
}

export function flashLevel(anchor: Anchor, now: number): number {
  return anchorFlashLevel(anchor, now);
}
