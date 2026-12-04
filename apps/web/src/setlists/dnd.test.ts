import { describe, expect, it } from 'vitest';
import { afterIdForDrop, afterIdForStep } from './dnd';
import { applySetlistOp } from './ops';
import type { SetlistItem } from './types';

const items: SetlistItem[] = ['a', 'b', 'c', 'd'].map((id) => ({ id, songId: id, key: 'G' }));

const abc: SetlistItem[] = ['a', 'b', 'c'].map((id) => ({ id, songId: `s-${id}`, key: 'C' }));
const movedIds = (id: string, delta: -1 | 1) => {
  const after = afterIdForStep(abc, id, delta);
  return applySetlistOp(abc, { type: 'move', itemId: id, afterItemId: after! }).items.map(
    (i) => i.id,
  );
};

it.each([
  ['a', 1, ['b', 'a', 'c']],
  ['b', -1, ['b', 'a', 'c']],
  ['c', -1, ['a', 'c', 'b']],
  ['b', 1, ['a', 'c', 'b']],
] as const)('moving %s by %i gives %j', (id, delta, expected) => {
  expect(movedIds(id, delta)).toEqual(expected);
});

it('is undefined at the edges and for a missing id', () => {
  expect(afterIdForStep(abc, 'a', -1)).toBeUndefined();
  expect(afterIdForStep(abc, 'c', 1)).toBeUndefined();
  expect(afterIdForStep(abc, 'zz', 1)).toBeUndefined();
});

describe('afterIdForDrop', () => {
  it('moves down: item ends right below the over item', () => {
    expect(afterIdForDrop(items, 'a', 'c')).toBe('c');
  });
  it('moves up: item ends right below the previous one', () => {
    expect(afterIdForDrop(items, 'd', 'b')).toBe('a');
  });
  it('returns null when dropped at the start', () => {
    expect(afterIdForDrop(items, 'c', 'a')).toBeNull();
  });
  it('returns undefined when there is nothing to move', () => {
    expect(afterIdForDrop(items, 'a', 'a')).toBeUndefined();
    expect(afterIdForDrop(items, 'x', 'a')).toBeUndefined();
    expect(afterIdForDrop(items, 'a', 'x')).toBeUndefined();
  });
});
