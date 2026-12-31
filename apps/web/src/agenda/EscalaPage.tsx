import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { todayLocal } from '../setlists/dates';
import { BackChevronIcon } from '../setlists/icons';
import { dayMonthLabel, weekdayName } from '../ui/screenDate';
import { UndoToast } from '../ui/UndoToast';
import { ConfirmDialog } from '../viewer/ConfirmDialog';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { assignmentId, type AssignmentPair } from './assignments';
import { MemberPickerDialog } from './MemberPickerDialog';
import { memberLabel } from './memberLabel';
import { refusedText, type PresenceAnswer, type TeamEntry } from './presence';
import { PresenceBadge } from './PresenceBadge';
import { PresenceHint, PresenceRow, RefusedNotice } from './PresenceRow';
import { teamGroups, type TeamRow } from './team';
import type { Role, Schedule } from './types';

export interface EscalaPageProps {
  api: AgendaApi;
  ministryId: string;
  scheduleId: string;
  userId: string;
  isAdmin: boolean;
}

interface Loaded {
  schedule: Schedule;
  pairs: TeamEntry[];
  roles: Role[];
  members: MemberEntry[];
}

const BACK = '/agenda';
const SAVE_FALLBACK = 'Não foi possível salvar. Tente de novo.';
const OFFLINE = 'Sem conexão. Conecte-se à internet para mudar a escala.';
const DELETE_FALLBACK = 'Não foi possível excluir a escala. Tente de novo.';

const samePair = (a: AssignmentPair, b: AssignmentPair) => assignmentId(a) === assignmentId(b);

/** `null` quando a escala não existe mais. */
async function loadSchedule(
  api: AgendaApi,
  ministryId: string,
  scheduleId: string,
): Promise<Loaded | null> {
  const [schedule, pairs, roles, members] = await Promise.all([
    api.getSchedule(ministryId, scheduleId),
    api.listAssignments(ministryId, scheduleId),
    api.listRoles(ministryId, 'server'),
    api.listMembers(ministryId, 'server'),
  ]);
  return schedule && { schedule, pairs, roles, members };
}

/** `27 Dez`, com o ano quando não é o atual. */
function shortDay(date: string): string {
  const { day, month } = dayMonthLabel(date);
  const year = date.slice(0, 4);
  return year === String(new Date().getFullYear()) ? `${day} ${month}` : `${day} ${month} ${year}`;
}

