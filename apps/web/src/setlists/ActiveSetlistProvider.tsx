import { useCallback, useEffect, useMemo, useReducer, useRef, type ReactNode } from 'react';
import { useMatch, useSearchParams } from 'react-router';
import { applySetlistOp, SetlistFullError } from './ops';
import { SetlistGoneError, type SetlistApi } from './setlistApi';
import { hasChanges, initialSync, isRemoved, syncReducer, type SyncEvent } from './sync';
import type { Setlist, SetlistOp } from './types';
import { ActiveSetlistContext, type ActiveSetlist } from './useActiveSetlist';

/** Mesmo padrão de `validId` nas Security Rules. */
const VALID_ID = /^[A-Za-z0-9_-]{1,100}$/;

type EditResult = Awaited<ReturnType<ActiveSetlist['edit']>>;

/**
 * Chama `fn` agora se não há edição anterior na fila; senão, só depois que ela terminar
 * (com sucesso ou não). A fila `tail` nunca rejeita, então uma falha não bloqueia as seguintes.
 */
function after<T>(tail: Promise<void> | null, fn: () => Promise<T>): Promise<T> {
  if (!tail) {
    try {
      return fn();
    } catch (error) {
      return Promise.reject(error);
    }
  }
  return tail.then(fn);
}

interface Store {
  id: string | null;
  /** API que produziu este estado: outra API (outro ministério) zera tudo, mesmo com o mesmo id. */
  api: SetlistApi;
  sync: typeof initialSync;
  failed: boolean;
  /** Edições próprias em voo: não contam como mudança de outra pessoa. */
  pending: number;
}

type StoreEvent =
  | { type: 'fail'; id: string }
  | { type: 'pending'; id: string; delta: 1 | -1 }
  | { type: 'reset'; id: string | null; api: SetlistApi }
  | { type: 'event'; id: string; event: SyncEvent };

/** Eventos de um repertório antigo (assinatura ou edição tardia) são ignorados. */
function storeReducer(store: Store, action: StoreEvent): Store {
  if (action.type === 'reset')
    return { id: action.id, api: action.api, sync: initialSync, failed: false, pending: 0 };
  if (action.id !== store.id) return store;
  if (action.type === 'fail') return { ...store, failed: true };
  if (action.type === 'pending') {
    return { ...store, pending: Math.max(0, store.pending + action.delta) };
  }
  // `accept` com edição em voo sobrescreveria a própria edição.
  if (action.event.type === 'accept' && store.pending > 0) return store;
  return {
    ...store,
    failed: action.event.type === 'snapshot' ? false : store.failed,
    sync: syncReducer(store.sync, action.event),
  };
}

/**
 * Mantém uma única assinatura do repertório aberto acima da tela do repertório e do visualizador
 * (rotas irmãs), então navegar entre cifras do repertório não reassina nem perde `shown`.
 * Trocar de repertório reinicia o estado sem remontar os filhos.
 */
