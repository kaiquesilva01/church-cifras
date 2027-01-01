import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';

/** Nome público ainda em análise e domínio próprio a caminho: os dois só existem aqui. */
export const LANDING_SITE = {
  brand: 'Church Cifras',
  url: 'https://louvor-hajaluz.web.app/conhecer/',
};

export const fillSite = (html: string): string =>
  html.replaceAll('{{brand}}', LANDING_SITE.brand).replaceAll('{{url}}', LANDING_SITE.url);

const TOKENS_MARK = '/* @theme-tokens */';

/** Os blocos de cor de `styles.css` (claro e escuro), sem o resto dos estilos do app. */
export function themeTokens(stylesCss: string): string {
  const end = stylesCss.indexOf('\n* {');
  if (end < 0) throw new Error('styles.css: fim dos blocos de tokens não encontrado.');
  return stylesCss.slice(0, end);
}

/** Landing page (`/conhecer/`): preenche nome e endereço e reusa os tokens do app, sem copiá-los. */
export function landingPlugin(): Plugin {
  const stylesFile = resolve(import.meta.dirname, '../src/ui/styles.css');
  return {
    name: 'cifras:landing',
    enforce: 'pre',
    transform(code, id) {
      if (!id.split('?')[0]!.endsWith('/landing/landing.css')) return null;
      this.addWatchFile(stylesFile);
      return {
        code: code.replace(TOKENS_MARK, () => themeTokens(readFileSync(stylesFile, 'utf8'))),
        map: null,
      };
    },
    transformIndexHtml: { order: 'pre', handler: fillSite },
  };
}
