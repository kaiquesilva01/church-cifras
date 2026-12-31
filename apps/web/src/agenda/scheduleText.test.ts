import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { shortDate } from './scheduleDate';
import { scheduleText } from './scheduleText';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 30, 12));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('shortDate', () => {
  it('dia da semana, dia e mês; o ano só quando não é o atual', () => {
    expect(shortDate('2026-12-31')).toBe('Qui, 31 dez');
    expect(shortDate('2027-01-03')).toBe('Dom, 3 jan 2027');
  });
});

describe('scheduleText', () => {
  const culto = { title: 'Culto da virada', date: '2026-12-31', time: '22:00' };

  it('título, data e a equipe por função, sem função vazia', () => {
    expect(
      scheduleText(culto, [
        { role: 'Vocal', names: ['Ana', 'Bia'] },
        { role: 'Baixo', names: [] },
        { role: 'Bateria', names: ['Caio'] },
      ]),
    ).toBe(
      [
        '📅 *Culto da virada*',
        'Qui, 31 dez • 22:00',
        '',
        '*Equipe:*',
        '• *Vocal:* Ana, Bia',
        '• *Bateria:* Caio',
      ].join('\n'),
    );
  });

  it('sem ninguém: a definir', () => {
    expect(scheduleText(culto, [{ role: 'Vocal', names: [] }])).toMatch(/A definir$/);
  });
});
