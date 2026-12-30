// Letra inventada para teste. Não é música real: sem direitos autorais.
export const TONE = 'E (com forma de D)';
export const CAPO = '2ª casa';

// Formas em D, capotraste na 2ª casa: soante em E. Colunas por padEnd, para não contar espaços à mão.
export const BODY = [
  '[Entrada] D  A  Bm7  G',
  '',
  `${'D'.padEnd(18)}A`,
  '  Rio manso passa perto da janela',
  `${'Bm7'.padEnd(18)}G`,
  '  Levo a luz que a manhã deixou',
  '',
  'A',
  '  Canto baixo pra não acordar',
].join('\n');
