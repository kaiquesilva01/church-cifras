import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const uiDir = import.meta.dirname;
const css = readFileSync(resolve(uiDir, 'redesign-setlists.css'), 'utf8');
const screen49 = readFileSync(resolve(uiDir, '../setlists/SetlistNotFound.tsx'), 'utf8');

/** Declarações do primeiro seletor exato `.classe` (sem comentários). */
const ruleFor = (selector: string) =>
  new RegExp(`\\.${selector}\\s*{([^}]*)}`).exec(css.replace(/\/\*[\s\S]*?\*\//g, ''))?.[1] ?? '';

describe('tela 49 · corpo sem cartão (cascata)', () => {
  it('o corpo não tem borda nem fundo', () => {
    const rule = ruleFor('setlist-not-found-body');
    expect(rule).not.toMatch(/\bborder\b/);
    expect(rule).not.toMatch(/\bbackground\b/);
  });

  it('o corpo é uma coluna que alinha o conteúdo à esquerda (Paper, tela 49)', () => {
    const rule = ruleFor('setlist-not-found-body');
    expect(rule).toMatch(/display:\s*flex/);
    expect(rule).toMatch(/flex-direction:\s*column/);
    expect(rule).toMatch(/align-items:\s*flex-start/);
    expect(rule).toMatch(/text-align:\s*left/);
    expect(rule).not.toMatch(/text-align:\s*center/);
  });

  it('ícone com raio de 20 px', () => {
    expect(ruleFor('setlist-not-found-icon')).toMatch(/border-radius:\s*20px/);
  });

  it('espaçamentos: ícone→título 16 px, título→texto 8 px, texto→botão 28 px', () => {
    expect(ruleFor('setlist-not-found-icon')).toMatch(/margin-bottom:\s*16px/);
    expect(ruleFor('setlist-not-found h1')).toMatch(/margin:\s*0 0 8px/);
    expect(ruleFor('setlist-not-found p')).toMatch(/margin:\s*0 0 28px/);
  });

  it('o componente não combina o corpo com .empty-card', () => {
    expect(screen49).toContain('className="setlist-not-found-body"');
    expect(screen49).not.toMatch(/empty-card/);
  });
});

describe('modos, blocos de reprodução e aviso (#171)', () => {
  const stylesCss = readFileSync(resolve(uiDir, 'styles.css'), 'utf8');

  it('os seletores novos só usam tokens definidos em styles.css', () => {
    const defined = new Set([...stylesCss.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
    for (const match of css.matchAll(/var\((--[\w-]+)/g)) {
      const token = match[1] ?? '';
      // Variáveis de posição (ex.: `--v`, o percentual do trilho) são definidas pelo componente.
      if (!/^--(color|shadow)-/.test(token)) continue;
      expect(defined.has(token), token).toBe(true);
    }
  });

  it('o CSS novo não tem cor fixa', () => {
    const newRules = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(newRules).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('alvos de 44 px por ::after no botão do aviso e no ■ do bloco (o visual fica menor)', () => {
    expect(ruleFor('undo-toast-action')).toMatch(/height:\s*36px/);
    expect(ruleFor('undo-toast-action::after')).toMatch(/inset:\s*-4px 0/);
    expect(ruleFor('playback-block-stop')).toMatch(/width:\s*44px/);
    expect(ruleFor('playback-block-stop')).toMatch(/margin:\s*-4px/);
  });

  it('a pílula do tom tem 36 px de altura e alvo de 44 px pelo ::after (leitura e organizar)', () => {
    expect(ruleFor('setlist-item-key\\.btn')).toMatch(/height:\s*36px/);
    expect(ruleFor('setlist-item-key\\.btn')).toMatch(/min-height:\s*0/);
    expect(ruleFor('setlist-item-key\\.btn::after')).toMatch(/inset:\s*-4px 0/);
  });

  it('o aviso de falha é fixo, com raio 18 (não pílula) e borda de erro', () => {
    expect(ruleFor('setlist-alert')).toMatch(/position:\s*fixed/);
    expect(ruleFor('setlist-alert')).toMatch(/border-radius:\s*18px/);
    expect(ruleFor('setlist-alert')).toMatch(/border:\s*1px solid var\(--color-error\)/);
  });

  it('o aviso é fixo acima da área do botão flutuante', () => {
    expect(ruleFor('undo-toast')).toMatch(/position:\s*fixed/);
  });

  it('a tela guarda o espaço do botão flutuante no .setlist-page, sem o .list', () => {
    expect(ruleFor('setlist-page')).toMatch(/padding-bottom:\s*calc\(96px/);
    expect(css).not.toMatch(/\.list:has\(/);
  });

  it('o aviso não anima com movimento reduzido', () => {
    expect(css).toMatch(
      /prefers-reduced-motion:\s*reduce\)\s*{\s*\.undo-toast\s*{\s*transition:\s*none/,
    );
  });

  it('o bloco do pad (.pad-mini) sai do CSS, nos dois arquivos', () => {
    expect(css).not.toMatch(/\.pad-mini/);
    expect(stylesCss).not.toMatch(/\.pad-mini/);
  });

  it('o "−" de remover vence `.setlist-item .btn-icon`: fundo e ícone de erro', () => {
    // `.setlist-item .btn-icon` tem a mesma especificidade de dois seletores; o de remover precisa ser ≥ e vir depois.
    const rule = ruleFor('setlist-item \\.setlist-item-remove');
    expect(rule).toMatch(/color:\s*var\(--color-error\)/);
    expect(rule).toMatch(/border:\s*0/);
    // O disco de 28 px é o ::before, por baixo do ícone.
    expect(ruleFor('setlist-item \\.setlist-item-remove::before')).toMatch(
      /background:\s*var\(--color-error-soft\)/,
    );
    expect(css.indexOf('.setlist-item .setlist-item-remove')).toBeGreaterThan(
      css.indexOf('.setlist-item .btn-icon'),
    );
  });

  it('o botão Organizar alinha o ícone de setas e o texto na mesma linha', () => {
    const rule = ruleFor('setlist-organize');
    expect(rule).toMatch(/display:\s*inline-flex/);
    expect(rule).toMatch(/align-items:\s*center/);
  });
});
