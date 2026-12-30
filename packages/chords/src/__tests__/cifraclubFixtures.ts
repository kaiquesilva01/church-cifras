// Letra inventada para teste. Não é música real: sem direitos autorais.
export const ZW = '\u200B';

export const TONE = 'Bb (com forma de G)';
export const CAPO = '3ª casa';

// textContent do <pre>, linha a linha. ZW espalhados, inclusive dentro de palavra.
export const BODY_LINES: string[] = [
  `${ZW}[Intro] G  C9  Em7  D`,
  '',
  `${ZW}[Primeira Parte]`,
  '',
  `${ZW}G                    C9`,
  `${ZW}  Um caminho novo se abre à frente`,
  'Em7                  D',
  `  Eu sigo com passos fir${ZW}mes e leves`,
  '',
  '[Refrão]',
  '',
  'A                    E',
  '  Canto um hino de alegria',
  'E',
  '  Somos um só povo em oração',
];

export const BODY_TEXT = BODY_LINES.join('\n');

// Mesmo conteúdo em HTML residual: cada linha inteira envolvida numa <div>. Não há <b> nos
// acordes: a fixture não separa os acordes. Cobrir <b> é feito nos testes de htmlToText (Tarefa 2).
// Sem \n entre as <div>, porque o HTML real não tem quebra entre blocos.
export const BODY_HTML = BODY_LINES.map((l) => `<div>${l}</div>`).join('');

// Saída esperada para TONE + CAPO. Sem ZW, com a mesma indentação.
export const EXPECTED_FULL = [
  'Tom: Bb (com forma de G)',
  'Capotraste: 3ª casa',
  '',
  '[Intro] G  C9  Em7  D',
  '',
  '[Primeira Parte]',
  '',
  'G                    C9',
  '  Um caminho novo se abre à frente',
  'Em7                  D',
  '  Eu sigo com passos firmes e leves',
  '',
  '[Refrão]',
  '',
  'A                    E',
  '  Canto um hino de alegria',
  'E',
  '  Somos um só povo em oração',
].join('\n');
