import { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { todayLocal } from '../setlists/dates';
import { BackChevronIcon } from '../setlists/icons';
import { songCount } from '../setlists/format';
import type { SetlistsState } from '../setlists/SetlistsProvider';
import { TrashIcon } from '../ui/menuIcons';
import { UndoToast } from '../ui/UndoToast';
import { ConfirmDialog } from '../viewer/ConfirmDialog';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { assignmentId, type AssignmentPair } from './assignments';
import { EscalaRepertorio } from './EscalaRepertorio';
import { CalendarIcon, ClockIcon, RoleGlyph, RoleTile, ShareIcon } from './icons';
import { MemberPickerDialog } from './MemberPickerDialog';
import { memberLabel } from './memberLabel';
import { NovaFuncaoSheet } from './NovaFuncaoSheet';
import { PersonAvatar } from './PersonAvatar';
import { refusedText, type PresenceAnswer, type TeamEntry } from './presence';
import { PresenceBadge } from './PresenceBadge';
import { PresenceHint, PresenceRow, RefusedNotice } from './PresenceRow';
import { setlistsOf } from './repertoire';
import { iconOf, rolesBySection, sectionOf, type RoleSectionGroup } from './roleLook';
import { insertRole } from './roles';
import { shortDate } from './scheduleDate';
import { scheduleText } from './scheduleText';
import { ShareScheduleDialog } from './ShareScheduleDialog';
import { teamGroups, type TeamRow } from './team';
import type { Role, Schedule } from './types';

export interface EscalaPageProps {
  api: AgendaApi;
  ministryId: string;
  scheduleId: string;
  userId: string;
  isAdmin: boolean;
  /** Repertórios do ministério: os desta escala aparecem na aba e saem com ela. */
  repertoire: SetlistsState;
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

const names = new Intl.ListFormat('pt-BR', { type: 'conjunction' });

/** Tela de uma escala: a equipe por seção. O admin toca em Editar para ajustar a equipe ou excluir. */
export function EscalaPage({
  api,
  ministryId,
  scheduleId,
  userId,
  isAdmin,
  repertoire,
}: EscalaPageProps) {
  const [params] = useSearchParams();
  const onRepertoire = params.get('aba') === 'repertorio';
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
  /** Quem acabou de criar e tocou em "Continuar editando" já chega editando. */
  const { state } = useLocation();
  const [editing, setEditing] = useState(
    () => (state as { editing?: boolean } | null)?.editing === true,
  );
  const [sharing, setSharing] = useState<HTMLElement | null>(null);
  const [newRole, setNewRole] = useState<HTMLElement | null>(null);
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
  const linked = setlistsOf(repertoire.setlists, scheduleId);
  const day = shortDate(schedule.date);
  const isEditing = isAdmin && editing;
  const allGroups = teamGroups(pairs, roles, members);
  // O membro só vê gente: função vazia e atribuição órfã são assunto do admin.
  const groups = isAdmin
    ? allGroups
    : allGroups
        .filter((g) => g.role !== null)
        .map((g) => ({ ...g, rows: g.rows.filter((row) => row.member !== null) }))
        .filter((g) => g.rows.length > 0);
  const rowsOf = (role: Role) => groups.find((g) => g.role?.id === role.id)?.rows ?? [];
  const orphans = groups.find((g) => g.role === null)?.rows ?? [];
  const headcount = new Set(groups.flatMap((g) => g.rows.map((row) => row.pair.memberId))).size;
  const sections = rolesBySection(roles);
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

  async function add(role: Role, memberIds: readonly string[], message: string) {
    const ok = await save(role.id, async () => {
      for (const memberId of memberIds) {
        const pair = { memberId, roleId: role.id };
        await api.addAssignment(ministryId, schedule, userId, pair);
        // Uma a uma: se a próxima falhar, quem já entrou continua na tela.
        setPairs((prev) => [
          ...prev.filter((p) => !samePair(p, pair)),
          { ...pair, status: 'pending' as const },
        ]);
      }
    });
    if (!ok) return false;
    setUndo(null);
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
      navigate(BACK, {
        replace: true,
        state: {
          notice: linked.length > 0 ? 'Escala e repertório excluídos.' : 'Escala excluída.',
        },
      });
    } catch {
      setDeleting(false);
      setDeleteError(DELETE_FALLBACK);
    }
  }

  /** Quem está na escala, com a mesma informação na leitura e na edição. */
  function personText({ pair, member }: TeamRow, roleName: string | null) {
    const reason = away?.get(pair.memberId);
    return (
      <div className="equipe-pessoa-texto">
        {roleName !== null && <span className="equipe-pessoa-funcao">{roleName}</span>}
        <span className={member ? 'equipe-pessoa-nome' : 'equipe-pessoa-nome escala-saiu'}>
          {member ? memberLabel(member) : 'Saiu do ministério'}
          {pair.memberId === userId && ' (você)'}
        </span>
        <span className="escala-selos">
          <PresenceBadge status={pair.status} />
          {away?.has(pair.memberId) && (
            <span className="pill pill-red">Indisponível nessa data</span>
          )}
        </span>
        {reason && <span className="indisp-reason">{reason}</span>}
      </div>
    );
  }
  const nameOf = ({ member }: TeamRow) => (member ? memberLabel(member) : '?');

  function readRow(row: TeamRow, role: Role | null) {
    return (
      <li key={assignmentId(row.pair)} className="equipe-pessoa">
        <PersonAvatar name={nameOf(row)} tone={role ? sectionOf(role) : undefined} />
        {personText(row, role?.name ?? 'Função excluída')}
        {role && (
          <span className="equipe-pessoa-icone">
            <RoleGlyph icon={iconOf(role)} size={20} />
          </span>
        )}
      </li>
    );
  }

  function editRow(row: TeamRow, role: Role | null) {
    const { pair, member } = row;
    const from = role?.name ?? 'função excluída';
    const isAway = away?.has(pair.memberId) ?? false;
    return (
      <li key={assignmentId(pair)} className="equipe-pessoa">
        <PersonAvatar name={nameOf(row)} tone={role ? sectionOf(role) : undefined} size="md" />
        {personText(row, null)}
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
          <TrashIcon />
        </button>
      </li>
    );
  }

  /** Cartão de uma função na edição; `null` junta quem está em função excluída. */
  function editCard(role: Role | null, rows: readonly TeamRow[]) {
    const id = `${base}-${role?.id ?? 'excluida'}`;
    return (
      <div key={id} role="group" aria-labelledby={id} className="equipe-funcao">
        <div className="equipe-funcao-topo">
          {role && <RoleTile role={role} />}
          <h4 id={id} className="equipe-funcao-nome">
            {role?.name ?? 'Função excluída'}
          </h4>
          <span className="equipe-funcao-total">({rows.length})</span>
          {role && (
            <button
              type="button"
              ref={(el) => {
                if (el) addButtons.current.set(role.id, el);
                else addButtons.current.delete(role.id);
              }}
              className="equipe-add equipe-add--destaque"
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
        {rows.length > 0 ? (
          <ul className="equipe-lista">{rows.map((row) => editRow(row, role))}</ul>
        ) : (
          <p className="equipe-vazia">Nenhum integrante nesta função.</p>
        )}
        {failure && failedIn(role) && (
          <p role="alert" className="error-box">
            {failure.text}
          </p>
        )}
      </div>
    );
  }

  function readSection({ section, label, roles: inSection }: RoleSectionGroup) {
    const rows = inSection.flatMap((role) => rowsOf(role).map((row) => readRow(row, role)));
    if (rows.length === 0) return null;
    return (
      <section key={section} aria-labelledby={`${base}-${section}`}>
        <div className="equipe-secao-topo">
          <h3 id={`${base}-${section}`} className="section-eyebrow">
            {label}
          </h3>
          <span className="equipe-secao-total">{rows.length}</span>
        </div>
        <ul className="equipe-funcao equipe-lista">{rows}</ul>
      </section>
    );
  }

  const lines = sections
    .flatMap((group) => group.roles)
    .map((role) => ({
      role: role.name,
      names: rowsOf(role).flatMap(({ member }) => (member ? [memberLabel(member)] : [])),
    }));

  return (
    <section className="setlist-page">
      <div className="setlist-header">
        <BackLink />
        {!onRepertoire && (
          <div className="setlist-header-actions">
            <button
              type="button"
              className="escala-topo-btn escala-topo-btn--icone"
              aria-label="Compartilhar escala"
              onClick={(event) => setSharing(event.currentTarget)}
            >
              <ShareIcon />
            </button>
            {isAdmin && (
              <button
                type="button"
                className={
                  isEditing ? 'escala-topo-btn escala-topo-btn--concluir' : 'escala-topo-btn'
                }
                onClick={() => {
                  setFailure(null);
                  setEditing(!isEditing);
                  // Recarregar ou voltar pelo navegador não deve reabrir em edição.
                  if (isEditing && state) void navigate('.', { replace: true, state: null });
                }}
              >
                {isEditing ? 'Concluir' : 'Editar'}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="setlist-head">
        <h1 ref={titleRef} tabIndex={-1} className="page-title">
          {schedule.title}
        </h1>
        <p className="escala-quando">
          <span>
            <CalendarIcon />
            {day}
          </span>
          <span>
            <ClockIcon />
            {schedule.time}
          </span>
        </p>
      </div>
      <p role="status" className="sr-only">
        {announce}
      </p>

      <nav aria-label="Seções da escala" className="tabs">
        <Link
          to={`/agenda/${scheduleId}`}
          replace
          className="tab"
          aria-current={onRepertoire ? undefined : 'page'}
        >
          Equipe
        </Link>
        <Link
          to={`/agenda/${scheduleId}?aba=repertorio`}
          replace
          className="tab"
          aria-current={onRepertoire ? 'page' : undefined}
        >
          Repertório
        </Link>
      </nav>

      {onRepertoire ? (
        <EscalaRepertorio schedule={schedule} repertoire={repertoire} />
      ) : (
        <>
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
                  onAnswer={(answer) => respond(role, entry, answer)}
                />
              ))}
              {canAnswer && mine.some(({ entry }) => entry.status !== 'pending') && (
                <PresenceHint />
              )}
            </section>
          )}

          <div className="equipe-secao-topo">
            <h2 className="section-eyebrow">Equipe</h2>
            <span className="equipe-contagem">
              {headcount} {headcount === 1 ? 'escalado' : 'escalados'}
            </span>
          </div>
          {/* A função em que se mexia pode ter sido excluída por outro admin: o aviso não some com ela. */}
          {failure && (!isEditing || !groups.some((g) => failedIn(g.role))) && (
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
            headcount === 0 &&
            !isEditing && (
              <div className="empty-card">
                <p className="empty-card-title">Ninguém na escala ainda.</p>
                <p className="empty-card-text">
                  {isAdmin
                    ? 'Toque em Editar para escolher quem vai servir.'
                    : 'A equipe aparece aqui quando for montada.'}
                </p>
              </div>
            )
          )}

          {isEditing ? (
            <div className="equipe-secoes">
              {sections.map(({ section, label, roles: inSection }) => (
                <section key={section} aria-labelledby={`${base}-${section}`}>
                  <div className="equipe-secao-topo">
                    <h3 id={`${base}-${section}`} className="section-eyebrow">
                      {label}
                    </h3>
                  </div>
                  <div className="equipe-funcoes">
                    {inSection.map((role) => editCard(role, rowsOf(role)))}
                  </div>
                </section>
              ))}
              {orphans.length > 0 && editCard(null, orphans)}
              <button
                type="button"
                className="equipe-nova-funcao"
                onClick={(event) => setNewRole(event.currentTarget)}
              >
                + Nova função
              </button>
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
            </div>
          ) : (
            <div className="equipe-secoes">
              {sections.map(readSection)}
              {orphans.length > 0 && (
                <section aria-labelledby={`${base}-orfas`}>
                  <div className="equipe-secao-topo">
                    <h3 id={`${base}-orfas`} className="section-eyebrow">
                      Função excluída
                    </h3>
                  </div>
                  <ul className="equipe-funcao equipe-lista">
                    {orphans.map((row) => readRow(row, null))}
                  </ul>
                </section>
              )}
              {isAdmin && headcount > 0 && (
                <p className="equipe-dica">
                  Toque em <strong>Editar</strong> para gerenciar integrantes ou adicionar mais de
                  uma pessoa por função.
                </p>
              )}
            </div>
          )}
        </>
      )}

      {sharing && (
        <ShareScheduleDialog
          text={scheduleText(schedule, lines)}
          opener={sharing}
          onClose={() => setSharing(null)}
        />
      )}
      {newRole && (
        <NovaFuncaoSheet
          api={api}
          ministryId={ministryId}
          createdBy={userId}
          existingIds={new Set(roles.map((r) => r.id))}
          returnTo={newRole}
          onClose={() => setNewRole(null)}
          onCreated={(role) => {
            setData((prev) => prev && { ...prev, roles: insertRole(prev.roles, role) });
            setNewRole(null);
          }}
        />
      )}
      {picker && away && (
        <MemberPickerDialog
          role={picker.role}
          roles={roles}
          members={members}
          away={away}
          assigned={pairs}
          opener={picker.opener}
          onPick={(memberIds) => {
            const { role } = picker;
            const who = memberIds.flatMap((id) => {
              const person = members.find((m) => m.uid === id);
              return person ? [memberLabel(person)] : [];
            });
            setPicker(null);
            void add(
              role,
              memberIds,
              `${names.format(who)} ${who.length === 1 ? 'entrou' : 'entraram'} em ${role.name}.`,
            );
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
            const { memberId, status } = pair;
            setUndo(null);
            focusAdd(role.id);
            void add(
              role,
              [memberId],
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
          Excluir “{schedule.title}”, de {day}? A equipe desta escala também é removida.{' '}
          {repertoire.status !== 'ready' &&
            'O repertório ligado a ela, se houver, também é apagado. '}
          {repertoire.status === 'ready' &&
            linked.length > 0 &&
            `${linked.length === 1 ? 'O repertório' : 'Os repertórios'} ${names.format(
              linked.map((s) => `“${s.label}” (${songCount(s)})`),
            )} também ${linked.length === 1 ? 'é apagado' : 'são apagados'}. `}
          Não dá para desfazer.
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
