/**
 * Dos arranjos feitos à mão da música: o primeiro com PDF (storagePath string não vazia, sem olhar writer);
 * 'text-only' se só há texto (writer 'text'); null se não há nenhum dos dois.
 */
export type HandmadeSource = { storagePath: string } | 'text-only' | null;

export function pickHandmadeSource(
  arrangements: Array<{ writer?: unknown; storagePath?: unknown }>,
): HandmadeSource {
  const pdf = arrangements.find(
    (a): a is { storagePath: string } => typeof a.storagePath === 'string' && a.storagePath !== '',
  );
  if (pdf) return { storagePath: pdf.storagePath };
  if (arrangements.some((a) => a.writer === 'text')) return 'text-only';
  return null;
}
