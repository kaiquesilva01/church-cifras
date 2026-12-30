import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import type { FirebaseServices } from '../lib/firebase';
import { compareSchedules } from './schedules';
import type { Assignment, Role, Schedule, Unavailability } from './types';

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
  listAllUnavailability(ministryId: string): Promise<Unavailability[]>;
  createUnavailability(
    ministryId: string,
    input: { id: string; memberId: string; date: string; reason?: string },
  ): Promise<void>;
  deleteUnavailability(ministryId: string, id: string): Promise<void>;
  listSchedules(ministryId: string): Promise<Schedule[]>;
  createSchedule(
    ministryId: string,
    input: { title: string; date: string; time: string; createdBy: string },
  ): Promise<void>;
  createScheduleWithAssignments(
    ministryId: string,
    schedule: { title: string; date: string; time: string; createdBy: string },
    assignments: Assignment[],
  ): Promise<{ scheduleId: string }>;
  getMembersUnavailableByDate(ministryId: string, date: string): Promise<Map<string, string>>;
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
export function createAgendaApi(
  services: Pick<FirebaseServices, 'db' | 'loadFunctions'>,
): AgendaApi {
  const roleDoc = (ministryId: string, roleId: string) =>
    doc(services.db, 'ministries', ministryId, 'roles', roleId);

  return {
    async listRoles(ministryId) {
      const snap = await getDocs(collection(services.db, 'ministries', ministryId, 'roles'));
      return snap.docs
        .map((d) => toRole(d.id, d.data()))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    },

    async listMembers(ministryId) {
      const snap = await getDocs(collection(services.db, 'ministries', ministryId, 'members'));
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
      await updateDoc(doc(services.db, 'ministries', ministryId, 'members', uid), { roles });
    },

    async listUnavailability(ministryId, memberId) {
      const q = query(
        collection(services.db, 'ministries', ministryId, 'unavailability'),
        where('memberId', '==', memberId),
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => toUnavailability(d.id, d.data()))
        .sort((a, b) => a.date.localeCompare(b.date));
    },

    async listAllUnavailability(ministryId) {
      const snap = await getDocs(
        collection(services.db, 'ministries', ministryId, 'unavailability'),
      );
      return snap.docs
        .map((d) => toUnavailability(d.id, d.data()))
        .sort((a, b) => a.date.localeCompare(b.date));
    },

    async createUnavailability(ministryId, input) {
      // createdBy é o próprio memberId: a Rule exige createdBy == memberId == request.auth.uid.
      await setDoc(doc(services.db, 'ministries', ministryId, 'unavailability', input.id), {
        memberId: input.memberId,
        date: input.date,
        createdBy: input.memberId,
        createdAt: serverTimestamp(),
        ...(input.reason ? { reason: input.reason } : {}),
      });
    },

    async deleteUnavailability(ministryId, id) {
      await deleteDoc(doc(services.db, 'ministries', ministryId, 'unavailability', id));
    },

    async listSchedules(ministryId) {
      // Sem where nem orderBy: a ordem é do cliente, então não há índice composto a criar.
      const snap = await getDocs(collection(services.db, 'ministries', ministryId, 'schedules'));
      return snap.docs.map((d) => toSchedule(d.id, d.data())).sort(compareSchedules);
    },

    async createSchedule(ministryId, input) {
      // Id automático (D3): a Rule não restringe o id do documento.
      await addDoc(collection(services.db, 'ministries', ministryId, 'schedules'), {
        title: input.title,
        date: input.date,
        time: input.time,
        createdBy: input.createdBy,
        createdAt: serverTimestamp(),
      });
    },

    async createScheduleWithAssignments(ministryId, schedule, assignments) {
      const functions = await services.loadFunctions();
      const callable = httpsCallable<
        {
          ministryId: string;
          schedule: { title: string; date: string; time: string; createdBy: string };
          assignments: Assignment[];
        },
        { scheduleId: string }
      >(functions, 'createScheduleWithAssignments');
      const result = await callable({ ministryId, schedule, assignments });
      return result.data;
    },

    async getMembersUnavailableByDate(ministryId, date) {
      const q = query(
        collection(services.db, 'ministries', ministryId, 'unavailability'),
        where('date', '==', date),
      );
      const snap = await getDocs(q);
      const result = new Map<string, string>();
      snap.forEach((d) => {
        const data = d.data();
        result.set(text(data.memberId) ?? '', text(data.reason) ?? '');
      });
      return result;
    },
  };
}
