import type { FontBytesLoader } from '@cifras/overlay/ops';
import type { TextCifra, TextWarning } from '@cifras/overlay';
import { loadFontBytes, loadSymbolFontBytes } from './loadFonts';

/**
 * Gera o PDF sob demanda (D21). `@cifras/overlay` entra só aqui, por import dinâmico (lazyOverlay.test).
 * Não persiste nada.
 */
export async function exportTextPdf(
  cifra: TextCifra,
  loadFont: FontBytesLoader = loadFontBytes,
): Promise<{ pdf: Uint8Array; warnings: TextWarning[] }> {
  const { createTextWriter } = await import('@cifras/overlay');
  const writer = createTextWriter({ loadFont, loadSymbolFont: loadSymbolFontBytes });
  return writer.write(cifra);
}
