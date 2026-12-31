import { failureCode, NEW_SETLIST_TTL_DAYS } from './announce';
import type { MarkerDeps } from './markers';
import { formatCultoDate, toDate } from './newSetlist';
import { sendToDevices, type RepertorioSend } from './send';
import type { PushDeps } from './types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Espera antes de avisar: junta as datas de "Replicar no mês" e ignora quem saiu logo em seguida. */
export const SETTLE_MS = 10_000;
/** Até onde a última olha para trás, atrás das que ainda não foram avisadas. */
export const WINDOW_MS = 10 * 60_000;

export type AssignmentRecord = {
  scheduleId: string;
  memberId: string;
  roleId: string;
  date: string;
  status: string;
  createdBy: string;
  createdAt: Date;
};

export type ScheduleRecord = { title: string; time: string };

export type NewAssignmentDeps = PushDeps &
  MarkerDeps & {
    /** Atribuições da pessoa no ministério, com data a partir de `from` (YYYY-MM-DD). */
    listAssignmentsOf(ministryId: string, memberId: string, from: string): Promise<unknown[]>;
    getSchedule(ministryId: string, scheduleId: string): Promise<ScheduleRecord | null>;
    /** id -> nome das funções do ministério. */
    listRoleNames(ministryId: string): Promise<Map<string, string>>;
    wait(ms: number): Promise<void>;
  };

export type NewAssignmentResult =
  'invalid' | 'self' | 'gone' | 'grouped' | 'already-announced' | 'blocked' | 'sent' | 'failed';

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export function readAssignment(data: unknown): AssignmentRecord | null {
  if (typeof data !== 'object' || data === null) return null;
  const d = data as Record<string, unknown>;
  const createdAt = toDate(d.createdAt);
  const record = {
    scheduleId: text(d.scheduleId),
    memberId: text(d.memberId),
    roleId: text(d.roleId),
    date: text(d.date),
    status: text(d.status),
    createdBy: text(d.createdBy),
  };
  if (!createdAt || !record.scheduleId || !record.memberId || !record.roleId) return null;
  return { ...record, createdAt };
}

const saoPauloDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const keyOf = (a: AssignmentRecord) => `${a.scheduleId}/${a.roleId}`;

/** Criada de novo (remover e desfazer), a atribuição tem outra marca. */
const markerId = (a: AssignmentRecord) =>
  `escala_${a.scheduleId}_${a.memberId}_${a.roleId}_${a.createdAt.getTime()}`;

/** Ordem de criação; no mesmo lote o horário é igual e a chave desempata. */
function isAfter(a: AssignmentRecord, b: AssignmentRecord): boolean {
  const diff = a.createdAt.getTime() - b.createdAt.getTime();
  return diff > 0 || (diff === 0 && keyOf(a) > keyOf(b));
}

