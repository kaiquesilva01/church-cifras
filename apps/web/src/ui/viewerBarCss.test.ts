import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const cifraCss = readFileSync(resolve(import.meta.dirname, 'redesign-cifra.css'), 'utf8');

// jsdom has no layout: this guards the spacing between the floating bar's buttons (WhatsApp,
// metrônomo, Pad, Mudar tom). redesign-cifra.css loads after styles.css, so its gap is the one that wins.
const barRule = (css: string): string => {
  const start = css.indexOf('\n.viewer-bar {');
  return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
};

describe('viewer bar gap (#171)', () => {
  it('spaces the floating bar buttons 12 px apart', () => {
    expect(barRule(cifraCss)).toMatch(/\bgap:\s*12px;/);
  });

  it('keeps the old 6 px gap out of the redesign rule', () => {
    expect(barRule(cifraCss)).not.toMatch(/\bgap:\s*6px;/);
  });
});
