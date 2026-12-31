/**
 * Funções da escala com que todo ministério novo nasce. O admin dele pode mudar e excluir.
 * `section` e `icon`: os ids que a Rule `validRoleLook` aceita.
 */
export const DEFAULT_ROLES = [
  { name: 'Ministro(a)', section: 'voz', icon: 'coroa' },
  { name: 'Backing Vocal', section: 'voz', icon: 'microfone' },
  { name: 'Baixista', section: 'banda', icon: 'baixo' },
  { name: 'Baterista', section: 'banda', icon: 'bateria' },
  { name: 'Guitarrista', section: 'banda', icon: 'guitarra' },
  { name: 'Tecladista', section: 'banda', icon: 'teclado' },
] as const;
