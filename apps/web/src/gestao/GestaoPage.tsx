import { useCallback, useState } from 'react';
import { Link } from 'react-router';
import { messageFor } from '../ministries/callable';
import type { MinistriesApi } from '../ministries/ministriesApi';
import { initialsOf } from '../ui/initials';
import { CHEVRON, MenuIcon } from '../ui/menuIcons';
import { LoadError, ListSkeleton, ministeriosLabel, useLoad } from './gestaoStates';

type PendingAll = Awaited<ReturnType<MinistriesApi['listAllPendingRequests']>>;
type Item = PendingAll[number];

/** Tela 42 (Gestão, hub do admin da app): pedidos de todos os ministérios e o menu da Gestão. */
export function GestaoPage({ api }: { api: MinistriesApi }) {
  const load = useCallback(
    () =>
      Promise.all([api.listAllPendingRequests(), api.listMinistries()]).then(
        ([requests, ministries]) => ({ requests, ministryCount: ministries.length }),
      ),
    [api],
  );
  const { data, error, reload, setData } = useLoad(load);
  const [busyKeys, setBusyKeys] = useState<ReadonlySet<string>>(new Set());
  const [notice, setNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ message: string; retry: () => void } | null>(
    null,
  );

  const keyOf = (item: Item) => `${item.ministryId}:${item.uid}`;

  async function decide(item: Item, kind: 'approve' | 'reject') {
    const key = keyOf(item);
    setBusyKeys((s) => new Set(s).add(key));
    setActionError(null);
    setNotice(null);
    try {
      if (kind === 'approve') {
        await api.callable.approve(item.ministryId, item.uid);
        setNotice(
          `✓ ${item.displayName ?? item.email ?? 'Pessoa'} agora é membro de ${item.ministryName}`,
        );
      } else {
        await api.callable.reject(item.ministryId, item.uid);
      }
      setData((d) => ({
        ...d,
        requests: d.requests.filter((r) => keyOf(r) !== key),
      }));
    } catch (err) {
      setActionError({
        message: messageFor(err, 'Não foi possível atualizar. O pedido continua pendente.'),
        retry: () => void decide(item, kind),
      });
    } finally {
      setBusyKeys((s) => {
        const next = new Set(s);
        next.delete(key);
        return next;
      });
    }
  }

  if (!data && error) {
    return (
      <section className="gestao-screen">
        <Link to="/mais" className="back">
          ‹ Voltar
        </Link>
        <LoadError onRetry={reload} />
      </section>
    );
  }

  return (
    <section className="gestao-screen">
      <Link to="/mais" className="back">
        ‹ Voltar
      </Link>
      <header>
        <p className="eyebrow">Admin da app</p>
        <h1 className="screen-title">Gestão</h1>
      </header>

      {notice && (
        <p role="status" className="notice">
          {notice}
        </p>
      )}
      {actionError && (
        <div role="alert" className="error-box">
          <span>{actionError.message}</span>
          <button type="button" className="btn btn-primary" onClick={actionError.retry}>
            Tentar de novo
          </button>
        </div>
      )}

      <div className="people-section-head">
        <h2 className="mn-section-title">Pedidos pendentes</h2>
        {data && data.requests.length > 0 && (
          <span className="count-badge">{data.requests.length}</span>
        )}
      </div>

      {!data ? (
        <ListSkeleton rows={2} />
      ) : data.requests.length === 0 ? (
        <div className="empty-card">
          <p className="empty-card-title">Nenhum pedido pendente</p>
        </div>
      ) : (
        <ul className="request-list">
          {data.requests.map((item) => {
            const name = item.displayName ?? item.email ?? 'Pessoa';
            const busy = busyKeys.has(keyOf(item));
            const destination = `${item.ministryName} · ${item.ministryCity}`;
            return (
              <li key={keyOf(item)} className="request-card">
                <div className="request-card-head">
                  <span className="person-row-avatar" aria-hidden="true">
                    {initialsOf(name)}
                  </span>
                  <div className="request-card-text">
                    <span className="person-row-name">{name}</span>
                    {item.email && <span className="person-row-email">{item.email}</span>}
                    <span className="dest-chip-row">
                      <span className="dest-chip-label">Quer entrar em</span>
                      <span className="dest-chip">
                        <span className="min-tile min-tile--mini" aria-hidden="true">
                          {initialsOf(item.ministryName)}
                        </span>
                        <span className="dest-chip-text">{destination}</span>
                      </span>
                    </span>
                  </div>
                </div>
                <div className="request-card-actions">
                  <button
                    type="button"
                    className="request-card-decline"
                    aria-label={`Recusar ${name} em ${item.ministryName}`}
                    disabled={busy}
                    onClick={() => void decide(item, 'reject')}
                  >
                    Recusar
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary request-card-approve"
                    aria-label={`Aprovar ${name} em ${item.ministryName}`}
                    disabled={busy}
                    onClick={() => void decide(item, 'approve')}
                  >
                    Aprovar
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ul className="menu-card" aria-label="Gestão">
        <li>
          <Link to="/gestao/ministerios" className="menu-row">
            <MenuIcon>
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V21h14V9.5" />
            </MenuIcon>
            <span className="menu-text">
              <strong>Ministérios</strong>
              <span className="muted">
                {data
                  ? `${ministeriosLabel(data.ministryCount)} · criar e editar nome e cidade`
                  : 'criar e editar nome e cidade'}
              </span>
            </span>
            {CHEVRON}
          </Link>
        </li>
        <li>
          <Link to="/gestao/estatisticas" className="menu-row">
            <MenuIcon>
              <path d="M6 20V11M12 20V5M18 20v-8" />
            </MenuIcon>
            <span className="menu-text">
              <strong>Estatísticas da app</strong>
              <span className="muted">PDFs, espaço e cifras mais usadas</span>
            </span>
            {CHEVRON}
          </Link>
        </li>
        <li>
          <Link to="/gestao/admins" className="menu-row">
            <MenuIcon>
              <path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6l-8-3z" />
            </MenuIcon>
            <span className="menu-text">
              <strong>Admins da app</strong>
              <span className="muted">Quem pode gerenciar tudo</span>
            </span>
            {CHEVRON}
          </Link>
        </li>
      </ul>
    </section>
  );
}
