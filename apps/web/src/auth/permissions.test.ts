import { describe, expect, it } from 'vitest';
import { authStateFor } from '../test/authState';
import { canShowRepertorios, isMinistryLoading, isRouteWaiting } from './permissions';

/** Vínculo com o documento do ministério ainda carregando (estado da UI). */
const loading = { ...authStateFor('member'), ministry: null, ministryLoading: true };
/** Admin da app esperando a lista de vínculos (estado do gate de rota, não da UI). */
const appAdminWaiting = { ...authStateFor(null), appAdmin: true, ministryPending: true };

describe('isMinistryLoading (UI)', () => {
  it('é verdadeiro só com vínculo e documento do ministério carregando', () => {
    expect(isMinistryLoading(loading)).toBe(true);
  });

  it('é falso para o admin da app sem vínculo, mesmo enquanto os vínculos não chegaram', () => {
    expect(isMinistryLoading(appAdminWaiting)).toBe(false);
  });

  it('é falso quando o ministério carregou ou falhou', () => {
    expect(isMinistryLoading(authStateFor('member'))).toBe(false);
    expect(isMinistryLoading({ ...loading, ministryLoading: false, ministryFailed: true })).toBe(
      false,
    );
  });
});

describe('isRouteWaiting (gate de rota)', () => {
  it('espera com acesso liberado e vínculos ou ministério pendentes, inclusive o admin da app', () => {
    expect(isRouteWaiting(appAdminWaiting)).toBe(true);
    expect(isRouteWaiting({ ...authStateFor('member'), ministryPending: true })).toBe(true);
  });

  it('não espera sem acesso liberado, nem depois de carregar', () => {
    expect(isRouteWaiting({ ...appAdminWaiting, access: 'blocked' })).toBe(false);
    expect(isRouteWaiting(authStateFor('member'))).toBe(false);
  });
});

describe('canShowRepertorios', () => {
  it('mostra com ministério e enquanto o ministério carrega', () => {
    expect(canShowRepertorios(authStateFor('member'))).toBe(true);
    expect(canShowRepertorios(loading)).toBe(true);
  });

  it('esconde do admin da app sem vínculo, mesmo enquanto os vínculos não chegaram', () => {
    expect(canShowRepertorios({ ...authStateFor(null), appAdmin: true })).toBe(false);
    expect(canShowRepertorios(appAdminWaiting)).toBe(false);
  });

  it('esconde de quem não tem acesso', () => {
    // Sem acesso liberado, o ministério não carrega: ministryLoading é falso junto com access.
    expect(canShowRepertorios({ ...loading, access: 'blocked', ministryLoading: false })).toBe(
      false,
    );
  });
});
