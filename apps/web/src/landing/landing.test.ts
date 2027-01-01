import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, screen, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fillSite, LANDING_SITE, themeTokens } from '../../build/landing';
import { THEME_KEY } from '../lib/theme';
import { initDemo, type Demo } from './demo';
import { createPad, LOOP_S, loopStart, rateFor } from './pad';
import { createSound } from './sound';
import { stepAt } from './story';

const read = (file: string) => readFileSync(resolve(import.meta.dirname, file), 'utf8');
const source = read('../../conhecer/index.html');
const html = fillSite(source);
const css = read('landing.css');
const tab = (name: string) => screen.getByRole('tab', { name });

const onPick = vi.fn();
let demo: Demo;

beforeEach(() => {
  onPick.mockClear();
  document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(html)![1]!;
  demo = initDemo(onPick);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('página', () => {
  it('tem nome e endereço em um só lugar, e continua fora da busca', () => {
    expect(source).not.toContain(LANDING_SITE.brand);
    expect(source).not.toContain('louvor-hajaluz');
    expect(html).not.toContain('{{');
    expect(html).toContain('<meta name="robots" content="noindex" />');
  });

  it('usa o tema do app, sem cor solta', () => {
    expect(html).toContain(`'${THEME_KEY}'`);
    const tokens = themeTokens(read('../ui/styles.css'));
    expect(tokens).toContain(":root[data-theme='dark']");
    expect(tokens).not.toContain('.header');
    expect(tokens).toContain('.night {');
    expect(css).toContain('/* @theme-tokens */');
    const loose = css
      .split('\n')
      .filter(
        (line) => /#[0-9a-f]{3,8}\b/i.test(line) && !/^\s*--color-(field|paper|stage)/.test(line),
      );
    expect(loose).toEqual([]);
  });

  it('leva "Entrar" ao login e cada âncora a uma seção que existe', () => {
    for (const link of screen.getAllByRole('link', { name: 'Entrar' })) {
      expect(link).toHaveAttribute('href', '/login');
    }
    for (const link of document.querySelectorAll('a[href^="#"]')) {
      const id = link.getAttribute('href')!.slice(1);
      expect(document.getElementById(id), id).not.toBeNull();
    }
  });

  it('põe a repetição da escala em primeiro entre as tarefas que saem da rotina', () => {
    const first = document.querySelector('.pairs > div')!;
    expect(first).toHaveTextContent('Monte uma vez e repita.');
  });
});

describe('culto de exemplo', () => {
  it('abre em Escala e troca de função por toque e teclado', () => {
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Escala');
    fireEvent.click(tab('Pad'));
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Pad');
    fireEvent.keyDown(tab('Pad'), { key: 'ArrowRight' });
    expect(tab('Metrônomo')).toHaveFocus();
    fireEvent.keyDown(tab('Metrônomo'), { key: 'ArrowRight' });
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Escala');
    fireEvent.keyDown(tab('Escala'), { key: 'End' });
    expect(tab('Metrônomo')).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tab('Metrônomo'), { key: 'Home' });
    expect(tab('Escala')).toHaveAttribute('tabindex', '0');
  });

  it('confirma a presença e repete a escala', () => {
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar presença' }));
    expect(document.getElementById('presenca')).toHaveTextContent('Confirmado');
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer confirmação' }));
    expect(document.getElementById('presenca')).toHaveTextContent('Pendente');
    fireEvent.click(screen.getByRole('button', { name: 'Repetir nos próximos domingos' }));
    expect(document.getElementById('repetidas')).toBeVisible();
    expect(document.getElementById('aviso')).toHaveTextContent('Mesma equipe nos 4 domingos');
  });

  it('leva o tom da cifra ao repertório e ao pad', () => {
    fireEvent.click(tab('Repertório'));
    fireEvent.click(screen.getByRole('button', { name: /Abrir a cifra/ }));
    expect(tab('Cifra')).toHaveFocus();
    fireEvent.click(screen.getByRole('radio', { name: 'A' }));
    const sheet = document.getElementById('folha')!;
    expect([...sheet.querySelectorAll('[data-chord]')].map((el) => el.textContent)).toEqual([
      'A',
      'E/G#',
      'F#m',
      'D',
      'A',
      'E',
      'D',
      'A/C#',
      'Bm',
      'E',
      'F#m',
      'D',
    ]);
    fireEvent.click(tab('Pad'));
    const pad = screen.getByRole('tabpanel');
    expect(within(pad).getAllByRole('radio')).toHaveLength(12);
    expect(within(pad).getByRole('radio', { name: 'A' })).toBeChecked();
    fireEvent.click(tab('Repertório'));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('TomALuz no vale');
  });

  it('deixa a rolagem conduzir, sem anunciar nem calar o som por engano', () => {
    demo.show(2);
    demo.setKey('D');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Cifra');
    expect(screen.getByRole('radio', { name: 'D' })).toBeChecked();
    demo.show(0);
    demo.setConfirmed(true);
    demo.setRepeated(true);
    expect(document.getElementById('presenca')).toHaveTextContent('Confirmado');
    expect(document.getElementById('aviso')).toBeEmptyDOMElement();
    demo.lightBeat(2);
    expect([...document.getElementById('tempos')!.children].map((el) => el.className)).toEqual([
      '',
      '',
      'on',
      '',
    ]);
  });

  it('avisa qual função a pessoa escolheu, para a página ir até ela', () => {
    fireEvent.click(tab('Cifra'));
    demo.show(4);
    expect(onPick.mock.calls).toEqual([[2]]);
  });

  it('conta os passos de um capítulo pela rolagem, nos dois sentidos', () => {
    expect([0, 0.25, 0.6, 1, 0.1].map((p) => stepAt(p, [0.25, 0.55]))).toEqual([0, 1, 2, 2, 0]);
  });

  it('toca o sino do aviso só depois de um toque, e a pessoa pode desligar', async () => {
    const started = vi.fn();
    const node = () => ({
      connect: (next: unknown) => next,
      start: started,
      stop: vi.fn(),
      frequency: {},
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    });
    vi.stubGlobal(
      'AudioContext',
      class {
        state = 'suspended';
        currentTime = 0;
        resume = async () => void (this.state = 'running');
        createOscillator = node;
        createGain = node;
      },
    );
    demo.notify();
    expect(started).not.toHaveBeenCalled();

    demo.show(4);
    fireEvent.touchEnd(screen.getByRole('heading', { level: 1 }));
    const sound = screen.getByRole('button', { name: 'Som do aviso' });
    await vi.waitFor(() => expect(sound).toHaveAttribute('aria-pressed', 'true'));
    expect(started).not.toHaveBeenCalled();
    demo.notify();
    const once = started.mock.calls.length;
    expect(once).toBeGreaterThan(0);

    fireEvent.click(sound);
    expect(sound).toHaveAttribute('aria-pressed', 'false');
    demo.notify();
    expect(started).toHaveBeenCalledTimes(once);
  });

  it('afina o trecho do pad para os 12 tons, sem passar de 6 semitons', () => {
    expect(rateFor('F#')).toBe(1);
    expect(rateFor('C')).toBeCloseTo(2 ** (-6 / 12));
    expect(rateFor('B')).toBeCloseTo(2 ** (5 / 12));
  });

  it('emenda o laço do pad onde o fim se parece com o começo', () => {
    const rate = 1000;
    const loop = Math.round(LOOP_S * rate);
    const data = Float32Array.from({ length: loop + 500 }, (_, i) => (i < loop ? 0 : 0.5));
    data.fill(0, loop + 300, loop + 320);
    const start = Math.round(loopStart([data], rate) * rate);
    expect(start).toBeGreaterThanOrEqual(304);
    expect(start).toBeLessThanOrEqual(316);
  });

  it('o pad liga no tom tocado, para no botão e ao sair, e avisa se falhar', async () => {
    const stopped = vi.fn();
    const rates: { value: number }[] = [];
    const gain = {
      setValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
    };
    vi.stubGlobal(
      'AudioContext',
      class {
        state = 'running';
        get currentTime() {
          return performance.now() / 1000;
        }
        resume = () => Promise.resolve();
        close = () => Promise.resolve();
        createGain = () => ({ gain, connect: vi.fn() });
        createBufferSource = () => {
          const playbackRate = { value: 1 };
          rates.push(playbackRate);
          return { playbackRate, connect: (n: unknown) => n, start: vi.fn(), stop: stopped };
        };
      },
    );
    vi.stubGlobal(
      'OfflineAudioContext',
      class {
        decodeAudioData = () =>
          Promise.resolve({
            numberOfChannels: 1,
            sampleRate: 100,
            getChannelData: () => new Float32Array(2110),
          });
      },
    );
    const fetched = vi.fn().mockResolvedValueOnce({ ok: false });
    fetched.mockResolvedValue({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(1)) });
    vi.stubGlobal('fetch', fetched);

    fireEvent.click(tab('Pad'));
    const tone = (name: string) =>
      within(document.getElementById('pads')!).getByRole('radio', { name });
    expect(fetched).not.toHaveBeenCalled();
    fireEvent.click(tone('C'));
    expect(await screen.findByText('O pad não abriu. Toque de novo.')).toBeVisible();

    fireEvent.click(tone('C'));
    await vi.waitFor(() => expect(rates.at(-1)?.value).toBeCloseTo(rateFor('C')));
    fireEvent.click(await screen.findByRole('button', { name: 'Parar pad' }));
    expect(stopped).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Tocar pad' }));
    await vi.waitFor(() => expect(rates).toHaveLength(2));
    fireEvent.click(tab('Metrônomo'));
    expect(stopped).toHaveBeenCalledTimes(2);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  it('uma tentativa antiga do pad não derruba a nova', async () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        state = 'running';
        get currentTime() {
          return performance.now() / 1000;
        }
        resume = () => Promise.resolve();
        close = () => Promise.resolve();
      },
    );
    const fails: (() => void)[] = [];
    vi.stubGlobal(
      'fetch',
      () => new Promise((_r, reject) => void fails.push(() => reject(new Error()))),
    );
    const pad = createPad(createSound(() => undefined));
    const old = pad.play('A');
    pad.stop();
    const fresh = pad.play('A');
    fails[0]!();
    await expect(old).resolves.toBeUndefined();
    await expect(fresh).rejects.toThrow();
  });

  it('avisa quando o som não toca e volta ao estado inicial', async () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        state = 'suspended';
        currentTime = 0;
        resume = () => Promise.reject(new Error('blocked'));
        close = () => Promise.resolve();
      },
    );
    fireEvent.click(tab('Metrônomo'));
    fireEvent.click(screen.getByRole('button', { name: 'Tocar com som' }));
    expect(
      await screen.findByText('O som não abriu. Toque de novo.', {}, { timeout: 6000 }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tocar com som' })).toBeVisible();
  }, 10_000);

  it('para o som ao sair do metrônomo, mesmo se ele ainda estava começando', async () => {
    const clicks = vi.fn();
    const silenced = vi.fn();
    const node = () => ({
      connect: (next: unknown) => next,
      disconnect: silenced,
      start: clicks,
      stop: vi.fn(),
      frequency: {},
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    });
    vi.stubGlobal(
      'AudioContext',
      class {
        state = 'running';
        get currentTime() {
          return performance.now() / 1000;
        }
        resume = () => Promise.resolve();
        close = () => Promise.resolve();
        createOscillator = node;
        createGain = node;
      },
    );
    fireEvent.click(tab('Metrônomo'));
    fireEvent.click(screen.getByRole('button', { name: 'Tocar com som' }));
    fireEvent.click(tab('Escala'));
    await vi.waitFor(() => expect(silenced).toHaveBeenCalledTimes(1));

    fireEvent.click(tab('Metrônomo'));
    fireEvent.click(screen.getByRole('button', { name: 'Tocar com som' }));
    await vi.waitFor(() => expect(document.querySelector('#tempos .on')).not.toBeNull());
    expect(clicks).toHaveBeenCalled();
    fireEvent.click(tab('Escala'));
    expect(silenced).toHaveBeenCalledTimes(2);
    expect(document.querySelector('#tempos .on')).toBeNull();
  });
});
