import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  getDocsFromServer,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import type { FirebaseServices } from '../lib/firebase';
import { assignmentId, splitAssignments, type AssignmentPair } from './assignments';
import { compareSchedules } from './schedules';
import type { Role, Schedule, Unavailability } from './types';

export interface MemberEntry {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  /** Ids de `roles` que a pessoa exerce (pode haver ids de funções já excluídas). */
  roles: string[];
}

export interface AgendaApi {
  listRoles(ministryId: string): Promise<Role[]>;
  listMembers(ministryId: string): Promise<MemberEntry[]>;
  createRole(
    ministryId: string,
    input: { id: string; name: string; createdBy: string },
  ): Promise<void>;
  deleteRole(ministryId: string, roleId: string): Promise<void>;
  setMemberRoles(ministryId: string, uid: string, roles: string[]): Promise<void>;
  listUnavailability(ministryId: string, memberId: string): Promise<Unavailability[]>;
  /** A de todos os membros (visão do admin). */
  listAllUnavailability(ministryId: string): Promise<Unavailability[]>;
  /** A de todos os membros numa data (ao montar a escala). */
  listUnavailabilityOn(ministryId: string, date: string): Promise<Unavailability[]>;
  createUnavailability(
    ministryId: string,
    input: { id: string; memberId: string; date: string; reason?: string },
  ): Promise<void>;
  deleteUnavailability(ministryId: string, id: string): Promise<void>;
  listSchedules(ministryId: string): Promise<Schedule[]>;
  /** Cria a escala com quem vai servir. Se o servidor recusa uma parte, desfaz o que gravou e repassa o erro. */
  createScheduleWithAssignments(
    ministryId: string,
    schedule: { title: string; date: string; time: string; createdBy: string },
    assignments: readonly AssignmentPair[],
  ): Promise<void>;
}

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function dateOf(value: unknown): Date | null {
  const stamp = value as { toDate?: () => Date } | undefined;
  return typeof stamp?.toDate === 'function' ? stamp.toDate() : null;
}

function toRole(id: string, data: DocumentData): Role {
  return {
    id,
    name: text(data.name) ?? '',
    createdAt: dateOf(data.createdAt),
    createdBy: text(data.createdBy) ?? '',
  };
}

function toUnavailability(id: string, data: DocumentData): Unavailability {
  const reason = text(data.reason);
  return {
    id,
    memberId: text(data.memberId) ?? '',
    date: text(data.date) ?? '',
    ...(reason !== null ? { reason } : {}),
    createdAt: dateOf(data.createdAt),
    createdBy: text(data.createdBy) ?? '',
  };
}

function toSchedule(id: string, data: DocumentData): Schedule {
  return {
    id,
    title: text(data.title) ?? '',
    date: text(data.date) ?? '',
    time: text(data.time) ?? '',
    createdAt: dateOf(data.createdAt),
    createdBy: text(data.createdBy) ?? '',
  };
}

