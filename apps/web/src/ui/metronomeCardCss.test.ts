import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, 'redesign.css'), 'utf8');
const start = css.indexOf('/* Metrônomo na aba Banda (issue 160)');
const section = start < 0 ? '' : css.slice(start, css.indexOf('.pad-label {', start));

// jsdom has no layout nor media queries: these guard the metronome card of the Banda tab.
describe('metronome card css (#160)', () => {
  it('has the Banda metronome block after the pad volume', () => {
    expect(start).toBeGreaterThan(css.indexOf(".pad-volume input[type='range']::-moz-range-thumb"));
  });

  const body = (selector: string): string => {
    const at = section.indexOf(`${selector} {`);
    return at < 0 ? '' : section.slice(at, section.indexOf('}', at));
  };

  it('sizes the beat light at 12 px inside a 40 px box', () => {
    expect(body('.met-light')).toMatch(/width:\s*12px/);
    expect(body('.met-light')).toMatch(/height:\s*12px/);
    expect(body('.met-box')).toMatch(/width:\s*40px/);
  });

  it('rests the light at .35 (off, no BPM, loading); the script overrides it only while on', () => {
    expect(body('.met-light')).toMatch(/opacity:\s*0\.35/);
    expect(body('.met-light')).not.toMatch(/opacity:\s*0[;\s]/);
  });

  it('dims the Ligar button while it is loading (aria-busy)', () => {
    expect(body(".met-toggle[aria-busy='true']")).toMatch(/opacity:\s*0\.6/);
  });

  it('gives the Ligar/Parar button a 44 px touch target', () => {
    expect(body('.met-toggle')).toMatch(/min-height:\s*44px/);
  });

  it('sizes the card to its content (44 row + 12 gap + 30 volume + 28 padding + 2 border = 116)', () => {
    const card = body('.met-card');
    expect(card).toMatch(/height:\s*auto/);
    expect(card).toMatch(/min-height:\s*116px/);
    expect(section).not.toMatch(/cartão do pad \(112 px\)/);
  });

  it('wraps the error message instead of truncating it', () => {
    const error = body('.met-error');
    expect(error).toMatch(/white-space:\s*normal/);
    expect(error).not.toMatch(/nowrap/);
    expect(error).not.toMatch(/ellipsis/);
    expect(error).toMatch(/overflow:\s*visible/);
  });

  it('paints the error icon box in the error-soft token and the dot in the error token', () => {
    expect(body('.met-box.is-error')).toMatch(/background:\s*var\(--color-error-soft\)/);
    expect(body('.met-box.is-error .met-light')).toMatch(/background:\s*var\(--color-error\)/);
  });

  it('has no transition or animation (the light follows the audio clock)', () => {
    expect(section).not.toMatch(/transition/);
    expect(section).not.toMatch(/animation/);
  });

  it('uses no hex colors (comments aside)', () => {
    const code = section.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('hides the light under reduced motion', () => {
    const media = section.slice(section.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(media).toMatch(/\.met-light\s*{\s*display:\s*none;?\s*}/);
  });
});
