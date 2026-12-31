import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const base = readFileSync(resolve(import.meta.dirname, 'styles.css'), 'utf8');
const forms = readFileSync(resolve(import.meta.dirname, 'redesign-forms.css'), 'utf8');

// Só a regra com o seletor exato: `{` logo depois dele, então .dialog-head não pega .dialog-head-row.
const rule = (css: string, selector: string): string => {
  const start = css.indexOf(`\n${selector} {`);
  return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
};

// jsdom não tem layout: o scroll real é conferido no e2e; aqui fica o CSS que o torna possível.
describe('add-song sheet css', () => {
  it('lets the dialog scroll as one, with no list scrolling inside it', () => {
    expect(rule(base, '.add-song-list')).not.toMatch(/max-height|overflow-y/);
  });

  it('keeps the header (title, ×, search and filters) at the top while the dialog scrolls', () => {
    const head = rule(forms, '.dialog-head');
    expect(head).toMatch(/position:\s*sticky/);
    expect(head).toMatch(/top:\s*0/);
    expect(head).toMatch(/margin:\s*0 -20px/);
    expect(head).toMatch(/background:\s*var\(--color-surface\)/);
  });

  it('cancels the dialog own top padding instead of a negative margin on the sticky header, which cut the first result (#182)', () => {
    expect(rule(forms, '.dialog-head')).not.toMatch(/margin:\s*-\d+px -\d+px 0/);
    expect(rule(forms, '.dialog:has(> .dialog-head)')).toMatch(/padding-top:\s*0/);
  });

  it('separates the sticky header from the list with a token border', () => {
    expect(rule(forms, '.dialog-head')).toMatch(/border-bottom:\s*1px solid var\(--color-border\)/);
  });

  it('gives the header × a 40px box, touch target included', () => {
    expect(rule(forms, '.dialog-close')).toMatch(/width:\s*40px/);
    expect(rule(forms, '.dialog-close')).toMatch(/height:\s*40px/);
  });

  it('draws every closing × (windows, sheets and invites) as the same 40px amber disc', () => {
    const disc = rule(forms, '.dialog-close > span,\n.convite__close > span');
    expect(disc).toMatch(/width:\s*40px/);
    expect(disc).toMatch(/height:\s*40px/);
    expect(disc).toMatch(/background:\s*var\(--color-accent-soft\)/);
    expect(disc).toMatch(/border:\s*1px solid var\(--color-accent-border\)/);
    expect(disc).toMatch(/color:\s*var\(--color-accent-text\)/);
  });

  it('hides the × glyph only because the two strokes draw it', () => {
    expect(rule(forms, '.dialog-close > span,\n.convite__close > span')).toMatch(/font-size:\s*0/);
    const strokes = rule(
      forms,
      '.dialog-close > span::before,\n.dialog-close > span::after,\n.convite__close > span::before,\n.convite__close > span::after',
    );
    expect(strokes).toMatch(/content:\s*''/);
    expect(strokes).toMatch(/border-top:\s*2px solid currentColor/);
  });

  it('keeps the header margin equal to the dialog padding, so it reaches both edges', () => {
    expect(rule(forms, '.dialog')).toMatch(/padding:\s*20px/);
  });

  it('leaves 20px between the title row and the search', () => {
    expect(rule(forms, '.dialog-head > .dialog-head-row')).toMatch(/margin-bottom:\s*20px/);
  });

  it('closes only near the handle, not on the whole top strip', () => {
    expect(rule(forms, '.dialog-head-handle')).toMatch(/width:\s*96px/);
  });
});
