/** Campos de um arranjo que a remoção e a guarda usam. `storagePath` é null quando não há PDF (arranjo de texto). */
export type ArrangementInfo = {
  slug: string;
  key: string;
  source: string;
  storagePath: string | null;
};

export function arrangementInfo(slug: string, data: Record<string, unknown>): ArrangementInfo {
  const storagePath = data.storagePath;
  return {
    slug,
    key: String(data.key ?? ''),
    source: String(data.source ?? ''),
    storagePath: typeof storagePath === 'string' && storagePath !== '' ? storagePath : null,
  };
}
