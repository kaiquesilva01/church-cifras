import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { PeoplePage } from '../people/PeoplePage';
import type { MinistriesApi, MinistryItem } from '../ministries/ministriesApi';
import { LoadError, ListSkeleton, membrosLabel, useLoad } from './gestaoStates';
import { NewMinistrySheet, type MinistryDraft } from './NewMinistrySheet';

type Detail = { ministries: MinistryItem[]; members: number };

/**
 * Tela 45 (Ministério, detalhe): nome, cidade, Editar, e a tela Pessoas do ministério
 * (`PeoplePage`) na visão do admin da app: sem "(você)", e o último admin pode ser alterado.
 */
export function MinistryDetailPage({
  api,
  ministryId,
}: {
  api: MinistriesApi;
  ministryId: string;
}) {
  const load = useCallback(
    () =>
      Promise.all([api.listMinistries(), api.countMembers(ministryId)]).then(
        ([ministries, members]): Detail => ({ ministries, members }),
      ),
    [api, ministryId],
  );
  const { data, error, reload, setData } = useLoad(load);
  const [editOpen, setEditOpen] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);

  if (!data && error) {
    return (
      <section className="gestao-screen">
        <Link to="/gestao/ministerios" className="back">
          ‹ Voltar
        </Link>
        <LoadError onRetry={reload} />
      </section>
    );
  }
  if (!data) {
    return (
      <section className="gestao-screen">
        <Link to="/gestao/ministerios" className="back">
          ‹ Voltar
        </Link>
        <ListSkeleton rows={1} />
      </section>
    );
  }

  const ministry = data.ministries.find((m) => m.id === ministryId);
  if (!ministry) {
    return (
      <section className="gestao-screen">
        <Link to="/gestao/ministerios" className="back">
          ‹ Voltar
        </Link>
        <div className="empty-card">
          <p className="empty-card-title">Ministério não encontrado.</p>
        </div>
      </section>
    );
  }

  function onSaved(saved: MinistryDraft) {
    setEditOpen(false);
    setData((d) => ({
      ...d,
      ministries: d.ministries.map((m) =>
        m.id === saved.id ? { ...m, name: saved.name, city: saved.city } : m,
      ),
    }));
  }

  return (
    <section className="gestao-screen">
      <Link to="/gestao/ministerios" className="back">
        ‹ Voltar
      </Link>
      <div className="gestao-detail-head">
        <div>
          <p className="eyebrow">Gestão · Ministérios</p>
          <h1 className="screen-title">{ministry.name}</h1>
          <p className="gestao-sub">
            {ministry.city} · {membrosLabel(data.members)}
          </p>
        </div>
        <button
          type="button"
          className="gestao-edit"
          onClick={(e) => {
            setOpener(e.currentTarget);
            setEditOpen(true);
          }}
        >
          Editar
        </button>
      </div>

      <PeoplePage
        api={api}
        ministryId={ministry.id}
        ministryName={ministry.name}
        appAdminView
        embedded
        onMembersChange={(count) =>
          setData((d) => (d.members === count ? d : { ...d, members: count }))
        }
      />

      {editOpen && (
        <NewMinistrySheet
          api={api}
          existingNames={data.ministries.map((m) => m.name)}
          editing={{ id: ministry.id, name: ministry.name, city: ministry.city }}
          returnTo={opener}
          onClose={() => setEditOpen(false)}
          onDone={onSaved}
        />
      )}
    </section>
  );
}
