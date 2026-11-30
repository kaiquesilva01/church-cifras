import type { FirebaseServices } from '../lib/firebase';
import { callCallable } from '../ministries/callable';
import type { StatsCallerResult } from './types';

export interface TopSong {
  songId: string;
  title: string;
  artistName: string;
  uses: number;
}

export interface Stats {
  songCount: number;
  pdfCount: number;
  handmadeCount: number;
  generatedCount: number;
  storageBytes: number;
  topAllTime: TopSong[];
  topLast30Days: TopSong[];
}

export interface StatsApi {
  /**
   * Sem `ministryId`, o servidor devolve só os gerais (admin da app); com ele, também o ranking do ministério.
   * `scope: 'ministry'` pula os gerais e só vale com `ministryId` (sem ele, o servidor recusa).
   */
  getStats(ministryId?: string, scope?: 'all' | 'ministry'): Promise<StatsCallerResult>;
}

export function createStatsApi({ loadFunctions }: FirebaseServices): StatsApi {
  return {
    getStats: (ministryId?: string, scope?: 'all' | 'ministry') =>
      callCallable<StatsCallerResult>(async () => {
        const [{ httpsCallable }, functions] = await Promise.all([
          import('firebase/functions'),
          loadFunctions(),
        ]);
        return httpsCallable<{ ministryId?: string }, StatsCallerResult>(
          functions,
          'getStats',
        )({
          ...(ministryId === undefined ? {} : { ministryId }),
          ...(ministryId !== undefined && scope ? { scope } : {}),
        });
      }),
  };
}

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;
const BYTE_BASE = 1024;

export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= BYTE_BASE && unit < BYTE_UNITS.length - 1) {
    value /= BYTE_BASE;
    unit++;
  }
  const maximumFractionDigits = unit <= 1 ? 0 : 1;
  const formatted = value.toLocaleString('pt-BR', {
    maximumFractionDigits,
    useGrouping: false,
  });
  return `${formatted} ${BYTE_UNITS[unit]}`;
}