const joinNames = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`;

/**
 * Mensagem para as atribuições ainda não avisadas (`fresh`). `pending` são todas as sem resposta: o aviso
 * de uma escala substitui o anterior dela no aparelho, então cita todas as funções. `null` sem data válida.
 */
export function buildAssignmentMessage(
  ministryId: string,
  memberId: string,
  fresh: readonly AssignmentRecord[],
  pending: readonly AssignmentRecord[],
  roleNames: ReadonlyMap<string, string>,
  schedule: ScheduleRecord,
): RepertorioSend | null {
  const byDate = [...fresh].sort((a, b) => a.date.localeCompare(b.date));
  const dateOf = new Map(byDate.map((a) => [a.scheduleId, formatCultoDate(a.date)]));
  const dates = [...dateOf.values()].filter((d) => d !== null);
  const [scheduleId] = dateOf.keys();
  if (scheduleId === undefined || dates.length !== dateOf.size) return null;
  const base = {
    ministryId,
    onlyUid: memberId,
    // A escala não guarda de onde veio; o app de produção é o que as pessoas usam.
    origin: 'producao' as const,
    respectSwitch: true,
  };
  if (dateOf.size === 1) {
    const roles = joinNames(
      pending.filter((a) => a.scheduleId === scheduleId).map((a) => roleNames.get(a.roleId) ?? ''),
    );
    return {
      ...base,
      title: 'Você está na escala',
      body: `${roles} · ${schedule.title} · ${dates[0]} às ${schedule.time.replace(':', 'h')}`,
      link: `/agenda/${scheduleId}`,
      tag: `escala-${scheduleId}`,
    };
  }
  return {
    ...base,
    title: `Você está em ${dateOf.size} escalas`,
    body: `${joinNames([...new Set(dates)])}. Toque para responder.`,
    link: '/agenda?aba=minha-escala',
    // Uma por aviso: outro lote não apaga da tela as datas deste.
    tag: `escalas-${Math.max(...fresh.map((a) => a.createdAt.getTime()))}`,
  };
}

/** Avisa quem foi escalado. Só a última atribuição do momento envia, por todas as outras. */
export async function announceAssignment(
  deps: NewAssignmentDeps,
  ministryId: string,
  data: unknown,
): Promise<NewAssignmentResult> {
  const mine = readAssignment(data);
  if (mine === null) return 'invalid';
  if (mine.createdBy === mine.memberId) return 'self';

  try {
    await deps.wait(SETTLE_MS);
    const now = deps.now();
    const [raw, roleNames] = await Promise.all([
      deps.listAssignmentsOf(ministryId, mine.memberId, saoPauloDate.format(now)),
      deps.listRoleNames(ministryId),
    ]);
    // Função excluída não aparece no app; o que a própria pessoa criou não é novidade para ela.
    const pending = raw
      .map(readAssignment)
      .filter((a) => a !== null)
      .filter(
        (a) =>
          a.status === 'pending' && a.createdBy !== a.memberId && Boolean(roleNames.get(a.roleId)),
      );
    // Quem é mais nova avisa por esta também.
    if (pending.some((a) => isAfter(a, mine))) return 'grouped';

    // Mesmo que esta tenha sido removida ou respondida, as anteriores deixaram o aviso para ela.
    const since = mine.createdAt.getTime() - WINDOW_MS;
    const candidates = pending.filter((a) => a.createdAt.getTime() >= since);
    // Antes de marcar: escala excluída sai sem derrubar as outras, e uma falha aqui não gasta a marca.
    const ids = [...new Set(candidates.map((a) => a.scheduleId))];
    const schedules = new Map(
      await Promise.all(
        ids.map(async (id) => [id, await deps.getSchedule(ministryId, id)] as const),
      ),
    );
    const recent = candidates.filter((a) => schedules.get(a.scheduleId));
    if (recent.length === 0) return 'gone';

    // Uma marca por atribuição, antes do envio: nem reentrega nem outro aviso repetem a mesma.
    const claims = await Promise.all(
      recent.map((a) =>
        deps.claimMarker(markerId(a), {
          scheduleId: a.scheduleId,
          tipo: 'escala',
          createdAt: now,
          expiresAt: new Date(now.getTime() + NEW_SETLIST_TTL_DAYS * DAY_MS),
        }),
      ),
    );
    const fresh = recent.filter((_, i) => claims[i] === 'created');
    const schedule = fresh[0] && schedules.get(fresh[0].scheduleId);
    if (!schedule) return 'already-announced';

    const input = buildAssignmentMessage(
      ministryId,
      mine.memberId,
      fresh,
      pending,
      roleNames,
      schedule,
    );
    if (input === null) return 'invalid';

    const outcome = await sendToDevices(deps, input);
    return outcome.blocked ? 'blocked' : 'sent';
  } catch (error) {
    console.error('push: falha ao avisar quem foi escalado', {
      scheduleId: mine.scheduleId,
      code: failureCode(error),
    });
    return 'failed';
  }
}
