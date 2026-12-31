import { Suspense, lazy, useMemo } from 'react';
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes, useParams } from 'react-router';
import { AuthProvider, type AuthGateway } from './auth/AuthProvider';
import { useAuth } from './auth/useAuth';
import type { CatalogApi } from './catalog/catalogApi';
import { LyricsProvider } from './catalog/LyricsProvider';
import { SongsProvider } from './catalog/SongsProvider';
import { GestaoPage } from './gestao/GestaoPage';
import { AdminsPage } from './gestao/AdminsPage';
import { MinistriesPage } from './gestao/MinistriesPage';
import { MinistryDetailPage } from './gestao/MinistryDetailPage';
import { MetronomeProvider } from './metronome/MetronomeProvider';
import { OnboardingGate } from './onboarding/OnboardingGate';
import type { OnboardingStore } from './onboarding/types';
import { PadProvider } from './pad/PadProvider';
import { PushProvider } from './push/PushProvider';
import type { PushService } from './push/types';
import type { MinistriesApi } from './ministries/ministriesApi';
import type { FirebaseServices } from './lib/firebase';
import { MinistryScope, RepertoryScope } from './setlists/MinistryScope';
import { PessoasRoute } from './people/PessoasRoute';
import { AgendaRoute } from './agenda/AgendaRoute';
import { EscalaRoute } from './agenda/EscalaRoute';
import { FuncoesRoute } from './agenda/FuncoesRoute';
import { IndisponibilidadeRoute } from './agenda/IndisponibilidadeRoute';
import type { StatsApi } from './stats/statsApi';
import { StatsPage } from './stats/StatsPage';
import { loadViewerRoute } from './lib/prefetch';
import { LoginPage } from './routes/LoginPage';
import { RequireAccess } from './routes/RequireAccess';
import { RequireAuth } from './routes/RequireAuth';
import { ErrorBoundary } from './routes/ErrorBoundary';
import { RequireRole } from './routes/RequireRole';
import { ArtistPage } from './search/ArtistPage';
import { HomePage } from './search/HomePage';
import { MaisPage } from './more/MaisPage';
import { PadPage } from './pad/PadPage';
import { AppShell } from './ui/AppShell';
import { CifraLoader } from './ui/CifraLoader';
import { ThemeProvider } from './ui/ThemeProvider';

const UploadRoute = lazy(() => import('./upload/UploadRoute'));
const ImportRoute = lazy(() => import('./import/ImportRoute'));
const ViewerRoute = lazy(loadViewerRoute);
const SetlistRoute = lazy(() => import('./setlists/SetlistRoute'));

export interface AppProps {
  gateway: AuthGateway;
  /** Serviços do Firebase: a API de repertórios do ministério atual é criada a partir deles. */
  services: FirebaseServices;
  statsApi: StatsApi;
  catalogApi: CatalogApi;
  /** Entrada de quem não tem ministério (escolha e pedido) e da Gestão. */
  ministriesApi: MinistriesApi;
  initialPath?: string;
  /** Recarrega a página (injetável nos testes). */
  onReload?: () => void;
  /** Avisos de push; `null` (ou ausente) quando não há VAPID configurada. */
  pushService?: PushService | null;
  /** Onboarding do primeiro acesso; ausente, o app abre direto. */
  onboardingStore?: OnboardingStore | null;
}

/** `/gestao/ministerios/:id`: o id vem da URL. */
function MinistryDetailRoute({ api }: { api: MinistriesApi }) {
  const { id = '' } = useParams();
  return <MinistryDetailPage api={api} ministryId={id} />;
}

/** `/gestao/admins`: a própria pessoa (o admin não se remove da lista). */
function AdminsRoute({ api }: { api: MinistriesApi }) {
  const auth = useAuth();
  return <AdminsPage api={api} selfUid={auth.user?.uid ?? ''} />;
}

