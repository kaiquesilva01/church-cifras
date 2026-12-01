import { type KeyboardEvent, type PointerEvent, useEffect, useRef } from 'react';
import { DEG_PER_BPM_STEP, accumulate, wheelDeltaDeg, type WheelSample } from './jogMath';
import { BPM_MAX, BPM_MIN, clampBpm } from './pattern';

interface BpmWheelProps {
  bpm: number;
  onChange(next: number): void;
  /** Um clique mecânico por passo de BPM (quando "Clique mecânico" está ligado). */
  onDetent?(): void;
}

interface Gesture {
  last: WheelSample;
  remainder: number;
}

const TICKS = Array.from({ length: 48 }, (_, i) => i);

/** Raio do arco de progresso (em unidades do viewBox 100), logo dentro do anel de marcas. */
const ARC_R = 34;
const ARC_LENGTH = 2 * Math.PI * ARC_R;

export interface WheelProgress {
  /** Parte da faixa 40-240 já percorrida, de 0 a 1. */
  fraction: number;
  /** `stroke-dasharray` do arco: o trecho desenhado e o resto do círculo. */
  dasharray: string;
  circumference: number;
  dotX: number;
  dotY: number;
}

/**
 * Geometria do arco e da bolinha: começam no topo e andam no sentido horário, como o ponteiro
 * de um relógio. Função pura, sem re-render a cada toque.
 */
export function wheelProgress(bpm: number): WheelProgress {
  const fraction = (clampBpm(bpm) - BPM_MIN) / (BPM_MAX - BPM_MIN);
  const angle = -Math.PI / 2 + fraction * 2 * Math.PI;
  return {
    fraction,
    dasharray: `${fraction * ARC_LENGTH} ${ARC_LENGTH}`,
    circumference: ARC_LENGTH,
    dotX: 50 + ARC_R * Math.cos(angle),
    dotY: 50 + ARC_R * Math.sin(angle),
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
 * Roda giratória do BPM. O gesto gira o rotor pelo ref (sem re-render a cada toque) e só chama
 * `onChange` quando um passo inteiro se completa. Também responde ao teclado.
 */
export function BpmWheel({ bpm, onChange, onDetent }: BpmWheelProps) {
  const rotorRef = useRef<HTMLDivElement>(null);
  const bpmRef = useRef(bpm);
  const gesture = useRef<Gesture | null>(null);
  const deg = useRef(0);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  const paintRotor = (angle: number) => {
    if (rotorRef.current) rotorRef.current.style.transform = `rotate(${angle}deg)`;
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
      className="met-wheel"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onKeyDown={onKeyDown}
    >
      <div className="met-rotor" ref={rotorRef}>
        <svg className="met-ticks" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
          {TICKS.map((i) => (
            <line
              key={i}
              x1="50"
              y1="2"
              x2="50"
              y2={i % 4 === 0 ? 12 : 7}
              stroke="currentColor"
              strokeWidth={i % 4 === 0 ? 2 : 1}
              transform={`rotate(${i * 7.5} 50 50)`}
            />
          ))}
        </svg>
      </div>
      {/* Fora do rotor: o progresso não gira com o gesto. */}
      <svg className="met-progress" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <circle
          className="met-arc"
          cx="50"
          cy="50"
          r={ARC_R}
          strokeDasharray={progress.dasharray}
          transform="rotate(-90 50 50)"
        />
        <circle className="met-dot" cx={progress.dotX} cy={progress.dotY} r="3.5" />
      </svg>
    </div>
  );
}
