import { vi, type Mock } from 'vitest';
import type { StatsApi, Stats } from '../stats/statsApi';
import type { MinistryRanking, StatsCallerResult } from '../stats/types';

export const GENERAL_STATS: Stats = {
  songCount: 300,
  pdfCount: 248,
  handmadeCount: 176,
  generatedCount: 72,
  storageBytes: 65430938,
  topAllTime: [
    { songId: 's1', title: 'Sonda-me', artistName: 'Aline Barros', uses: 38 },
    { songId: 's2', title: 'Grande é o Senhor', artistName: 'Adhemar de Campos', uses: 16 },
  ],
  topLast30Days: [
    { songId: 's2', title: 'Grande é o Senhor', artistName: 'Adhemar de Campos', uses: 4 },
  ],
};

export const HAJA_RANKING: MinistryRanking = {
  id: 'hajaluz',
  name: 'Haja Luz',
  topAllTime: [{ songId: 's3', title: 'Galileu', artistName: 'Fernanda Brum', uses: 21 }],
  topLast30Days: [{ songId: 's3', title: 'Galileu', artistName: 'Fernanda Brum', uses: 2 }],
};

/** Fake de StatsApi que devolve o resultado dado; `getStats` é um espião. */
export function createFakeStatsApi(
  result: StatsCallerResult,
): StatsApi & { getStats: Mock<StatsApi['getStats']> } {
  return {
    getStats: vi.fn(() => Promise.resolve(result)),
  };
}

/** Atalho para a variante `app`: cartões gerais, com o ministério opcional. */
export function fakeStatsApi(overrides: Partial<Stats> = {}): StatsApi {
  return createFakeStatsApi({
    general: { ...GENERAL_STATS, ...overrides },
    ministry: null,
  });
}
