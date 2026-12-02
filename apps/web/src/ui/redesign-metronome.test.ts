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

  it('has no loose beat light above the wheel (the accent blocks carry the beat)', () => {
    expect(code).not.toMatch(/\.met-light/);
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

  it('makes the wheel a 192 px square that ignores touch scrolling', () => {
    expect(body('.met-wheel')).toMatch(/touch-action:\s*none/);
    expect(body('.met-wheel')).toMatch(/width:\s*192px/);
    expect(body('.met-wheel')).toMatch(/height:\s*192px/);
  });

  it('sets the wheel row as 192 px high with the −/+ buttons at the edges', () => {
    expect(body('.met-wheel-row')).toMatch(/height:\s*192px/);
    expect(body('.met-wheel-row')).toMatch(/justify-content:\s*space-between/);
    expect(body('.met-wheel-row')).toMatch(/align-items:\s*center/);
  });

  it('paints the wheel in tokens: track and marks, the surface disc, the plate and the dimple', () => {
    expect(body('.met-track')).toMatch(/var\(--color-border-strong\)/);
    expect(body('.met-arc')).toMatch(/stroke:\s*var\(--color-accent\)/);
    expect(body('.met-dot')).toMatch(/fill:\s*var\(--color-accent\)/);
    expect(body('.met-disc')).toMatch(/var\(--color-surface\)/);
    expect(body('.met-plate')).toMatch(/var\(--color-elevated\)/);
    expect(body('.met-marks')).toMatch(/var\(--color-border\)/);
    expect(body('.met-dimple')).toMatch(/var\(--color-surface\)/);
    // tocando: a covinha ganha a cor de accent
    expect(body('.met-wheel.is-playing .met-dimple')).toMatch(/fill:\s*var\(--color-accent\)/);
    expect(body('.met-wheel.is-playing .met-dimple')).toMatch(/stroke:\s*var\(--color-accent\)/);
  });

  it('lays the top row as a 44 px line with the chip as a small pill, not a field', () => {
    expect(body('.met-top')).toMatch(/justify-content:\s*space-between/);
    expect(body('.met-top')).toMatch(/height:\s*44px/);
    const chip = body('.met-origin');
    expect(chip).not.toMatch(/flex:\s*1/);
    expect(chip).toMatch(/height:\s*28px/);
    expect(chip).toMatch(/padding-inline:\s*12px/);
    expect(chip).toMatch(/font-size:\s*12px/);
    expect(chip).toMatch(/font-weight:\s*700/);
    expect(chip).toMatch(/var\(--color-elevated\)/);
    expect(chip).toMatch(/border:\s*1px solid var\(--color-border-strong\)/);
    expect(chip).toMatch(/color:\s*var\(--color-text\)/);
    const cifra = body('.met-origin.is-cifra');
    expect(cifra).toMatch(/var\(--color-accent-soft\)/);
    expect(cifra).toMatch(/var\(--color-accent-border\)/);
    expect(cifra).toMatch(/color:\s*var\(--color-accent\)/);
  });

  it('draws the Preset pill without amber: elevated, strong border, 14 px label', () => {
    const preset = body('.met-preset-btn');
    expect(preset).toMatch(/var\(--color-elevated\)/);
    expect(preset).toMatch(/border:\s*1px solid var\(--color-border-strong\)/);
    expect(preset).toMatch(/color:\s*var\(--color-text\)/);
    expect(preset).toMatch(/font-size:\s*14px/);
    expect(preset).toMatch(/line-height:\s*18px/);
    expect(preset).toMatch(/border-radius:\s*999px/);
  });

  it('gives the Tap the 64 px height, the 1.5 px accent border and the spaced TAP capitals', () => {
    const tap = body('.met-trio .met-tap');
    expect(tap).toMatch(/height:\s*64px/);
    expect(tap).toMatch(/border-radius:\s*20px/);
    expect(tap).toMatch(/border:\s*1\.5px solid var\(--color-accent-border\)/);
    expect(tap).toMatch(/var\(--color-accent-soft\)/);
    expect(tap).toMatch(/font-size:\s*28px/);
    expect(tap).toMatch(/font-weight:\s*800/);
    expect(tap).toMatch(/letter-spacing:\s*0\.14em/);
    expect(tap).toMatch(/text-transform:\s*uppercase/);
    expect(body('.met-tap-hint')).toMatch(/var\(--color-muted\)/);
  });

  it('lays the trio in a 64 px row, 1:1:2, with 52 px cells for 4/4 and the subdivision', () => {
    expect(body('.met-trio')).toMatch(/grid-template-columns:\s*1fr 1fr 2fr/);
    expect(body('.met-trio')).toMatch(/gap:\s*10px/);
    expect(body('.met-trio')).toMatch(/height:\s*64px/);
    expect(body('.met-trio > button')).toMatch(/height:\s*52px/);
    expect(body('.met-trio > button')).toMatch(/border-radius:\s*18px/);
    expect(body('.met-trio > button')).toMatch(/border:\s*1px solid var\(--color-border-strong\)/);
    expect(body('.met-trio > button')).toMatch(/var\(--color-elevated\)/);
    expect(body('.met-trio > button')).toMatch(/font-size:\s*20px/);
    expect(body('.met-trio > button')).toMatch(/font-weight:\s*700/);
  });

  it('stacks the accent blocks and their hint with no gap, so the group is 60 px', () => {
    expect(body('.met-accent')).toMatch(/gap:\s*0/);
    expect(body('.met-blocks')).toMatch(/gap:\s*8px/);
  });

  it('draws the display as an 84 px column with the BPM number at 48 px and the "Usar da cifra" block', () => {
    expect(body('.met-display')).toMatch(/position:\s*relative/);
    expect(body('.met-display')).toMatch(/height:\s*84px/);
    expect(body('.met-bpm')).toMatch(/height:\s*84px/);
    expect(body('.met-bpm .met-value')).toMatch(/font-size:\s*48px/);
    expect(body('.met-bpm .met-value')).toMatch(/line-height:\s*50px/);
    expect(body('.met-bpm .met-value')).toMatch(/letter-spacing:\s*-0\.03em/);
    expect(body('.met-tempo')).toMatch(/font-size:\s*14px/);
    expect(body('.met-tempo')).toMatch(/line-height:\s*18px/);
    expect(body('.met-bpm-unit')).toMatch(/gap:\s*5px/);
    expect(body('.met-bpm-unit')).toMatch(/letter-spacing:\s*0\.12em/);
    const use = body('.met-use-song');
    expect(use).toMatch(/position:\s*absolute/);
    expect(use).toMatch(/right:\s*0/);
    expect(use).toMatch(/top:\s*20px/);
    expect(use).toMatch(/height:\s*44px/);
    expect(use).toMatch(/var\(--color-accent\)/);
  });

  it('keeps the panel at 350 px of content in 390 px (16 px of the Banda container + 4 px), so it fits without scrolling', () => {
    expect(body('.met-panel')).toMatch(/padding:\s*8px 4px/);
  });

  it('keeps the volume label and the slider inside the 56 px pill', () => {
    expect(body(".met-volume-body input[type='range']")).toMatch(/margin:\s*-6px 0 0/);
  });

  it('mutes the volume with the fill gone and the thumb in the muted token', () => {
    expect(code).toMatch(
      /\.met-volume-body\.is-muted input\[type='range'\]::-webkit-slider-thumb\s*\{[^}]*var\(--color-muted\)/,
    );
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

  it('hides the ring on a flashing beat with filled bars: there the bars are the marker', () => {
    const rule = body(
      ".met-block[data-current='true'][data-flash='true']:not([data-level='0']):not(:focus-visible)",
    );
    expect(rule).toMatch(/outline:\s*none/);
  });

  it('keeps the ring as a position marker when the beat does not flash or is muted', () => {
    expect(body(".met-block[data-current='true']")).toMatch(
      /outline:\s*2px solid var\(--color-accent\)/,
    );
    expect(code).not.toMatch(/\.met-block\[data-current='true'\]\[data-flash='true'\]\s*\{/);
  });

  it('rings the beat of the moment in the accent color, at offset 0, as a position marker', () => {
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
