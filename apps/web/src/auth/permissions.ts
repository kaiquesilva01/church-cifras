import type { AuthState } from './useAuth';

export const canListSetlists = (s: AuthState) => s.access === 'granted' && s.ministry !== null;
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
/** Repertório: admin do ministério. */
export const canEditSetlist = (s: AuthState) => s.ministry?.role === 'admin';
/** Apagar e corrigir cifra: admin da app. */
export const canManageSongs = (s: AuthState) => s.appAdmin;
/** Nova cifra, Importar: admin de ministério ou admin da app. */
export const canUpload = (s: AuthState) => s.canUploadSong;
export const isMinistryAdmin = (s: AuthState) => s.ministry?.role === 'admin';
export const isAppAdmin = (s: AuthState) => s.appAdmin;
