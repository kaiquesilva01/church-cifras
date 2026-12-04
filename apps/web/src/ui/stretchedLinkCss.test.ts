import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, 'redesign-setlists.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
/**
 * Bloco da regra cujo seletor termina em `lastSelector` (o texto inclui o ` {`).
 * Sem regex: seletores com `:has()` e espaços são literais.
 */
const block = (lastSelector: string): string => {
  const start = css.indexOf(lastSelector);
  expect(start, lastSelector).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf('}', start));
};

describe('cartão clicável (stretched link)', () => {
  it('o ::after cobre o li inteiro e recebe o raio do cartão, não o do a', () => {
    expect(block('.stretched-link::after {')).toMatch(/position:\s*absolute;\s*inset:\s*0/);
    expect(block('.setlist-card .stretched-link::after {')).toMatch(/border-radius:\s*24px/);
    // A linha não tem raio: o ::after cobre a linha inteira dentro da lista com overflow clip.
    expect(block('.setlist-item .stretched-link::after {')).toMatch(/border-radius:\s*0/);
    expect(block('.next-culto .list-card .stretched-link::after {')).toMatch(
      /border-radius:\s*var\(--radius\)/,
    );
  });

  it('o cartão e a linha são posicionados; a linha não tem ancestral posicionado', () => {
    expect(css).toMatch(
      /\.setlist-card,\s*\.setlist-item,\s*\.next-culto \.list-card \{\s*position:\s*relative;/,
    );
    expect(block('.setlist-item-main {')).not.toMatch(/position:/);
  });

  it('os controles de quem edita ficam por cima do link', () => {
    expect(block('.setlist-item .btn {')).toMatch(/position:\s*relative;\s*z-index:\s*1/);
  });

  it('o toque não mostra a caixa azul padrão no link', () => {
    expect(block('.stretched-link {')).toMatch(/-webkit-tap-highlight-color:\s*transparent/);
  });

  it('foco no cartão inteiro: anel âmbar no li e nenhum anel no link', () => {
    expect(block('.setlist-card:has(.setlist-row:focus-visible) {')).toMatch(
      /outline:\s*2px solid var\(--color-accent\);\s*outline-offset:\s*2px/,
    );
    expect(block('.setlist-item:has(.setlist-item-link:focus-visible) {')).toMatch(
      /outline:\s*2px solid var\(--color-accent\);\s*outline-offset:\s*-2px/,
    );
    expect(block('.next-culto .list-card:has(.setlist-row:focus-visible) {')).toMatch(
      /outline:\s*2px solid var\(--color-accent\)/,
    );
    expect(
      block('.setlist-card:has(.setlist-row:focus-visible) .setlist-row:focus-visible {'),
    ).toMatch(/outline:\s*none/);
    expect(
      block(
        '.setlist-item:has(.setlist-item-link:focus-visible) .setlist-item-link:focus-visible {',
      ),
    ).toMatch(/outline:\s*none/);
    expect(
      block('.next-culto .list-card:has(.setlist-row:focus-visible) .setlist-row:focus-visible {'),
    ).toMatch(/outline:\s*none/);
  });

  it('pressionado no cartão inteiro: fundo --color-elevated', () => {
    expect(block('.setlist-card:has(.setlist-row:active) {')).toMatch(
      /background:\s*var\(--color-elevated\)/,
    );
    expect(block('.setlist-item:has(.setlist-item-link:active) {')).toMatch(
      /background:\s*var\(--color-elevated\)/,
    );
  });

  it('o Próximo culto não tem fundo ao toque: mantém o âmbar do cartão', () => {
    expect(css).not.toContain('.next-culto .list-card:has(.setlist-row:active)');
  });
});
