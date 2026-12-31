import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { todayLocal } from '../setlists/dates';
import { TrashIcon } from '../ui/menuIcons';
import { dayMonthLabel, weekdayName } from '../ui/screenDate';
import { UndoToast } from '../ui/UndoToast';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { loadDuties, type Duties } from './duties';
import { CalendarIcon, PencilIcon, PlusIcon } from './icons';
import { memberLabel } from './memberLabel';
import { NovaIndisponibilidadeSheet } from './NovaIndisponibilidadeSheet';
import { PersonAvatar } from './PersonAvatar';
import type { Role, Unavailability } from './types';
import {
  endOf,
  groupPeriods,
  periodLabel,
  relativeLabel,
  sortPeriods,
  startOf,
  unavailabilityId,
  type UnavailabilityPeriod,
} from './unavailability';

export interface IndisponibilidadePageProps {
  api: AgendaApi;
  ministryId: string;
  memberId: string;
  memberName: string;
  /** O admin vê também a da equipe, registra para outra pessoa e muda o que ele registrou. */
  isAdmin?: boolean;
  backTo?: string;
}

interface Loaded {
  items: Unavailability[];
  members: MemberEntry[];
  roles: Role[];
}

const REMOVE_FALLBACK = 'Não foi possível remover. Tente de novo.';
const OFFLINE = 'Sem conexão. Conecte-se à internet e tente de novo.';
/** Com poucos registros, a busca só ocuparia espaço. */
const SEARCH_FROM = 6;

const keyOf = (period: UnavailabilityPeriod) => `${period.memberId}_${startOf(period)}`;

