import type { Demo } from './demo';

/** Tela baixa (celular deitado, zoom alto): o celular preso não caberia, então a página fica corrida. */
const ROOM = '(min-height: 560px)';
/** Nunca mais de 3 piscadas por segundo, por mais rápido que a pessoa role. */
const MIN_BEAT_MS = 350;
const SHEET_KEYS = ['G', 'A', 'D', 'E'];

/**
 * Onde o toque numa aba para dentro do capítulo: com a demonstração já montada e os controles à vista.
 * Longe da borda: no começo exato, rolar um pouco para cima sairia do capítulo e calaria o pad.
 */
const LANDINGS = [0, 0.6, 0.1, 0.75, 0.9];

const clamp = (value: number): number => Math.min(1, Math.max(0, value));

/** Em qual passo a rolagem está: quantos limites já foram atingidos. */
export const stepAt = (progress: number, limits: readonly number[]): number =>
  limits.filter((limit) => progress >= limit).length;

/** O que cada capítulo faz no celular, passo a passo. Rolar para cima desfaz. */
const SCENES: Record<
  string,
  { limits: number[]; apply(demo: Demo, step: number, before: number): void }
> = {
  escala: {
    // Presença; depois os quatro domingos, um a um.
    limits: [0.08, 0.24, 0.36, 0.48, 0.6],
    apply(demo, step) {
      demo.setConfirmed(step >= 1);
      demo.setRepeated(step >= 2);
    },
  },
  repertorio: {
    limits: [0.06, 0.22, 0.38],
    apply: () => undefined,
  },
  cifra: {
    limits: [0.2, 0.45, 0.7],
    apply: (demo, step) => demo.setKey(SHEET_KEYS[step]!),
  },
  pad: { limits: [], apply: () => undefined },
  metronomo: {
    // O aviso só vem depois do pad: o toque num tom é o que libera o som do sino.
    // Depois ele sai, para não cobrir os tempos nem os controles. Ao voltar (passo 2 para 1), não toca de novo.
    limits: [0.12, 0.6],
    apply(demo, step, before) {
      if (step === 1 && before < 1) demo.notify();
    },
  },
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
  const pin = story.querySelector<HTMLElement>('.pin')!;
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

  const demoBox = document.getElementById('demo')!;
  const pads = document.getElementById('pads')!;
  const wide = window.matchMedia('(min-width: 1024px)');
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  let current = '';
  let shown = 0;
  let beat = -1;
  let beatAt = 0;
  /** Posição do aparelho no topo: 0 = embaixo do texto (ou inclinado), 1 = no lugar. */
  let rise = -1;
  /** Quanto a tela do aparelho já rolou por dentro, para mostrar o que não coube. */
  let pan = 0;
  let panTo = 0;
  let hiddenPart = 0;
  /** Foco do teclado num controle que não coube: mostra-o até a pessoa rolar de novo. */
  let held: { y: number; pan: number } | null = null;
  let riseTo = 0;
  let from = 0;
  let to = 0;

  // Medidas guardadas: rolar só lê `scrollY`, sem obrigar o navegador a refazer o layout a cada quadro.
  interface Span {
    top: number;
    height: number;
  }
  let view = 1;
  let spans: Span[] = [];
  let lineTops: number[] = [];
  let chainSpan: Span = { top: 0, height: 1 };
  let noAdsSpan: Span = { top: 0, height: 1 };

  const progressOf = (span: Span, y: number): number =>
    clamp((y - span.top) / Math.max(1, span.height - view));

  const moveDemo = (): void => {
    if (!room.matches || (wide.matches && calm.matches)) {
      demoBox.style.transform = '';
      return;
    }
    const left = 1 - rise;
    demoBox.style.transform = wide.matches
      ? `rotateY(${left * -24}deg) rotateX(${left * 10}deg) rotateZ(${left * 3}deg)`
      : `translate3d(0, ${to + (from - to) * left}px, 0)`;
  };

  const panels = [...demoBox.querySelectorAll<HTMLElement>('.panel')];
  const phone = demoBox.querySelector<HTMLElement>('.phone')!;
  const notice = demoBox.querySelector<HTMLElement>('.push')!;
  const activePanel = (): HTMLElement => panels[Math.max(0, shown - 1)]!;
  const measurePanel = (): void => {
    const end = wide.matches
      ? phone.clientHeight
      : Math.min(phone.clientHeight, window.innerHeight - to - phone.offsetTop);
    const panel = activePanel();
    hiddenPart = Math.max(0, panel.offsetTop + panel.offsetHeight + 20 - end);
  };

  const updateStory = (y: number): void => {
    let index = 0;
    spans.forEach((span, i) => {
      if (span.top <= y + 1) index = i;
    });
    const chapter = chapters[index]!;
    const scene = chapter.dataset.scene!;
    const progress = progressOf(spans[index]!, y);
    riseTo = index === 0 ? progress : 1;
    if (held && Math.abs(y - held.y) > 40) held = null;
    panTo = index === 0 ? 0 : (held?.pan ?? clamp((progress - 0.3) / 0.6));

    const rules = SCENES[scene];
    const step = rules ? stepAt(progress, rules.limits) : 0;
    const key = `${index}:${step}`;
    if (key !== current) {
      const entered = index !== shown;
      const before = entered ? -1 : Number(story.dataset.step);
      current = key;
      story.dataset.scene = scene;
      story.dataset.step = String(step);
      if (entered) {
        activePanel().style.translate = '';
        notice.style.translate = '';
        pan = 0;
        held = null;
        panTo = clamp((progress - 0.3) / 0.6) * Number(index > 0);
        shown = index;
        chapters.forEach((other) => other.classList.toggle('is-active', other === chapter));
        getDemo().show(Math.max(0, index - 1));
      }
      rules?.apply(getDemo(), step, before);
      measurePanel();
    }
    if (scene === 'pad') pads.style.setProperty('--glow', progress.toFixed(2));
    if (scene === 'metronomo') {
      const next = Math.floor(progress * 16) % 4;
      if (next !== beat && performance.now() - beatAt >= MIN_BEAT_MS) {
        beat = next;
        beatAt = performance.now();
        getDemo().lightBeat(beat);
      }
    }
  };

  const updateRest = (y: number): void => {
    const line = y + view * 0.72;
    lines.forEach((el, i) => el.classList.toggle('is-done', lineTops[i]! < line));
    if (y + view > chainSpan.top && y < chainSpan.top + chainSpan.height) {
      chain.style.setProperty(
        '--p',
        clamp((line - chainSpan.top) / Math.max(1, chainSpan.height)).toFixed(3),
      );
    }
    const lit = progressOf(noAdsSpan, y) * 1.25 * wordSpans.length;
    wordSpans.forEach((span, i) => span.classList.toggle('is-lit', i < lit || i === 0));
  };

  let queued = false;
  let lastFrame = 0;
  let lastY = window.scrollY;
  const request = (): void => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(update);
  };
  function update(now: number): void {
    queued = false;
    // Pelo tempo, não pelo número de quadros: num aparelho lento o movimento não se arrasta.
    const ease = 1 - Math.exp(-Math.min(100, Math.max(16, now - lastFrame)) / 65);
    lastFrame = now;
    const y = window.scrollY;
    lastY = y;
    if (room.matches) {
      updateStory(y);
      // O aparelho persegue a rolagem em vez de saltar junto com cada toque da roda do mouse.
      const gap = riseTo - rise;
      if (gap !== 0) {
        const settle = rise < 0 || calm.matches || Math.abs(gap) < 0.002;
        rise = settle ? riseTo : rise + gap * ease;
        moveDemo();
        if (!settle) request();
      }
      const panGap = panTo * hiddenPart - pan;
      if (panGap !== 0) {
        const settle = calm.matches || Math.abs(panGap) < 0.5;
        pan += settle ? panGap : panGap * ease;
        activePanel().style.translate = `0 ${-pan}px`;
        notice.style.translate = `0 ${pan}px`; // o aviso fica no topo da tela, como no celular
        if (!settle) request();
      }
    }
    updateRest(y);
  }

  const measure = (): void => {
    // Não zera o passo: a barra do navegador muda a altura a toda hora e desfaria a escolha da pessoa.
    root.classList.toggle('pinned', room.matches);
    if (!room.matches) {
      pan = 0;
      held = null;
      [...panels, notice].forEach((el) => (el.style.translate = ''));
    }
    const y = window.scrollY;
    const spanOf = (el: Element): Span => {
      const box = el.getBoundingClientRect();
      return { top: box.top + y, height: box.height };
    };
    // A altura da área presa não muda com a barra do navegador; a da janela, sim.
    view = room.matches ? pin.offsetHeight : window.innerHeight;
    spans = chapters.map(spanOf);
    lineTops = lines.map((el) => spanOf(el).top);
    chainSpan = spanOf(chain);
    noAdsSpan = spanOf(noAds);
    // No celular o aparelho sobe de baixo do texto do topo até debaixo do texto do capítulo mais alto.
    from = texts[0]!.offsetHeight + 12;
    to = Math.max(...texts.slice(1).map((text) => text.offsetHeight)) + 12;
    moveDemo();
    measurePanel();
    request();
  };

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', measure);
  demoBox.addEventListener('focusin', (event) => {
    const control = event.target as HTMLElement;
    const panel = activePanel();
    if (!room.matches || !panel.contains(control) || !control.matches(':focus-visible')) return;
    // Para mostrar o controle, o navegador rola a página, e a história andaria sozinha: volta ao ponto de antes.
    // Só quando a pessoa já estava no celular; vindo de outra parte da página, a rolagem é necessária.
    if (demoBox.contains(event.relatedTarget as Node | null)) {
      window.scrollTo({ top: lastY, behavior: 'instant' });
    }
    if (control === panel) return;
    const box = control.getBoundingClientRect();
    const frame = phone.getBoundingClientRect();
    const below = box.bottom + 20 - Math.min(frame.bottom, window.innerHeight);
    const above = box.top - 20 - frame.top;
    const move = below > 0 ? below : Math.min(0, above);
    if (move === 0 || hiddenPart === 0) return;
    held = { y: window.scrollY, pan: clamp((pan + move) / hiddenPart) };
    request();
  });
  // O metrônomo e o pad não seguem tocando depois que a demonstração sai da tela.
  new IntersectionObserver(([entry]) => {
    if (!entry!.isIntersecting) getDemo().silence();
  }).observe(demoBox);
  // Abrir uma pergunta ou trocar a fonte muda a altura da página.
  new ResizeObserver(measure).observe(document.body);
  void document.fonts?.ready.then(measure);
  measure();

  return {
    goTo(index) {
      if (!room.matches) return;
      const span = spans[index + 1]!;
      const top = span.top + LANDINGS[index]! * (span.height - view);
      window.scrollTo({ top: Math.ceil(top), behavior: 'instant' });
    },
  };
}
