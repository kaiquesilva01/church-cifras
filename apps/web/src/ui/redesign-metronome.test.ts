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

  it('gives the reset a 44 px round box and the play a 56 px circle', () => {
    expect(body('.met-reset')).toMatch(/width:\s*44px/);
    expect(body('.met-reset')).toMatch(/height:\s*44px/);
    expect(body('.met-reset')).toMatch(/var\(--color-border-strong\)/);
    expect(body('.met-play')).toMatch(/width:\s*56px/);
    expect(body('.met-play')).toMatch(/height:\s*56px/);
    expect(body('.met-play')).toMatch(/var\(--color-accent\)/);
  });

  it('paints the pause circle in the error soft token with a 40% error border', () => {
    expect(body('.met-play.is-stop')).toMatch(/background:\s*var\(--color-error-soft\)/);
    expect(body('.met-play.is-stop')).toMatch(/color:\s*var\(--color-error\)/);
    expect(body('.met-play.is-stop')).toMatch(/color-mix\(in srgb, var\(--color-error\) 40%/);
  });

  it('stacks three bars per block in a 40 px column, filled from the bottom', () => {
    expect(body('.met-block')).toMatch(/width:\s*66px/);
    expect(body('.met-block')).toMatch(/min-height:\s*44px/);
    expect(body('.met-block')).toMatch(/display:\s*flex/);
    expect(body('.met-block')).toMatch(/justify-content:\s*center/);
    expect(body('.met-bars')).toMatch(/height:\s*40px/);
    expect(body('.met-bars')).toMatch(/gap:\s*2px/);
    expect(body('.met-bars')).toMatch(/flex-direction:\s*column-reverse/);
    expect(body('.met-bar')).toMatch(/flex:\s*1 1 0/);
    expect(body('.met-bar')).toMatch(/border-radius:\s*4px/);
    expect(body('.met-bar')).toMatch(/var\(--color-border\)/);
  });

  it('lays the blocks out in a centered, wrapping row with 8 px gaps', () => {
    expect(body('.met-blocks')).toMatch(/display:\s*flex/);
    expect(body('.met-blocks')).toMatch(/gap:\s*8px/);
    expect(body('.met-blocks')).toMatch(/justify-content:\s*center/);
    expect(body('.met-blocks')).toMatch(/flex-wrap:\s*wrap/);
  });

  it('fills a resting bar with the elevated token and the strong border, and leaves empty bars clear', () => {
    expect(body('.met-bar.is-on')).toMatch(/background:\s*var\(--color-elevated\)/);
    expect(body('.met-bar.is-on')).toMatch(/border-color:\s*var\(--color-border-strong\)/);
    expect(body('.met-bar')).toMatch(/background:\s*transparent/);
    expect(code).not.toMatch(/\.met-block\.is-(forte|medio|normal|mudo)\s*\{/);
  });

  it('lights the filled bars of the beat that flashes in the accent color', () => {
    expect(body(".met-block[data-flash='true'] .met-bar.is-on")).toMatch(
      /background:\s*var\(--color-accent\)/,
    );
    expect(body(".met-block[data-flash='true'] .met-bar.is-on")).toMatch(
      /border-color:\s*var\(--color-accent\)/,
    );
  });

  it('rings the beat of the moment in the accent color, flashing or not, at offset 0', () => {
    const rule = body(".met-block[data-current='true']");
    expect(rule).toMatch(/outline:\s*2px solid var\(--color-accent\)/);
    expect(rule).toMatch(/outline-offset:\s*0/);
    expect(rule).toMatch(/border-radius:\s*7px/);
    expect(rule).not.toMatch(/filter|brightness/);
    expect(code).not.toMatch(/data-current='true'\]:not/);
  });

  it('draws the focus of a block at offset 2px, in the global focus color, above the beat ring', () => {
    const focus = body('.met-blocks .met-block:focus-visible');
    expect(focus).toMatch(/outline:\s*2px solid var\(--color-accent\)/);
    expect(focus).toMatch(/outline-offset:\s*2px/);
    // a especificidade do foco (classe + classe + pseudo-classe) passa a do anel (classe + atributo)
    const specificity = (selector: string) =>
      (selector.match(/\.[\w-]+|\[[^\]]+\]|:[\w-]+/g) ?? []).length;
    expect(specificity('.met-blocks .met-block:focus-visible')).toBeGreaterThan(
      specificity(".met-block[data-current='true']"),
    );
  });

  it('is 60 px wide in the compasso sheet', () => {
    expect(body('.met-compasso-sheet .met-block')).toMatch(/width:\s*60px/);
  });

  it('sets the hint and the compasso caption in the type scale of the spec', () => {
    expect(body('.met-hint')).toMatch(/font-size:\s*12px/);
    expect(body('.met-hint')).toMatch(/line-height:\s*16px/);
    expect(body('.met-hint')).toMatch(/text-align:\s*center/);
    expect(body('.met-accent-label')).toMatch(/font-size:\s*11px/);
    expect(body('.met-accent-label')).toMatch(/letter-spacing:\s*0\.08em/);
    expect(body('.met-accent-label')).toMatch(/text-transform:\s*uppercase/);
    expect(body('.met-accent-label')).toMatch(/var\(--color-muted\)/);
  });

  it('sets the dock as a 56 px flex row with 10 px gaps', () => {
    expect(body('.met-dock')).toMatch(/display:\s*flex/);
    expect(body('.met-dock')).toMatch(/gap:\s*10px/);
    expect(body('.met-dock')).toMatch(/height:\s*56px/);
  });

  it('draws the volume pill at 56 px with 16 px side padding and a strong border', () => {
    const pill = body('.met-volume-pill');
    expect(pill).toMatch(/flex:\s*1/);
    expect(pill).toMatch(/height:\s*56px/);
    expect(pill).toMatch(/padding-inline:\s*16px/);
    expect(pill).toMatch(/gap:\s*12px/);
    expect(pill).toMatch(/border-radius:\s*999px/);
    expect(pill).toMatch(/var\(--color-elevated\)/);
    expect(pill).toMatch(/var\(--color-border-strong\)/);
  });

  it('gives the mute icon a 44 px area with negative side margins, and the "···" 56 px', () => {
    expect(body('.met-mute')).toMatch(/width:\s*44px/);
    expect(body('.met-mute')).toMatch(/height:\s*44px/);
    expect(body('.met-mute')).toMatch(/margin-inline:\s*-12px -12px/);
    expect(body('.met-more')).toMatch(/width:\s*56px/);
    expect(body('.met-more')).toMatch(/height:\s*56px/);
  });

  it('draws the volume track 6 px high in the bg token and the thumb 18 px in accent', () => {
    expect(code).toMatch(
      /\.met-volume-body input\[type='range'\]::-webkit-slider-runnable-track\s*\{[^}]*height:\s*6px/,
    );
    expect(code).toMatch(/::-webkit-slider-thumb\s*\{[^}]*width:\s*18px[^}]*height:\s*18px/);
    expect(code).toMatch(/::-webkit-slider-thumb\s*\{[^}]*var\(--color-accent\)/);
  });

  it('shows the preset pill at 44 px with a 24 px text circle and 14 px label', () => {
    expect(body('.met-preset-btn')).toMatch(/height:\s*44px/);
    expect(body('.met-preset-btn')).toMatch(/padding-left:\s*10px/);
    expect(body('.met-preset-btn')).toMatch(/padding-right:\s*16px/);
    expect(body('.met-preset-btn')).toMatch(/gap:\s*8px/);
    expect(body('.met-preset-plus')).toMatch(/width:\s*24px/);
    expect(body('.met-preset-plus')).toMatch(/var\(--color-text\)/);
    expect(body('.met-plus')).toMatch(/var\(--color-bg\)/);
    expect(body('.met-plus')).toMatch(/stroke-width:\s*3\.2/);
  });

  it('draws the delete icon as a 44 px target in the error token', () => {
    expect(body('.met-trash')).toMatch(/width:\s*44px/);
    expect(body('.met-trash')).toMatch(/height:\s*44px/);
    expect(body('.met-trash')).toMatch(/var\(--color-error\)/);
  });

  it('sets the drum neighbours at 18 px muted and the current value at 26 px with a 46 px pill', () => {
    expect(body('.met-drum-prev')).toMatch(/font-size:\s*18px/);
    expect(body('.met-drum-next')).toMatch(/font-size:\s*18px/);
    expect(body('.met-drum-prev')).toMatch(/var\(--color-muted\)/);
    expect(body('.met-drum-value')).toMatch(/font-size:\s*26px/);
    expect(body('.met-drum-value')).toMatch(/font-weight:\s*700/);
    expect(body('.met-drum-value')).toMatch(/height:\s*46px/);
    expect(body('.met-drum-value::before')).toMatch(/inset:\s*0/);
    expect(body('.met-drum-value::before')).toMatch(/var\(--color-elevated\)/);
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
