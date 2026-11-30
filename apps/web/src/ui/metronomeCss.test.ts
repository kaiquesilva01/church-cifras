import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, 'redesign-cifra.css'), 'utf8');
const section = css.slice(css.indexOf('/* Andamento (issue 159)'));

// jsdom has no layout nor media queries: these guard the CSS of the BPM pill, the metronome and
// the beat light. Only color tokens are allowed (no hex) and the light never animates by CSS.
describe('andamento css (#159)', () => {
  it('has the Andamento block', () => {
    expect(css).toContain('/* Andamento (issue 159)');
  });

  it('sizes the beat light at 12 px', () => {
    const rule = section.slice(section.indexOf('.metronome-light {'));
    const body = rule.slice(0, rule.indexOf('}'));
    expect(body).toMatch(/width:\s*12px/);
    expect(body).toMatch(/height:\s*12px/);
  });

  it('has no transition or animation (the light is driven by the audio clock)', () => {
    expect(section).not.toMatch(/transition/);
    expect(section).not.toMatch(/animation/);
  });

  it('uses no hex colors (comments aside, they cite the issue as #159)', () => {
    const code = section.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('paints the BPM pill with the elevated token', () => {
    const rule = section.slice(section.indexOf('.bpm-pill {'));
    expect(rule.slice(0, rule.indexOf('}'))).toMatch(/var\(--color-elevated\)/);
  });

  it('hides the light and shows the static beats under reduced motion', () => {
    const media = section.slice(section.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(media).toMatch(/\.metronome-light\s*{\s*display:\s*none;?\s*}/);
    expect(media).toMatch(/\.metronome-beats\s*{\s*display:\s*inline-flex;?\s*}/);
  });
});
