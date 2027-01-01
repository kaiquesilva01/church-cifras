export { KEY_OPTIONS, parseKey, prefersFlats, relativeMajorPc } from './keys';
export type { Key, KeyName } from './keys';
export { noteName, pitchClass } from './notes';
export { parseChord, semitonesBetween, transposeChord } from './chord';
export type { Chord } from './chord';
export {
  analyzeSegment,
  classifySegment,
  isLabel,
  mergeFragments,
  parseChordToken,
  segmentLine,
  spanInRun,
  tokenizeSegment,
} from './lines';
export type { ChordToken, SegmentAnalysis, Measure, TextLine, TextRun, Token } from './lines';
export { findKeyIndicator } from './keyIndicator';
export type { KeyIndicator } from './keyIndicator';
export { findChords } from './findChords';
export type { ChordOccurrence } from './findChords';
export { extractLyrics } from './lyrics';
export type { LyricsOptions } from './lyrics';
export { buildTransposePlan } from './plan';
export type { Replacement, SuspectSegment, TransposePlan } from './plan';
export { artistIdFromName, compareKeys, keyFromSlug, keySlug } from './catalog';
export { normalizeText, suggestMetadata } from './metadata';
export type { MetadataSuggestion } from './metadata';
export { BPM_MAX, BPM_MIN, isValidBpm } from './bpm';
export { formatCifraClub } from './cifraclub';
export type { CifraClubInput, CifraClubText, CifraClubWarning } from './cifraclub';
export { cifraTextStats } from './cifraText';
export type { CifraTextStats } from './cifraText';
export { classifyBody, classifyLine } from './cifraclubLines';
export type { ClassifiedLine, LineKind } from './cifraclubLines';
export { collapseRepeats } from './cifraclubCollapse';
export type { CollapseResult, StropheCollapse } from './cifraclubCollapse';
export { capoSemitones, removeCapo, resolveShapeKey, shapeKeyFromTone } from './cifraclubCapo';
export type { RemoveCapoInput, RemoveCapoResult, ShapeKeyResult } from './cifraclubCapo';
export { composeCifraText } from './cifraclubImport';
export type { ComposeInput, ComposeResult } from './cifraclubImport';
export { CifraClubError } from './cifraclubErrors';
export type { CifraClubErrorCode } from './cifraclubErrors';
export { extractCifraClubPage, isCifraClubPageUrl } from './cifraclubPage';
export type { CifraClubPageFields } from './cifraclubPage';
export { extractCifraFromMarkdown } from './cifraclubMarkdown';
export type { MarkdownCifraFields } from './cifraclubMarkdown';
export { extractCifraFromResponse } from './cifraclubSource';
export { isJinaTargetError } from './cifraclubJina';
export {
  cifraClubSearchTarget,
  MAX_CANDIDATES,
  MAX_QUERY_LENGTH,
  normalizeQuery,
  parseCifraClubSearch,
} from './cifraclubSearch';
export type { CifraClubCandidate } from './cifraclubSearch';