function AppRoutes({
  services,
  statsApi,
  catalogApi,
  ministriesApi,
  onboardingStore,
  onReload,
}: {
  services: FirebaseServices;
  statsApi: StatsApi;
  catalogApi: CatalogApi;
  ministriesApi: MinistriesApi;
  onboardingStore: OnboardingStore | null;
  onReload: () => void;
}) {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<RequireAccess api={ministriesApi} />}>
          <Route
            element={
              <SongsProvider api={catalogApi}>
                <LyricsProvider api={catalogApi}>
                  <MinistryScope services={services}>
                    <MetronomeProvider>
                      <PadProvider fetchBytes={catalogApi.getPdfBytes}>
                        <OnboardingGate store={onboardingStore}>
                          <AppShell />
                        </OnboardingGate>
                      </PadProvider>
                    </MetronomeProvider>
                  </MinistryScope>
                </LyricsProvider>
              </SongsProvider>
            }
          >
            <Route index element={<HomePage />} />
            <Route path="/pad" element={<PadPage />} />
            <Route path="/mais" element={<MaisPage api={ministriesApi} />} />
            <Route path="/agenda" element={<AgendaRoute services={services} />} />
            <Route path="/agenda/:id" element={<EscalaRoute services={services} />} />
            <Route
              path="/agenda/indisponibilidade"
              element={<IndisponibilidadeRoute services={services} />}
            />
            <Route path="/cantores/:artistId" element={<ArtistPage />} />
            <Route
              path="/musicas/:songId"
              element={
                <ErrorBoundary onReload={onReload}>
                  <Suspense fallback={<CifraLoader />}>
                    <ViewerRoute api={catalogApi} />
                  </Suspense>
                </ErrorBoundary>
              }
            />
            <Route element={<RequireRole when="listSetlists" deniedAs="notFound" />}>
              <Route
                path="/repertorios/:id"
                element={
                  <RepertoryScope>
                    <ErrorBoundary onReload={onReload}>
                      <Suspense
                        fallback={
                          <p role="status" className="status">
                            Carregando…
                          </p>
                        }
                      >
                        <SetlistRoute />
                      </Suspense>
                    </ErrorBoundary>
                  </RepertoryScope>
                }
              />
            </Route>
            <Route element={<RequireRole when="upload" />}>
              <Route
                path="/nova"
                element={
                  <ErrorBoundary onReload={onReload}>
                    <Suspense
                      fallback={
                        <p role="status" className="status">
                          Carregando…
                        </p>
                      }
                    >
                      <UploadRoute api={catalogApi} />
                    </Suspense>
                  </ErrorBoundary>
                }
              />
            </Route>
            <Route element={<RequireRole when="ministryAdmin" />}>
              <Route path="/pessoas" element={<PessoasRoute api={ministriesApi} />} />
              <Route path="/agenda/funcoes" element={<FuncoesRoute services={services} />} />
              <Route
                path="/estatisticas"
                element={<StatsPage api={statsApi} variant="ministry" />}
              />
            </Route>
            <Route element={<RequireRole when="upload" />}>
              <Route
                path="/importar"
                element={
                  <ErrorBoundary onReload={onReload}>
                    <Suspense
                      fallback={
                        <p role="status" className="status">
                          Carregando…
                        </p>
                      }
                    >
                      <ImportRoute api={catalogApi} />
                    </Suspense>
                  </ErrorBoundary>
                }
              />
            </Route>
            <Route element={<RequireRole when="appAdmin" />}>
              <Route path="/gestao" element={<GestaoPage api={ministriesApi} />} />
              <Route path="/gestao/ministerios" element={<MinistriesPage api={ministriesApi} />} />
              <Route
                path="/gestao/ministerios/:id"
                element={<MinistryDetailRoute api={ministriesApi} />}
              />
              <Route path="/gestao/admins" element={<AdminsRoute api={ministriesApi} />} />
              <Route
                path="/gestao/estatisticas"
                element={<StatsPage api={statsApi} variant="app" ministriesApi={ministriesApi} />}
              />
            </Route>
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

const reloadPage = () => window.location.reload();

export function App({
  gateway,
  services,
  statsApi,
  catalogApi,
  ministriesApi,
  initialPath,
  onReload = reloadPage,
  pushService,
  onboardingStore = null,
}: AppProps) {
  const router = useMemo(
    () =>
      initialPath ? (
        <MemoryRouter initialEntries={[initialPath]}>
          <AppRoutes
            services={services}
            statsApi={statsApi}
            catalogApi={catalogApi}
            ministriesApi={ministriesApi}
            onboardingStore={onboardingStore}
            onReload={onReload}
          />
        </MemoryRouter>
      ) : (
        <BrowserRouter>
          <AppRoutes
            services={services}
            statsApi={statsApi}
            catalogApi={catalogApi}
            ministriesApi={ministriesApi}
            onboardingStore={onboardingStore}
            onReload={onReload}
          />
        </BrowserRouter>
      ),
    [initialPath, services, statsApi, catalogApi, ministriesApi, onboardingStore, onReload],
  );
  return (
    <ThemeProvider>
      <AuthProvider gateway={gateway}>
        <PushProvider service={pushService ?? null}>{router}</PushProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
