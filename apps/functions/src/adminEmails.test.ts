import { describe, expect, it } from 'vitest';
import { isAppAdminEmail, parseAdminEmails } from './adminEmails';

describe('parseAdminEmails', () => {
  it('parses admin emails trimming and lowercasing', () => {
    expect(parseAdminEmails(' A@x.com, ,b@Y.com ')).toEqual(['a@x.com', 'b@y.com']);
    expect(parseAdminEmails(undefined)).toEqual([]);
  });
});

describe('isAppAdminEmail', () => {
  it('matches admin emails case-insensitively', () => {
    expect(isAppAdminEmail(' Admin@Cifras.local ', true, ['admin@cifras.local'])).toBe(true);
    expect(isAppAdminEmail('other@x.com', true, ['admin@cifras.local'])).toBe(false);
    expect(isAppAdminEmail(undefined, true, ['admin@cifras.local'])).toBe(false);
  });

  it('does not grant admin to unverified email', () => {
    expect(isAppAdminEmail('admin@cifras.local', false, ['admin@cifras.local'])).toBe(false);
  });

  it('e-mail verificado na lista vira admin da app', () => {
    expect(isAppAdminEmail('dona@exemplo.test', true, ['dona@exemplo.test'])).toBe(true);
  });

  it('e-mail não verificado não vira admin da app', () => {
    expect(isAppAdminEmail('dona@exemplo.test', false, ['dona@exemplo.test'])).toBe(false);
  });
});
