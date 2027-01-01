import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TextCifra } from '@cifras/overlay';

const write = vi.fn();
const createTextWriter = vi.fn();

vi.mock('@cifras/overlay', () => ({
  createTextWriter: (...args: unknown[]) => createTextWriter(...args),
}));

import { exportTextPdf } from './textPdf';

const cifra: TextCifra = {
  title: 'Grande é o Senhor',
  tone: 'G',
  capo: null,
  lines: [{ kind: 'chords', text: 'G  C', ambiguous: false }],
};

beforeEach(() => {
  write.mockReset();
  createTextWriter.mockReset();
  createTextWriter.mockReturnValue({ write });
});

describe('exportTextPdf', () => {
  it('devolve o PDF e os avisos do writer', async () => {
    const warnings = [{ kind: 'missing-title' as const }];
    write.mockResolvedValue({ pdf: new Uint8Array([37, 80, 68, 70]), warnings });
    const loadFont = vi.fn(async () => new Uint8Array([1]));

    const result = await exportTextPdf(cifra, loadFont);

    expect(write).toHaveBeenCalledWith(cifra);
    expect(result.pdf).toEqual(new Uint8Array([37, 80, 68, 70]));
    expect(result.warnings).toEqual(warnings);
  });

  it('passa o loadFont injetado e o carregador de símbolos ao writer', async () => {
    write.mockResolvedValue({ pdf: new Uint8Array(), warnings: [] });
    const loadFont = vi.fn(async () => new Uint8Array([1]));

    await exportTextPdf(cifra, loadFont);

    expect(createTextWriter).toHaveBeenCalledTimes(1);
    const loaders = createTextWriter.mock.calls[0]![0] as {
      loadFont: unknown;
      loadSymbolFont: unknown;
    };
    expect(loaders.loadFont).toBe(loadFont);
    expect(typeof loaders.loadSymbolFont).toBe('function');
  });
});
