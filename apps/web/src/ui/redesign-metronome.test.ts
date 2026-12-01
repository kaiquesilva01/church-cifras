import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const uiDir = import.meta.dirname;
const css = readFileSync(resolve(uiDir, 'redesign-metronome.css'), 'utf8');
const main = readFileSync(resolve(uiDir, '../main.tsx'), 'utf8');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

// jsdom has no layout nor media queries: these guard the Banda tabs, the metronome panel and the
// sheets. Only color tokens (no hex), no CSS animation on the beat light, 44 px targets.
function body(selector: string, source = code): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|\\n|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(source);
  return match?.[1] ?? '';
}

describe('redesign-metronome.css (issue 166)', () => {
  it('uses only color tokens (no hex colors in the code)', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('never animates or transitions the beat light', () => {
    expect(body('.met-light')).not.toMatch(/transition|animation/);
    expect(code).not.toMatch(/\.met-light[^{]*\{[^}]*(transition|animation)/);
  });

  it('sizes the beat light at 12 px and rests it at .35', () => {
    expect(body('.met-light')).toMatch(/width:\s*12px/);
    expect(body('.met-light')).toMatch(/height:\s*12px/);
    expect(body('.met-light')).toMatch(/opacity:\s*0\.35/);
  });

  it('hides the beat light under reduced motion', () => {
    const at = code.indexOf('prefers-reduced-motion: reduce');
    expect(at).toBeGreaterThan(-1);
    expect(code.slice(at)).toMatch(/\.met-light\s*\{\s*display:\s*none;?\s*\}/);
  });

  it('draws the switch as a 52x30 track with a knob, in accent when on', () => {
    expect(body('.met-switch-track')).toMatch(/width:\s*52px/);
    expect(body('.met-switch-track')).toMatch(/height:\s*30px/);
    expect(body('.met-switch-track')).toMatch(/border-radius:\s*999px/);
    expect(body('.met-switch-track')).toMatch(/var\(--color-border-strong\)/);
    expect(body(".met-switch[aria-checked='true'] .met-switch-track")).toMatch(
      /background:\s*var\(--color-accent\)/,
    );
    expect(body('.met-switch-knob')).toMatch(/var\(--color-text\)/);
    expect(body(".met-switch[aria-checked='true'] .met-switch-knob")).toMatch(
      /var\(--color-on-accent\)/,
    );
    expect(body(".met-switch[aria-checked='true'] .met-switch-knob")).toMatch(/translateX\(22px\)/);
  });

  it('moves the switch knob with a short transform and color transition only', () => {
    expect(body('.met-switch-track')).not.toMatch(/transition:\s*all/);
    expect(body('.met-switch-knob')).not.toMatch(/transition:\s*all/);
    expect(body('.met-switch-knob')).toMatch(/transition:\s*transform\s+\d+ms/);
  });

  it('turns the switch transition off under reduced motion', () => {
    const at = code.indexOf('prefers-reduced-motion: reduce');
    expect(code.slice(at)).toMatch(/\.met-switch-track\s*\{\s*transition:\s*none;?\s*\}/);
    expect(code.slice(at)).toMatch(/\.met-switch-knob\s*\{\s*transition:\s*none;?\s*\}/);
  });

  it('makes the wheel ignore touch scrolling', () => {
    expect(body('.met-wheel')).toMatch(/touch-action:\s*none/);
    expect(body('.met-wheel')).toMatch(/aspect-ratio:\s*1/);
  });

  it('gives the tabs, blocks and options a 44 px minimum target', () => {
    for (const selector of [
      '.met-block',
      '.banda-tab',
      '.met-option',
      '.met-switch',
      '.met-bpm',
      '.met-preset-btn',
      '.met-use-song',
    ]) {
      expect(body(selector), selector).toMatch(/min-height:\s*44px/);
    }
  });

  it('gives the round and dock buttons a 44 px box or the 64 px play', () => {
    expect(body('.met-reset')).toMatch(/width:\s*44px/);
    expect(body('.met-reset')).toMatch(/height:\s*44px/);
    expect(body('.met-play')).toMatch(/min-height:\s*64px/);
  });

  it('paints the strong block with the accent and the muted one without fill', () => {
    expect(body('.met-block.is-forte')).toMatch(/background:\s*var\(--color-accent\)/);
    expect(body('.met-block.is-forte')).toMatch(/color:\s*var\(--color-on-accent\)/);
    expect(body('.met-block.is-mudo')).toMatch(/background:\s*transparent/);
    expect(body('.met-block.is-mudo')).toMatch(/border-color:\s*var\(--color-border-strong\)/);
  });

  it('outlines the current block with a 2 px text-colored ring and no brightness change', () => {
    const rule = body(".met-block[data-current='true']");
    expect(rule).toMatch(/2px solid var\(--color-text\)|outline:\s*2px solid var\(--color-text\)/);
    expect(rule).not.toMatch(/filter|brightness/);
  });

  it('marks the play button in the error color while stopping', () => {
    expect(body('.met-play.is-stop')).toMatch(/var\(--color-error\)/);
    expect(body(".met-play[aria-busy='true']")).toMatch(/opacity:\s*0\.6/);
  });

  it('shows the error with soft error colors and wraps the text', () => {
    expect(body('.met-error')).toMatch(/var\(--color-error-soft\)/);
    expect(body('.met-error')).toMatch(/var\(--color-error\)/);
    expect(body('.met-error')).toMatch(/white-space:\s*normal/);
  });

  it('highlights the selected option with accent colors', () => {
    expect(body('.met-option.is-selected')).toMatch(/var\(--color-accent-soft\)/);
    expect(body('.met-option.is-selected')).toMatch(/var\(--color-accent-text\)/);
  });

  it('draws the Banda tabs with the pill and the selected surface', () => {
    expect(body('.banda-tabs')).toMatch(/var\(--color-elevated\)/);
    expect(body('.banda-tabs')).toMatch(/border-radius:\s*999px/);
    expect(body(".banda-tab[aria-selected='true']")).toMatch(/var\(--color-surface\)/);
    expect(body(".banda-tab[aria-selected='true']")).toMatch(/font-weight:\s*700/);
    expect(body('.banda-tab-dot')).toMatch(/var\(--color-success\)/);
    expect(body('.banda-tab-dot')).toMatch(/width:\s*8px/);
  });

  it('is imported in main.tsx right after the ministries stylesheet', () => {
    const ministries = main.indexOf("import './ui/redesign-ministries.css';");
    const metronome = main.indexOf("import './ui/redesign-metronome.css';");
    expect(ministries).toBeGreaterThan(-1);
    expect(metronome).toBe(main.indexOf('\n', ministries) + 1);
  });

  it('removes the issue 160 block from redesign.css', () => {
    const redesign = readFileSync(resolve(uiDir, 'redesign.css'), 'utf8');
    expect(redesign).not.toContain('Metrônomo na aba Banda (issue 160)');
    expect(redesign).not.toContain('.met-card');
  });
});
