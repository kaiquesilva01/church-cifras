import type { KeyName } from '@cifras/chords';
import { describe, expect, it } from 'vitest';
import { pickTransposeSource } from './transposeSource';
import type { ArrangementView } from './useSongArrangements';

const view = (
  key: KeyName,
  source: 'handmade' | 'generated',
  derivedFromKey: KeyName | null = null,
): ArrangementView => ({
  key,
  slug: key.replace('#', 's'),
  source,
  writer: source === 'generated' ? 'overlay' : 'upload',
  storagePath: `songs/s1/${key}.pdf`,
  derivedFromKey,
  collisions: 0,
});

const textView = (key: KeyName): ArrangementView => ({
  key,
  slug: key,
  source: 'handmade',
  writer: 'text',
  text: 'D  G\nLetra',
  derivedFromKey: null,
  collisions: 0,
});

describe('pickTransposeSource', () => {
  it('uses the open key when it is handmade', () => {
    const list = [view('G', 'handmade'), view('A', 'handmade')];
    expect(pickTransposeSource(list, 'A')?.key).toBe('A');
  });

  it('uses derivedFromKey when the open key is generated', () => {
    const list = [view('C', 'handmade'), view('G', 'handmade'), view('A', 'generated', 'G')];
    expect(pickTransposeSource(list, 'A')?.key).toBe('G');
  });

  it('falls back to the first handmade when derivedFromKey is missing or not handmade', () => {
    const list = [
      view('D', 'handmade'),
      view('G', 'handmade'),
      view('A', 'generated', 'B'),
      view('B', 'generated', 'G'),
    ];
    expect(pickTransposeSource(list, 'A')?.key).toBe('D');
    expect(pickTransposeSource([...list].reverse(), null)?.key).toBe('D');
    expect(pickTransposeSource(list, 'F')?.key).toBe('D');
  });

  it('never uses a text arrangement as source, even when it is the open key', () => {
    const list = [textView('A'), view('D', 'handmade'), view('G', 'handmade')];
    expect(pickTransposeSource(list, 'A')?.key).toBe('D');
    expect(pickTransposeSource([textView('C'), view('G', 'handmade')], 'C')?.key).toBe('G');
  });

  it('returns null when the only handmade arrangement is text', () => {
    expect(pickTransposeSource([textView('D')], 'D')).toBeNull();
  });

  it('returns null without a handmade arrangement', () => {
    expect(pickTransposeSource([view('A', 'generated', 'G')], 'A')).toBeNull();
    expect(pickTransposeSource([], null)).toBeNull();
  });
});
