import { parseChord, semitonesBetween, transposeChord } from '@cifras/chords/src/chord';
import { KEY_OPTIONS, parseKey } from '@cifras/chords/src/keys';
import { startClick, type Click } from './click';

const BASE_KEY = 'G';
const SHEET_KEYS = ['G', 'A', 'C', 'D', 'E'];

export function chordIn(chord: string, key: string): string {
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

/** Liga o "culto de exemplo". Nada é gravado. */
export function initDemo(doc: Document = document): void {
  const byId = <T extends HTMLElement>(id: string): T => doc.getElementById(id) as T;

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
      const started = await startClick(Number(bpm.value), (beat) =>
        beats.forEach((el, i) => el.classList.toggle('on', i === beat)),
      );
      if (mine !== attempt) return started.stop();
      started.setBpm(Number(bpm.value));
      click = started;
    } catch {
      if (mine !== attempt) return;
      stop();
      soundError.textContent = 'Não foi possível tocar o som neste aparelho.';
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
    if (doc.hidden) stop();
  });

  // Abas
  const tabs = [...doc.querySelectorAll<HTMLButtonElement>('#demo [role="tab"]')];
  const select = (tab: HTMLButtonElement, focus: boolean): void => {
    if (tab.id !== 'aba-metronomo') stop();
    for (const other of tabs) {
      const active = other === tab;
      other.setAttribute('aria-selected', String(active));
      other.tabIndex = active ? 0 : -1;
      byId(other.getAttribute('aria-controls')!).hidden = !active;
    }
    if (focus) tab.focus();
  };
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', (event) => {
      const target = {
        ArrowRight: (i + 1) % tabs.length,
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
  confirm.addEventListener('click', () => {
    const status = byId('presenca');
    const confirmed = status.textContent === 'Confirmada';
    status.textContent = confirmed ? 'Pendente' : 'Confirmada';
    status.className = confirmed ? 'muted' : 'ok';
    confirm.textContent = confirmed ? 'Confirmar presença' : 'Desfazer';
  });
  const repeat = byId<HTMLButtonElement>('repetir');
  repeat.addEventListener('click', () => {
    const open = repeat.getAttribute('aria-expanded') !== 'true';
    repeat.setAttribute('aria-expanded', String(open));
    byId('repetidas').textContent = open
      ? 'Mais 3 domingos com a mesma equipe: 14, 21 e 28. Davi não pode no dia 21 e fica fora só dele.'
      : '';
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
  };
  keyRadios(byId('tons'), 'tom', SHEET_KEYS, showKey);
  keyRadios(byId('pads'), 'pad', KEY_OPTIONS.major, () => undefined);

  byId('abrir-cifra').addEventListener('click', () => select(byId('aba-cifra'), true));

  doc.documentElement.classList.add('ready');
}
