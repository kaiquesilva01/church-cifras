import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import type { MinistriesApi } from '../ministries/ministriesApi';
import { initialsOf } from '../ui/initials';
import { NewMinistrySheet } from './NewMinistrySheet';
import { LoadError, ListSkeleton, membrosLabel, pedidosLabel, useLoad } from './gestaoStates';

type Row = {
  id: string;
  name: string;
  city: string;
  members: number;
  pending: number;
};

/** Tela 43 (Ministérios): lista com membros e pedidos, e o botão de criar (folha 44). */
export function MinistriesPage({ api }: { api: MinistriesApi }) {
  const load = useCallback(async (): Promise<Row[]> => {
    const list = await api.listMinistries();
    return Promise.all(
      list.map(async (m) => {
        const [pending, members] = await Promise.all([
          api.countPending(m.id),
          api.countMembers(m.id),
        ]);
        return { id: m.id, name: m.name, city: m.city, members, pending };
      }),
    );
  }, [api]);
  const { data, error, reload } = useLoad(load);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);

  return (
    <section className="gestao-screen">
      <Link to="/gestao" className="back">
        ‹ Voltar
      </Link>
      <header>
        <p className="eyebrow">Gestão</p>
        <h1 className="screen-title">Ministérios</h1>
      </header>

      <button
        type="button"
        className="btn btn-primary gestao-new"
        onClick={(e) => {
          setOpener(e.currentTarget);
          setSheetOpen(true);
        }}
      >
        Novo ministério
      </button>

      {!data && error && <LoadError onRetry={reload} />}
      {!data && !error && <ListSkeleton />}
      {data && data.length === 0 && (
        <div className="empty-card">
          <p className="empty-card-title">Nenhum ministério encontrado</p>
        </div>
      )}
      {data && data.length > 0 && (
        <ul className="entry-card gestao-list">
          {data.map((row) => (
            <li key={row.id}>
              <Link
                to={`/gestao/ministerios/${row.id}`}
                className="entry-row"
                aria-label={`${row.name}, ${row.city}, ${membrosLabel(row.members)}, ${pedidosLabel(row.pending)}`}
              >
                <span className="min-tile" aria-hidden="true">
                  {initialsOf(row.name)}
                </span>
                <span className="entry-row-text" aria-hidden="true">
                  <span className="entry-row-name">{row.name}</span>
                  <span className="entry-row-city">
                    {row.city} · {membrosLabel(row.members)}
                  </span>
                </span>
                <span className="gestao-pill-slot" aria-hidden="true">
                  {row.pending > 0 ? (
                    <span className="mn-status-pill">{pedidosLabel(row.pending)}</span>
                  ) : (
                    <span className="count-reserve" />
                  )}
                </span>
                <span className="entry-row-chevron" aria-hidden="true">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {sheetOpen && (
        <NewMinistrySheet
          api={api}
          existingNames={data?.map((r) => r.name) ?? []}
          returnTo={opener}
          onClose={() => setSheetOpen(false)}
          onDone={() => {
            setSheetOpen(false);
            reload();
          }}
        />
      )}
    </section>
  );
}
