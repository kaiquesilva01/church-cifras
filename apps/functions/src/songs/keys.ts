import { compareKeys, parseKey, type KeyName } from '@cifras/chords';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';

export function summarizeArrangements(
  docs: Array<{ key: string; source: string; writer?: string }>,
): {
  keys: KeyName[];
  handmadeKeys: KeyName[];
  handmadePdfKeys: KeyName[];
} {
  const keys = new Set<KeyName>();
  const handmade = new Set<KeyName>();
  const handmadePdf = new Set<KeyName>();
  for (const doc of docs) {
    const parsed = parseKey(doc.key);
    // Só aceita o nome canônico exato (parseKey normaliza "c" para "C", por exemplo).
    if (!parsed || parsed.name !== doc.key) continue;
    keys.add(parsed.name);
    if (doc.source === 'handmade') {
      handmade.add(parsed.name);
      // Documentos antigos não têm writer: são PDF feito à mão.
      if (doc.writer !== 'text') handmadePdf.add(parsed.name);
    }
  }
  return {
    keys: [...keys].sort(compareKeys),
    handmadeKeys: [...handmade].sort(compareKeys),
    handmadePdfKeys: [...handmadePdf].sort(compareKeys),
  };
}

export const onArrangementWritten = onDocumentWritten(
  { document: 'songs/{songId}/arrangements/{slug}', region: 'southamerica-east1' },
  async (event) => {
    const db = getFirestore();
    const songRef = db.doc(`songs/${event.params.songId}`);
    await db.runTransaction(async (tx) => {
      if (!(await tx.get(songRef)).exists) return;
      const snapshot = await tx.get(songRef.collection('arrangements'));
      const summary = summarizeArrangements(
        snapshot.docs.map((d) => ({
          key: String(d.data().key ?? ''),
          source: String(d.data().source ?? ''),
          writer: String(d.data().writer ?? ''),
        })),
      );
      // update (nunca set merge): música apagada não é recriada.
      tx.update(songRef, { ...summary, updatedAt: FieldValue.serverTimestamp() });
    });
  },
);