/** Tela Minha indisponibilidade: as datas da própria pessoa e, para o admin, as da equipe. */
export function IndisponibilidadePage({
  api,
  ministryId,
  memberId,
  memberName,
  isAdmin = false,
  backTo = '/',
}: IndisponibilidadePageProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [data, setData] = useState<Loaded | null>(null);
  const [duties, setDuties] = useState<Duties | null>(null);
  const [dutiesError, setDutiesError] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sheet, setSheet] = useState<{
    opener: HTMLElement;
    editing?: UnavailabilityPeriod;
  } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<{ text: string; period: UnavailabilityPeriod } | null>(null);
  const [undoFailed, setUndoFailed] = useState<UnavailabilityPeriod | null>(null);
  const [removed, setRemoved] = useState<UnavailabilityPeriod | null>(null);
  const [saved, setSaved] = useState<{ ids: string[]; text: string } | null>(null);
  const [today] = useState(() => todayLocal(new Date()));

  useEffect(() => {
    let active = true;
    Promise.all([
      isAdmin
        ? api.listAllUnavailability(ministryId)
        : api.listUnavailability(ministryId, memberId),
      isAdmin ? api.listMembers(ministryId) : [],
      isAdmin ? api.listRoles(ministryId) : [],
    ])
      .then(([items, members, roles]) => {
        if (active) setData({ items, members, roles });
        const teamDates = new Set(
          isAdmin ? items.filter((i) => i.memberId !== memberId).map((i) => i.date) : [],
        );
        // As escalas só completam a tela: uma falha aqui vira um aviso, não esconde as datas.
        loadDuties(api, ministryId, memberId, today, teamDates).then(
          (next) => {
            if (!active) return;
            setDuties(next);
            setDutiesError(next.partial);
          },
          () => {
            if (active) setDutiesError(true);
          },
        );
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [api, ministryId, memberId, isAdmin, today, attempt]);

  // Depois de gravar, o cartão de origem pode ter mudado de lugar: o foco vai para o título.
  useEffect(() => {
    if (saved) titleRef.current?.focus();
  }, [saved]);

  function reload() {
    setAttempt((n) => n + 1);
  }

  function retry() {
    setLoadError(false);
    setData(null);
    reload();
  }

  function patchItems(change: (items: Unavailability[]) => Unavailability[]) {
    setData((prev) => prev && { ...prev, items: change(prev.items) });
  }

  async function remove(period: UnavailabilityPeriod) {
    setError(null);
    setSaved(null);
    if (!navigator.onLine) {
      setError({ text: OFFLINE, period });
      return;
    }
    setRemoving(true);
    try {
      await api.saveUnavailability(ministryId, period.memberId, { remove: period.dates });
      patchItems((items) =>
        items.filter((i) => i.memberId !== period.memberId || !period.dates.includes(i.date)),
      );
      setRemoved(period);
    } catch {
      setError({ text: REMOVE_FALLBACK, period });
      // O registro pode ter mudado em outro aparelho: a lista volta ao que vale.
      reload();
    } finally {
      setRemoving(false);
    }
  }

  async function undo(period: UnavailabilityPeriod) {
    setRemoved(null);
    setUndoFailed(null);
    titleRef.current?.focus();
    const { memberId: who, dates, reason } = period;
    try {
      if (!navigator.onLine) throw new Error('offline');
      await api.saveUnavailability(ministryId, who, {
        add: dates,
        reason,
        ...(who === memberId ? {} : { createdBy: memberId }),
      });
      patchItems((items) => [
        ...items,
        ...dates.map((date) => ({
          id: unavailabilityId(who, date),
          memberId: who,
          date,
          ...(reason !== undefined ? { reason } : {}),
          createdAt: null,
          createdBy: memberId,
        })),
      ]);
    } catch {
      setUndoFailed(period);
    }
  }

  const periods = sortPeriods(groupPeriods(data?.items ?? []), today);
  const mine = periods.filter((p) => p.memberId === memberId);
  const nameOf = (id: string) => {
    const member = data?.members.find((m) => m.uid === id);
    return member ? memberLabel(member) : 'Pessoa fora do ministério';
  };
  const isFresh = (p: UnavailabilityPeriod) =>
    p.dates.some((date) => saved?.ids.includes(unavailabilityId(p.memberId, date)));
  const openEdit = (opener: HTMLElement, period: UnavailabilityPeriod) =>
    setSheet({ opener, editing: period });
  // O aviso fica na seção do cartão: a da equipe pode estar longe do topo.
  const alertsFor = (own: boolean) => (
    <>
      {error && (error.period.memberId === memberId) === own && (
        <p role="alert" className="error-box">
          {error.text}
        </p>
      )}
      {undoFailed && (undoFailed.memberId === memberId) === own && (
        <div role="alert" className="error-box">
          <p>
            Não foi possível desfazer: {periodLabel(undoFailed)}
            {own ? '' : ` de ${nameOf(undoFailed.memberId)}`} continua sem registro.
          </p>
          <button type="button" className="btn" onClick={() => void undo(undoFailed)}>
            Tentar de novo
          </button>
        </div>
      )}
    </>
  );
  const isBusy = (p: UnavailabilityPeriod) =>
    p.dates.some((date) => duties?.busy.has(`${p.memberId}_${date}`));

  return (
    <section className="people-screen indisp-tela">
      <Link to={backTo} className="back">
        ‹ Voltar
      </Link>
      <p className="section-eyebrow">Escala</p>
      <h1 ref={titleRef} tabIndex={-1} className="mn-section-title">
        Minha indisponibilidade
      </h1>
      <p role="status" className="sr-only">
        {saved?.text}
      </p>

      {loadError && data === null ? (
        <div role="alert" className="error-box">
          <p>Não foi possível carregar. Tente de novo.</p>
          <button type="button" className="btn btn-primary" onClick={retry}>
            Tentar de novo
          </button>
        </div>
      ) : data === null ? (
        <Skeleton />
      ) : (
        <>
          <section className="indisp-secao">
            <h2 className="section-eyebrow">Minhas datas</h2>
            {alertsFor(true)}
            {mine.length === 0 ? (
              <div className="empty-card indisp-vazio">
                <span className="indisp-vazio-icone">
                  <CalendarIcon />
                </span>
                <p className="empty-card-title">Nenhuma data bloqueada</p>
                <p className="empty-card-text">
                  Você está disponível para todas as próximas escalas.
                </p>
              </div>
            ) : (
              <ul className="indisp-lista">
                {mine.map((period) => (
                  <OwnCard
                    key={keyOf(period)}
                    period={period}
                    today={today}
                    busy={isBusy(period)}
                    fresh={isFresh(period)}
                    disabled={removing}
                    onEdit={(opener) => openEdit(opener, period)}
                    onRemove={() => void remove(period)}
                  />
                ))}
              </ul>
            )}
          </section>

          {isAdmin && (
            <TeamUnavailability
              periods={periods}
              members={data.members}
              roles={data.roles}
              memberId={memberId}
              today={today}
              isBusy={isBusy}
              isFresh={isFresh}
              nameOf={nameOf}
              disabled={removing}
              onEdit={openEdit}
              onRemove={(period) => void remove(period)}
            >
              {alertsFor(false)}
            </TeamUnavailability>
          )}

          {dutiesError && (
            <p className="indisp-nota">
              Não foi possível conferir todas as escalas: pode faltar o aviso de quem está escalado.
            </p>
          )}

          <div className="indisp-rodape">
            <button
              type="button"
              className="btn btn-primary"
              onClick={(event) => setSheet({ opener: event.currentTarget })}
            >
              <PlusIcon />
              Nova indisponibilidade
            </button>
          </div>
        </>
      )}

      {removed && (
        <UndoToast
          key={keyOf(removed)}
          autoFocus
          message={
            <>
              <strong>{periodLabel(removed)}</strong>
              {removed.memberId === memberId ? '' : ` de ${nameOf(removed.memberId)}`} removida
            </>
          }
          actionLabel="Desfazer"
          onAction={() => void undo(removed)}
          onExpire={() => setRemoved(null)}
        />
      )}

      {sheet && (
        <NovaIndisponibilidadeSheet
          api={api}
          ministryId={ministryId}
          memberId={memberId}
          memberName={memberName}
          others={(data?.members ?? [])
            .filter((m) => m.uid !== memberId)
            .map((m) => ({ id: m.uid, name: memberLabel(m) }))}
          editing={sheet.editing}
          takenIds={
            new Set(
              (data?.items ?? [])
                .filter(
                  (i) =>
                    i.memberId !== sheet.editing?.memberId || !sheet.editing.dates.includes(i.date),
                )
                .map((i) => unavailabilityId(i.memberId, i.date)),
            )
          }
          duties={duties}
          returnTo={sheet.opener}
          onClose={() => setSheet(null)}
          onFailed={reload}
          onSaved={(dates, who) => {
            const whose = who === memberId ? '' : ` de ${nameOf(who)}`;
            setSaved({
              ids: dates.map((date) => unavailabilityId(who, date)),
              text: `Indisponibilidade${whose} ${sheet.editing ? 'atualizada' : 'registrada'}.`,
            });
            setSheet(null);
            setRemoved(null);
            setUndoFailed(null);
            setError(null);
            reload();
          }}
        />
      )}
    </section>
  );
}

function DateTile({ period }: { period: UnavailabilityPeriod }) {
  const start = dayMonthLabel(startOf(period));
  const end = dayMonthLabel(endOf(period));
  const single = period.dates.length === 1;
  return (
    <span className="indisp-dia" aria-hidden="true">
      <span className="indisp-dia-semana">
        {single ? weekdayName(startOf(period)).slice(0, 3) : `${period.dates.length} dias`}
      </span>
      <span
        className={single ? 'indisp-dia-numero' : 'indisp-dia-numero indisp-dia-numero--periodo'}
      >
        {single ? start.day : `${start.day}–${end.day}`}
      </span>
      <span className="indisp-dia-mes">
        {start.month === end.month ? end.month : `${start.month}/${end.month}`}
      </span>
    </span>
  );
}

function OwnCard({
  period,
  today,
  busy,
  fresh,
  disabled,
  onEdit,
  onRemove,
}: {
  period: UnavailabilityPeriod;
  today: string;
  busy: boolean;
  fresh: boolean;
  disabled: boolean;
  onEdit: (opener: HTMLElement) => void;
  onRemove: () => void;
}) {
  const label = periodLabel(period);
  return (
    <li className={fresh ? 'indisp-card indisp-card--novo' : 'indisp-card'}>
      <DateTile period={period} />
      <div className="indisp-card-texto">
        <p className="indisp-card-data">{label}</p>
        <div className="indisp-selos">
          <span className="pill pill-amber">{relativeLabel(period, today)}</span>
          {period.reason && <span className="pill indisp-motivo">{period.reason}</span>}
          {busy && <span className="pill pill-red">Você está escalado</span>}
          {period.createdBy !== period.memberId && (
            <span className="pill indisp-motivo">Registrada pelo admin</span>
          )}
        </div>
      </div>
      <CardActions label={label} disabled={disabled} onEdit={onEdit} onRemove={onRemove} />
    </li>
  );
}

function CardActions({
  label,
  disabled,
  onEdit,
  onRemove,
}: {
  label: string;
  disabled: boolean;
  onEdit: (opener: HTMLElement) => void;
  onRemove: () => void;
}) {
  return (
    <div className="indisp-acoes">
      <button
        type="button"
        className="indisp-acao"
        aria-label={`Editar indisponibilidade de ${label}`}
        disabled={disabled}
        onClick={(event) => onEdit(event.currentTarget)}
      >
        <PencilIcon />
      </button>
      <button
        type="button"
        className="indisp-acao indisp-acao--remover"
        aria-label={`Remover indisponibilidade de ${label}`}
        disabled={disabled}
        onClick={onRemove}
      >
        <TrashIcon />
      </button>
    </div>
  );
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** O admin só muda o que ele mesmo registrou para alguém (as Rules negam o resto). */
function TeamUnavailability({
  periods,
  members,
  roles,
  memberId,
  today,
  isBusy,
  isFresh,
  nameOf,
  disabled,
  onEdit,
  onRemove,
  children,
}: {
  periods: UnavailabilityPeriod[];
  members: MemberEntry[];
  roles: Role[];
  memberId: string;
  today: string;
  isBusy: (period: UnavailabilityPeriod) => boolean;
  isFresh: (period: UnavailabilityPeriod) => boolean;
  nameOf: (memberId: string) => string;
  disabled: boolean;
  onEdit: (opener: HTMLElement, period: UnavailabilityPeriod) => void;
  onRemove: (period: UnavailabilityPeriod) => void;
  /** Avisos de erro da seção. */
  children?: ReactNode;
}) {
  const [search, setSearch] = useState('');
  const byId = new Map(members.map((m) => [m.uid, m]));
  const roleNames = new Map(roles.map((r) => [r.id, r.name]));
  const rows = periods.map((period) => {
    return {
      period,
      name: nameOf(period.memberId),
      functions: (byId.get(period.memberId)?.roles ?? [])
        .flatMap((id) => roleNames.get(id) ?? [])
        .join(', '),
    };
  });
  const wanted = plain(search.trim());
  const shown = rows.filter((r) => plain(`${r.name} ${r.period.reason ?? ''}`).includes(wanted));
  return (
    <section aria-label="Indisponibilidade da equipe" className="indisp-secao">
      <div className="indisp-secao-topo">
        <h2 className="section-eyebrow">Equipe</h2>
        <span className="equipe-secao-total">{rows.length}</span>
      </div>
      {children}
      {(rows.length >= SEARCH_FROM || search !== '') && (
        <div className="search-field">
          <input
            type="search"
            className="search"
            aria-label="Buscar na equipe"
            placeholder="Buscar pessoa ou motivo"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}
      {rows.length === 0 ? (
        <p className="empty-card-text">Ninguém da equipe registrou indisponibilidade.</p>
      ) : shown.length === 0 ? (
        <p role="status" className="empty-card-text">
          Nada encontrado para “{search.trim()}”.
        </p>
      ) : (
        <ul className="indisp-lista">
          {shown.map(({ period, name, functions }) => (
            <li
              key={keyOf(period)}
              className={`indisp-card indisp-card--equipe${isFresh(period) ? ' indisp-card--novo' : ''}`}
            >
              <PersonAvatar name={name} />
              <div className="indisp-card-texto">
                <p className="indisp-card-data">
                  {name}
                  {period.memberId === memberId && <span className="pill pill-amber">Você</span>}
                </p>
                {functions && <p className="indisp-funcoes">{functions}</p>}
                <div className="indisp-selos">
                  <span className="pill indisp-quando">{periodLabel(period)}</span>
                  {endOf(period) < today && <span className="pill indisp-motivo">Passou</span>}
                  {period.reason && <span className="pill indisp-motivo">{period.reason}</span>}
                  {isBusy(period) && <span className="pill pill-red">Está na escala</span>}
                  {period.createdBy !== period.memberId && (
                    <span className="pill indisp-motivo">
                      {period.createdBy === memberId
                        ? 'Registrada por você'
                        : 'Registrada pelo admin'}
                    </span>
                  )}
                </div>
              </div>
              {period.createdBy === memberId && period.memberId !== memberId && (
                <CardActions
                  label={`${name}, ${periodLabel(period)}`}
                  disabled={disabled}
                  onEdit={(opener) => onEdit(opener, period)}
                  onRemove={() => onRemove(period)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Skeleton() {
  return (
    <ul className="person-list" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <li key={i} className="person-row">
          <span className="skeleton skeleton-avatar" aria-hidden="true" />
          <span className="person-row-text" aria-hidden="true">
            <span className="skeleton skeleton-title" />
            <span className="skeleton skeleton-line" />
          </span>
        </li>
      ))}
      <li className="sr-only">Carregando…</li>
    </ul>
  );
}
