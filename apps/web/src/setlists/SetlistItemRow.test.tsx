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
      aria-label={`Arrastar ${title}`}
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
  it('the read-only row has one stretched link to the cifra', () => {
    renderRow();
    const link = screen.getByRole('link', { name: 'Sonda-me' });
    expect(link).toHaveClass('stretched-link');
    expect(link).toHaveAttribute('href', '/musicas/s1?tom=G&repertorio=r1&item=a');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('the editing row keeps the handle, the key and the remove button out of the link', () => {
    renderRow({ editable: true, drag });
    const link = screen.getByRole('link', { name: 'Sonda-me' });
    expect(link).toHaveClass('stretched-link');
    expect(link.querySelector('button')).toBeNull();
    for (const name of ['Arrastar Sonda-me', 'Tom G, alterar', 'Remover Sonda-me']) {
      expect(link.contains(screen.getByRole('button', { name }))).toBe(false);
    }
  });

  it('a tap on the key calls onPickKey and a tap on ✕ calls onRemove', () => {
    const onPickKey = vi.fn();
    const onRemove = vi.fn();
    renderRow({ editable: true, drag, onPickKey, onRemove });
    fireEvent.click(screen.getByRole('button', { name: 'Tom G, alterar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    expect(onPickKey).toHaveBeenCalledOnce();
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('a removed song has no link and no stretched link', () => {
    const { container } = renderRow({ song: undefined });
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.querySelector('.stretched-link')).toBeNull();
    expect(screen.getByText('Música removida')).toBeInTheDocument();
  });
});
