import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { SongSummary } from '../catalog/types';
import { SetlistItemRow, type SetlistItemRowProps } from './SetlistItemRow';
import type { RowDrag } from './SortableItems';
import type { SetlistItem } from './types';

const song = {
  id: 's1',
  title: 'Sonda-me',
  titleNormalized: 'sonda-me',
  artistId: 'a',
  artistName: 'Cantor',
  keys: ['G', 'C'],
  handmadeKeys: ['G'],
} as SongSummary;
const item: SetlistItem = { id: 'a', songId: 's1', key: 'G' };
const drag: RowDrag = {
  setNodeRef: () => undefined,
  style: {},
  handle: (title) => (
    <button
      type="button"
      className="btn btn-icon setlist-item-handle"
      aria-label={`Mover ${title}`}
    >
      ≡
    </button>
  ),
};

const renderRow = (props: Partial<SetlistItemRowProps> = {}) =>
  render(
    <MemoryRouter>
      <ul>
        <SetlistItemRow
          setlistId="r1"
          item={item}
          song={song}
          position={1}
          editable={false}
          onRemove={vi.fn()}
          onPickKey={vi.fn()}
          {...props}
        />
      </ul>
    </MemoryRouter>,
  );

describe('SetlistItemRow', () => {
  it('read mode: one stretched link to the cifra, read-only class, no remove button, no handle', () => {
    const { container } = renderRow({ editable: true, drag });
    const link = screen.getByRole('link', { name: 'Sonda-me' });
    expect(link).toHaveClass('stretched-link');
    expect(link).toHaveAttribute('href', '/musicas/s1?tom=G&repertorio=r1&item=a');
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(container.querySelector('li')).toHaveClass('is-readonly');
    expect(screen.queryByRole('button', { name: 'Remover Sonda-me' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mover Sonda-me' })).toBeNull();
  });

  it('read mode for a visitor: the key is text, not a button', () => {
    renderRow();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('G')).toBeInTheDocument();
  });

  it('read mode for an editor: the key is a button; still no remove and no handle', () => {
    renderRow({ editable: true, drag });
    expect(screen.getByRole('button', { name: 'Tom G, alterar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remover Sonda-me' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Mover Sonda-me' })).toBeNull();
  });

  it('organizing: no link; remove on the left; key and handle', () => {
    const { container } = renderRow({ editable: true, organizing: true, drag });
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.querySelector('li')).not.toHaveClass('is-readonly');
    expect(screen.getByRole('button', { name: 'Remover Sonda-me' })).toHaveClass(
      'setlist-item-remove',
    );
    expect(screen.getByRole('button', { name: 'Tom G, alterar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mover Sonda-me' })).toBeInTheDocument();
  });

  it('a tap on the key calls onPickKey and a tap on − calls onRemove (organizing)', () => {
    const onPickKey = vi.fn();
    const onRemove = vi.fn();
    renderRow({ editable: true, organizing: true, drag, onPickKey, onRemove });
    fireEvent.click(screen.getByRole('button', { name: 'Tom G, alterar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    expect(onPickKey).toHaveBeenCalledOnce();
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('a linha é um item sem cartão: sem list-card, e o número sem a classe muted', () => {
    const { container } = renderRow();
    const li = container.querySelector('li')!;
    expect(li).toHaveClass('setlist-item');
    expect(li).not.toHaveClass('list-card');
    expect(li.querySelector('.setlist-item-number')).not.toHaveClass('muted');
  });

  it('a removed song has no link and no stretched link', () => {
    const { container } = renderRow({ song: undefined });
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.querySelector('.stretched-link')).toBeNull();
    expect(screen.getByText('Música removida')).toBeInTheDocument();
  });
});
