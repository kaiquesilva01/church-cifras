import { describe, expect, it } from 'vitest';
import { authStateFor } from '../test/authState';
import {
  canDeleteSetlist,
  canEditSetlist,
  canEditSetlistDate,
  canSearchCifraClub,
  canShowRepertorios,
  isMinistryLoading,
  isRouteWaiting,
} from './permissions';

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

describe('repertório: quem edita, apaga e muda a data', () => {
  const HOJE = '2026-12-05';
  const AGENDADO = '2099-12-31';
  const REALIZADO = '2000-01-01';
  const appAdminSemVinculo = { ...authStateFor(null), appAdmin: true };

  it('membro e admin do ministério editam; admin da app sem vínculo não', () => {
    expect(canEditSetlist(authStateFor('member'))).toBe(true);
    expect(canEditSetlist(authStateFor('admin'))).toBe(true);
    expect(canEditSetlist(appAdminSemVinculo)).toBe(false);
    expect(canEditSetlist(authStateFor(null))).toBe(false);
  });

  it('membro apaga agendado, não apaga realizado; admin apaga os dois', () => {
    expect(canDeleteSetlist(authStateFor('member'), AGENDADO, HOJE)).toBe(true);
    expect(canDeleteSetlist(authStateFor('member'), REALIZADO, HOJE)).toBe(false);
    expect(canDeleteSetlist(authStateFor('admin'), REALIZADO, HOJE)).toBe(true);
    expect(canDeleteSetlist(appAdminSemVinculo, AGENDADO, HOJE)).toBe(false);
  });

  it('membro muda a data de agendado, não de realizado; admin muda as duas', () => {
    expect(canEditSetlistDate(authStateFor('member'), AGENDADO, HOJE)).toBe(true);
    expect(canEditSetlistDate(authStateFor('member'), REALIZADO, HOJE)).toBe(false);
    expect(canEditSetlistDate(authStateFor('admin'), REALIZADO, HOJE)).toBe(true);
  });

  it('o próprio dia do culto ainda é agendado (realizado começa no dia seguinte)', () => {
    expect(canDeleteSetlist(authStateFor('member'), HOJE, HOJE)).toBe(true);
    expect(canDeleteSetlist(authStateFor('member'), '2026-12-04', HOJE)).toBe(false);
  });
});

describe('canSearchCifraClub (P-Q1, D2)', () => {
  it('é verdadeiro só com acesso liberado e ministério', () => {
    expect(canSearchCifraClub(authStateFor('member'))).toBe(true);
    expect(canSearchCifraClub(authStateFor('admin'))).toBe(true);
  });

  it('é falso para o admin da app sem vínculo', () => {
    expect(canSearchCifraClub({ ...authStateFor(null), appAdmin: true })).toBe(false);
  });

  it('é falso sem acesso liberado (bloqueado ou verificando)', () => {
    expect(canSearchCifraClub({ ...authStateFor('admin'), access: 'blocked' })).toBe(false);
    expect(canSearchCifraClub({ ...authStateFor('admin'), access: 'checking' })).toBe(false);
  });
});
