import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  type DocumentData,
} from 'firebase/firestore';
import type { FirebaseServices } from '../lib/firebase';
import type { Role } from './types';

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
  };
}
