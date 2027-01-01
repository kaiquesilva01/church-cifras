import { parseChord, semitonesBetween, transposeChord } from '@cifras/chords/src/chord';
import { KEY_OPTIONS, parseKey } from '@cifras/chords/src/keys';
import { createBell } from './bell';
import { startClick, type Click } from './click';
import { createPad } from './pad';
import { createSound } from './sound';

const BASE_KEY = 'G';
const SHEET_KEYS = ['G', 'A', 'C', 'D', 'E'];

function chordIn(chord: string, key: string): string {
  const from = parseKey(BASE_KEY)!;
  const to = parseKey(key)!;
  const parsed = parseChord(chord);
  return parsed ? transposeChord(parsed, semitonesBetween(from, to), to) : chord;
}

function keyRadios(
  group: HTMLElement,
  name: string,
  keys: readonly string[],
  onPick: (key: string) => void,
): void {
  for (const key of keys) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = key;
    input.checked = key === BASE_KEY;
    input.addEventListener('change', () => onPick(key));
    label.append(input, key);
    group.append(label);
  }
}

export interface Demo {
  /** Mostra uma função (0 a 4), sem mexer no foco. */
  show(index: number): void;
  setConfirmed(on: boolean): void;
  setRepeated(on: boolean): void;
  setKey(key: string): void;
  /** Para o metrônomo e o pad, se estiverem tocando. */
  silence(): void;
  /** O aviso do ensaio chegou: toca o sino, se a pessoa já liberou o som e não o desligou. */
  notify(): void;
  /** Acende um tempo sem som; ignorado enquanto o metrônomo toca. */
  lightBeat(beat: number): void;
}

/**
 * Liga o "culto de exemplo". Nada é gravado. `onPick` avisa que a pessoa escolheu uma função pelas abas
 * (a rolagem usa `show`, que não avisa).
 */
