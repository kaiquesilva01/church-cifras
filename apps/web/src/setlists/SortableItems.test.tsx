import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { useState, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { handleDragEnd, ptBrAccessibility, SortableItems, type RowDrag } from './SortableItems';
import { applySetlistOp } from './ops';
import type { SetlistItem } from './types';

const sortable = vi.hoisted(() => ({ dragging: false }));
vi.mock('@dnd-kit/sortable', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/sortable')>();
  return {
    ...actual,
    useSortable: (args: Parameters<typeof actual.useSortable>[0]) => {
      const result = actual.useSortable(args);
      return sortable.dragging ? { ...result, isDragging: true } : result;
    },
  };
});

const items: SetlistItem[] = [
  { id: 'a', songId: 's1', key: 'G' },
  { id: 'b', songId: 's2', key: 'D' },
  { id: 'c', songId: 's3', key: 'A' },
];

function mount(editable: boolean, onMove = vi.fn()) {
  render(
    <MemoryRouter>
      <SortableItems
        items={items}
        editable={editable}
        onMove={onMove}
        renderRow={(item, index, drag) => (
          <li key={item.id} ref={drag?.setNodeRef} style={drag?.style}>
            {item.id}
            {drag?.handle(`Música ${index}`)}
          </li>
        )}
      />
    </MemoryRouter>,
  );
}

describe('SortableItems', () => {
  it('renders a labelled handle button for editors, with touch-action only on the handle', () => {
    mount(true);
    const handle = screen.getByRole('button', { name: 'Mover Música 0' });
    // Seis pontos (2 x 3) em SVG decorativo, como no Paper: sem texto.
    expect(handle).not.toHaveTextContent(/\S/);
    expect(handle.querySelectorAll('svg circle')).toHaveLength(6);
    expect(handle.style.touchAction).toBe('none');
    expect(handle).toHaveAttribute('aria-roledescription', 'item reordenável');
    expect(screen.getAllByRole('button')).toHaveLength(3);
    expect(screen.getByRole('list').style.touchAction).toBe('');
  });

  it('renders no handle for visitors', () => {
    mount(false);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });
});

describe('handleDragEnd', () => {
  it('calls onMove with the neighbour above the drop position', () => {
    const onMove = vi.fn();
    handleDragEnd(items, { active: { id: 'a' }, over: { id: 'c' } }, onMove);
    expect(onMove).toHaveBeenCalledWith('a', 'c');
  });
  it('supports dropping at the start', () => {
    const onMove = vi.fn();
    handleDragEnd(items, { active: { id: 'c' }, over: { id: 'a' } }, onMove);
    expect(onMove).toHaveBeenCalledWith('c', null);
  });
  it('does nothing without a target or on the same item', () => {
    const onMove = vi.fn();
    handleDragEnd(items, { active: { id: 'a' }, over: null }, onMove);
    handleDragEnd(items, { active: { id: 'a' }, over: { id: 'a' } }, onMove);
    expect(onMove).not.toHaveBeenCalled();
    fireEvent.click(document.body);
  });
});

describe('ptBrAccessibility', () => {
  const titles = new Map([
    ['a', 'Sonda-me'],
    ['b', 'Ressuscita-me'],
    ['c', 'Grande é o Senhor'],
  ]);
  const { announcements, screenReaderInstructions } = ptBrAccessibility(items, titles);
  const a = { id: 'a' };
  const b = { id: 'b' };

  it('gives instructions in pt-BR', () => {
    expect(screenReaderInstructions.draggable).toMatch(/espaço/);
    expect(screenReaderInstructions.draggable).toMatch(/Esc/);
  });
  it('announces with titles and positions', () => {
    expect(announcements.onDragStart!({ active: a } as never)).toBe(
      'Pegou Sonda-me. Posição 1 de 3.',
    );
    expect(announcements.onDragOver!({ active: a, over: b } as never)).toBe(
      'Sonda-me movido para a posição 2 de 3.',
    );
    expect(announcements.onDragEnd!({ active: a, over: b } as never)).toBe(
      'Sonda-me solto na posição 2 de 3.',
    );
    expect(announcements.onDragEnd!({ active: a, over: null } as never)).toBe(
      'Sonda-me solto na posição original.',
    );
    expect(announcements.onDragCancel!({ active: a, over: null } as never)).toBe(
      'Movimento cancelado.',
    );
  });
});

