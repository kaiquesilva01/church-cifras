import { describe, expect, it } from 'vitest';
import {
  checkReason,
  checkUnavailabilityDate,
  formatUnavailabilityDate,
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

describe('formatUnavailabilityDate', () => {
  it('mostra o dia da semana abreviado calculado, depois dd/mm/aaaa', () => {
    expect(formatUnavailabilityDate('2026-12-21')).toBe('seg · 21/12/2026');
    expect(formatUnavailabilityDate('2026-12-26')).toBe('sáb · 26/12/2026');
    expect(formatUnavailabilityDate('2026-01-01')).toBe('qui · 01/01/2026');
  });
});
