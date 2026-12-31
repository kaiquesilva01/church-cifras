import { describe, expect, it } from 'vitest';
import { isPdfArrangement, type ArrangementSummary } from './types';
import { textArrangementFixture } from '../test/fakeCatalogApi';

const pdf = (writer: 'upload' | 'overlay'): ArrangementSummary => ({
  key: 'G',
  source: writer === 'overlay' ? 'generated' : 'handmade',
  writer,
  storagePath: 'songs/s1/G-abc.pdf',
  derivedFromKey: writer === 'overlay' ? 'A' : null,
  collisions: 0,
});

describe('isPdfArrangement', () => {
  it('é true para upload e overlay', () => {
    expect(isPdfArrangement(pdf('upload'))).toBe(true);
    expect(isPdfArrangement(pdf('overlay'))).toBe(true);
  });

  it('é false para texto', () => {
    expect(isPdfArrangement(textArrangementFixture('G'))).toBe(false);
  });
});
