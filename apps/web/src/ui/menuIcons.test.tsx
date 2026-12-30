import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TagIcon, TrashIcon, UnavailableIcon } from './menuIcons';

describe('TrashIcon', () => {
  it('é um SVG de 18 px escondido de leitores de tela, com traço na cor do texto', () => {
    const { container } = render(<TrashIcon />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('width')).toBe('18');
    expect(svg?.getAttribute('height')).toBe('18');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('stroke')).toBe('currentColor');
  });

  it('mantém o traço de 2 px da lixeira original de Funções (sem mudança visual)', () => {
    const { container } = render(<TrashIcon />);
    expect(container.querySelector('svg')?.getAttribute('stroke-width')).toBe('2');
  });
});

describe('UnavailableIcon', () => {
  it('é um SVG de 20 px escondido de leitores de tela, com traço na cor do texto', () => {
    const { container } = render(<UnavailableIcon />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('20');
    expect(svg?.getAttribute('height')).toBe('20');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('stroke')).toBe('currentColor');
    expect(svg?.getAttribute('stroke-width')).toBe('1.9');
  });

  it('desenha um calendário (um retângulo) com um X no meio (duas linhas diagonais)', () => {
    const { container } = render(<UnavailableIcon />);
    expect(container.querySelectorAll('rect')).toHaveLength(1);
    // 2 argolas + 1 divisória + 2 diagonais do X.
    expect(container.querySelectorAll('line')).toHaveLength(5);
  });

  it('o X do meio tem uma classe própria, para ficar em vermelho (--color-error), diferente do resto do ícone', () => {
    const { container } = render(<UnavailableIcon />);
    const xLines = container.querySelectorAll('line.unavailable-icon-x');
    expect(xLines).toHaveLength(2);
    // As outras 3 linhas (argolas e divisória) não levam a classe: só o X muda de cor.
    expect(container.querySelectorAll('line:not(.unavailable-icon-x)')).toHaveLength(3);
  });
});

describe('TagIcon', () => {
  it('é um SVG de 20 px escondido de leitores de tela, com traço na cor do texto e 1,9 px', () => {
    const { container } = render(<TagIcon />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('20');
    expect(svg?.getAttribute('height')).toBe('20');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('stroke')).toBe('currentColor');
    expect(svg?.getAttribute('stroke-width')).toBe('1.9');
  });

  it('desenha uma etiqueta (um path) com o furo (uma linha curta), não uma engrenagem', () => {
    const { container } = render(<TagIcon />);
    expect(container.querySelectorAll('path')).toHaveLength(1);
    expect(container.querySelectorAll('line')).toHaveLength(1);
    expect(container.querySelectorAll('circle')).toHaveLength(0);
  });
});
