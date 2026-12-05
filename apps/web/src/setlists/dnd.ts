import { arrayMove } from '@dnd-kit/sortable';
import type { SetlistItem } from './types';

/**
 * Traduz um arrasto em `afterItemId` para a op `move`.
 * `undefined`: nada a mover; `null`: para o início; senão o id do item que
 * fica logo acima do movido depois do arrasto.
 */
export function afterIdForDrop(
  items: SetlistItem[],
  activeId: string,
  overId: string,
): string | null | undefined {
  const from = items.findIndex((i) => i.id === activeId);
  const to = items.findIndex((i) => i.id === overId);
  if (from < 0 || to < 0 || from === to) return undefined;
  const moved = arrayMove(items, from, to);
  return moved[to - 1]?.id ?? null;
}

/**
 * Passo de um lugar para cima (-1) ou para baixo (1), em `afterItemId` da op `move`.
 * `undefined`: não mexe (primeiro sobe, último desce, id ausente); `null`: início;
 * senão o id do item que deve ficar logo acima do movido.
 */
export function afterIdForStep(
  items: SetlistItem[],
  itemId: string,
  delta: -1 | 1,
): string | null | undefined {
  const from = items.findIndex((i) => i.id === itemId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= items.length) return undefined;
  if (delta > 0) return items[to]!.id;
  return items[to - 1]?.id ?? null;
}
