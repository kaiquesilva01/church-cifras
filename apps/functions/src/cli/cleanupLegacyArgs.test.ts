import { describe, expect, it } from 'vitest';
import { checkAuthTarget, parseCleanupLegacyArgs } from './cleanupLegacyArgs';

describe('parseCleanupLegacyArgs', () => {
  it('lê --dry-run', () => {
    expect(parseCleanupLegacyArgs(['--dry-run'])).toEqual({ dryRun: true });
  });
  it('sem argumentos grava de verdade', () => {
    expect(parseCleanupLegacyArgs([])).toEqual({ dryRun: false });
  });
  it('recusa argumento desconhecido', () => {
    expect(() => parseCleanupLegacyArgs(['--yes'])).toThrow(/desconhecido/);
  });
  it('aceita --dry-run repetido sem mudar o resultado', () => {
    expect(parseCleanupLegacyArgs(['--dry-run', '--dry-run'])).toEqual({ dryRun: true });
  });
});

describe('checkAuthTarget', () => {
  it('sem emuladores: informa Auth de produção e segue', () => {
    expect(checkAuthTarget({})).toEqual({
      lines: ['Auth: produção (FIREBASE_AUTH_EMULATOR_HOST não definido)'],
      canProceed: true,
    });
  });
  it('Firestore e Auth no emulador: segue e informa o host', () => {
    const result = checkAuthTarget({
      FIRESTORE_EMULATOR_HOST: 'localhost:8080',
      FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099',
    });
    expect(result.canProceed).toBe(true);
    expect(result.lines).toEqual(['Auth: emulador (localhost:9099)']);
  });
  it('Firestore no emulador e Auth sem emulador: recusa (em qualquer modo)', () => {
    const result = checkAuthTarget({ FIRESTORE_EMULATOR_HOST: 'localhost:8080' });
    expect(result.canProceed).toBe(false);
    expect(result.lines.join('\n')).toMatch(/Auth de produção/);
  });
  it('Auth no emulador e Firestore sem emulador: recusa', () => {
    const result = checkAuthTarget({ FIREBASE_AUTH_EMULATOR_HOST: 'localhost:9099' });
    expect(result.canProceed).toBe(false);
    expect(result.lines.join('\n')).toMatch(/Firestore de produção/);
  });
});
