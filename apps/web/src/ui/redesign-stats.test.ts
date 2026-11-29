import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, 'redesign-stats.css'), 'utf8');

describe('redesign-stats.css', () => {
  it('.stats-segment: visual de 36 px com alvo de 44 px pelo ::before (como .mn-role-select)', () => {
    const segment = /\.stats-segment\s*{([^}]*)}/.exec(css)?.[1] ?? '';
    expect(segment).toMatch(/height:\s*36px/);
    expect(segment).toMatch(/position:\s*relative/);

    const hit = /\.stats-segment::before\s*{([^}]*)}/.exec(css)?.[1] ?? '';
    expect(hit).toMatch(/content:\s*''/);
    expect(hit).toMatch(/position:\s*absolute/);
    expect(hit).toMatch(/height:\s*44px/);
    expect(hit).toMatch(/width:\s*max\(100%,\s*44px\)/);
  });
});
