import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useParams, useSearchParams } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthState } from '../auth/useAuth';
import { SongsProvider } from '../catalog/SongsProvider';
import type { CatalogApi } from '../catalog/catalogApi';
import type {
  ArrangementSummary,
  PdfArrangementSummary,
  TextArrangementSummary,
} from '../catalog/types';
import { usePadViewerSync } from '../pad/usePadViewerSync';
import { authStateFor } from '../test/authState';
import { fakeCatalogApi } from '../test/fakeCatalogApi';
import { stubShare, unstubShare } from '../test/shareStub';
import { storedTextToCifra } from './textCifra';
import { exportTextPdf } from './textPdf';
import { ViewerPage } from './ViewerPage';

vi.mock('./PdfPages', () => ({
  PdfPages: ({ doc }: { doc: { numPages: number } }) => (
    <div data-testid="pdf-pages" data-pages={doc.numPages} />
  ),
}));

vi.mock('./textPdf', () => ({
  exportTextPdf: vi.fn(() =>
    Promise.resolve({ pdf: new Uint8Array([37, 80, 68, 70]), warnings: [] }),
  ),
}));

vi.mock('../pad/usePadViewerSync', () => ({ usePadViewerSync: vi.fn() }));

// Every method that writes to the catalog: a text arrangement is only read or exported here.
const WRITES = [
  'createSongWithTextArrangement',
  'addTextArrangement',
  'replaceTextArrangement',
  'createSongWithArrangement',
  'addArrangement',
  'replaceArrangement',
  'createGeneratedArrangement',
  'uploadPdf',
  'updateSongMeta',
  'updateSongBpm',
  'deleteArrangement',
  'deleteSong',
] as const satisfies readonly (keyof CatalogApi)[];

const SONG_TEXT = 'Tom: D\n\n[Intro]\nD   G\n\nSenhor, tu és\nD  G';

const pdf = (key: string, source: 'handmade' | 'generated'): PdfArrangementSummary => ({
  key,
  source,
  writer: source === 'handmade' ? 'upload' : 'overlay',
  storagePath: `songs/s1/${key}-abc.pdf`,
  derivedFromKey: null,
  collisions: 0,
});

const text = (key: string, body = SONG_TEXT): TextArrangementSummary => ({
  key,
  source: 'handmade',
  writer: 'text',
  text: body,
  derivedFromKey: null,
  collisions: 0,
});

function Page({ api, openPdf }: { api: CatalogApi; openPdf: never }) {
  const { songId = '' } = useParams();
  const [params] = useSearchParams();
  return (
    <ViewerPage
      api={api}
      songId={songId}
      tomSlug={params.get('tom')}
      openPdf={openPdf}
      readLines={() => Promise.resolve([])}
    />
  );
}

function renderWith(
  arrangements: ArrangementSummary[],
  path: string,
  { role = 'admin' as const } = {},
) {
  const api = fakeCatalogApi(undefined, {
    subscribeArrangements: (_id, cb) => {
      cb(arrangements);
      return () => undefined;
    },
  });
  const openPdf = vi.fn(() => Promise.resolve({ numPages: 3, destroy: vi.fn() }));
  const auth: AuthState = authStateFor(role);
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route
            path="/musicas/:songId"
            element={
              <SongsProvider api={api}>
                <Page api={api} openPdf={openPdf as never} />
              </SongsProvider>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return { api, openPdf };
}

afterEach(() => {
  vi.clearAllMocks();
  unstubShare();
});

const textBlock = () => screen.queryByLabelText('Cifra de Sonda-me');

describe('ViewerPage com arranjo de texto', () => {
  it('um único arranjo de texto aparece como texto e não pede PDF', () => {
    const { api } = renderWith([text('D')], '/musicas/s1');
    expect(textBlock()?.textContent).toBe(SONG_TEXT);
    expect(api.getPdfBytes).not.toHaveBeenCalled();
  });

  it('o tom de texto da URL é escolhido', () => {
    const { api } = renderWith([pdf('G', 'handmade'), text('D')], '/musicas/s1?tom=D');
    expect(textBlock()?.textContent).toBe(SONG_TEXT);
    expect(api.getPdfBytes).not.toHaveBeenCalled();
  });

  it('PDF gerado e texto à mão: abre no texto', () => {
    const { api } = renderWith([pdf('G', 'generated'), text('D')], '/musicas/s1');
    expect(textBlock()).not.toBeNull();
    expect(api.getPdfBytes).not.toHaveBeenCalled();
  });

  it('PDF à mão e texto à mão: abre no PDF', async () => {
    const { api } = renderWith([pdf('G', 'handmade'), text('D')], '/musicas/s1');
    expect(await screen.findByTestId('pdf-pages')).toBeInTheDocument();
    expect(textBlock()).toBeNull();
    expect(api.getPdfBytes).toHaveBeenCalledWith('songs/s1/G-abc.pdf');
  });

  it('o tom de texto aparece nos chips', () => {
    renderWith([pdf('G', 'handmade'), text('D')], '/musicas/s1?tom=G');
    expect(screen.getByRole('link', { name: 'Sonda-me, tom D' })).toBeInTheDocument();
  });

  it('tom só de texto não oferece Mudar tom', () => {
    renderWith([text('D')], '/musicas/s1');
    expect(textBlock()).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Mudar tom' })).not.toBeInTheDocument();
  });

  it('o pad não sincroniza com tom de texto (ready: false)', () => {
    renderWith([text('D')], '/musicas/s1');
    expect(usePadViewerSync).toHaveBeenLastCalledWith(
      expect.objectContaining({ key: 'D', ready: false }),
    );
  });

  it('compartilhar tom de texto gera o PDF no clique e não grava nada', async () => {
    const share = vi.fn(() => Promise.resolve());
    stubShare({ share, canShare: () => true });
    const { api } = renderWith([text('D')], '/musicas/s1');
    const button = screen.getByRole('button', { name: 'Compartilhar' });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => expect(share).toHaveBeenCalled());
    expect(exportTextPdf).toHaveBeenCalledWith(
      storedTextToCifra('Sonda-me', SONG_TEXT),
      expect.any(Function),
    );
    expect(share).toHaveBeenCalledWith({ files: [expect.any(File)] });
    for (const name of WRITES) expect(api[name]).not.toHaveBeenCalled();
  });

  it('erro ao compartilhar tom de texto mostra o aviso', async () => {
    stubShare({
      share: vi.fn(() => Promise.reject(new Error('falhou'))),
      canShare: () => true,
    });
    renderWith([text('D')], '/musicas/s1');
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível compartilhar. Tente de novo.',
    );
  });

  it('só texto não mostra o aviso de PDF', () => {
    renderWith([text('D')], '/musicas/s1');
    expect(screen.queryByText('Esta música ainda não tem PDF.')).not.toBeInTheDocument();
  });

  it('sem nenhum arranjo mostra o aviso de PDF', () => {
    renderWith([], '/musicas/s1');
    expect(screen.getByText('Esta música ainda não tem PDF.')).toBeInTheDocument();
  });
});
