// Full entry: pulls in pdf-lib and fontkit. Import it dynamically; use `./light` for types and ops.
export * from './light';
export { createMeasure, loadFonts } from './measure';
export type { LoadedFonts } from './measure';
export { createOverlayWriter } from './overlayWriter';
export type { ChordWriter } from './overlayWriter';
export { createRewriteWriter } from './rewriteWriter';
export { createTextWriter } from './textWriter';
export type { TextWriter, TextWriteResult, TextWriterLoaders } from './textWriter';
export { layoutTextCifra } from './textLayout';
export type { TextCifra, TextLayout, TextLayoutOptions, TextRow, TextWarning } from './textLayout';
