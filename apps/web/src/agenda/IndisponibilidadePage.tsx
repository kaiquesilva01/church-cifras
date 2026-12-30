import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { TrashIcon } from '../ui/menuIcons';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { memberLabel } from './memberLabel';
import { NovaIndisponibilidadeSheet } from './NovaIndisponibilidadeSheet';
import type { Unavailability } from './types';
import { formatUnavailabilityDate } from './unavailability';

export interface IndisponibilidadePageProps {
  api: AgendaApi;
  ministryId: string;
  memberId: string;
  memberName: string;
  /** O admin vê também a indisponibilidade da equipe. */
  isAdmin?: boolean;
  backTo?: string;
}

const REMOVE_FALLBACK = 'Não foi possível remover. Tente de novo.';

/** Tela Minha indisponibilidade: as datas da própria pessoa e, para o admin, as da equipe. */
export function IndisponibilidadePage({
  api,
  ministryId,
  memberId,
  memberName,
  isAdmin = false,
  backTo = '/',
}: IndisponibilidadePageProps) {
  const [items, setItems] = useState<Unavailability[] | null>(null);
  const [members, setMembers] = useState<MemberEntry[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      isAdmin
        ? api.listAllUnavailability(ministryId)
        : api.listUnavailability(ministryId, memberId),
      isAdmin ? api.listMembers(ministryId) : [],
    ])
      .then(([list, people]) => {
        if (!active) return;
        setItems(list);
        setMembers(people);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [api, ministryId, memberId, isAdmin, attempt]);

  function retry() {
    setLoadError(false);
    setItems(null);
    setAttempt((n) => n + 1);
  }

  function reload() {
    setAttempt((n) => n + 1);
  }

  async function remove(item: Unavailability) {
    setRemovingId(item.id);
    setRemoveError(null);
    try {
      await api.deleteUnavailability(ministryId, item.id);
      setItems((prev) => (prev ?? []).filter((i) => i.id !== item.id));
    } catch {
      setRemoveError(REMOVE_FALLBACK);
    } finally {
      setRemovingId(null);
    }
  }

  const list = (items ?? []).filter((i) => i.memberId === memberId);
  const team = (items ?? []).filter((i) => i.memberId !== memberId);

  return (
    <section className="people-screen">
      <Link to={backTo} className="back">
        ‹ Voltar
      </Link>
      <p className="section-eyebrow">Escala</p>
      <h1 className="mn-section-title">Minha indisponibilidade</h1>

      {loadError ? (
        <div role="alert" className="error-box">
          <p>Não foi possível carregar. Tente de novo.</p>
          <button type="button" className="btn btn-primary" onClick={retry}>
            Tentar de novo
          </button>
        </div>
      ) : items === null ? (
        <Skeleton />
      ) : (
        <>
          <button
            type="button"
            className="funcao-add"
            onClick={(event) => {
              setOpener(event.currentTarget);
              setSheetOpen(true);
            }}
          >
            + Nova indisponibilidade
          </button>

          {list.length === 0 ? (
            <div className="empty-card">
              <p className="empty-card-title">Nenhuma indisponibilidade registrada</p>
              <p className="empty-card-text">
                Registre as datas em que você não pode se apresentar.
              </p>
            </div>
          ) : (
            <ul className="funcao-list">
              {list.map((item) => {
                const label = formatUnavailabilityDate(item.date);
                return (
                  <li key={item.id} className="funcao-row">
                    <div className="indisp-row-text">
                      <span className="funcao-row-name">{label}</span>
                      {item.reason && <span className="indisp-reason">{item.reason}</span>}
                    </div>
                    <button
                      type="button"
                      className="funcao-trash"
                      aria-label={`Remover indisponibilidade de ${label}`}
                      disabled={removingId === item.id}
                      onClick={() => void remove(item)}
                    >
                      <TrashIcon />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {removeError && (
            <p role="alert" className="error-box">
              {removeError}
            </p>
          )}

          {isAdmin && <TeamUnavailability items={team} members={members} />}
        </>
      )}

      {sheetOpen && (
        <NovaIndisponibilidadeSheet
          api={api}
          ministryId={ministryId}
          memberId={memberId}
          memberName={memberName}
          takenDates={new Set(list.map((i) => i.date))}
          returnTo={opener}
          onClose={() => setSheetOpen(false)}
          onCreated={() => {
            setSheetOpen(false);
            reload();
          }}
        />
      )}
    </section>
  );
}

/** Só leitura: cada pessoa remove as próprias datas (as Rules negam o resto). */
function TeamUnavailability({
  items,
  members,
}: {
  items: Unavailability[];
  members: MemberEntry[];
}) {
  const names = new Map(members.map((m) => [m.uid, memberLabel(m)]));
  return (
    <section aria-labelledby="indisp-equipe" className="indisp-equipe">
      <h2 id="indisp-equipe" className="section-title">
        Indisponibilidade da equipe
      </h2>
      {items.length === 0 ? (
        <p className="empty-card-text">Ninguém da equipe registrou indisponibilidade.</p>
      ) : (
        <ul className="funcao-list">
          {items.map((item) => (
            <li key={item.id} className="funcao-row">
              <div className="indisp-row-text">
                <span className="funcao-row-name">
                  {names.get(item.memberId) ?? 'Pessoa fora do ministério'}
                </span>
                <span className="indisp-reason">{formatUnavailabilityDate(item.date)}</span>
                {item.reason && <span className="indisp-reason">{item.reason}</span>}
              </div>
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
