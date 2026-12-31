import { getFirestore } from 'firebase-admin/firestore';
import { createPushDeps } from './adminDeps';
import { createMarkerDeps } from './markers';
import type { NewAssignmentDeps } from './newAssignment';

const EMULATOR_WAIT_MS = 500;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

/** Implementação real. A consulta de grupo usa o índice composto de `assignments` (Minha Escala). */
export function createNewAssignmentDeps(): NewAssignmentDeps {
  return {
    ...createPushDeps(),
    ...createMarkerDeps(),
    listAssignmentsOf: async (ministryId, memberId, from) =>
      (
        await getFirestore()
          .collectionGroup('assignments')
          .where('memberId', '==', memberId)
          .where('ministryId', '==', ministryId)
          .where('date', '>=', from)
          .get()
      ).docs.map((d) => d.data()),
    getSchedule: async (ministryId, scheduleId) => {
      const data = (
        await getFirestore().doc(`ministries/${ministryId}/schedules/${scheduleId}`).get()
      ).data();
      return data ? { title: text(data.title), time: text(data.time) } : null;
    },
    listRoleNames: async (ministryId) =>
      new Map(
        (await getFirestore().collection(`ministries/${ministryId}/roles`).get()).docs.map((d) => [
          d.id,
          text(d.data().name),
        ]),
      ),
    // O emulador roda um evento por vez: a espera cheia viraria fila.
    wait: (ms) =>
      new Promise((resolve) =>
        setTimeout(resolve, process.env.FUNCTIONS_EMULATOR === 'true' ? EMULATOR_WAIT_MS : ms),
      ),
  };
}
