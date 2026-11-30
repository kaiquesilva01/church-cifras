import { describe, expect, it } from 'vitest';
import { parseCleanupLegacyArgs } from './cleanupLegacyArgs';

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
