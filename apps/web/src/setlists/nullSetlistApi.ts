import type { SetlistApi } from './setlistApi';

const NO_MINISTRY = () => Promise.reject(new Error('Sem ministério: nada a gravar.'));

/**
 * API de repertórios sem ministério: leituras vazias e escritas recusadas. Usada pelo layout
 * quando a pessoa não tem acesso liberado ou ainda não tem ministério carregado; não toca no Firestore.
 */
export function createNullSetlistApi(): SetlistApi {
  return {
    subscribeSetlists(cb) {
      cb([]);
      return () => {};
    },
    subscribeSetlist(_id, cb) {
      cb({ setlist: null, fromCache: false });
      return () => {};
    },
    createSetlist: NO_MINISTRY,
    updateSetlistMeta: NO_MINISTRY,
    linkSchedule: NO_MINISTRY,
    applyOp: NO_MINISTRY,
    deleteSetlist: NO_MINISTRY,
  };
}
