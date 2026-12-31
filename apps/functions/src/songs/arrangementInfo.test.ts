import { describe, expect, it } from 'vitest';
import { arrangementInfo } from './arrangementInfo';

describe('arrangementInfo', () => {
  it('PDF: devolve o storagePath string', () => {
    expect(
      arrangementInfo('Cs', { key: 'C#', source: 'handmade', storagePath: 'songs/s1/Cs-a.pdf' }),
    ).toEqual({ slug: 'Cs', key: 'C#', source: 'handmade', storagePath: 'songs/s1/Cs-a.pdf' });
  });

  it('texto (sem campo storagePath): storagePath null', () => {
    expect(
      arrangementInfo('D', { key: 'D', source: 'handmade', writer: 'text', text: 'D G' }),
    ).toEqual({ slug: 'D', key: 'D', source: 'handmade', storagePath: null });
  });

  it('string vazia vira null', () => {
    expect(
      arrangementInfo('D', { key: 'D', source: 'handmade', storagePath: '' }).storagePath,
    ).toBeNull();
  });

  it('campo não string vira null', () => {
    expect(
      arrangementInfo('D', { key: 'D', source: 'handmade', storagePath: 42 }).storagePath,
    ).toBeNull();
  });

  it('campos ausentes viram string vazia em key e source, como nos adaptadores', () => {
    expect(arrangementInfo('D', {})).toEqual({ slug: 'D', key: '', source: '', storagePath: null });
  });
});
