import { describe, expect, it } from 'vitest';
import {
  checkReason,
  checkUnavailabilityDate,
  datesBetween,
  groupPeriods,
  periodLabel,
  relativeLabel,
  sortPeriods,
  unavailabilityId,
} from './unavailability';

describe('unavailabilityId', () => {
  it('monta o id que a Rule confere: memberId_date', () => {
    expect(unavailabilityId('ana', '2026-12-21')).toBe('ana_2026-12-21');
  });
});

describe('checkUnavailabilityDate', () => {
  it('acusa data vazia e formato fora de YYYY-MM-DD', () => {
    expect(checkUnavailabilityDate('')).toBe('empty');
    expect(checkUnavailabilityDate('21/12/2026')).toBe('invalid');
  });

  it('aceita YYYY-MM-DD', () => {
    expect(checkUnavailabilityDate('2026-12-21')).toBeNull();
  });
});

describe('checkReason', () => {
  it('aceita até 120 caracteres depois de aparar espaços', () => {
    expect(checkReason(`  ${'a'.repeat(120)}  `)).toBeNull();
  });

  it('acusa mais de 120 caracteres', () => {
    expect(checkReason('a'.repeat(121))).toBe('too-long');
  });

  it('conta code points como a Rule (size()), não unidades UTF-16', () => {
    expect(checkReason('😀'.repeat(120))).toBeNull();
    expect(checkReason('😀'.repeat(121))).toBe('too-long');
  });
});

const item = (date: string, reason?: string, memberId = 'ana') => ({
  id: `${memberId}_${date}`,
  memberId,
  date,
  ...(reason !== undefined ? { reason } : {}),
  createdAt: null,
  createdBy: memberId,
});

describe('groupPeriods', () => {
  it('junta dias seguidos da mesma pessoa com o mesmo motivo, mesmo na virada do ano', () => {
    const periods = groupPeriods([
      item('2027-01-01', 'Viagem'),
      item('2026-12-31', 'Viagem'),
      item('2027-01-02', 'Saúde'),
      item('2027-01-04', 'Saúde'),
      item('2027-01-01', 'Viagem', 'bia'),
    ]);
    expect(periods).toEqual([
      { memberId: 'ana', createdBy: 'ana', dates: ['2026-12-31', '2027-01-01'], reason: 'Viagem' },
      { memberId: 'ana', createdBy: 'ana', dates: ['2027-01-02'], reason: 'Saúde' },
      { memberId: 'ana', createdBy: 'ana', dates: ['2027-01-04'], reason: 'Saúde' },
      { memberId: 'bia', createdBy: 'bia', dates: ['2027-01-01'], reason: 'Viagem' },
    ]);
  });
});

it('groupPeriods separa o que a pessoa registrou do que o admin registrou', () => {
  const periods = groupPeriods([
    item('2026-12-21'),
    { ...item('2026-12-22'), createdBy: 'adm' },
    { ...item('2026-12-23'), createdBy: 'adm' },
  ]);
  expect(periods.map((p) => [p.createdBy, p.dates.length])).toEqual([
    ['ana', 1],
    ['adm', 2],
  ]);
});

it('groupPeriods abre outro cartão a cada 31 dias, para dar para editar', () => {
  const january = datesBetween('2027-01-01', '2027-01-31') ?? [];
  const february = datesBetween('2027-02-01', '2027-02-10') ?? [];
  const periods = groupPeriods([...january, ...february].map((d) => item(d, 'Viagem')));
  expect(periods.map((p) => p.dates.length)).toEqual([31, 10]);
});

describe('sortPeriods', () => {
  it('próximas primeiro, passadas no fim, da mais recente à mais antiga', () => {
    const sorted = sortPeriods(
      groupPeriods(['2026-12-01', '2027-02-01', '2026-12-31', '2026-12-10'].map((d) => item(d))),
      '2026-12-31',
    );
    expect(sorted.map((p) => p.dates[0])).toEqual([
      '2026-12-31',
      '2027-02-01',
      '2026-12-10',
      '2026-12-01',
    ]);
  });
});

describe('datesBetween', () => {
  it('traz todos os dias, com as pontas', () => {
    expect(datesBetween('2026-12-31', '2027-01-02')).toEqual([
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(datesBetween('2026-12-31', '2026-12-31')).toEqual(['2026-12-31']);
  });

  it('recusa fim antes do início e mais de 31 dias', () => {
    expect(datesBetween('2027-01-02', '2027-01-01')).toBeNull();
    expect(datesBetween('2027-01-01', '2027-01-31')).toHaveLength(31);
    expect(datesBetween('2027-01-01', '2027-02-01')).toBeNull();
  });
});

describe('rótulos', () => {
  const period = (...dates: string[]) => ({ memberId: 'ana', createdBy: 'ana', dates });

  it('periodLabel: um dia, mesmo mês, mesmo ano e virada do ano', () => {
    expect(periodLabel(period('2026-12-31'))).toBe('Qui, 31 dez 2026');
    expect(periodLabel(period('2027-01-03', '2027-01-04'))).toBe('3 – 4 jan 2027');
    expect(periodLabel(period('2027-01-31', '2027-02-01'))).toBe('31 jan – 1 fev 2027');
    expect(periodLabel(period('2026-12-31', '2027-01-01'))).toBe('31 dez 2026 – 1 jan 2027');
  });

  it('relativeLabel', () => {
    const today = '2026-12-31';
    expect(relativeLabel(period('2026-12-30'), today)).toBe('Passou');
    expect(relativeLabel(period('2026-12-30', '2026-12-31'), today)).toBe('Hoje');
    expect(relativeLabel(period('2027-01-01'), today)).toBe('Amanhã');
    expect(relativeLabel(period('2027-01-10'), today)).toBe('Em 10 dias');
  });
});