describe('arrow keys on the handle', () => {
  const titles = new Map([
    ['a', 'Aurora'],
    ['b', 'Brisa'],
    ['c', 'Cais'],
  ]);
  const keyItems: SetlistItem[] = ['a', 'b', 'c'].map((id) => ({
    id,
    songId: `s-${id}`,
    key: 'C',
  }));
  const renderRow = (item: SetlistItem, _index: number, drag: RowDrag | undefined): ReactNode => (
    <li key={item.id}>{drag?.handle(titles.get(item.id)!)}</li>
  );
  const view = (onMove = vi.fn()) => (
    <MemoryRouter>
      <SortableItems
        items={keyItems}
        editable
        titles={titles}
        onMove={onMove}
        renderRow={renderRow}
      />
    </MemoryRouter>
  );

  it('an arrow key on "Mover Brisa" moves it one place, outside a drag', () => {
    sortable.dragging = false;
    const onMove = vi.fn();
    render(view(onMove));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Mover Brisa' }), { key: 'ArrowUp' });
    expect(onMove).toHaveBeenCalledWith('b', null);
  });

  it('an arrow key does nothing while a keyboard drag is running', () => {
    sortable.dragging = true;
    const onMove = vi.fn();
    render(view(onMove));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Mover Brisa' }), { key: 'ArrowUp' });
    expect(onMove).not.toHaveBeenCalled();
    sortable.dragging = false;
  });
});

describe('foco depois de mover pela alça', () => {
  const titles = new Map([
    ['a', 'Aurora'],
    ['b', 'Brisa'],
    ['c', 'Cais'],
  ]);
  const start: SetlistItem[] = ['a', 'b', 'c'].map((id) => ({
    id,
    songId: `s-${id}`,
    key: 'C',
  }));

  // Lista controlada: o move reordena de verdade e o re-render traz a nova ordem.
  function Harness() {
    const [list, setList] = useState(start);
    return (
      <MemoryRouter>
        <SortableItems
          items={list}
          editable
          titles={titles}
          onMove={(itemId, afterItemId) => {
            // O navegador tira o foco do nó ao reordenar o DOM; o jsdom não faz isso sozinho.
            (document.activeElement as HTMLElement | null)?.blur();
            setList(applySetlistOp(list, { type: 'move', itemId, afterItemId }).items);
          }}
          renderRow={(item, _index, drag) => (
            <li key={item.id}>
              {item.id}
              {drag?.handle(titles.get(item.id)!)}
            </li>
          )}
        />
      </MemoryRouter>
    );
  }

  it('after ↓ the focus is on the handle of the same item, in its new place', () => {
    sortable.dragging = false;
    render(<Harness />);
    const handle = screen.getByRole('button', { name: 'Mover Aurora' });
    handle.focus();
    fireEvent.keyDown(handle, { key: 'ArrowDown' });
    expect(screen.getAllByRole('listitem').map((li) => li.textContent?.charAt(0))).toEqual([
      'b',
      'a',
      'c',
    ]);
    expect(screen.getByRole('button', { name: 'Mover Aurora' })).toHaveFocus();
  });

  it('a key that does not move the item leaves the focus where it is', () => {
    sortable.dragging = false;
    render(<Harness />);
    const handle = screen.getByRole('button', { name: 'Mover Aurora' });
    handle.focus();
    fireEvent.keyDown(handle, { key: 'ArrowUp' });
    expect(handle).toHaveFocus();
  });
});
