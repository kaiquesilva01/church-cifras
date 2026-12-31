import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthState } from '../auth/useAuth';
import { SongsProvider } from '../catalog/SongsProvider';
import type { ArrangementSummary } from '../catalog/types';
import { fakeCatalogApi, makeSong } from '../test/fakeCatalogApi';
import { authStateFor } from '../test/authState';
import { ViewerPage } from './ViewerPage';

vi.mock('./PdfPages', () => ({
  PdfPages: () => <div data-testid="pdf-pages" />,
}));

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Probe() {
  const where = useLocation();
  const navigate = useNavigate();
  const state = where.state as { notice?: string } | null;
  return (
    <>
      <output
        data-testid="location"
        data-notice={state?.notice ?? ''}
      >{`${where.pathname}${where.search}`}</output>
      <button type="button" onClick={() => navigate('/musicas/s1?tom=A')}>
        ir para A
      </button>
    </>
  );
}

function Page({ api }: { api: ReturnType<typeof fakeCatalogApi> }) {
  const { songId = '' } = useParams();
  const [params] = useSearchParams();
  return (
    <ViewerPage
      api={api}
      songId={songId}
      tomSlug={params.get('tom')}
      openPdf={vi.fn(() => Promise.resolve({ numPages: 1, destroy: vi.fn() })) as never}
      readLines={() => Promise.resolve([])}
    />
  );
}

const song = makeSong({
  id: 's1',
  title: 'Sonda-me',
  titleNormalized: 'sonda me',
  artistId: 'aline-barros',
  artistName: 'Aline Barros',
  keys: ['G', 'A'],
  handmadeKeys: ['G'],
});

const appAdmin = (): AuthState => ({ ...authStateFor('admin'), appAdmin: true });

