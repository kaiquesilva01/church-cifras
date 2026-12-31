import { describe, expect, it } from 'vitest';
import { pickHandmadeSource } from './handmadePath';

describe('pickHandmadeSource', () => {
  it('returns the first arrangement with a non-empty PDF path', () => {
    expect(
      pickHandmadeSource([
        { writer: 'upload', storagePath: 'songs/s1/a.pdf' },
        { writer: 'upload', storagePath: 'songs/s1/b.pdf' },
      ]),
    ).toEqual({ storagePath: 'songs/s1/a.pdf' });
  });

  it('skips empty and non-string paths without hiding a valid later one', () => {
    expect(
      pickHandmadeSource([
        { storagePath: '' },
        { storagePath: undefined },
        { storagePath: null },
        { storagePath: 42 },
        { storagePath: 'songs/s1/b.pdf' },
      ]),
    ).toEqual({ storagePath: 'songs/s1/b.pdf' });
  });

  it('prefers the PDF when text and PDF are both present', () => {
    expect(
      pickHandmadeSource([
        { writer: 'text' },
        { writer: 'upload', storagePath: 'songs/s1/a.pdf' },
      ]),
    ).toEqual({ storagePath: 'songs/s1/a.pdf' });
  });

  it("returns 'text-only' when the only handmade arrangement is text", () => {
    expect(pickHandmadeSource([{ writer: 'text' }])).toBe('text-only');
  });

  it('returns null when there is no PDF and no text', () => {
    expect(pickHandmadeSource([])).toBeNull();
    expect(pickHandmadeSource([{ writer: 'upload', storagePath: '' }])).toBeNull();
  });
});
