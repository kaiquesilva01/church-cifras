import type { Demo } from './demo';

/** Tela baixa (celular deitado, zoom alto): o celular preso não caberia, então a página fica corrida. */
const ROOM = '(min-height: 560px)';
/** Nunca mais de 3 piscadas por segundo, por mais rápido que a pessoa role. */
const MIN_BEAT_MS = 350;
const SHEET_KEYS = ['G', 'A', 'D', 'E'];

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** Em qual passo a rolagem está: quantos limites já foram atingidos. */
export const stepAt = (progress: number, limits: readonly number[]): number =>
  limits.filter((limit) => progress >= limit).length;

/** O que cada capítulo faz no celular, passo a passo. Rolar para cima desfaz. */
const SCENES: Record<string, { limits: number[]; apply(demo: Demo, step: number): void }> = {
  escala: {
    limits: [0.25, 0.55],
    apply(demo, step) {
      demo.setConfirmed(step >= 1);
      demo.setRepeated(step >= 2);
    },
  },
  repertorio: { limits: [0.12, 0.3, 0.48, 0.66], apply: () => undefined },
  cifra: {
    limits: [0.25, 0.5, 0.75],
    apply: (demo, step) => demo.setKey(SHEET_KEYS[step]!),
  },
  pad: { limits: [], apply: () => undefined },
  metronomo: { limits: [], apply: () => undefined },
};

/** Liga a rolagem à história. Devolve o atalho das abas para o capítulo de cada função. */
export function initStory(getDemo: () => Demo): { goTo(index: number): void } {
  const root = document.documentElement;
  const story = document.getElementById('historia')!;
  const chapters = [...story.querySelectorAll<HTMLElement>('.chapter')];
  const texts = chapters.map((chapter) => chapter.querySelector<HTMLElement>('.chapter__text')!);
  const lines = [...document.querySelectorAll<HTMLElement>('.pairs > div')];
  const chain = document.querySelector<HTMLElement>('.chain')!;
  const noAds = document.getElementById('sem-anuncio')!;
  const room = window.matchMedia(ROOM);

  // Frase "sem propaganda": acende palavra por palavra.
  const phrase = noAds.querySelector('h2')!;
  const words = phrase.textContent.trim().split(/\s+/);
  phrase.replaceChildren(
    ...words.flatMap((word) => {
      const span = document.createElement('span');
      span.textContent = word;
      return [span, ' '];
    }),
  );
  const wordSpans = [...phrase.children];

  let current = '';
  let shown = 0;
  let beat = -1;
  let beatAt = 0;

  const progressOf = (el: HTMLElement): number => {
    const box = el.getBoundingClientRect();
    return clamp(-box.top / Math.max(1, box.height - window.innerHeight));
  };

  const updateStory = (): void => {
    const middle = window.innerHeight / 2;
    let index = 0;
    chapters.forEach((chapter, i) => {
      if (chapter.getBoundingClientRect().top <= middle) index = i;
    });
    const chapter = chapters[index]!;
    const scene = chapter.dataset.scene!;
    const progress = progressOf(chapter);
    story.style.setProperty('--rise', String(index === 0 ? progress : 1));
    story.style.setProperty('--p', progress.toFixed(3));

    const rules = SCENES[scene];
    const step = rules ? stepAt(progress, rules.limits) : 0;
    const key = `${index}:${step}`;
    if (key !== current) {
      const entered = index !== shown;
      current = key;
      story.dataset.scene = scene;
      story.dataset.step = String(step);
      if (entered) {
        shown = index;
        chapters.forEach((other) => other.classList.toggle('is-active', other === chapter));
        getDemo().show(Math.max(0, index - 1));
      }
      rules?.apply(getDemo(), step);
    }
    if (scene === 'metronomo') {
      const next = Math.floor(progress * 16) % 4;
      if (next !== beat && performance.now() - beatAt >= MIN_BEAT_MS) {
        beat = next;
        beatAt = performance.now();
        getDemo().lightBeat(beat);
      }
    }
  };

  const updateRest = (): void => {
    const line = window.innerHeight * 0.72;
    for (const el of lines) el.classList.toggle('is-done', el.getBoundingClientRect().top < line);
    const box = chain.getBoundingClientRect();
    chain.style.setProperty('--p', clamp((line - box.top) / Math.max(1, box.height)).toFixed(3));
    const lit = progressOf(noAds) * 1.25 * wordSpans.length;
    wordSpans.forEach((span, i) => span.classList.toggle('is-lit', i < lit || i === 0));
  };

  let queued = false;
  const update = (): void => {
    queued = false;
    if (room.matches) updateStory();
    updateRest();
  };
  const request = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };

  /** No celular o aparelho sobe de baixo do texto do topo até debaixo do texto do capítulo mais alto. */
  const measure = (): void => {
    // Não zera o passo: a barra do navegador muda a altura a toda hora e desfaria a escolha da pessoa.
    root.classList.toggle('pinned', room.matches);
    if (room.matches) {
      // O texto fica preso no topo da tela, então a altura dele é onde ele termina.
      const bottom = (text: HTMLElement): number => text.offsetHeight;
      story.style.setProperty('--from', `${bottom(texts[0]!) + 12}px`);
      story.style.setProperty('--to', `${Math.max(...texts.slice(1).map(bottom)) + 12}px`);
    }
    request();
  };

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', measure);
  void document.fonts?.ready.then(measure);
  measure();

  return {
    goTo(index) {
      if (!room.matches) return;
      const top = chapters[index + 1]!.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: Math.ceil(top), behavior: 'instant' });
    },
  };
}
