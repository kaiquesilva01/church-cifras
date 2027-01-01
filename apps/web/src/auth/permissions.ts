import { isSetlistRealizado } from '../setlists/dates';
import type { AuthState } from './useAuth';

export const canListSetlists = (s: AuthState) => s.access === 'granted' && s.ministry !== null;
/** Aba "Buscar no Cifra Club" (P-Q1, D2): só com vínculo de ministério. Checagem só de tela. */
export const canSearchCifraClub = (s: AuthState) => s.access === 'granted' && s.ministry !== null;
/**
 * Gate de rota (RequireRole): espera a lista de vínculos e o documento do ministério. Vale também
 * para o admin da app sem vínculo, que abre /repertorios/:id direto e precisa esperar a lista.
 */
export const isRouteWaiting = (s: AuthState) => s.access === 'granted' && s.ministryPending;
/** UI (Mais, Início, aba Repertórios): só com vínculo e o documento do ministério carregando. */
export const isMinistryLoading = (s: AuthState) => s.ministryLoading;
/** Aba e item Repertórios: com ministério, ou enquanto o ministério carrega (evita piscar). */
export const canShowRepertorios = (s: AuthState) => canListSetlists(s) || isMinistryLoading(s);
/** Mudar tom: todo membro. */
export const canChangeKey = (s: AuthState) => s.access === 'granted';
/** Repertório: membro ou admin do ministério (admin da app sem vínculo fica fora). */
export const canEditSetlist = (s: AuthState) => canListSetlists(s);
/** Apagar e corrigir cifra: admin da app. */
export const canManageSongs = (s: AuthState) => s.appAdmin;
/** Nova cifra, Importar: admin de ministério ou admin da app. */
export const canUpload = (s: AuthState) => s.canUploadSong;
export const isMinistryAdmin = (s: AuthState) => s.ministry?.role === 'admin';
export const isAppAdmin = (s: AuthState) => s.appAdmin;
/** Admin do ministério: sempre. Membro: só enquanto o repertório não está realizado. */
const canChangeSetlistOf = (s: AuthState, date: string, today: string): boolean =>
  isMinistryAdmin(s) || (canEditSetlist(s) && !isSetlistRealizado(date, today));
/** Apagar repertório (membro não apaga realizado). */
export const canDeleteSetlist = (s: AuthState, date: string, today: string): boolean =>
  canChangeSetlistOf(s, date, today);
/** Mudar a data (membro não muda a data de realizado, senão re-datava para apagar). */
export const canEditSetlistDate = (s: AuthState, date: string, today: string): boolean =>
  canChangeSetlistOf(s, date, today);
