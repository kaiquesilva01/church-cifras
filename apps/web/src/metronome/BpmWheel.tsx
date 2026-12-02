import { type KeyboardEvent, type PointerEvent, useEffect, useRef } from 'react';
import { DEG_PER_BPM_STEP, accumulate, wheelDeltaDeg, type WheelSample } from './jogMath';
import { BPM_MAX, BPM_MIN, clampBpm } from './pattern';

interface BpmWheelProps {
  bpm: number;
  onChange(next: number): void;
  /** Um clique mecânico por passo de BPM (quando "Clique mecânico" está ligado). */
  onDetent?(): void;
  /** Tocando: a covinha do prato ganha a cor de accent. */
  playing?: boolean;
}

interface Gesture {
  last: WheelSample;
  remainder: number;
}

/** Lado do viewBox do SVG da roda (192 unidades, 192 px na tela). */
const VIEW = 192;
const CENTER = 96;
/** Raio do arco de valor e do trilho, por fora do disco. */
const ARC_R = 90;
/** Ângulo do início do arco, do topo no sentido horário: 225° é o canto inferior esquerdo. */
const START_DEG = 225;
/** A faixa inteira ocupa 270°, deixando a folga embaixo. */
const SWEEP_DEG = 270;

function pointAt(deg: number): { x: number; y: number } {
  const theta = (deg * Math.PI) / 180;
  return { x: CENTER + ARC_R * Math.sin(theta), y: CENTER - ARC_R * Math.cos(theta) };
}

const START = pointAt(START_DEG);
const START_D = `M ${START.x.toFixed(2)} ${START.y.toFixed(2)}`;
const TRACK_END = pointAt(START_DEG + SWEEP_DEG);
/** Trilho: o arco inteiro de 270°, por fora, em `--color-border-strong`. */
const TRACK_D = `${START_D} A ${ARC_R} ${ARC_R} 0 1 1 ${TRACK_END.x.toFixed(2)} ${TRACK_END.y.toFixed(2)}`;

export interface WheelProgress {
  /** Parte da faixa 40-240 já percorrida, de 0 a 1. */
  fraction: number;
  /** Ângulo percorrido pelo arco de valor, em graus (0 a 270). */
  sweep: number;
  /** Atributo `d` do arco de valor, do início até a bolinha. */
  arc: string;
  dotX: number;
  dotY: number;
}

/**
 * Geometria do arco e da bolinha: começam embaixo à esquerda e andam no sentido horário, como o
 * ponteiro de um relógio. Função pura, sem re-render a cada toque.
 */
export function wheelProgress(bpm: number): WheelProgress {
  const fraction = (clampBpm(bpm) - BPM_MIN) / (BPM_MAX - BPM_MIN);
  const sweep = fraction * SWEEP_DEG;
  const dot = pointAt(START_DEG + sweep);
  const large = sweep > 180 ? 1 : 0;
  return {
    fraction,
    sweep,
    dotX: dot.x,
    dotY: dot.y,
    arc: `${START_D} A ${ARC_R} ${ARC_R} 0 ${large} 1 ${dot.x.toFixed(2)} ${dot.y.toFixed(2)}`,
  };
}

function sampleAt(el: HTMLElement, e: PointerEvent<HTMLElement>): WheelSample {
  const rect = el.getBoundingClientRect();
  return {
    x: e.clientX,
    y: e.clientY,
    cx: rect.left + rect.width / 2,
    cy: rect.top + rect.height / 2,
  };
}

/**
 * Roda giratória do BPM: um SVG de 192 unidades (trilho, arco de valor, disco, prato, marcas e
 * covinha). Só as marcas e a covinha giram com o gesto (pelo ref, sem re-render a cada toque); o
 * arco acompanha o BPM. Só chama `onChange` quando um passo inteiro se completa. Também responde ao
 * teclado.
 */
export function BpmWheel({ bpm, onChange, onDetent, playing = false }: BpmWheelProps) {
  const rotorRef = useRef<SVGGElement>(null);
  const bpmRef = useRef(bpm);
  const gesture = useRef<Gesture | null>(null);
  const deg = useRef(0);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  const paintRotor = (angle: number) => {
    rotorRef.current?.setAttribute('transform', `rotate(${angle} ${CENTER} ${CENTER})`);
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.setPointerCapture?.(e.pointerId);
    gesture.current = { last: sampleAt(el, e), remainder: 0 };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g) return;
    const next = sampleAt(e.currentTarget, e);
    const delta = wheelDeltaDeg(g.last, next);
    g.last = next;
    deg.current += delta;
    paintRotor(deg.current);
    const { steps, remainder } = accumulate(g.remainder, delta, DEG_PER_BPM_STEP);
    g.remainder = remainder;
    if (steps !== 0) {
      const target = clampBpm(bpmRef.current + steps);
      if (target !== bpmRef.current) {
        bpmRef.current = target;
        onChange(target);
        onDetent?.();
      }
    }
  };

  const endGesture = () => {
    gesture.current = null;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const big = e.shiftKey ? 10 : 1;
    let delta: number;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') delta = big;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') delta = -big;
    else return;
    e.preventDefault();
    const next = clampBpm(bpm + delta);
    // No limite a seta não muda nada: sem onChange (a origem não vira Manual) e sem clique.
    if (next === bpm) return;
    onChange(next);
    onDetent?.();
  };

  const progress = wheelProgress(bpm);

  return (
    <div
      role="slider"
      aria-label="Ajustar o BPM"
      aria-valuemin={BPM_MIN}
      aria-valuemax={BPM_MAX}
      aria-valuenow={bpm}
      aria-valuetext={`${bpm} BPM`}
      tabIndex={0}
      className={playing ? 'met-wheel is-playing' : 'met-wheel'}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onKeyDown={onKeyDown}
    >
      <svg className="met-svg" viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true" focusable="false">
        <path className="met-track" d={TRACK_D} />
        <path className="met-arc" d={progress.arc} />
        <circle className="met-dot" cx={progress.dotX} cy={progress.dotY} r="6" />
        <circle className="met-disc" cx={CENTER} cy={CENTER} r="76" />
        <circle className="met-plate" cx={CENTER} cy={CENTER} r="46" />
        {/* Marcas e covinha giram com o gesto; o arco e o disco não. */}
        <g ref={rotorRef} className="met-rotor">
          <circle
            className="met-marks"
            cx={CENTER}
            cy={CENTER}
            r="66"
            fill="none"
            strokeWidth="8"
            strokeDasharray="1.6 7.04"
          />
          <circle className="met-dimple" cx={CENTER} cy="62" r="9" />
        </g>
      </svg>
    </div>
  );
}
