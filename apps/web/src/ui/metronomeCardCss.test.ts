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

  it('gives the Ligar/Parar button a 44 px touch target', () => {
    expect(body('.met-toggle')).toMatch(/min-height:\s*44px/);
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
