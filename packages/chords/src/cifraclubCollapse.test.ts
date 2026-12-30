import { describe, expect, it } from 'vitest';
import { collapseRepeats } from './cifraclubCollapse';
import { classifyBody } from './cifraclubLines';
import { BRIDGE, CHORUS, SECTION } from './__tests__/cifraclubCollapseFixtures';

// Linhas de corpo (texto cru) -> linhas classificadas, pelo mesmo caminho de formatCifraClub.
const body = (rows: string[]) => classifyBody(rows);

describe('collapseRepeats', () => {
  it('sem repetição: nada muda e não há colapso', () => {
    const r = collapseRepeats(body([...CHORUS, '', ...BRIDGE]));
    expect(r.text).toBe([...CHORUS, '', ...BRIDGE].join('\n'));
    expect(r.collapses).toEqual([]);
  });

  it('duas estrofes idênticas seguidas viram uma com (2x)', () => {
    const r = collapseRepeats(body([...CHORUS, '', ...CHORUS]));
    expect(r.text).toBe([...CHORUS, '(2x)'].join('\n'));
    expect(r.collapses).toEqual([{ at: 0, times: 2, originalStart: 0, originalLength: 9 }]);
  });

  it('três repetições seguidas viram (3x)', () => {
    const r = collapseRepeats(body([...CHORUS, '', ...CHORUS, '', ...CHORUS]));
    expect(r.text).toBe([...CHORUS, '(3x)'].join('\n'));
    expect(r.collapses).toEqual([{ at: 0, times: 3, originalStart: 0, originalLength: 14 }]);
  });

  it('colapsa dentro de uma seção e mantém a linha em branco depois do grupo', () => {
    const r = collapseRepeats(body([SECTION, '', ...CHORUS, '', ...CHORUS, '', ...BRIDGE]));
    expect(r.text).toBe([SECTION, '', ...CHORUS, '(2x)', '', ...BRIDGE].join('\n'));
    expect(r.collapses).toEqual([{ at: 2, times: 2, originalStart: 2, originalLength: 9 }]);
  });

  it('estrofes iguais separadas por outra estrofe ou por seção não colapsam', () => {
    const outraEstrofe = collapseRepeats(body([...CHORUS, '', ...BRIDGE, '', ...CHORUS]));
    expect(outraEstrofe.collapses).toEqual([]);
    expect(outraEstrofe.text).toBe([...CHORUS, '', ...BRIDGE, '', ...CHORUS].join('\n'));

    const comSecao = collapseRepeats(body([...CHORUS, '', '[Ponte]', '', ...CHORUS]));
    expect(comSecao.collapses).toEqual([]);
  });

  it('estrofe que é só início de outra maior não colapsa', () => {
    const rows = [...CHORUS, '', ...CHORUS, '  Mais uma linha'];
    const r = collapseRepeats(body(rows));
    expect(r.collapses).toEqual([]);
    expect(r.text).toBe(rows.join('\n'));
  });

  it('só o trecho repetido colapsa: X, Y, Y vira X, Y, (2x)', () => {
    const r = collapseRepeats(body([...BRIDGE, '', ...CHORUS, '', ...CHORUS]));
    expect(r.text).toBe([...BRIDGE, '', ...CHORUS, '(2x)'].join('\n'));
    expect(r.collapses).toEqual([{ at: 3, times: 2, originalStart: 3, originalLength: 9 }]);
  });

  it('dois grupos repetidos na mesma cifra colapsam cada um', () => {
    const r = collapseRepeats(body([...CHORUS, '', ...CHORUS, '', ...BRIDGE, '', ...BRIDGE]));
    expect(r.text).toBe([...CHORUS, '(2x)', '', ...BRIDGE, '(2x)'].join('\n'));
    expect(r.collapses.map((c) => c.at)).toEqual([0, 6]);
  });

  it('linhas em branco extras entre as repetições somem no colapso', () => {
    const r = collapseRepeats(body([...CHORUS, '', '', ...CHORUS]));
    expect(r.text).toBe([...CHORUS, '(2x)'].join('\n'));
    expect(r.collapses[0]?.originalLength).toBe(10);
  });

  it('estrofe com linha ambígua (E) colapsa e preserva a classificação', () => {
    const estrofe = ['  Vou com a fé', 'E'];
    const r = collapseRepeats(body([...estrofe, '', ...estrofe]));
    expect(r.text).toBe([...estrofe, '(2x)'].join('\n'));
    expect(r.lines[1]).toEqual({ kind: 'lyric', text: 'E', ambiguous: true });
  });

  it('bloco só de rótulos não colapsa', () => {
    const r = collapseRepeats(body(['(2x)', '', '(2x)']));
    expect(r.collapses).toEqual([]);
    expect(r.text).toBe('(2x)\n\n(2x)');
  });

  it('o texto colapsado relê com os mesmos tipos de linha (o marcador é rótulo)', () => {
    const r = collapseRepeats(body([...CHORUS, '', ...CHORUS]));
    const reread = classifyBody(r.text.split('\n'));
    expect(reread.map((l) => l.kind)).toEqual(r.lines.map((l) => l.kind));
    expect(reread.at(-1)?.kind).toBe('label');
  });

  it('não altera a entrada e devolve o original intacto', () => {
    const input = body([...CHORUS, '', ...CHORUS]);
    const snapshot = JSON.parse(JSON.stringify(input));
    const r = collapseRepeats(input);
    expect(input).toEqual(snapshot);
    expect(r.originalText).toBe([...CHORUS, '', ...CHORUS].join('\n'));
    expect(r.original).toEqual(snapshot);
  });
});
