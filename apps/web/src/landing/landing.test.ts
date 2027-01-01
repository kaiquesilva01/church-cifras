import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, screen, within } from '@testing-library/dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fillSite, LANDING_SITE, themeTokens } from '../../build/landing';
import { THEME_COLORS, THEME_KEY } from '../lib/theme';
import { chordIn, initDemo } from './demo';

const read = (file: string) => readFileSync(resolve(import.meta.dirname, file), 'utf8');
const source = read('../../conhecer/index.html');
const html = fillSite(source);
const css = read('landing.css');
const tab = (name: string) => screen.getByRole('tab', { name });

beforeEach(() => {
  document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(html)![1]!;
  initDemo();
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
    expect(html).toContain(`'${THEME_COLORS.dark}'`);
    const tokens = themeTokens(read('../ui/styles.css'));
    expect(tokens).toContain(":root[data-theme='dark']");
    expect(tokens).not.toContain('.header');
    expect(css).toContain('/* @theme-tokens */');
    const loose = css
      .split('\n')
      .filter((line) => /#[0-9a-f]{3,8}\b/i.test(line) && !/^\s*--color-(paper|ink)/.test(line));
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
    expect(document.getElementById('presenca')).toHaveTextContent('Confirmada');
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    expect(document.getElementById('presenca')).toHaveTextContent('Pendente');
    fireEvent.click(screen.getByRole('button', { name: 'Repetir nos domingos do mês' }));
    expect(document.getElementById('repetidas')).toHaveTextContent('Mais 3 domingos');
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
    ]);
    fireEvent.click(tab('Pad'));
    const pad = screen.getByRole('tabpanel');
    expect(within(pad).getAllByRole('radio')).toHaveLength(12);
    expect(within(pad).getByRole('radio', { name: 'A' })).toBeChecked();
    fireEvent.click(tab('Repertório'));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Luz no vale A');
  });

  it('transpõe o exemplo fixo da seção Cifras do mesmo jeito que o app', () => {
    expect(['G', 'D/F#'].map((chord) => chordIn(chord, 'A'))).toEqual(['A', 'E/G#']);
  });

  it('avisa quando o som não toca e volta ao estado inicial', async () => {
    vi.stubGlobal(
      'AudioContext',
      class {
        resume = () => Promise.reject(new Error('blocked'));
        close = () => Promise.resolve();
      },
    );
    fireEvent.click(tab('Metrônomo'));
    fireEvent.click(screen.getByRole('button', { name: 'Tocar com som' }));
    expect(await screen.findByText('Não foi possível tocar o som neste aparelho.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tocar com som' })).toBeVisible();
  });

  it('para o som ao sair do metrônomo, mesmo se ele ainda estava começando', async () => {
    let allow = (): void => undefined;
    const close = vi.fn(() => Promise.resolve());
    const node = () => ({
      connect: (next: unknown) => next,
      start: vi.fn(),
      stop: vi.fn(),
      frequency: {},
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
    });
    vi.stubGlobal(
      'AudioContext',
      class {
        currentTime = 0;
        resume = () => new Promise<void>((done) => (allow = done));
        createOscillator = node;
        createGain = node;
        close = close;
      },
    );
    fireEvent.click(tab('Metrônomo'));
    fireEvent.click(screen.getByRole('button', { name: 'Tocar com som' }));
    fireEvent.click(tab('Escala'));
    allow();
    await vi.waitFor(() => expect(close).toHaveBeenCalledTimes(1));

    fireEvent.click(tab('Metrônomo'));
    fireEvent.click(screen.getByRole('button', { name: 'Tocar com som' }));
    allow();
    await vi.waitFor(() => expect(document.querySelector('#tempos .on')).not.toBeNull());
    fireEvent.click(tab('Escala'));
    expect(close).toHaveBeenCalledTimes(2);
    expect(document.querySelector('#tempos .on')).toBeNull();
  });
});
