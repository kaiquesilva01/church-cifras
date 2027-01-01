import type { FontId } from '@cifras/overlay/ops';

// One dynamic import per font: Vite emits each TTF as an asset and nothing lands in the main bundle.
const FONT_URLS: Record<FontId, () => Promise<{ default: string }>> = {
  'mono-bold': () => import('@cifras/overlay/fonts/LiberationMono-Bold.ttf?url'),
  'mono-regular': () => import('@cifras/overlay/fonts/LiberationMono-Regular.ttf?url'),
  'sans-bold': () => import('@cifras/overlay/fonts/LiberationSans-Bold.ttf?url'),
  'sans-regular': () => import('@cifras/overlay/fonts/LiberationSans-Regular.ttf?url'),
  'roboto-bold': () => import('@cifras/overlay/fonts/Roboto-Bold.ttf?url'),
  'roboto-regular': () => import('@cifras/overlay/fonts/Roboto-Regular.ttf?url'),
  'robotomono-bold': () => import('@cifras/overlay/fonts/RobotoMono-Bold.ttf?url'),
  'robotomono-regular': () => import('@cifras/overlay/fonts/RobotoMono-Regular.ttf?url'),
};

const cache = new Map<string, Promise<Uint8Array>>();

async function download(
  key: string,
  importUrl: () => Promise<{ default: string }>,
): Promise<Uint8Array> {
  const { default: url } = await importUrl();
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Não foi possível carregar a fonte ${key}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Um cache e um retry por chave: falha não fica no cache, a próxima chamada tenta de novo. */
function loadAsset(
  key: string,
  importUrl: () => Promise<{ default: string }>,
): Promise<Uint8Array> {
  let promise = cache.get(key);
  if (!promise) {
    promise = download(key, importUrl);
    cache.set(key, promise);
    // A failed download must not stick: the next call tries again.
    const current = promise;
    current.catch(() => {
      if (cache.get(key) === current) cache.delete(key);
    });
  }
  return promise;
}

export function loadFontBytes(id: FontId): Promise<Uint8Array> {
  return loadAsset(id, FONT_URLS[id]);
}

/** `♭` e `♯` para o PDF de texto (D11). Mesmo cache e retry de `loadFontBytes` (D30). */
export function loadSymbolFontBytes(): Promise<Uint8Array> {
  return loadAsset(
    'symbols:CifrasSymbols-Regular',
    () => import('@cifras/overlay/fonts/CifrasSymbols-Regular.ttf?url'),
  );
}

export function resetFontCache(): void {
  cache.clear();
}
