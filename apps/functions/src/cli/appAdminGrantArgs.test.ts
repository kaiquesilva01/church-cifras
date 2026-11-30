import { describe, expect, it } from 'vitest';
import { parseAppAdminGrantArgs } from './appAdminGrantArgs';

describe('parseAppAdminGrantArgs', () => {
  it('lê --email e --dry-run', () => {
    expect(parseAppAdminGrantArgs(['--dry-run', '--email', 'dona@exemplo.test'])).toEqual({
      dryRun: true,
      email: 'dona@exemplo.test',
    });
  });
  it('exige --email', () => {
    expect(() => parseAppAdminGrantArgs(['--dry-run'])).toThrow(/--email/);
  });
  it('recusa o nome antigo --app-admin', () => {
    expect(() => parseAppAdminGrantArgs(['--app-admin', 'dona@exemplo.test'])).toThrow(/--email/);
  });
  it('recusa --email repetido em vez de sobrescrever', () => {
    expect(() =>
      parseAppAdminGrantArgs(['--email', 'a@exemplo.test', '--email', 'b@exemplo.test']),
    ).toThrow(/uma vez/);
  });
  it('recusa e-mail sem @', () => {
    expect(() => parseAppAdminGrantArgs(['--email', 'sem-arroba'])).toThrow(/e-mail/);
  });
});
