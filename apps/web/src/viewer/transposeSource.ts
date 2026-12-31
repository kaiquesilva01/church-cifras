import { compareKeys } from '@cifras/chords';
import type { KeyName } from '@cifras/chords';
import { isPdfArrangement } from '../catalog/types';
import type { ArrangementView, PdfArrangementView } from './useSongArrangements';

// Source of a transposition: the open key if handmade; else the handmade key it was derived from;
// else the first handmade key. Never a generated one, so errors do not compound, and never text
// (text has no PDF to overlay), even when it is the open key.
export function pickTransposeSource(
  arrangements: ArrangementView[],
  openKey: KeyName | null,
): PdfArrangementView | null {
  const pdf = arrangements.filter(isPdfArrangement);
  const handmade = pdf
    .filter((a) => a.source === 'handmade')
    .sort((a, b) => compareKeys(a.key, b.key));
  const open = openKey ? pdf.find((a) => a.key === openKey) : undefined;
  if (open?.source === 'handmade') return open;
  const derived = open?.derivedFromKey;
  return (derived ? handmade.find((a) => a.key === derived) : undefined) ?? handmade[0] ?? null;
}