export function initDemo(onPick?: (index: number) => void, doc: Document = document): Demo {
  const byId = <T extends HTMLElement>(id: string): T => doc.getElementById(id) as T;

  // Só o que a pessoa faz é anunciado ao leitor de tela; o que a rolagem muda, não.
  const announce = (text: string): void => {
    byId('aviso').textContent = text;
  };

  // Um canal de som para tudo. Se o aparelho o interrompe, os botões voltam a dizer a verdade.
  const audio = createSound(() => {
    stop();
    stopPad();
    showSound(false);
  });

  // Metrônomo
  const play = byId<HTMLButtonElement>('tocar');
  const bpm = byId<HTMLInputElement>('bpm');
  const soundError = byId('som-erro');
  const beats = [...byId('tempos').children];
  let click: Click | null = null;
  // Cada toque ou parada invalida um início que ainda esteja esperando o som.
  let attempt = 0;

  const stop = (): void => {
    attempt += 1;
    click?.stop();
    click = null;
    play.textContent = 'Tocar com som';
    beats.forEach((el) => el.classList.remove('on'));
  };
  const start = async (): Promise<void> => {
    const mine = ++attempt;
    soundError.textContent = '';
    play.textContent = 'Parar';
    try {
      const started = await startClick(audio, Number(bpm.value), (beat) =>
        beats.forEach((el, i) => el.classList.toggle('on', i === beat)),
      );
      if (mine !== attempt) return started.stop();
      started.setBpm(Number(bpm.value));
      click = started;
    } catch {
      if (mine !== attempt) return;
      stop();
      soundError.textContent = 'O som não abriu. Toque de novo.';
    }
  };
  play.addEventListener('click', () => {
    if (play.textContent === 'Parar') stop();
    else void start();
  });
  bpm.addEventListener('input', () => {
    byId('bpm-valor').textContent = bpm.value;
    click?.setBpm(Number(bpm.value));
  });
  doc.addEventListener('visibilitychange', () => {
    if (!doc.hidden) return void audio.check();
    stop();
    stopPad();
  });

  // Pad: tocar num tom liga; no mesmo tom de novo, ou no botão, desliga.
  const pad = createPad(audio);
  const padButton = byId<HTMLButtonElement>('tocar-pad');
  const padError = byId('pad-erro');
  let padKey = '';
  const stopPad = (): void => {
    padKey = '';
    pad.stop();
    padButton.textContent = 'Tocar pad';
  };
  const playPad = async (key: string): Promise<void> => {
    padKey = key;
    padError.textContent = '';
    // Na internet lenta o trecho demora: sem isto, parece que o pad não funcionou.
    padButton.textContent = 'Carregando pad…';
    try {
      await pad.play(key);
      if (padKey === key) padButton.textContent = 'Parar pad';
    } catch {
      if (padKey !== key) return;
      stopPad();
      padError.textContent = 'O pad não abriu. Toque de novo.';
    }
  };
  padButton.addEventListener('click', () => {
    if (padKey) return stopPad();
    void playPad(doc.querySelector<HTMLInputElement>('#pads input:checked')!.value);
  });
  // `click`, e não `change`: vale também para o tom já marcado e para as setas do teclado.
  byId('pads').addEventListener('click', (event) => {
    if (!(event.target instanceof HTMLInputElement)) return;
    if (event.target.value === padKey) stopPad();
    else void playPad(event.target.value);
  });

  // Abas
  const tabs = [...doc.querySelectorAll<HTMLButtonElement>('#demo [role="tab"]')];
  const show = (tab: HTMLButtonElement): void => {
    if (tab.id !== 'aba-metronomo') stop();
    if (tab.id !== 'aba-pad') stopPad();
    for (const other of tabs) {
      const active = other === tab;
      other.setAttribute('aria-selected', String(active));
      other.tabIndex = active ? 0 : -1;
      byId(other.getAttribute('aria-controls')!).hidden = !active;
    }
  };
  const select = (tab: HTMLButtonElement, focus: boolean): void => {
    show(tab);
    if (focus) tab.focus({ preventScroll: true });
    onPick?.(tabs.indexOf(tab));
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', (event) => {
      const target = {
        ArrowRight: (i + 1) % tabs.length,
        ArrowDown: (i + 1) % tabs.length,
        ArrowUp: (i - 1 + tabs.length) % tabs.length,
        ArrowLeft: (i - 1 + tabs.length) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      select(tabs[target]!, true);
    });
  });

  // Escala
  const confirm = byId<HTMLButtonElement>('confirmar');
  const presence = byId('presenca');
  let confirmed = false;
  const setConfirmed = (on: boolean): void => {
    confirmed = on;
    presence.textContent = on ? 'Confirmado' : 'Pendente';
    presence.classList.toggle('pill--ok', on);
    confirm.textContent = on ? 'Desfazer confirmação' : 'Confirmar presença';
  };
  confirm.addEventListener('click', () => {
    setConfirmed(!confirmed);
    announce(`Sua presença: ${presence.textContent}`);
  });
  const repeat = byId<HTMLButtonElement>('repetir');
  const repeated = byId('repetidas');
  const setRepeated = (on: boolean): void => {
    repeat.setAttribute('aria-expanded', String(on));
    repeated.hidden = !on;
  };
  repeat.addEventListener('click', () => {
    setRepeated(Boolean(repeated.hidden));
    announce(repeated.hidden ? '' : repeated.lastElementChild!.textContent);
  });

  // Som do aviso: ligado por padrão, mas o navegador só o libera depois do primeiro toque na página.
  const bell = createBell(audio);
  const sound = byId<HTMLButtonElement>('sino');
  let soundWanted = true;
  const showSound = (on: boolean): void => sound.setAttribute('aria-pressed', String(on));
  // Tenta também ao soltar o dedo: no iPhone, tocar em texto comum não gera `click`, e, se o navegador
  // aceitar o fim de uma rolagem como toque, o som já sai liberado.
  const tryUnlock = (event: Event): void => {
    const target = event.target as Element;
    // O pad e o metrônomo abrem o próprio som no `click`.
    if (!soundWanted || target.closest?.('#sino, #pads, #tocar-pad, #tocar')) return;
    void bell.unlock().then((ok) => showSound(ok && soundWanted));
  };
  for (const type of ['touchend', 'pointerup', 'click', 'keydown']) {
    doc.addEventListener(type, tryUnlock, { passive: true });
  }
  sound.addEventListener('click', () => {
    soundWanted = sound.getAttribute('aria-pressed') !== 'true';
    if (!soundWanted) return showSound(false);
    void bell.unlock().then((ok) => {
      showSound(ok && soundWanted);
      if (ok && soundWanted) bell.ring();
    });
  });

  // Tom: a cifra manda no repertório, no pad e no resto da página.
  const chords = [...doc.querySelectorAll<HTMLElement>('#folha [data-chord]')];
  const showKey = (key: string): void => {
    doc.querySelectorAll('[data-key]').forEach((el) => (el.textContent = key));
    for (const el of chords) {
      el.textContent = chordIn(el.dataset.chord!, key);
      el.classList.remove('changed');
      void el.offsetWidth; // reinicia a animação
      el.classList.add('changed');
    }
    const pad = doc.querySelector<HTMLInputElement>(`#pads input[value="${key}"]`);
    if (pad) pad.checked = true;
    const tone = doc.querySelector<HTMLInputElement>(`#tons input[value="${key}"]`);
    if (tone) tone.checked = true;
  };
  keyRadios(byId('tons'), 'tom', SHEET_KEYS, (key) => {
    showKey(key);
    announce(`Tom: ${key}`);
  });
  keyRadios(byId('pads'), 'pad', KEY_OPTIONS.major, () => undefined);

  byId('abrir-cifra').addEventListener('click', () => select(byId('aba-cifra'), true));

  doc.documentElement.classList.add('ready');
  return {
    show: (index) => show(tabs[index]!),
    setConfirmed,
    setRepeated,
    setKey: showKey,
    notify: () => {
      if (soundWanted && !doc.hidden) bell.ring();
    },
    silence: () => {
      stop();
      stopPad();
    },
    lightBeat: (beat) => {
      if (play.textContent === 'Parar') return;
      beats.forEach((el, i) => el.classList.toggle('on', i === beat));
    },
  };
}