/** Leituras e escritas pelo SDK; as Rules fazem a checagem (sem Cloud Function). */
export function createAgendaApi({ db }: Pick<FirebaseServices, 'db'>): AgendaApi {
  const roleDoc = (ministryId: string, roleId: string) =>
    doc(db, 'ministries', ministryId, 'roles', roleId);

  return {
    async listRoles(ministryId) {
      const snap = await getDocs(collection(db, 'ministries', ministryId, 'roles'));
      return snap.docs
        .map((d) => toRole(d.id, d.data()))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    },

    async listMembers(ministryId) {
      const snap = await getDocs(collection(db, 'ministries', ministryId, 'members'));
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            displayName: text(data.displayName),
            email: text(data.email),
            photoURL: text(data.photoURL),
            roles: Array.isArray(data.roles)
              ? data.roles.filter((r: unknown): r is string => typeof r === 'string')
              : [],
          };
        })
        .sort((a, b) => (a.displayName ?? '').localeCompare(b.displayName ?? '', 'pt-BR'));
    },

    async createRole(ministryId, input) {
      await setDoc(roleDoc(ministryId, input.id), {
        name: input.name,
        createdBy: input.createdBy,
        createdAt: serverTimestamp(),
      });
    },

    async deleteRole(ministryId, roleId) {
      await deleteDoc(roleDoc(ministryId, roleId));
    },

    async setMemberRoles(ministryId, uid, roles) {
      await updateDoc(doc(db, 'ministries', ministryId, 'members', uid), { roles });
    },

    async listUnavailability(ministryId, memberId) {
      const q = query(
        collection(db, 'ministries', ministryId, 'unavailability'),
        where('memberId', '==', memberId),
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => toUnavailability(d.id, d.data()))
        .sort((a, b) => a.date.localeCompare(b.date));
    },

    async listAllUnavailability(ministryId) {
      const snap = await getDocs(collection(db, 'ministries', ministryId, 'unavailability'));
      return snap.docs
        .map((d) => toUnavailability(d.id, d.data()))
        .sort((a, b) => a.date.localeCompare(b.date));
    },

    async listUnavailabilityOn(ministryId, date) {
      // Do servidor: sem conexão, o cache esconderia uma indisponibilidade recente em vez de dar erro.
      const snap = await getDocsFromServer(
        query(
          collection(db, 'ministries', ministryId, 'unavailability'),
          where('date', '==', date),
        ),
      );
      return snap.docs.map((d) => toUnavailability(d.id, d.data()));
    },

    async createUnavailability(ministryId, input) {
      // createdBy é o próprio memberId: a Rule exige createdBy == memberId == request.auth.uid.
      await setDoc(doc(db, 'ministries', ministryId, 'unavailability', input.id), {
        memberId: input.memberId,
        date: input.date,
        createdBy: input.memberId,
        createdAt: serverTimestamp(),
        ...(input.reason ? { reason: input.reason } : {}),
      });
    },

    async deleteUnavailability(ministryId, id) {
      await deleteDoc(doc(db, 'ministries', ministryId, 'unavailability', id));
    },

    async listSchedules(ministryId) {
      // Sem where nem orderBy: a ordem é do cliente, então não há índice composto a criar.
      const snap = await getDocs(collection(db, 'ministries', ministryId, 'schedules'));
      return snap.docs.map((d) => toSchedule(d.id, d.data())).sort(compareSchedules);
    },

    async createScheduleWithAssignments(ministryId, schedule, assignments) {
      // Id automático (D3): a Rule não restringe o id do documento.
      const scheduleRef = doc(collection(db, 'ministries', ministryId, 'schedules'));
      const assignmentRef = (pair: AssignmentPair) =>
        doc(
          db,
          'ministries',
          ministryId,
          'schedules',
          scheduleRef.id,
          'assignments',
          assignmentId(pair),
        );
      const { title, date, time, createdBy } = schedule;
      const [first = [], ...rest] = splitAssignments(assignments);

      const commit = (pairs: readonly AssignmentPair[], withSchedule: boolean) => {
        const batch = writeBatch(db);
        if (withSchedule) {
          batch.set(scheduleRef, { title, date, time, createdBy, createdAt: serverTimestamp() });
        }
        for (const pair of pairs) {
          batch.set(assignmentRef(pair), {
            memberId: pair.memberId,
            roleId: pair.roleId,
            ministryId,
            scheduleId: scheduleRef.id,
            date,
            status: 'pending',
            createdBy,
            createdAt: serverTimestamp(),
          });
        }
        return batch.commit();
      };

      await commit(first, true);
      try {
        for (const pairs of rest) await commit(pairs, false);
      } catch (error) {
        // Apaga todas, não só as confirmadas: um lote pode ter gravado sem a resposta chegar.
        const undo = writeBatch(db);
        for (const pair of [first, ...rest].flat()) undo.delete(assignmentRef(pair));
        undo.delete(scheduleRef);
        await undo.commit().catch(() => undefined);
        throw error;
      }
    },
  };
}
