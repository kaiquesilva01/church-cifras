import { describe, expect, it, vi } from 'vitest';
import {
  createReplicated,
  datesSummary,
  occurrencesFor,
  repeatDates,
  repeatLabel,
  ReplicationLeftoverError,
} from './replication';

describe('repeatDates', () => {
  it('as datas seguintes do mesmo dia da semana, até o fim do mês', () => {
    expect(repeatDates('2027-01-03')).toEqual([
      '2027-01-10',
      '2027-01-17',
      '2027-01-24',
      '2027-01-31',
    ]);
    expect(repeatDates('2027-01-20')).toEqual(['2027-01-27']);
  });

  it('não passa do mês, nem em fevereiro bissexto', () => {
    expect(repeatDates('2026-12-27')).toEqual([]);
    expect(repeatDates('2027-02-21')).toEqual(['2027-02-28']);
    expect(repeatDates('2028-02-22')).toEqual(['2028-02-29']);
  });

  it('sem data não há o que repetir', () => {
    expect(repeatDates('')).toEqual([]);
  });
});

it('repeatLabel concorda com o dia da semana', () => {
  expect(repeatLabel('2027-01-03')).toBe('Replicar para todos os domingos deste mês');
  expect(repeatLabel('2027-01-02')).toBe('Replicar para todos os sábados deste mês');
  expect(repeatLabel('2027-01-07')).toBe('Replicar para todas as quintas deste mês');
});

it('datesSummary junta os dias e diz o mês', () => {
  expect(datesSummary(['2027-01-24', '2027-01-31'])).toBe('24 e 31 jan');
  expect(datesSummary(['2027-01-17', '2027-01-24', '2027-01-31'])).toBe('17, 24 e 31 jan');
});

it('occurrencesFor tira quem não pode só daquela data, em todas as funções da pessoa', () => {
  const ana = { memberId: 'ana', roleId: 'vocal' };
  const bia = { memberId: 'bia', roleId: 'vocal' };
  const biaGuitarra = { memberId: 'bia', roleId: 'guitarra' };
  const away = new Map([
    ['2027-01-24', new Set(['bia', 'fora-da-escala'])],
    ['2027-01-31', new Set<string>()],
  ]);
  expect(occurrencesFor([ana, bia, biaGuitarra], away)).toEqual([
    { date: '2027-01-24', pairs: [ana], skipped: ['bia'] },
    { date: '2027-01-31', pairs: [ana, bia, biaGuitarra], skipped: [] },
  ]);
});

describe('createReplicated', () => {
  const schedule = { title: 'Culto', time: '19:30', createdBy: 'u' };
  const ana = { memberId: 'ana', roleId: 'vocal' };
  const items = [
    { date: '2027-01-17', pairs: [ana] },
    { date: '2027-01-24', pairs: [] },
    { date: '2027-01-31', pairs: [ana] },
  ];

  it('cria uma escala por data, com a equipe dela, e devolve o id da primeira', async () => {
    const createScheduleWithAssignments = vi
      .fn()
      .mockResolvedValueOnce('a')
      .mockResolvedValueOnce('b')
      .mockResolvedValueOnce('c');
    const api = { createScheduleWithAssignments, deleteSchedule: vi.fn() };
    await expect(createReplicated(api, 'm', schedule, items)).resolves.toBe('a');
    expect(createScheduleWithAssignments.mock.calls).toEqual(
      items.map(({ date, pairs }) => ['m', { ...schedule, date }, pairs]),
    );
    expect(api.deleteSchedule).not.toHaveBeenCalled();
  });

  it('se uma falha, desfaz as anteriores e repassa o erro', async () => {
    const api = {
      createScheduleWithAssignments: vi
        .fn()
        .mockResolvedValueOnce('a')
        .mockResolvedValueOnce('b')
        .mockRejectedValueOnce(new Error('rede')),
      deleteSchedule: vi.fn(async () => undefined),
    };
    await expect(createReplicated(api, 'm', schedule, items)).rejects.toThrow('rede');
    expect(api.deleteSchedule.mock.calls).toEqual([
      ['m', 'a'],
      ['m', 'b'],
    ]);
  });

  it('se não consegue desfazer, diz quais datas ficaram', async () => {
    const api = {
      createScheduleWithAssignments: vi
        .fn()
        .mockResolvedValueOnce('a')
        .mockResolvedValueOnce('b')
        .mockRejectedValueOnce(new Error('rede')),
      deleteSchedule: vi.fn(async (_mid: string, id: string) => {
        if (id === 'b') throw new Error('rede');
      }),
    };
    const error = await createReplicated(api, 'm', schedule, items).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ReplicationLeftoverError);
    expect((error as ReplicationLeftoverError).dates).toEqual(['2027-01-24']);
  });
});
