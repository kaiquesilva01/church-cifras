import {
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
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
import type { MyAssignment, PresenceAnswer, TeamEntry } from './presence';
import { compareSchedules } from './schedules';
import { unavailabilityId } from './unavailability';
import { isRoleIcon, isRoleSection } from './roleLook';
import type {
  AssignmentStatus,
  Role,
  RoleIconId,
  RoleSection,
  Schedule,
  Unavailability,
} from './types';

export interface MemberEntry {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  /** Ids de `roles` que a pessoa exerce (pode haver ids de funções já excluídas). */
  roles: string[];
}

export interface UnavailabilityChange {
  /** Datas novas (YYYY-MM-DD). */
  add?: string[];
  /** Datas já registradas que passam a ter este motivo. */
  update?: string[];
  remove?: string[];
  /** Vazio ou ausente: sem motivo. */
  reason?: string;
  /** Uid de quem registra as datas novas, quando não é a própria pessoa (o admin). */
  createdBy?: string;
}

export interface RoleLook {
  section: RoleSection;
  icon: RoleIconId;
}

export interface AgendaApi {
  /** Com `'server'`, falta de conexão vira erro em vez de lista vazia ou antiga do cache. */
  listRoles(ministryId: string, source?: 'server'): Promise<Role[]>;
  listMembers(ministryId: string, source?: 'server'): Promise<MemberEntry[]>;
  createRole(
    ministryId: string,
    input: { id: string; name: string; createdBy: string } & RoleLook,
  ): Promise<void>;
  /** Muda só seção e ícone; o nome é fixo. */
  updateRoleLook(ministryId: string, roleId: string, look: RoleLook): Promise<void>;
  deleteRole(ministryId: string, roleId: string): Promise<void>;
  setMemberRoles(ministryId: string, uid: string, roles: string[]): Promise<void>;
  listUnavailability(ministryId: string, memberId: string): Promise<Unavailability[]>;
  /** A de todos os membros (visão do admin). */
  listAllUnavailability(ministryId: string): Promise<Unavailability[]>;
  /** A de todos os membros numa data (ao montar a escala). */
  listUnavailabilityOn(ministryId: string, date: string): Promise<Unavailability[]>;
  /** Registra, muda e tira datas da própria pessoa num lote só: ou vale tudo, ou nada. */
  saveUnavailability(
    ministryId: string,
    memberId: string,
    change: UnavailabilityChange,
  ): Promise<void>;
  listSchedules(ministryId: string): Promise<Schedule[]>;
  /** Do servidor, como `listAssignments`. `null` quando a escala não existe (ou já foi excluída). */
  getSchedule(ministryId: string, scheduleId: string): Promise<Schedule | null>;
  listAssignments(ministryId: string, scheduleId: string): Promise<TeamEntry[]>;
  /** As atribuições da própria pessoa em escalas com data a partir de `from` (YYYY-MM-DD). */
  listMyAssignments(ministryId: string, memberId: string, from: string): Promise<MyAssignment[]>;
  /** As mesmas de `listMyAssignments`, ao vivo. Devolve a função que encerra. */
  watchMyAssignments(
    ministryId: string,
    memberId: string,
    from: string,
    onChange: (mine: MyAssignment[]) => void,
    onError: () => void,
  ): () => void;
  /** Resposta da própria pessoa. A Rule só aceita sair de `pending`, uma vez. */
  respondAssignment(
    ministryId: string,
    scheduleId: string,
    pair: AssignmentPair,
    answer: PresenceAnswer,
  ): Promise<void>;
  addAssignment(
    ministryId: string,
    schedule: Pick<Schedule, 'id' | 'date'>,
    createdBy: string,
    pair: AssignmentPair,
  ): Promise<void>;
  removeAssignment(ministryId: string, scheduleId: string, pair: AssignmentPair): Promise<void>;
  /** Exclui a escala, todas as atribuições e o repertório ligado a ela. */
  deleteSchedule(ministryId: string, scheduleId: string): Promise<void>;
  /** Cria a escala com quem vai servir. Devolve o id dela. Se o servidor recusa uma parte, desfaz o que gravou e repassa o erro. */
  createScheduleWithAssignments(
    ministryId: string,
    schedule: { title: string; date: string; time: string; createdBy: string },
    assignments: readonly AssignmentPair[],
  ): Promise<string>;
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
    ...(isRoleSection(data.section) ? { section: data.section } : {}),
    ...(isRoleIcon(data.icon) ? { icon: data.icon } : {}),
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

function toTeamEntry(data: DocumentData): TeamEntry {
  const { status } = data;
  return {
    memberId: text(data.memberId) ?? '',
    roleId: text(data.roleId) ?? '',
    status: status === 'confirmed' || status === 'absent' ? status : 'pending',
  };
}

function toMyAssignment(data: DocumentData): MyAssignment {
  return { ...toTeamEntry(data), scheduleId: text(data.scheduleId) ?? '' };
}

/** Atribuição nova, com as cópias da escala que a Rule confere. */
function newAssignment(
  ministryId: string,
  schedule: Pick<Schedule, 'id' | 'date'>,
  createdBy: string,
  { memberId, roleId }: AssignmentPair,
) {
  return {
    memberId,
    roleId,
    ministryId,
    scheduleId: schedule.id,
    date: schedule.date,
    status: 'pending' satisfies AssignmentStatus,
    createdBy,
    createdAt: serverTimestamp(),
  };
}

/** Leituras e escritas pelo SDK; as Rules fazem a checagem (sem Cloud Function). */
export function createAgendaApi({ db }: Pick<FirebaseServices, 'db'>): AgendaApi {
  const roleDoc = (ministryId: string, roleId: string) =>
    doc(db, 'ministries', ministryId, 'roles', roleId);
  const scheduleDoc = (ministryId: string, scheduleId: string) =>
    doc(db, 'ministries', ministryId, 'schedules', scheduleId);
  const assignmentsOf = (ministryId: string, scheduleId: string) =>
    collection(db, 'ministries', ministryId, 'schedules', scheduleId, 'assignments');
  /** O que vai embora com a escala: atribuições e repertórios ligados, lidos do servidor. */
  const dependentsOf = async (ministryId: string, scheduleId: string) => {
    const setlists = collection(db, 'ministries', ministryId, 'setlists');
    const snaps = await Promise.all([
      getDocsFromServer(assignmentsOf(ministryId, scheduleId)),
      getDocsFromServer(query(setlists, where('scheduleId', '==', scheduleId))),
    ]);
    return snaps.flatMap((snap) => snap.docs.map((d) => d.ref));
  };
  const assignmentDoc = (ministryId: string, scheduleId: string, pair: AssignmentPair) =>
    doc(db, 'ministries', ministryId, 'schedules', scheduleId, 'assignments', assignmentId(pair));

  // Consulta de grupo: a Rule exige memberId e ministryId; o índice composto é o da #191.
  const myAssignments = (ministryId: string, memberId: string, from: string) =>
    query(
      collectionGroup(db, 'assignments'),
      where('memberId', '==', memberId),
      where('ministryId', '==', ministryId),
      where('date', '>=', from),
    );

  return {
    async listRoles(ministryId, source) {
      const read = source === 'server' ? getDocsFromServer : getDocs;
      const snap = await read(collection(db, 'ministries', ministryId, 'roles'));
      return snap.docs
        .map((d) => toRole(d.id, d.data()))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    },

    async listMembers(ministryId, source) {
      const read = source === 'server' ? getDocsFromServer : getDocs;
      const snap = await read(collection(db, 'ministries', ministryId, 'members'));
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
        section: input.section,
        icon: input.icon,
        createdBy: input.createdBy,
        createdAt: serverTimestamp(),
      });
    },

    async updateRoleLook(ministryId, roleId, { section, icon }) {
      await updateDoc(roleDoc(ministryId, roleId), { section, icon });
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

    async saveUnavailability(
      ministryId,
      memberId,
      { add = [], update = [], remove = [], reason, createdBy = memberId },
    ) {
      const refOf = (date: string) =>
        doc(db, 'ministries', ministryId, 'unavailability', unavailabilityId(memberId, date));
      const batch = writeBatch(db);
      for (const date of remove) batch.delete(refOf(date));
      for (const date of update) batch.update(refOf(date), { reason: reason || deleteField() });
      // A Rule exige createdBy == request.auth.uid: a própria pessoa ou o admin.
      for (const date of add) {
        batch.set(refOf(date), {
          memberId,
          date,
          createdBy,
          createdAt: serverTimestamp(),
          ...(reason ? { reason } : {}),
        });
      }
      await batch.commit();
    },

    async listSchedules(ministryId) {
      // Sem where nem orderBy: a ordem é do cliente, então não há índice composto a criar.
      const snap = await getDocs(collection(db, 'ministries', ministryId, 'schedules'));
      return snap.docs.map((d) => toSchedule(d.id, d.data())).sort(compareSchedules);
    },

    async getSchedule(ministryId, scheduleId) {
      const snap = await getDocFromServer(scheduleDoc(ministryId, scheduleId));
      return snap.exists() ? toSchedule(snap.id, snap.data()) : null;
    },

    async listAssignments(ministryId, scheduleId) {
      // Do servidor: sem conexão, o cache diria que não há ninguém na escala em vez de dar erro.
      const snap = await getDocsFromServer(assignmentsOf(ministryId, scheduleId));
      return snap.docs.map((d) => toTeamEntry(d.data()));
    },

    async listMyAssignments(ministryId, memberId, from) {
      const snap = await getDocsFromServer(myAssignments(ministryId, memberId, from));
      return snap.docs.map((d) => toMyAssignment(d.data()));
    },

    watchMyAssignments(ministryId, memberId, from, onChange, onError) {
      return onSnapshot(
        myAssignments(ministryId, memberId, from),
        (snap) => onChange(snap.docs.map((d) => toMyAssignment(d.data()))),
        onError,
      );
    },

    async respondAssignment(ministryId, scheduleId, pair, answer) {
      await updateDoc(assignmentDoc(ministryId, scheduleId, pair), {
        status: answer,
        statusAt: serverTimestamp(),
      });
    },

    async addAssignment(ministryId, schedule, createdBy, pair) {
      await setDoc(
        assignmentDoc(ministryId, schedule.id, pair),
        newAssignment(ministryId, schedule, createdBy, pair),
      );
    },

    async removeAssignment(ministryId, scheduleId, pair) {
      await deleteDoc(assignmentDoc(ministryId, scheduleId, pair));
    },

    async deleteSchedule(ministryId, scheduleId) {
      // Do servidor: o cache pode não ter quem outro admin escalou, e sobraria atribuição sem escala.
      const first = await dependentsOf(ministryId, scheduleId);
      const batch = writeBatch(db);
      batch.delete(scheduleDoc(ministryId, scheduleId));
      for (const ref of first) batch.delete(ref);
      await batch.commit();
      // O que entrou entre a leitura e o lote. Com a escala apagada, a Rule nega atribuição e vínculo novos.
      // A exclusão já valeu: uma falha aqui não vira erro para a pessoa.
      try {
        const late = await dependentsOf(ministryId, scheduleId);
        if (late.length === 0) return;
        const cleanup = writeBatch(db);
        for (const ref of late) cleanup.delete(ref);
        await cleanup.commit();
      } catch {
        // Sobra no máximo uma atribuição, que nenhuma tela mostra, ou um repertório com a escala excluída.
      }
    },

    async createScheduleWithAssignments(ministryId, schedule, assignments) {
      // Id automático (D3): a Rule não restringe o id do documento.
      const scheduleRef = doc(collection(db, 'ministries', ministryId, 'schedules'));
      const { title, date, time, createdBy } = schedule;
      const [first = [], ...rest] = splitAssignments(assignments);

      const commit = (pairs: readonly AssignmentPair[], withSchedule: boolean) => {
        const batch = writeBatch(db);
        if (withSchedule) {
          batch.set(scheduleRef, { title, date, time, createdBy, createdAt: serverTimestamp() });
        }
        for (const pair of pairs) {
          batch.set(
            assignmentDoc(ministryId, scheduleRef.id, pair),
            newAssignment(ministryId, { id: scheduleRef.id, date }, createdBy, pair),
          );
        }
        return batch.commit();
      };

      await commit(first, true);
      try {
        for (const pairs of rest) await commit(pairs, false);
      } catch (error) {
        // Apaga todas, não só as confirmadas: um lote pode ter gravado sem a resposta chegar.
        const undo = writeBatch(db);
        for (const pair of [first, ...rest].flat()) {
          undo.delete(assignmentDoc(ministryId, scheduleRef.id, pair));
        }
        undo.delete(scheduleRef);
        await undo.commit().catch(() => undefined);
        throw error;
      }
      return scheduleRef.id;
    },
  };
}
