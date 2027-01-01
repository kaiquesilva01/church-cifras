import { useState } from 'react';
import { Link } from 'react-router';
import type { CatalogApi } from '../catalog/catalogApi';
import { CifraClubTab } from './cifraclub-tab/CifraClubTab';
import type { SavedCifra } from './cifraclub-tab/CifraClubForm';
import type { CifraClubDeps } from './cifraclub-tab/useCifraClubSearch';
import { UploadPage, type ReadPdf } from './UploadPage';

type Tab = 'pdf' | 'cifraclub';

export interface NovaCifraPageProps {
  api: CatalogApi;
  readPdf: ReadPdf;
  /** Critério `canSearchCifraClub`, calculado por quem chama. Sem ele, só a aba PDF aparece. */
  canSearch: boolean;
  deps: CifraClubDeps;
  onSaved: (saved: SavedCifra) => void;
}

/**
 * Página "Nova cifra" (D8). As duas abas ficam montadas enquanto a página existe; a inativa
 * recebe `hidden`, para trocar de aba não perder busca, candidato nem texto digitado.
 * Sem `canSearch`, a página é só o envio de PDF, sem segmento.
 */
export function NovaCifraPage({ api, readPdf, canSearch, deps, onSaved }: NovaCifraPageProps) {
  const [tab, setTab] = useState<Tab>('pdf');
  // Sem canSearch o segmento some; a aba ativa volta a ser a de PDF, mesmo que o estado diga o contrário.
  const active = canSearch ? tab : 'pdf';

  const tabButton = (id: Tab, label: string) => (
    <button type="button" className="tab" aria-pressed={active === id} onClick={() => setTab(id)}>
      {label}
    </button>
  );

  return (
    <section className="upload">
      <Link to="/" className="back">
        ‹ Voltar
      </Link>
      <h1 className="page-title">Nova cifra</h1>
      {canSearch && (
        <nav aria-label="Seções" className="tabs">
          {tabButton('pdf', 'Enviar PDF')}
          {tabButton('cifraclub', 'Buscar no Cifra Club')}
        </nav>
      )}
      <div hidden={active !== 'pdf'}>
        <UploadPage api={api} readPdf={readPdf} />
      </div>
      {canSearch && (
        <div hidden={active !== 'cifraclub'}>
          <CifraClubTab api={api} deps={deps} onSaved={onSaved} />
        </div>
      )}
    </section>
  );
}
