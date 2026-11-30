import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { messageFor } from '../ministries/callable';
import type { MinistriesApi, PersonRow } from '../ministries/ministriesApi';
import { initialsOf } from '../ui/initials';
import { LoadError, ListSkeleton, useLoad } from './gestaoStates';

type AppUser = PersonRow & { appAdmin: boolean };

const SELF_LOCK = 'Você não pode alterar o próprio acesso';
const FALLBACK = 'Não foi possível atualizar. Tente de novo.';

function nameOf(user: AppUser): string {
  return user.displayName ?? user.email ?? 'Pessoa';
}

/** Tela 48 (Admins da app): quem já entrou no app, com a troca de "Admin da app" (Sim/Não). */
export function AdminsPage({ api, selfUid }: { api: MinistriesApi; selfUid: string }) {
  const load = useCallback(() => api.listAppUsers(), [api]);
  const { data: users, error, reload, setData } = useLoad(load);
  const [menuUid, setMenuUid] = useState<string | null>(null);
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const [actionError, setActionError] = useState<{
    message: string;
    uid: string;
    to: boolean;
  } | null>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement>());
  const openAnchor = useRef<HTMLLIElement | null>(null);

  // Menu: fecha com Esc (foco volta ao seletor) e com toque fora dele.
  useEffect(() => {
    if (menuUid === null) return;
    openAnchor.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const close = (focusTrigger: boolean) => {
      if (focusTrigger) triggers.current.get(menuUid)?.focus();
      setMenuUid(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close(true);
    };
    const onPointer = (event: PointerEvent) => {
      if (!openAnchor.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [menuUid]);

  async function setAdmin(user: AppUser, appAdmin: boolean) {
    setPending((s) => new Set(s).add(user.uid));
    setActionError(null);
    try {
      await api.callable.setAppAdmin(user.uid, appAdmin);
      setData((list) => list.map((u) => (u.uid === user.uid ? { ...u, appAdmin } : u)));
    } catch (err) {
      setActionError({ message: messageFor(err, FALLBACK), uid: user.uid, to: appAdmin });
    } finally {
      setPending((s) => {
        const next = new Set(s);
        next.delete(user.uid);
        return next;
      });
    }
  }

  return (
    <section className="gestao-screen">
      <Link to="/gestao" className="back">
        ‹ Voltar
      </Link>
      <header>
        <p className="eyebrow">Gestão</p>
        <h1 className="screen-title">Admins da app</h1>
      </header>
      <p className="gestao-intro">
        Admin da app cria ministérios, vê as estatísticas gerais e corrige cifras de todos. Só
        aparecem quem já entrou.
      </p>

      {actionError && (
        <div role="alert" className="error-box">
          <span>{actionError.message}</span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              const user = users?.find((u) => u.uid === actionError.uid);
              if (user) void setAdmin(user, actionError.to);
            }}
          >
            Tentar de novo
          </button>
        </div>
      )}

      {!users && error && <LoadError onRetry={reload} />}
      {!users && !error && <ListSkeleton rows={3} />}
      {users && users.length === 0 && (
        <div className="empty-card">
          <p className="empty-card-title">Nenhuma pessoa entrou ainda</p>
        </div>
      )}

      {users && users.length > 0 && (
        <ul className="person-list">
          {users.map((user) => {
            const name = nameOf(user);
            const isSelf = user.uid === selfUid;
            const busy = pending.has(user.uid);
            const open = menuUid === user.uid && !isSelf;
            const answer = user.appAdmin ? 'Sim' : 'Não';
            return (
              <li key={user.uid} className="person-menu-anchor" ref={open ? openAnchor : undefined}>
                <div className="person-row">
                  <span
                    className={`person-row-avatar${isSelf ? ' person-row-avatar--self' : ''}`}
                    aria-hidden="true"
                  >
                    {initialsOf(name)}
                  </span>
                  <div className="person-row-text">
                    <span className="person-row-name">{name}</span>
                    {isSelf && <span className="person-row-you"> (você)</span>}
                    <span className="person-row-email">
                      {isSelf ? (
                        <span className="muted">Admin da app</span>
                      ) : (
                        `Admin da app: ${user.appAdmin ? 'sim' : 'não'}`
                      )}
                    </span>
                  </div>
                  <button
                    type="button"
                    ref={(el) => {
                      if (el) triggers.current.set(user.uid, el);
                      else triggers.current.delete(user.uid);
                    }}
                    className={[
                      'mn-role-select',
                      'mn-role-select--yesno',
                      isSelf ? 'mn-role-select--disabled' : '',
                      user.appAdmin && !isSelf ? 'mn-role-select--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    aria-label={`Admin da app de ${name}: ${answer}. Alterar`}
                    title={isSelf ? SELF_LOCK : undefined}
                    aria-haspopup={isSelf ? undefined : 'menu'}
                    aria-expanded={isSelf ? undefined : open}
                    aria-disabled={isSelf || busy || undefined}
                    onClick={() => {
                      if (isSelf || busy) return;
                      setMenuUid(open ? null : user.uid);
                    }}
                  >
                    {answer}
                    {!isSelf && (
                      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                        <path
                          d="M3 5.5 7 9.5 11 5.5"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.6"
                        />
                      </svg>
                    )}
                  </button>
                </div>
                {open && (
                  <div role="menu" className="action-menu">
                    <button
                      type="button"
                      role="menuitem"
                      className="action-menu-item"
                      onClick={() => {
                        triggers.current.get(user.uid)?.focus();
                        setMenuUid(null);
                        void setAdmin(user, !user.appAdmin);
                      }}
                    >
                      {user.appAdmin ? 'Remover admin da app' : 'Tornar admin da app'}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {users && users.length > 0 && (
        <p className="people-note">Você não pode alterar o próprio papel.</p>
      )}
    </section>
  );
}
