import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CatalogApi } from '../catalog/catalogApi';
import type { ArrangementRef } from '../catalog/types';
import type { SetlistItem } from '../setlists/types';
import { createDocCache } from './docCache';
import { useNextPreload } from './useNextPreload';

const next: SetlistItem = { id: 'i1', songId: 's1', key: 'D' };

function setup(arrangement: ArrangementRef | null) {
  const getArrangement = vi.fn(() => Promise.resolve(arrangement));
  const getPdfBytes = vi.fn(() => Promise.resolve(new Uint8Array([37, 80, 68, 70])));
  const api = { getArrangement, getPdfBytes } as unknown as CatalogApi;
  const doc = { destroy: vi.fn() };
  const openPdf = vi.fn(() => Promise.resolve(doc as never));
  const onLoaded = vi.fn();
  const docCache = createDocCache();
  renderHook(() =>
    useNextPreload({
      api,
      openPdf,
      docCache,
      alive: { current: true },
      shownPath: { current: null },
      enabled: true,
      next,
      onLoaded,
    }),
  );
  return { getArrangement, getPdfBytes, openPdf, onLoaded, docCache };
}

describe('useNextPreload', () => {
  it('downloads and caches the PDF of the next arrangement', async () => {
    const { getPdfBytes, onLoaded, docCache } = setup({
      source: 'handmade',
      writer: 'upload',
      storagePath: 'songs/s1/D-a.pdf',
    });
    await waitFor(() => expect(onLoaded).toHaveBeenCalledTimes(1));
    expect(getPdfBytes).toHaveBeenCalledWith('songs/s1/D-a.pdf');
    expect(docCache.peek('songs/s1/D-a.pdf')).toBeDefined();
  });

  it('does not download anything when the next arrangement is text', async () => {
    const { getArrangement, getPdfBytes, openPdf, onLoaded } = setup({
      source: 'handmade',
      writer: 'text',
    });
    await waitFor(() => expect(getArrangement).toHaveBeenCalledWith('s1', 'D'));
    await Promise.resolve();
    expect(getPdfBytes).not.toHaveBeenCalled();
    expect(openPdf).not.toHaveBeenCalled();
    expect(onLoaded).not.toHaveBeenCalled();
  });
});
