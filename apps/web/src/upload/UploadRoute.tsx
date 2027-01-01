import { keySlug } from '@cifras/chords';
import { useNavigate } from 'react-router';
import { searchCifraClub } from '../cifraclub/searchCifraClub';
import { importCifraClubPage } from '../cifraclub/importCifraClub';
import { canSearchCifraClub } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import type { CatalogApi } from '../catalog/catalogApi';
import type { CifraClubDeps } from './cifraclub-tab/useCifraClubSearch';
import { NovaCifraPage } from './NovaCifraPage';
import { readPdfSuggestion } from './readPdfSuggestion';

// `{ fetch }` chamado como `deps.fetch(...)` dá "Illegal invocation": o `this` vira o objeto de
// deps, não a `Window` que o fetch nativo exige. Por isso a chamada aqui, não a referência direta.
const browserFetch: typeof fetch = (...args) => fetch(...args);

// Fetch do navegador, sem estado: as deps podem ser um objeto de módulo.
const cifraClubDeps: CifraClubDeps = {
  search: (query) => searchCifraClub(query, { fetch: browserFetch }),
  importPage: (url) => importCifraClubPage(url, { fetch: browserFetch }),
};

// Lazy entry point: the only place that pulls in pdf.js.
export default function UploadRoute({ api }: { api: CatalogApi }) {
  const auth = useAuth();
  const navigate = useNavigate();
  return (
    <NovaCifraPage
      api={api}
      readPdf={readPdfSuggestion}
      canSearch={canSearchCifraClub(auth)}
      deps={cifraClubDeps}
      onSaved={({ songId, key }) => void navigate(`/musicas/${songId}?tom=${keySlug(key)}`)}
    />
  );
}
