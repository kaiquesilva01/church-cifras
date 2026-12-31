import { describe, expect, it, vi } from 'vitest';
import { lastTeam } from './lastTeam';
import type { TeamEntry } from './presence';
import type { Schedule } from './types';

const schedule = (id: string, date: string, time = '19:30'): Schedule => ({
  id,
  title: id,
  date,
  time,
  createdAt: null,
  createdBy: 'u',
});
const ana: TeamEntry = { memberId: 'ana', roleId: 'vocal', status: 'confirmed' };
const WHEN = { date: '2026-12-27', time: '19:30' };

function fake(schedules: Schedule[], teams: Record<string, TeamEntry[]>) {
  return {
    listSchedules: vi.fn(async () => schedules),
    listAssignments: vi.fn(async (_mid: string, id: string) => teams[id] ?? []),
  };
}

describe('lastTeam', () => {
  it('pega a mais recente antes da data, pulando as sem ninguém e as que vêm depois', async () => {
    const api = fake(
      [
        schedule('antiga', '2026-12-06'),
        schedule('boa', '2026-12-13'),
        schedule('vazia', '2026-12-20'),
        schedule('mesma-hora', '2026-12-27'),
        schedule('depois', '2027-01-03'),
      ],
      { antiga: [ana], boa: [ana], 'mesma-hora': [ana], depois: [ana] },
    );
    const last = await lastTeam(api, 'hajaluz', WHEN);
    expect(last?.schedule.id).toBe('boa');
    // Sem a presença: quem é escalado de novo responde de novo.
    expect(last?.pairs).toEqual([{ memberId: 'ana', roleId: 'vocal' }]);
  });

  it('outra escala no mesmo dia, mais cedo, também vale', async () => {
    const api = fake([schedule('manha', '2026-12-27', '09:00')], { manha: [ana] });
    expect((await lastTeam(api, 'hajaluz', WHEN))?.schedule.id).toBe('manha');
  });

  it('sem equipe nas últimas cinco, desiste', async () => {
    const days = ['01', '02', '03', '04', '05', '06', '07'];
    const api = fake(
      days.map((d) => schedule(`d${d}`, `2026-12-${d}`)),
      { d01: [ana] },
    );
    expect(await lastTeam(api, 'hajaluz', WHEN)).toBeNull();
    expect(api.listAssignments).toHaveBeenCalledTimes(5);
  });
});