/** Tela de uma escala: a equipe por função. O admin ajusta a equipe e exclui a escala. */
export function EscalaPage({ api, ministryId, scheduleId, userId, isAdmin }: EscalaPageProps) {
  const navigate = useNavigate();
  const base = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const addButtons = useRef(new Map<string, HTMLButtonElement>());
  const [data, setData] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState<'error' | 'not-found' | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Indisponíveis na data, com o motivo. `null` enquanto o admin não os tem; o membro nunca lê. */
  const [away, setAway] = useState<ReadonlyMap<string, string | null> | null>(null);
  const [awayError, setAwayError] = useState(false);
  const [awayAttempt, setAwayAttempt] = useState(0);
  const [picker, setPicker] = useState<{ role: Role; opener: HTMLElement } | null>(null);
  const [saving, setSaving] = useState(false);
  /** O estado só muda no próximo render: a trava do toque duplo precisa ser imediata. */
  const savingRef = useRef(false);
  const [failure, setFailure] = useState<{ roleId: string; text: string } | null>(null);
  const [undo, setUndo] = useState<{ pair: TeamEntry; name: string; role: Role } | null>(null);
  const [announce, setAnnounce] = useState('');
  const [refused, setRefused] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<HTMLElement | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadSchedule(api, ministryId, scheduleId).then(
      (fresh) => {
        if (!active) return;
        if (fresh) setData(fresh);
        else setProblem('not-found');
      },
      () => {
        if (active) setProblem('error');
      },
    );
    return () => {
      active = false;
    };
  }, [api, ministryId, scheduleId, attempt]);

  const date = data?.schedule.date;
  useEffect(() => {
    if (!isAdmin || date === undefined) return;
    let active = true;
    api.listUnavailabilityOn(ministryId, date).then(
      (items) => {
        if (active) setAway(new Map(items.map((i) => [i.memberId, i.reason ?? null])));
      },
      () => {
        if (active) setAwayError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [api, ministryId, date, isAdmin, awayAttempt]);

  const loaded = data !== null;
  const missing = problem === 'not-found';
  useEffect(() => {
    if (loaded || missing) titleRef.current?.focus();
  }, [loaded, missing]);

  if (missing) {
    return (
      <section className="setlist-not-found">
        <BackLink />
        <div className="setlist-not-found-body">
          <h1 ref={titleRef} tabIndex={-1}>
            Escala não encontrada
          </h1>
          <p>Ela pode ter sido excluída.</p>
          <Link to={BACK} className="btn btn-primary escala-link-btn">
            Ver escalas
          </Link>
        </div>
      </section>
    );
  }
  if (!data) {
    return (
      <section className="setlist-page">
        <BackLink />
        {problem === 'error' ? (
          <div role="alert" className="error-box">
            <p>Não foi possível carregar a escala. Tente de novo.</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setProblem(null);
                setAttempt((n) => n + 1);
              }}
            >
              Tentar de novo
            </button>
          </div>
        ) : (
          <div className="escala-funcoes" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <span key={i} className="skeleton skeleton-title" aria-hidden="true" />
            ))}
            <span className="sr-only">Carregando…</span>
          </div>
        )}
      </section>
    );
  }

  const { schedule, pairs, roles, members } = data;
  const day = `${weekdayName(schedule.date)} · ${shortDay(schedule.date)}`;
  const allGroups = teamGroups(pairs, roles, members);
  // O membro só vê gente: função vazia e atribuição órfã são assunto do admin.
  const groups = isAdmin
    ? allGroups
    : allGroups
        .filter((g) => g.role !== null)
        .map((g) => ({ ...g, rows: g.rows.filter((row) => row.member !== null) }))
        .filter((g) => g.rows.length > 0);
  const isEmpty = groups.every((g) => g.rows.length === 0);
  const mine = roles.flatMap((role) =>
    pairs
      .filter((p) => p.memberId === userId && p.roleId === role.id)
      .map((entry) => ({ role, entry })),
  );
  const canAnswer = schedule.date >= todayLocal(new Date());
  const failedIn = (role: Role | null) =>
    failure !== null &&
    (role ? failure.roleId === role.id : !roles.some((r) => r.id === failure.roleId));

  const setPairs = (change: (prev: TeamEntry[]) => TeamEntry[]) =>
    setData((prev) => prev && { ...prev, pairs: change(prev.pairs) });

  async function respond(role: Role, target: TeamEntry, answer: PresenceAnswer) {
    setRefused(null);
    try {
      await api.respondAssignment(ministryId, scheduleId, target, answer);
    } catch (error) {
      // Pode ter respondido em outro aparelho, ou ter saído da escala: mostra o que vale e diz.
      const fresh = await loadSchedule(api, ministryId, scheduleId);
      if (!fresh) {
        setProblem('not-found');
        return;
      }
      setData(fresh);
      const now = fresh.roles.some((r) => r.id === role.id)
        ? fresh.pairs.find((p) => samePair(p, target))?.status
        : undefined;
      if (now === 'pending') throw error;
      if (now !== answer) setRefused(refusedText(role.name, now));
      return;
    }
    setPairs((prev) => prev.map((p) => (samePair(p, target) ? { ...p, status: answer } : p)));
  }

  /** Foco em + Adicionar da função; no título, se o botão sumiu ou está desabilitado. */
  function focusAdd(roleId: string) {
    const add = addButtons.current.get(roleId);
    if (add && !add.disabled) add.focus();
    else titleRef.current?.focus();
  }

  /** Uma gravação por vez. Na falha, avisa na função e recarrega: outro admin pode ter mudado a escala. */
  async function save(roleId: string, write: () => Promise<void>): Promise<boolean> {
    if (savingRef.current) return false;
    setFailure(null);
    if (!navigator.onLine) {
      setFailure({ roleId, text: OFFLINE });
      return false;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      await write();
      return true;
    } catch {
      setFailure({ roleId, text: SAVE_FALLBACK });
      setAttempt((n) => n + 1);
      return false;
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  async function add(pair: AssignmentPair, message: string): Promise<boolean> {
    const ok = await save(pair.roleId, () => api.addAssignment(ministryId, schedule, userId, pair));
    if (!ok) return false;
    setUndo(null);
    setPairs((prev) => [...prev.filter((p) => !samePair(p, pair)), { ...pair, status: 'pending' }]);
    setAnnounce(message);
    return true;
  }

  async function remove({ pair, member }: TeamRow, role: Role | null) {
    let { status } = pair;
    const ok = await save(pair.roleId, async () => {
      // A pessoa pode ter respondido depois que a tela abriu: o Desfazer precisa saber.
      const current = await api.listAssignments(ministryId, scheduleId);
      status = current.find((p) => samePair(p, pair))?.status ?? status;
      await api.removeAssignment(ministryId, scheduleId, pair);
    });
    if (!ok) return;
    setPairs((prev) => prev.filter((p) => !samePair(p, pair)));
    if (member && role) {
      setUndo({ pair: { ...pair, status }, name: memberLabel(member), role });
    } else {
      // Órfã não volta (a Rule exige a pessoa e a função): sem Desfazer, o foco vai ao título.
      setUndo(null);
      setAnnounce('Removido da escala.');
      titleRef.current?.focus();
    }
  }

  async function removeSchedule() {
    if (!navigator.onLine) {
      setDeleteError(OFFLINE);
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteSchedule(ministryId, scheduleId);
      navigate(BACK, { replace: true, state: { notice: 'Escala excluída.' } });
    } catch {
      setDeleting(false);
      setDeleteError(DELETE_FALLBACK);
    }
  }

  return (
    <section className="setlist-page">
      <BackLink />
      <div className="setlist-head">
        <p className="setlist-eyebrow">{`${day} · ${schedule.time}`}</p>
        <h1 ref={titleRef} tabIndex={-1} className="page-title">
          {schedule.title}
        </h1>
      </div>
      <p role="status" className="sr-only">
        {announce}
      </p>

      {refused && <RefusedNotice text={refused} />}
      {mine.length > 0 && (
        <section aria-labelledby={`${base}-mine`} className="escala-participacao">
          <h2 id={`${base}-mine`} className="escala-participacao-titulo">
            Sua participação
          </h2>
          {mine.map(({ role, entry }) => (
            <PresenceRow
              key={role.id}
              roleName={role.name}
              schedule={schedule}
              status={entry.status}
              canAnswer={canAnswer}
              onAnswer={(answer) => respond(role, entry, answer)}
            />
          ))}
          {canAnswer && mine.some(({ entry }) => entry.status !== 'pending') && <PresenceHint />}
        </section>
      )}

      <h2 className="section-eyebrow">Equipe</h2>
      {/* A função em que se mexia pode ter sido excluída por outro admin: o aviso não some com ela. */}
      {failure && !groups.some((g) => failedIn(g.role)) && (
        <p role="alert" className="error-box">
          {failure.text}
        </p>
      )}
      {awayError && (
        <div role="alert" className="error-box">
          <p>Não foi possível ver quem está indisponível.</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setAwayError(false);
              setAwayAttempt((n) => n + 1);
              titleRef.current?.focus();
            }}
          >
            Tentar de novo
          </button>
        </div>
      )}
      {isAdmin && roles.length === 0 ? (
        <div className="empty-card">
          <p className="empty-card-title">Nenhuma função cadastrada</p>
          <p className="empty-card-text">Cadastre as funções para escolher quem vai servir.</p>
          <Link to="/agenda/funcoes" className="btn btn-primary escala-link-btn">
            Cadastrar funções
          </Link>
        </div>
      ) : (
        isEmpty && (
          <div className="empty-card">
            <p className="empty-card-title">Ninguém na escala ainda.</p>
            <p className="empty-card-text">
              {isAdmin
                ? 'Toque em + Adicionar para escolher quem vai servir.'
                : 'A equipe aparece aqui quando for montada.'}
            </p>
          </div>
        )
      )}

      <div className="escala-funcoes">
        {groups.map(({ role, rows }) => {
          const groupId = `${base}-${role?.id ?? 'excluida'}`;
          return (
            <div key={groupId} role="group" aria-labelledby={groupId} className="escala-funcao">
              <h3 id={groupId} className="escala-funcao-nome">
                {role?.name ?? 'Função excluída'}
              </h3>
              {rows.length > 0 && (
                <ul className="funcao-list">
                  {rows.map((row) => {
                    const { pair, member } = row;
                    const isAway = away?.has(pair.memberId) ?? false;
                    const reason = away?.get(pair.memberId);
                    const from = role?.name ?? 'função excluída';
                    return (
                      <li key={assignmentId(pair)} className="funcao-row">
                        <div className="indisp-row-text">
                          <span
                            className={member ? 'funcao-row-name' : 'funcao-row-name escala-saiu'}
                          >
                            {member ? memberLabel(member) : 'Saiu do ministério'}
                            {pair.memberId === userId && ' (você)'}
                          </span>
                          <span className="escala-selos">
                            <PresenceBadge status={pair.status} />
                            {isAway && (
                              <span className="pill pill-amber">Indisponível nessa data</span>
                            )}
                          </span>
                          {reason && <span className="indisp-reason">{reason}</span>}
                        </div>
                        {isAdmin && (
                          <button
                            type="button"
                            className="funcao-trash escala-remover"
                            aria-label={
                              member
                                ? `Remover ${memberLabel(member)} de ${from}${isAway ? ', indisponível nessa data' : ''}`
                                : `Remover de ${from} quem saiu do ministério`
                            }
                            aria-disabled={saving}
                            onClick={() => void remove(row, role)}
                          >
                            <span aria-hidden="true">✕</span>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {failure && failedIn(role) && (
                <p role="alert" className="error-box">
                  {failure.text}
                </p>
              )}
              {isAdmin && role && (
                <button
                  type="button"
                  ref={(el) => {
                    if (el) addButtons.current.set(role.id, el);
                    else addButtons.current.delete(role.id);
                  }}
                  className="funcao-add"
                  aria-label={`Adicionar em ${role.name}`}
                  disabled={away === null}
                  aria-disabled={saving}
                  onClick={(event) => {
                    if (!saving) setPicker({ role, opener: event.currentTarget });
                  }}
                >
                  + Adicionar
                </button>
              )}
            </div>
          );
        })}
      </div>

      {isAdmin && (
        <button
          type="button"
          className="btn escala-excluir"
          onClick={(event) => {
            setDeleteError(null);
            setConfirming(event.currentTarget);
          }}
        >
          Excluir escala
        </button>
      )}

      {picker && away && (
        <MemberPickerDialog
          role={picker.role}
          members={members}
          away={away}
          assignedIds={
            new Set(pairs.filter((p) => p.roleId === picker.role.id).map((p) => p.memberId))
          }
          opener={picker.opener}
          onPick={(memberId) => {
            const { role } = picker;
            const person = members.find((m) => m.uid === memberId);
            setPicker(null);
            if (person) {
              void add(
                { memberId, roleId: role.id },
                `${memberLabel(person)} entrou em ${role.name}.`,
              );
            }
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {undo && !pairs.some((p) => samePair(p, undo.pair)) && (
        <UndoToast
          key={assignmentId(undo.pair)}
          autoFocus
          message={
            <>
              <strong>{undo.name}</strong> saiu de {undo.role.name}
              {undo.pair.status !== 'pending' && (
                <>
                  {'. '}
                  <span className="escala-desfazer-nota">
                    Se desfizer, a presença volta a pendente.
                  </span>
                </>
              )}
            </>
          }
          durationMs={undo.pair.status === 'pending' ? undefined : 8000}
          actionLabel="Desfazer"
          onAction={() => {
            // Com outra gravação em curso, o toque não pode fechar o aviso sem desfazer.
            if (savingRef.current) return;
            const { pair, name, role } = undo;
            const { memberId, roleId, status } = pair;
            setUndo(null);
            focusAdd(role.id);
            void add(
              { memberId, roleId },
              status === 'pending'
                ? `${name} voltou para ${role.name}.`
                : `${name} voltou para ${role.name}, com a presença pendente.`,
            ).then((ok) => {
              if (!ok) setUndo({ pair, name, role });
            });
          }}
          onExpire={() => {
            // Se o foco ainda está no aviso, ele não pode sumir junto.
            if (document.activeElement?.closest('.undo-toast')) {
              focusAdd(undo.role.id);
            }
            setUndo(null);
          }}
        />
      )}
      {confirming && (
        <ConfirmDialog
          title="Excluir escala"
          confirmLabel="Excluir"
          busy={deleting}
          error={deleteError}
          opener={confirming}
          onConfirm={() => void removeSchedule()}
          onCancel={() => setConfirming(null)}
        >
          Excluir “{schedule.title}”, de {day}? A equipe desta escala também é removida. Não dá para
          desfazer.
        </ConfirmDialog>
      )}
    </section>
  );
}

function BackLink() {
  return (
    <Link to={BACK} className="back">
      <BackChevronIcon />
      Voltar
    </Link>
  );
}
