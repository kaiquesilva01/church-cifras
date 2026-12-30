import {
  collection,
  Firestore,
  writeBatch,
  doc,
  serverTimestamp,
  getDocs,
  query,
  where,
  DocumentData,
} from 'firebase/firestore';
import type { Assignment, Unavailability } from '../../../web/src/agenda/types';

export interface ScheduleInput {
  title: string;
  date: string;
  time: string;
  createdBy: string;
}

function generateId(): string {
  // Generate a random Firestore-like ID (20 chars, alphanumeric)
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let id = '';
  for (let i = 0; i < 20; i++) {
    id += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return id;
}

function toUnavailability(id: string, data: DocumentData): Unavailability {
  const reason = typeof data.reason === 'string' ? data.reason : undefined;
  return {
    id,
    memberId: typeof data.memberId === 'string' ? data.memberId : '',
    date: typeof data.date === 'string' ? data.date : '',
    ...(reason !== undefined ? { reason } : {}),
    createdAt: data.createdAt?.toDate?.() ?? null,
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
  };
}

/**
 * Creates a schedule with assignments in a single atomic batch write.
 * Deduplicates assignments by ${memberId}:${role} before writing.
 * Returns the generated schedule ID and the deduplicated assignments.
 */
export async function createScheduleWithAssignments(
  db: Firestore,
  mid: string,
  escala: ScheduleInput,
  atribuicoes: Assignment[],
): Promise<{ scheduleId: string; assignments: Assignment[] }> {
  const batch = writeBatch(db);

  // Generate local ID for the schedule
  const scheduleId = generateId();
  const scheduleRef = doc(db, `ministries/${mid}/schedules/${scheduleId}`);

  // Write schedule document
  batch.set(scheduleRef, {
    title: escala.title,
    date: escala.date,
    time: escala.time,
    createdBy: escala.createdBy,
    createdAt: serverTimestamp(),
  });

  // Deduplicate assignments by ${memberId}:${roleId}
  const seen = new Set<string>();
  const deduplicatedAssignments: Assignment[] = [];

  for (const attr of atribuicoes) {
    const key = `${attr.memberId}:${attr.roleId}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduplicatedAssignments.push(attr);

      // Generate local ID for assignment
      const assignmentId = generateId();
      const assignmentRef = doc(scheduleRef, 'assignments', assignmentId);

      // Write assignment document
      batch.set(assignmentRef, {
        memberId: attr.memberId,
        roleId: attr.roleId,
        ministryId: mid,
        scheduleId,
        date: attr.date,
        status: attr.status,
        createdBy: attr.createdBy,
        createdAt: serverTimestamp(),
      });
    }
  }

  // Commit batch atomically
  await batch.commit();

  return {
    scheduleId,
    assignments: deduplicatedAssignments,
  };
}

/**
 * Queries unavailability records by date.
 * Returns array of Unavailability records for the given date.
 */
export async function queryUnavailabilityByDate(
  db: Firestore,
  mid: string,
  date: string,
): Promise<Unavailability[]> {
  const q = query(
    collection(db, `ministries/${mid}/unavailability`),
    where('date', '==', date),
  );

  const snap = await getDocs(q);

  return snap.docs.map((d) => toUnavailability(d.id, d.data()));
}
