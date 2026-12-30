import { describe, expect, it } from 'vitest';
import { isJinaTargetError } from './cifraclubJina';

describe('isJinaTargetError', () => {
  it('detecta o aviso no início de uma linha', () => {
    expect(isJinaTargetError('Title: x\nWarning: Target URL returned error 404: Not Found\n')).toBe(
      true,
    );
  });
  it('não detecta texto comum nem a palavra solta', () => {
    expect(isJinaTargetError('Title: x\n\nUma frase sobre erro e Target URL.')).toBe(false);
  });
});
