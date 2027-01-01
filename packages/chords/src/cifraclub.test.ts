import { describe, expect, it } from 'vitest';
import { BODY_HTML, BODY_TEXT, EXPECTED_FULL, TONE, CAPO } from './__tests__/cifraclubFixtures';
import { formatCifraClub } from './cifraclub';

describe('formatCifraClub', () => {
  it('caso feliz: tom, capotraste e corpo em texto', () => {
    const r = formatCifraClub({ tone: TONE, capo: CAPO, body: BODY_TEXT });
    expect(r.text).toBe(EXPECTED_FULL);
  });

  it('capotraste ausente: sem linha Capotraste, capo null, sem aviso por isso', () => {
    const r = formatCifraClub({ tone: TONE, body: BODY_TEXT });
    expect(r.text).toBe(EXPECTED_FULL.replace('Capotraste: 3ª casa\n', ''));
    expect(r.capo).toBeNull();
    expect(r.warnings).not.toContain('missing-tone');
  });

  it('HTML residual dá a mesma saída', () => {
    const r = formatCifraClub({ tone: TONE, capo: CAPO, body: BODY_HTML });
    expect(r.text).toBe(EXPECTED_FULL);
  });

  it('newline cru entre <div> também dá a mesma saída', () => {
    const r = formatCifraClub({
      tone: TONE,
      capo: CAPO,
      body: BODY_HTML.replace(/<\/div><div>/g, '</div>\n<div>'),
    });
    expect(r.text).toBe(EXPECTED_FULL);
  });

  it('\\u200B espalhado não aparece no texto, tone e capo saem limpos', () => {
    const r = formatCifraClub({ tone: '\u200BBb\u200B', capo: '\u200B3ª casa', body: BODY_TEXT });
    expect(r.text).not.toContain('\u200B');
    expect(r.tone).toBe('Bb');
    expect(r.capo).toBe('3ª casa');
  });

  it('tom ausente: sem linha Tom, texto começa em Capotraste, warning missing-tone', () => {
    const r = formatCifraClub({ body: BODY_TEXT, capo: CAPO });
    expect(r.text.startsWith('Capotraste: 3ª casa')).toBe(true);
    expect(r.text).not.toContain('Tom:');
    expect(r.warnings).toContain('missing-tone');
  });

  it('tom não reconhecido: linha mantida, key null, warning unknown-key', () => {
    const r = formatCifraClub({ tone: 'Xyz', body: BODY_TEXT });
    expect(r.text).toContain('Tom: Xyz');
    expect(r.key).toBeNull();
    expect(r.warnings).toContain('unknown-key');
  });

  it('corpo vazio: text só com o tom, warning missing-body', () => {
    const r = formatCifraClub({ tone: TONE, body: '' });
    expect(r.text).toBe('Tom: Bb (com forma de G)');
    expect(r.warnings).toContain('missing-body');
  });

  it('ambiguidade A/E: warning ambiguous-line e linha E marcada como chords ambígua', () => {
    const r = formatCifraClub({ tone: TONE, body: BODY_TEXT });
    expect(r.warnings).toContain('ambiguous-line');
    const e = r.lines.find((l) => l.text === 'E');
    expect(e).toMatchObject({ kind: 'chords', ambiguous: true });
  });

  it('letra E isolada entre linhas vazias: mantém E, marca lyric e ambiguous', () => {
    const r = formatCifraClub({ body: '  Vou com E\n\nE\n\n  Vamos' });
    expect(r.text).toContain('\nE\n');
    const e = r.lines.find((l) => l.text === 'E');
    expect(e).toMatchObject({ kind: 'lyric', ambiguous: true });
    expect(r.warnings).toContain('ambiguous-line');
  });

  it('sem linha em branco repetida entre G e Oi', () => {
    const r = formatCifraClub({ body: 'G\n\n\n\nOi' });
    const texts = r.lines.map((l) => l.text);
    expect(texts).toEqual(['G', '', 'Oi']);
  });

  it('par acorde+letra num único <div> (formato real do Cifra Club) não vira uma letra só', () => {
    // O Cifra Club junta a linha de acordes e a letra abaixo dela no mesmo <div>, separadas por um
    // \n cru (não por divs separadas, como as fixtures acima assumem). Reproduz o bug real (#215).
    const html =
      '<div><b data-chord-name="D5">D5</b>  <b data-chord-name="G9">G9</b>\nUm caminho novo\n</div>';
    const r = formatCifraClub({ body: html });
    expect(r.text).toBe('D5  G9\nUm caminho novo');
    const chordsLine = r.lines.find((l) => l.kind === 'chords');
    expect(chordsLine?.text).toBe('D5  G9');
  });

  it('remove o bloco de tablatura (<div class="tabs">) e mantém o resto', () => {
    const html =
      '<div>Afinação: D A D G A D\n\n[Intro]\n\n</div>' +
      '<div class="tabs"><span class="tab">E|--0--|\nB|--1--|\n</span></div>' +
      '<div><b data-chord-name="G">G</b>\nLetra depois\n</div>';
    const r = formatCifraClub({ body: html });
    expect(r.text).not.toMatch(/[EBGDAe]\|/);
    expect(r.text).toContain('Afinação: D A D G A D');
    expect(r.lines.find((l) => l.text === 'Afinação: D A D G A D')?.kind).toBe('label');
    expect(r.text).toContain('[Intro]');
    expect(r.text).toContain('Letra depois');
  });

  it('corpo de lines bate com o corpo de EXPECTED_FULL', () => {
    const r = formatCifraClub({ tone: TONE, capo: CAPO, body: BODY_TEXT });
    expect(r.lines.map((l) => l.text).join('\n')).toBe(
      EXPECTED_FULL.split('\n').slice(3).join('\n'),
    );
  });
});
