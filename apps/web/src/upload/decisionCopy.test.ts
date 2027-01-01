import { describe, expect, it } from 'vitest';
import { decisionBanner } from './decisionCopy';

const ctx = { keyLabel: 'G', blockedKey: 'G' };

describe('decisionBanner', () => {
  it('keeps the add-key text', () => {
    expect(decisionBanner('add-key', ctx)).toBe('Essa música já existe. Vamos adicionar o tom G.');
  });

  it('explains that the generated key will be replaced', () => {
    expect(decisionBanner('replace-generated', { keyLabel: 'G', blockedKey: 'G' })).toBe(
      'Essa música já existe. O tom G foi gerado pelo sistema. O que você está enviando vai substituir o gerado.',
    );
  });

  it('explains the handmade arrangement block', () => {
    expect(decisionBanner('blocked', { keyLabel: 'G', blockedKey: 'D' })).toBe(
      'Essa música já tem um arranjo enviado à mão em D. Para trocar, peça a um admin para apagar o tom antes.',
    );
  });

  it('has no banner for a new song', () => {
    expect(decisionBanner('new-song', ctx)).toBeNull();
  });
});
