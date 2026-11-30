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

  // Corpo da primeira regra cujo seletor é exatamente `selector {` dentro da seção.
  const body = (selector: string): string => {
    const start = section.indexOf(`${selector} {`);
    if (start < 0) return '';
    return section.slice(start, section.indexOf('}', start));
  };

  it('lets the control box dissolve so the volume panel wraps into the bar', () => {
    expect(body('.metronome-control')).toMatch(/display:\s*contents/);
  });

  it('puts the volume panel on its own row, before the bar buttons', () => {
    const panel = body('.metronome-panel');
    expect(panel).toMatch(/flex-basis:\s*100%/);
    expect(panel).toMatch(/order:\s*-1/);
    expect(panel).toMatch(/min-width:\s*0/);
  });

  it('draws the VOLUME label at 11 px, uppercase, in the muted token', () => {
    const label = body('.metronome-volume-label');
    expect(label).toMatch(/font-size:\s*11px/);
    expect(label).toMatch(/text-transform:\s*uppercase/);
    expect(label).toMatch(/var\(--color-muted\)/);
  });

  it('gives the error retry button a 44 px touch target in the error token', () => {
    const rule = section.slice(section.indexOf('.metronome-retry {'));
    const body = rule.slice(0, rule.indexOf('}'));
    expect(body).toMatch(/min-height:\s*44px/);
    expect(body).toMatch(/var\(--color-error\)/);
  });

  it('gives the volume slider a 44 px touch height and the accent color, like the pad', () => {
    const slider = body(`.metronome-control input[type='range']`);
    expect(slider).toMatch(/min-height:\s*44px/);
    expect(slider).toMatch(/accent-color:\s*var\(--color-accent\)/);
  });

  it('draws "Remover BPM" as a borderless text button in the error token', () => {
    const remove = body('.bpm-sheet-remove');
    expect(remove).toMatch(/border:\s*0/);
    expect(remove).toMatch(/background:\s*none/);
    expect(remove).toMatch(/color:\s*var\(--color-error\)/);
  });

  it('sets the BPM field in bold monospace', () => {
    const field = body('.bpm-stepper .input');
    expect(field).toMatch(/font-family:\s*ui-monospace/);
    expect(field).toMatch(/font-weight:\s*700/);
  });
});