export function ActiveSetlistProvider({ api, children }: { api: SetlistApi; children: ReactNode }) {
  const match = useMatch('/repertorios/:id');
  const [params] = useSearchParams();
  const id = match?.params.id ?? params.get('repertorio');

  const [store, dispatchStore] = useReducer(storeReducer, {
    id,
    api,
    sync: initialSync,
    failed: false,
    pending: 0,
  });
  if (store.id !== id || store.api !== api) dispatchStore({ type: 'reset', id, api });
  const current = store.id === id && store.api === api;
  const state = current ? store.sync : initialSync;
  const pending = current ? store.pending : 0;
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  });

  const validId = id !== null && VALID_ID.test(id);

  useEffect(() => {
    if (!id || !validId) return;
    // Assinatura de outra API (ministério anterior) não escreve mais no estado.
    let live = true;
    try {
      const unsubscribe = api.subscribeSetlist(
        id,
        (snap) => {
          if (live) dispatchStore({ type: 'event', id, event: { type: 'snapshot', snap } });
        },
        () => {
          if (live) dispatchStore({ type: 'fail', id });
        },
      );
      return () => {
        live = false;
        unsubscribe();
      };
    } catch {
      // A API pode lançar de forma síncrona (caminho de documento inválido).
      dispatchStore({ type: 'fail', id });
    }
  }, [api, id, validId]);

  const accept = useCallback(() => {
    if (id) dispatchStore({ type: 'event', id, event: { type: 'accept' } });
  }, [id]);

  // Edições em voo: `shown` = base (sem as pendentes) + operações pendentes, na ordem.
  const baseRef = useRef<Setlist | null>(null);
  const pendingRef = useRef<SetlistOp[]>([]);
  // Edições tardias de outra API (ou de outro repertório) não escrevem no estado atual.
  const activeRef = useRef({ api, id });
  // Última escrita enfileirada: cada `applyOp` espera a anterior, para que duas edições seguidas
  // não disputem a mesma versão do documento (FAILED_PRECONDITION perdia a edição).
  const tailRef = useRef<Promise<void> | null>(null);
  useEffect(() => {
    activeRef.current = { api, id };
    pendingRef.current = [];
    baseRef.current = null;
    tailRef.current = null;
  }, [api, id]);

  const edit = useCallback(
    async (op: SetlistOp): Promise<EditResult> => {
      if (!id) return 'error';
      const send = (event: SyncEvent) => dispatchStore({ type: 'event', id, event });
      const pending = pendingRef.current;
      if (pending.length === 0) baseRef.current = stateRef.current.shown;
      const rebuild = (): Setlist | null => {
        const base = baseRef.current;
        if (!base) return null;
        let items = base.items;
        for (const p of pendingRef.current) {
          try {
            items = applySetlistOp(items, p).items;
          } catch {
            // operação pendente que deixou de caber: ignora
          }
        }
        return { ...base, items };
      };
      if (baseRef.current) {
        try {
          applySetlistOp(rebuild()!.items, op);
        } catch (error) {
          return error instanceof SetlistFullError ? 'full' : 'error';
        }
      }
      pending.push(op);
      dispatchStore({ type: 'pending', id, delta: 1 });
      const view = rebuild();
      if (view) send({ type: 'optimistic', setlist: view });
      const settle = () => {
        const i = pendingRef.current.indexOf(op);
        if (i >= 0) pendingRef.current.splice(i, 1);
        dispatchStore({ type: 'pending', id, delta: -1 });
      };
      // Escrita em fila: começa quando a anterior deste provedor terminar. Edições de outra API
      // (fila antiga) seguem na própria cadeia e não escrevem no estado atual (ver `activeRef`).
      const run = after(tailRef.current, () => api.applyOp(id, op));
      const queued = run.then(
        () => undefined,
        () => undefined,
      );
      tailRef.current = queued;
      void queued.then(() => {
        if (tailRef.current === queued) tailRef.current = null;
      });
      try {
        const result = await run;
        if (activeRef.current.api !== api || activeRef.current.id !== id)
          return result.changed ? 'ok' : 'noop';
        settle();
        baseRef.current = result.setlist;
        send({ type: 'adopt', setlist: result.setlist });
        const rest = pendingRef.current.length > 0 ? rebuild() : null;
        if (rest) send({ type: 'optimistic', setlist: rest });
        return result.changed ? 'ok' : 'noop';
      } catch (error) {
        if (activeRef.current.api !== api || activeRef.current.id !== id) {
          if (error instanceof SetlistGoneError) return 'gone';
          return error instanceof SetlistFullError ? 'full' : 'error';
        }
        settle();
        const restored = rebuild();
        if (restored) send({ type: 'optimistic', setlist: restored });
        if (error instanceof SetlistGoneError) return 'gone';
        return error instanceof SetlistFullError ? 'full' : 'error';
      }
    },
    [api, id],
  );

  const status: ActiveSetlist['status'] = !validId
    ? 'not-found'
    : state.phase === 'loading' && store.id === id && store.failed
      ? 'error'
      : state.phase;

  const value = useMemo<ActiveSetlist | null>(
    () =>
      id
        ? {
            id,
            status,
            shown: state.shown,
            latest: state.latest,
            hasChanges: pending === 0 && hasChanges(state),
            removed: isRemoved(state),
            accept,
            edit,
          }
        : null,
    [id, status, state, pending, accept, edit],
  );

  return <ActiveSetlistContext.Provider value={value}>{children}</ActiveSetlistContext.Provider>;
}
