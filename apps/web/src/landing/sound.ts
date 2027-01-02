import { requestPlaybackAudioSession } from '../audio/playbackSession';

const FIRST_TRY_MS = 1000;
const SECOND_TRY_MS = 2500;
const POLL_MS = 40;
/** Canal recém-aberto ainda pode estar esperando a liberação do navegador: não o troca à toa. */
const YOUNG_MS = 1000;

export interface Sound {
  /**
   * Abre (ou reaproveita) o canal. Chame dentro do toque, antes de qualquer `await`. `loud` é para o que a
   * pessoa mandou tocar: no iPhone, soa mesmo no modo silencioso, mas interrompe a música de outro app.
   */
  open(loud: boolean): AudioContext;
  /** Como `open(true)`, e só devolve o canal depois de ver o som andando. Refaz uma vez; depois, rejeita. */
  start(): Promise<AudioContext>;
  /** O canal atual, se estiver tocando. */
  live(): AudioContext | null;
  /** Confere se o canal não travou (ao voltar para a página, por exemplo). */
  check(): Promise<void>;
}

/** Espera o relógio do canal andar. No iPhone ele pode dizer "running" e estar parado. */
async function isMoving(ctx: AudioContext, limit: number): Promise<boolean> {
  const from = ctx.currentTime;
  const until = performance.now() + limit;
  while (performance.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    if (ctx.state === 'running' && ctx.currentTime > from) return true;
  }
  return false;
}

/**
 * Canal de som único da página. No iPhone, um canal interrompido (ligação, troca de app, tela bloqueada)
 * pode nunca mais voltar, e trocar o tipo da sessão com um canal aberto também o derruba: nos dois casos
 * o próximo toque abre outro. `onLost` avisa que o som parou sozinho.
 */
export function createSound(onLost: () => void): Sound {
  let ctx: AudioContext | null = null;
  let loudSession = false;
  let broken = false;
  let bornAt = 0;

  const lose = (which: AudioContext): void => {
    if (which !== ctx || broken) return;
    broken = true;
    onLost();
  };

  const open = (loud: boolean): AudioContext => {
    const usable =
      ctx &&
      !broken &&
      (loudSession || !loud) &&
      (ctx.state === 'running' || performance.now() - bornAt < YOUNG_MS);
    if (!ctx || !usable) {
      void ctx?.close().catch(() => undefined);
      if (loud || loudSession) requestPlaybackAudioSession();
      loudSession ||= loud;
      const fresh = new AudioContext();
      ctx = fresh;
      broken = false;
      bornAt = performance.now();
      let ran = false;
      fresh.onstatechange = () => {
        if (fresh.state === 'running') ran = true;
        else if (ran) lose(fresh);
      };
    }
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    return ctx;
  };

  return {
    open,
    async start() {
      const first = open(true);
      if (await isMoving(first, FIRST_TRY_MS)) return first;
      if (first === ctx) broken = true;
      const second = open(true);
      if (await isMoving(second, SECOND_TRY_MS)) return second;
      if (second === ctx) broken = true;
      throw new Error('audio-blocked');
    },
    live: () => (ctx && !broken && ctx.state === 'running' ? ctx : null),
    async check() {
      const current = ctx;
      if (current && !(await isMoving(current, FIRST_TRY_MS))) lose(current);
    },
  };
}
