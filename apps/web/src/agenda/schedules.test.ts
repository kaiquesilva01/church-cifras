import { describe, expect, it } from 'vitest';
import {
  checkScheduleDate,
  checkScheduleTime,
  checkScheduleTitle,
  compareSchedules,
} from './schedules';

describe('checkScheduleTitle', () => {
  it('acusa vazio ou só espaços', () => {
    expect(checkScheduleTitle('')).toBe('empty');
    expect(checkScheduleTitle('   ')).toBe('empty');
  });

  it('aceita até 80 caracteres e acusa 81', () => {
    expect(checkScheduleTitle('a'.repeat(80))).toBeNull();
    expect(checkScheduleTitle('a'.repeat(81))).toBe('too-long');
  });

  it('conta code points como a Rule (size()), não unidades UTF-16', () => {
    expect(checkScheduleTitle('😀'.repeat(80))).toBeNull();
    expect(checkScheduleTitle('😀'.repeat(81))).toBe('too-long');
  });

  it('confere o tamanho depois de aparar espaços', () => {
    expect(checkScheduleTitle(`  ${'a'.repeat(80)}  `)).toBeNull();
  });
});

describe('checkScheduleDate e checkScheduleTime', () => {
  it('acusam campo vazio e aceitam valor preenchido', () => {
    expect(checkScheduleDate('')).toBe('empty');
    expect(checkScheduleDate('2026-12-27')).toBeNull();
    expect(checkScheduleTime('')).toBe('empty');
    expect(checkScheduleTime('19:30')).toBeNull();
  });
});

describe('compareSchedules', () => {
  it('ordena por data e, no mesmo dia, por horário', () => {
    const list = [
      { date: '2027-01-03', time: '09:00' },
      { date: '2026-12-27', time: '19:30' },
      { date: '2026-12-27', time: '08:00' },
    ];
    expect(list.sort(compareSchedules)).toEqual([
      { date: '2026-12-27', time: '08:00' },
      { date: '2026-12-27', time: '19:30' },
      { date: '2027-01-03', time: '09:00' },
    ]);
  });
});
