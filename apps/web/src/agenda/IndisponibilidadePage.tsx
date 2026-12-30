import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { TrashIcon } from '../ui/menuIcons';
import type { AgendaApi } from './agendaApi';
import { NovaIndisponibilidadeSheet } from './NovaIndisponibilidadeSheet';
import type { Unavailability } from './types';
import { formatUnavailabilityDate } from './unavailability';

export interface IndisponibilidadePageProps {
  api: AgendaApi;
  ministryId: string;
  memberId: string;
  memberName: string;
  backTo?: string;
  isAdmin?: boolean;
}

const REMOVE_FALLBACK = 'Não foi possível remover. Tente de novo.';

/** Tela Minha indisponibilidade: as datas em que a própria pessoa não pode se apresentar. Admin vê todas. */
export function IndisponibilidadePage({
  api,
  ministryId,
  memberId,
  memberName,
  backTo = '/',
  isAdmin = false,
}: IndisponibilidadePageProps) {
  const [items, setItems] = useState<Unavailability[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadList = isAdmin
      ? api.listAllUnavailability(ministryId)
      : api.listUnavailability(ministryId, memberId);
    loadList
      .then((list) => {
        if (active) setItems(list);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [api, ministryId, memberId, attempt, isAdmin]);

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

  const list = items ?? [];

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
