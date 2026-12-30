import { describe, expect, it } from 'vitest';
import { dayEyebrow, dayMonthLabel, weekdayName } from './screenDate';

describe('dayEyebrow', () => {
  it('writes the weekday, day and short month in Portuguese', () => {
    expect(dayEyebrow(new Date(2026, 10, 17))).toBe('Terça, 17 Nov');
    expect(dayEyebrow(new Date(2026, 10, 22))).toBe('Domingo, 22 Nov');
    expect(dayEyebrow(new Date(2026, 0, 1))).toBe('Quinta, 1 Jan');
  });
});

describe('weekdayName', () => {
  it('devolve o dia da semana por extenso, com inicial maiúscula, sem fuso', () => {
    expect(weekdayName('2026-12-21')).toBe('Segunda');
    expect(weekdayName('2026-12-27')).toBe('Domingo');
    expect(weekdayName('2026-12-24')).toBe('Quinta');
  });
});

describe('dayMonthLabel', () => {
  it('separa dia (sem zero à esquerda) e mês abreviado', () => {
    expect(dayMonthLabel('2026-12-21')).toEqual({ day: '21', month: 'Dez' });
    expect(dayMonthLabel('2026-01-05')).toEqual({ day: '5', month: 'Jan' });
  });
});
