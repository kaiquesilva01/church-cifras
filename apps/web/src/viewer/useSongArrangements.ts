import { compareKeys, keySlug } from '@cifras/chords';
import { useEffect, useMemo, useState } from 'react';
import type { CatalogApi } from '../catalog/catalogApi';
import type {
  ArrangementSummary,
  PdfArrangementSummary,
} from '../catalog/types';

/** Lista completa do song (PDF e texto): existência de tom e "já salvo". */
export type ArrangementView = ArrangementSummary & { slug: string };
/** Só arranjo com PDF: o que o viewer mostra e usa como fonte. */
export type PdfArrangementView = Extract<ArrangementView, PdfArrangementSummary>;

export interface SongArrangements {
  status: 'idle' | 'loading' | 'ready' | 'error';
  arrangements: ArrangementView[];
}

type Loaded = { songId: string; list: ArrangementSummary[] | 'error' };

const toView = (a: ArrangementSummary): ArrangementView => ({ ...a, slug: keySlug(a.key) });

/** Subscribes only when there is an existing song (`songId` not null). */
export function useSongArrangements(api: CatalogApi, songId: string | null): SongArrangements {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    if (!songId) return;
    return api.subscribeArrangements(
      songId,
      (list) => setLoaded({ songId, list }),
      () => setLoaded({ songId, list: 'error' }),
    );
  }, [api, songId]);

  const current = loaded && loaded.songId === songId ? loaded.list : null;
  return useMemo((): SongArrangements => {
    if (!songId) return { status: 'idle', arrangements: [] };
    if (current === null) return { status: 'loading', arrangements: [] };
    if (current === 'error') return { status: 'error', arrangements: [] };
    return {
      status: 'ready',
      arrangements: current.map(toView).sort((a, b) => compareKeys(a.key, b.key)),
    };
  }, [songId, current]);
}
