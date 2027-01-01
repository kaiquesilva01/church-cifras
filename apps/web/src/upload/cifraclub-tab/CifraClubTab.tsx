import { useState, type FormEvent } from 'react';
import type { CatalogApi } from '../../catalog/catalogApi';
import { CifraClubForm, type SavedCifra } from './CifraClubForm';
import { CifraClubResults } from './CifraClubResults';
import { canSearch } from './flow';
import { useCifraClubSearch, type CifraClubDeps } from './useCifraClubSearch';

export interface CifraClubTabProps {
  api: CatalogApi;
  deps: CifraClubDeps;
  /** Chamado depois de gravar (a página "Nova cifra" leva à música). */
  onSaved?: (saved: SavedCifra) => void;
}

/**
 * Aba "Buscar no Cifra Club" da página "Nova cifra" (§4). Autocontida: busca, extração e formulário.
 * A página só importa e renderiza; o contexto de rota fica com quem chama (onSaved).
 */
export function CifraClubTab({ api, deps, onSaved }: CifraClubTabProps) {
  const { state, search, pick, retry, backToList } = useCifraClubSearch(deps);
  const [query, setQuery] = useState('');
  const searchable = canSearch(query);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (searchable) search(query);
  };

  return (
    <section className="upload">
      {state.status !== 'ready' && (
        <form onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="cc-busca">Música</label>
            <input
              id="cc-busca"
              className="input"
              value={query}
              maxLength={100}
              placeholder="Nome da música"
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={!searchable}>
            {state.status === 'loading' ? 'Buscando…' : 'Buscar'}
          </button>
        </form>
      )}

      {state.status === 'ready' ? (
        <CifraClubForm
          key={state.page.url}
          api={api}
          page={state.page}
          candidate={state.picked}
          partial={state.partial}
          onSaved={onSaved}
          onBack={backToList}
        />
      ) : (
        <CifraClubResults state={state} onPick={pick} onRetry={retry} onBack={backToList} />
      )}
    </section>
  );
}
