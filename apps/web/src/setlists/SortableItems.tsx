import {
  closestCenter,
  type Announcements,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  useEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { DragDotsIcon } from './icons';
import { afterIdForDrop, afterIdForStep } from './dnd';
import type { SetlistItem } from './types';

/** O que o item precisa para ser arrastável: ref/estilo do `li` e a alça. */
export interface RowDrag {
  setNodeRef: (node: HTMLElement | null) => void;
  style: CSSProperties;
  handle: (title: string) => ReactNode;
}

export interface SortableItemsProps {
  items: SetlistItem[];
  editable: boolean;
  /** id do item → título, para os anúncios de leitor de tela. */
  titles?: ReadonlyMap<string, string>;
  onMove: (itemId: string, afterItemId: string | null) => void;
  renderRow: (item: SetlistItem, index: number, drag: RowDrag | undefined) => ReactNode;
}

interface DragEndLike {
  active: { id: string | number };
  over: { id: string | number } | null;
}

/** Arrasto concluído: vira `onMove(itemId, afterItemId)` quando algo mudou de lugar. */
export function handleDragEnd(
  items: SetlistItem[],
  event: DragEndLike,
  onMove: (itemId: string, afterItemId: string | null) => void,
): void {
  if (!event.over) return;
  const activeId = String(event.active.id);
  const after = afterIdForDrop(items, activeId, String(event.over.id));
  if (after !== undefined) onMove(activeId, after);
}

const ROLE_DESCRIPTION = 'item reordenável';

/** Instruções e anúncios para leitores de tela em pt-BR (o padrão do dnd-kit é inglês). */
export function ptBrAccessibility(items: SetlistItem[], titles: ReadonlyMap<string, string>) {
  const name = (id: string | number): string => titles.get(String(id)) ?? 'Música removida';
  const where = (id: string | number): string => {
    const index = items.findIndex((i) => i.id === String(id));
    return `${index + 1} de ${items.length}`;
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Pegou ${name(active.id)}. Posição ${where(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${name(active.id)} movido para a posição ${where(over.id)}.` : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `${name(active.id)} solto na posição ${where(over.id)}.`
        : `${name(active.id)} solto na posição original.`,
    onDragCancel: () => 'Movimento cancelado.',
  };
  return {
    announcements,
    screenReaderInstructions: {
      draggable:
        'Para pegar um item, pressione espaço. Use as setas para mover e espaço para soltar; Esc cancela.',
    },
  };
}

function SortableRow({
  item,
  index,
  items,
  onMove,
  renderRow,
  requestFocus,
}: {
  item: SetlistItem;
  index: number;
  items: SetlistItem[];
  onMove: SortableItemsProps['onMove'];
  renderRow: SortableItemsProps['renderRow'];
  /** Pede o foco na alça deste item depois do próximo reordenamento. */
  requestFocus: (itemId: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });
  const style: CSSProperties = { transform: CSS.Transform.toString(transform), transition };
  // listeners é Record<string, Function>: tipar a chamada explicitamente para o lint.
  const dndKeyDown = listeners?.onKeyDown as
    ((event: KeyboardEvent<HTMLButtonElement>) => void) | undefined;
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    dndKeyDown?.(event);
    // Arraste por teclado do dnd-kit em curso: as setas são dele, não movem de novo.
    if (event.defaultPrevented || isDragging) return;
    const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : null;
    if (delta === null) return;
    event.preventDefault();
    const after = afterIdForStep(items, item.id, delta);
    if (after === undefined) return;
    requestFocus(item.id);
    onMove(item.id, after);
  };
  const handle = (title: string): ReactNode => (
    <button
      type="button"
      ref={setActivatorNodeRef}
      data-handle-id={item.id}
      className="btn btn-icon setlist-item-handle"
      aria-label={`Mover ${title}`}
      style={{ touchAction: 'none' }}
      {...attributes}
      {...listeners}
      onKeyDown={onKeyDown}
      aria-roledescription={ROLE_DESCRIPTION}
    >
      <DragDotsIcon />
    </button>
  );
  return <>{renderRow(item, index, { setNodeRef, style, handle })}</>;
}

/** Fallback estável: um `new Map()` por render desfaria a memoização do `accessibility`. */
const NO_TITLES: ReadonlyMap<string, string> = new Map();

export function SortableItems({ items, editable, titles, onMove, renderRow }: SortableItemsProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const accessibility = useMemo(
    () => ptBrAccessibility(items, titles ?? NO_TITLES),
    [items, titles],
  );
  // Depois do ↑/↓ o navegador tira o foco da alça ao reordenar o DOM: devolvemos ao mesmo item,
  // já na nova posição (o efeito roda depois do commit de cada render).
  const pendingFocus = useRef<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const id = pendingFocus.current;
    if (id === null) return;
    pendingFocus.current = null;
    const handles = Array.from(
      listRef.current?.querySelectorAll<HTMLElement>('[data-handle-id]') ?? [],
    );
    handles.find((el) => el.dataset.handleId === id)?.focus();
  });
  const requestFocus = (itemId: string) => {
    pendingFocus.current = itemId;
  };

  if (!editable) {
    return (
      <ul className="setlist-items">{items.map((item, i) => renderRow(item, i, undefined))}</ul>
    );
  }
  return (
    <DndContext
      sensors={sensors}
      accessibility={accessibility}
      collisionDetection={closestCenter}
      onDragEnd={(event) => handleDragEnd(items, event, onMove)}
    >
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        <ul className="setlist-items" ref={listRef}>
          {items.map((item, i) => (
            <SortableRow
              key={item.id}
              item={item}
              index={i}
              items={items}
              onMove={onMove}
              renderRow={renderRow}
              requestFocus={requestFocus}
            />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}
