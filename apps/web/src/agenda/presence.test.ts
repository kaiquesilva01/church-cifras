import { describe, expect, it } from 'vitest';
import { countLabel, countPresence, refusedText, whereLabel } from './presence';

describe('countPresence', () => {
  it('conta por status, com zero onde não há ninguém', () => {
    expect(countPresence([])).toEqual({ pending: 0, confirmed: 0, absent: 0 });
    expect(
      countPresence([{ status: 'confirmed' }, { status: 'pending' }, { status: 'confirmed' }]),
    ).toEqual({ pending: 1, confirmed: 2, absent: 0 });
  });
});

describe('whereLabel', () => {
  it('distingue o mesmo culto em outra data ou horário', () => {
    const culto = { title: 'Culto de domingo', date: '2099-12-20', time: '10:00' };
    expect(whereLabel('Vocal', culto)).toBe('Vocal, Culto de domingo, 20 Dez, 10:00');
  });
});

describe('refusedText', () => {
  it('diz a resposta que vale, ou que a pessoa saiu', () => {
    expect(refusedText('Vocal', 'confirmed')).toBe(
      'Sua resposta em Vocal não foi salva: já havia outra, “Confirmado”.',
    );
    expect(refusedText('Vocal')).toBe('Sua resposta não foi salva: você não está mais em Vocal.');
  });
});

describe('countLabel', () => {
  it('singular só para um', () => {
    expect(countLabel('confirmed', 1)).toBe('1 confirmado');
    expect(countLabel('pending', 2)).toBe('2 pendentes');
    expect(countLabel('absent', 0)).toBe('0 ausentes');
  });
});