function setup(auth: AuthState = appAdmin(), overrides: Parameters<typeof fakeCatalogApi>[1] = {}) {
  const api = fakeCatalogApi([song], {
    updateSongMeta: vi.fn(() => Promise.resolve()),
    deleteArrangement: vi.fn(() => Promise.resolve()),
    deleteSong: vi.fn(() => Promise.resolve()),
    ...overrides,
  });
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/musicas/s1?tom=G']}>
        <Probe />
        <Routes>
          <Route
            path="/musicas/:songId"
            element={
              <SongsProvider api={api}>
                <Page api={api} />
              </SongsProvider>
            }
          />
          <Route path="/" element={<p>home</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
  return api;
}

const openMenu = async (item: string) => {
  fireEvent.click(await screen.findByRole('button', { name: 'Gerenciar' }));
  fireEvent.click(screen.getByRole('button', { name: item }));
  return screen.findByRole('dialog');
};

const codeError = (code: string, message: string) => Object.assign(new Error(message), { code });

describe('ViewerPage manage', () => {
  it('manage menu only for admins', async () => {
    setup(authStateFor('member'));
    await screen.findByTestId('pdf-pages');
    expect(screen.queryByRole('button', { name: 'Gerenciar' })).not.toBeInTheDocument();
  });

  it('admin sees the menu items', async () => {
    setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Gerenciar' }));
    const group = screen.getByRole('group', { name: 'Gerenciar música' });
    const items = within(group)
      .getAllByRole('button')
      .map((i) => i.textContent);
    expect(items).toEqual(['Definir BPM', 'Editar nome e cantor', 'Apagar tom G', 'Apagar música']);
  });

  it('edits song metadata', async () => {
    const api = setup();
    const dialog = await openMenu('Editar nome e cantor');
    expect(within(dialog).getByLabelText('Música')).toHaveValue('Sonda-me');
    fireEvent.change(within(dialog).getByLabelText('Cantor'), { target: { value: 'Outra' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Dados atualizados.')).toBeInTheDocument();
    expect(api.updateSongMeta).toHaveBeenCalledWith('s1', {
      title: 'Sonda-me',
      artistName: 'Outra',
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('suggests existing artists in the edit dialog', async () => {
    setup();
    const dialog = await openMenu('Editar nome e cantor');
    const input = within(dialog).getByLabelText('Cantor');
    const list = document.getElementById(input.getAttribute('list') ?? 'none');
    expect(list?.tagName).toBe('DATALIST');
    expect([...list!.querySelectorAll('option')].map((o) => o.getAttribute('value'))).toContain(
      'Aline Barros',
    );
  });

  it('validates the edited names like the upload', async () => {
    const api = setup();
    const dialog = await openMenu('Editar nome e cantor');
    fireEvent.change(within(dialog).getByLabelText('Música'), { target: { value: ' ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(within(dialog).getByText('Informe o nome da música.')).toBeInTheDocument();
    expect(api.updateSongMeta).not.toHaveBeenCalled();
  });

  it('shows already exists error', async () => {
    setup(appAdmin(), {
      updateSongMeta: vi.fn(() => Promise.reject(codeError('functions/already-exists', 'x'))),
    });
    const dialog = await openMenu('Editar nome e cantor');
    fireEvent.change(within(dialog).getByLabelText('Cantor'), { target: { value: 'Outra' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Já existe uma música com esse nome e cantor.',
    );
  });

  it('closes the dialog with Escape and returns focus to the menu button', async () => {
    setup();
    await openMenu('Editar nome e cantor');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gerenciar' })).toHaveFocus();
  });

  it('deletes a key and navigates to the remaining key', async () => {
    const api = setup();
    const dialog = await openMenu('Apagar tom G');
    expect(dialog).toHaveTextContent('Apagar o tom G de “Sonda-me”? O PDF será removido.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apagar tom' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('?tom=A'));
    expect(api.deleteArrangement).toHaveBeenCalledWith('s1', 'G');
  });

  it('goes home when the deleted key was the last one', async () => {
    const only = makeSong({ id: 's1', title: 'Sonda-me', keys: ['G'], handmadeKeys: ['G'] });
    const api = fakeCatalogApi([only], { deleteArrangement: vi.fn(() => Promise.resolve()) });
    const auth: AuthState = appAdmin();
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/musicas/s1?tom=G']}>
          <Probe />
          <Routes>
            <Route
              path="/musicas/:songId"
              element={
                <SongsProvider api={api}>
                  <Page api={api} />
                </SongsProvider>
              }
            />
            <Route path="/" element={<p>home</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Gerenciar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apagar tom G' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Apagar tom' }),
    );
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/));
  });

  it('keeps the delete-key target frozen when the selected key changes', async () => {
    const api = setup();
    const dialog = await openMenu('Apagar tom G');
    fireEvent.click(screen.getByRole('button', { name: 'ir para A' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('?tom=A'));
    expect(dialog).toHaveTextContent('Apagar o tom G de “Sonda-me”?');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apagar tom' }));
    await waitFor(() => expect(api.deleteArrangement).toHaveBeenCalledWith('s1', 'G'));
  });

  it('closes the delete-key dialog when that key disappears', async () => {
    let emit: (list: ArrangementSummary[]) => void = () => undefined;
    const arr = (key: 'G' | 'A', source: 'handmade' | 'generated'): ArrangementSummary => ({
      key,
      source,
      writer: source === 'generated' ? 'overlay' : 'upload',
      storagePath: `p/${key}`,
      derivedFromKey: null,
      collisions: 0,
    });
    const api = setup(appAdmin(), {
      subscribeArrangements: (_id, cb) => {
        emit = cb;
        cb([arr('G', 'handmade'), arr('A', 'handmade')]);
        return () => undefined;
      },
    });
    await openMenu('Apagar tom G');
    await act(async () => emit([arr('A', 'handmade')]));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.deleteArrangement).not.toHaveBeenCalled();
  });

  it('treats not-found on delete-key as success', async () => {
    setup(appAdmin(), {
      deleteArrangement: vi.fn(() => Promise.reject(codeError('functions/not-found', 'sumiu'))),
    });
    const dialog = await openMenu('Apagar tom G');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apagar tom' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('?tom=A'));
  });

  it('shows last handmade error', async () => {
    setup(appAdmin(), {
      deleteArrangement: vi.fn(() =>
        Promise.reject(
          codeError(
            'functions/failed-precondition',
            'Não é possível apagar o último PDF feito à mão enquanto houver tons gerados.',
          ),
        ),
      ),
    });
    const dialog = await openMenu('Apagar tom G');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apagar tom' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Não é possível apagar o último PDF feito à mão enquanto houver tons gerados.',
    );
    expect(screen.getByTestId('location')).toHaveTextContent('?tom=G');
  });

  it('delete song asks for confirmation only, without typing the title', async () => {
    const api = setup();
    const dialog = await openMenu('Apagar música');
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Apagar música' })).toBeEnabled();
    expect(api.deleteSong).not.toHaveBeenCalled();
  });

  it('deletes song and returns home', async () => {
    const api = setup();
    const dialog = await openMenu('Apagar música');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apagar música' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/));
    expect(api.deleteSong).toHaveBeenCalledWith('s1');
    expect(screen.getByTestId('location')).toHaveAttribute('data-notice', 'Música apagada.');
  });
  it('membro sem admin da app não vê Gerenciar', async () => {
    setup(authStateFor('member'));
    await screen.findByTestId('pdf-pages');
    expect(screen.queryByRole('button', { name: 'Gerenciar' })).not.toBeInTheDocument();
  });

  it('admin da app sem ministério vê Gerenciar', async () => {
    setup({ ...authStateFor(null), appAdmin: true, canUploadSong: true, access: 'granted' });
    fireEvent.click(await screen.findByRole('button', { name: 'Gerenciar' }));
    expect(screen.getByRole('group', { name: 'Gerenciar música' })).toBeInTheDocument();
  });

  it('admin do ministério sem admin da app vê Gerenciar só com Definir BPM', async () => {
    setup(authStateFor('admin'));
    fireEvent.click(await screen.findByRole('button', { name: 'Gerenciar' }));
    const group = screen.getByRole('group', { name: 'Gerenciar música' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((i) => i.textContent),
    ).toEqual(['Definir BPM']);
  });

  it('menu is a disclosure and closes on outside click, focus leaving and Escape', async () => {
    setup();
    const trigger = await screen.findByRole('button', { name: 'Gerenciar' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    fireEvent.pointerDown(document.body);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    fireEvent.blur(screen.getByRole('button', { name: 'Apagar música' }), {
      relatedTarget: document.body,
    });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('skips the server call when the edit is unchanged', async () => {
    const api = setup();
    const dialog = await openMenu('Editar nome e cantor');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(api.updateSongMeta).not.toHaveBeenCalled();
    expect(screen.queryByText('Dados atualizados.')).not.toBeInTheDocument();
  });

  it('ignores Escape and keeps focus inside while busy', async () => {
    let finish: () => void = () => undefined;
    setup(appAdmin(), {
      deleteArrangement: vi.fn(() => new Promise<void>((resolve) => (finish = resolve))),
    });
    const dialog = await openMenu('Apagar tom G');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apagar tom' }));
    expect(await within(dialog).findByRole('button', { name: 'Apagando…' })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(dialog).toHaveFocus();
    expect(fireEvent.keyDown(document, { key: 'Tab' })).toBe(false);
    expect(dialog).toHaveFocus();
    finish();
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('?tom=A'));
  });

  it('Gerenciar and Mudar tom cannot be open together', async () => {
    setup();
    const manageButton = await screen.findByRole('button', { name: 'Gerenciar' });
    const changeKey = await screen.findByRole('button', { name: 'Mudar tom' });
    await waitFor(() => expect(changeKey).toBeEnabled());
    fireEvent.click(manageButton);
    expect(changeKey).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Editar nome e cantor' }));
    expect(changeKey).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(changeKey).toBeEnabled();
    fireEvent.click(changeKey);
    await screen.findByText('Mudar tom · original', { exact: false });
    expect(manageButton).toBeDisabled();
  });
});
