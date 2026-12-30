import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrashIcon } from './menuIcons';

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
