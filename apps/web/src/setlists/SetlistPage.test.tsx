import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MinistryRole } from '../auth/useAuth';
import { AuthContext } from '../auth/useAuth';
import { SongsProvider } from '../catalog/SongsProvider';
import { fakeCatalogApi, makeSong, sampleSongs } from '../test/fakeCatalogApi';
import { authStateFor } from '../test/authState';
import { fakeSetlistApi, makeSetlist } from '../test/fakeSetlistApi';
import { stubShare, unstubShare } from '../test/shareStub';
import { ActiveSetlistProvider } from './ActiveSetlistProvider';
import { SetlistFullError } from './ops';
import { SetlistGoneError } from './setlistApi';
import { SetlistPage } from './SetlistPage';
import type { Setlist, SetlistItem } from './types';

const a: SetlistItem = { id: 'a', songId: 's1', key: 'G' };
const b: SetlistItem = { id: 'b', songId: 's2', key: 'F#m' };
const c: SetlistItem = { id: 'c', songId: 's3', key: 'D' };

function Home() {
  const { search, state } = useLocation();
  return (
    <p data-testid="home">
      {search}|{(state as { notice?: string } | null)?.notice ?? ''}
    </p>
  );
}
function Probe() {
  return <p data-testid="path">{useLocation().pathname}</p>;
}

interface MountOptions {
  ministryRole?: MinistryRole | null;
  path?: string;
  songs?: unknown;
  catalog?: unknown;
}

function tree(
  api: ReturnType<typeof fakeSetlistApi>,
  {
    ministryRole = 'admin',
    path = '/repertorios/r1',
    songs = sampleSongs,
    catalog,
  }: MountOptions = {},
) {
  const auth = authStateFor(ministryRole);
  return (
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path as string]}>
        <SongsProvider
          api={
            (catalog as ReturnType<typeof fakeCatalogApi>) ??
            fakeCatalogApi(songs as typeof sampleSongs)
          }
        >
          <ActiveSetlistProvider api={api}>
            <Probe />
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/repertorios/:id" element={<SetlistPage api={api} />} />
            </Routes>
          </ActiveSetlistProvider>
        </SongsProvider>
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

function mount(api: ReturnType<typeof fakeSetlistApi>, options: MountOptions = {}) {
  return render(tree(api, options));
}

const withItems = (items: SetlistItem[], extra: Partial<Setlist> = {}) =>
  fakeSetlistApi([makeSetlist({ id: 'r1', label: 'Culto de domingo', items, ...extra })]);
const order = () => screen.getAllByRole('listitem').map((li) => li.textContent);
/** Entra no modo Organizar (só quem edita tem o botão). */
const organize = () => fireEvent.click(screen.getByRole('button', { name: 'Organizar' }));
/** Texto do aviso Desfazer ("<título> removida"): o título vai em negrito, então o texto fica dividido. */
const toastMessage = (text: string) => (_: string, el: Element | null) =>
  el?.classList.contains('undo-toast-message') === true && el.textContent === text;

describe('SetlistPage read', () => {
  it('shows items in order with number, linked title and key', () => {
    mount(withItems([a, b, c]));
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('1');
    expect(within(rows[0]!).getByRole('link', { name: 'Sonda-me' })).toHaveAttribute(
      'href',
      '/musicas/s1?tom=G&repertorio=r1&item=a',
    );
    expect(rows[0]).toHaveTextContent('G');
    expect(rows[1]).toHaveTextContent('Ressuscita-me');
    expect(rows[2]).toHaveTextContent('Grande é o Senhor');
  });

  it('shows Carregando… while loading', () => {
    const api = fakeSetlistApi([], { subscribeSetlist: () => () => undefined });
    mount(api);
    expect(screen.getByRole('status')).toHaveTextContent('Carregando…');
  });

  it('shows screen 49 when the id is not in the current ministry', () => {
    mount(fakeSetlistApi());
    expect(
      screen.getByRole('heading', { level: 1, name: 'Repertório não encontrado' }),
    ).toHaveFocus();
    expect(
      screen.getByText(
        'Esse repertório não existe no seu ministério ou foi removido. Confira o link com quem compartilhou.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText('Repertório não encontrado.')).not.toBeInTheDocument();
  });

  it('screen 49 button goes to the Repertório tab of the home', () => {
    mount(fakeSetlistApi());
    fireEvent.click(screen.getByRole('button', { name: 'Ver repertórios' }));
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/);
    expect(screen.getByTestId('home')).toHaveTextContent('?aba=repertorios');
  });

  it('shows a removed song without link', () => {
    mount(withItems([{ id: 'x', songId: 'gone', key: 'C' }]));
    const row = screen.getByRole('listitem');
    expect(row).toHaveTextContent('Música removida');
    expect(row).toHaveTextContent('✕');
    expect(within(row).queryByRole('link')).not.toBeInTheDocument();
  });

  it('strikes through a key that no longer exists but still links', () => {
    mount(withItems([{ id: 'x', songId: 's1', key: 'C' }]));
    const row = screen.getByRole('listitem');
    expect(row.querySelector('s')).toHaveTextContent('C');
    expect(within(row).getByRole('link', { name: 'Sonda-me' })).toBeInTheDocument();
  });

  it('keeps the list and shows a notice when the setlist is removed', () => {
    const api = withItems([a, b]);
    mount(api);
    act(() => api.push('r1', { setlist: null, fromCache: false }));
    expect(screen.getByText('Este repertório foi removido.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar aos repertórios' })).toHaveAttribute(
      'href',
      '/?aba=repertorios',
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Remover/ })).not.toBeInTheDocument();
  });

  it('only changes the list after Atualizar', () => {
    const api = withItems([a, b]);
    mount(api);
    expect(screen.queryByText('O repertório foi alterado.')).not.toBeInTheDocument();
    act(() =>
      api.push('r1', { setlist: makeSetlist({ id: 'r1', items: [b, a] }), fromCache: false }),
    );
    // dnd-kit adds its own role=status live region, so look the banner up by text.
    expect(screen.getByText('O repertório foi alterado.')).toBeInTheDocument();
    expect(order()[0]).toContain('Sonda-me');
    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }));
    expect(order()[0]).toContain('Ressuscita-me');
    expect(screen.queryByText('O repertório foi alterado.')).not.toBeInTheDocument();
  });
});

describe('SetlistPage catalog error', () => {
  it('shows an alert instead of claiming songs were removed', async () => {
    const catalog = fakeCatalogApi(sampleSongs, {
      subscribeSongs: (_cb, onError) => {
        onError(new Error('boom'));
        return () => undefined;
      },
    });
    mount(withItems([a, b]), { catalog });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar as músicas.',
    );
    expect(screen.queryByText('Música removida')).not.toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.queryByText(/Adicionar/)).not.toBeInTheDocument();
  });
});

describe('SetlistPage member', () => {
  it('membro vê o ⋯ com Editar data e Duplicar; Apagar aparece só em repertório agendado', () => {
    mount(withItems([a, b], { date: '2099-12-31' }), { ministryRole: 'member' });
    fireEvent.click(screen.getByRole('button', { name: 'Menu do repertório' }));
    expect(
      screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Duplicar' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Apagar' })).toBeInTheDocument();
  });

  it('membro não vê Apagar em repertório realizado', () => {
    mount(withItems([a, b], { date: '2000-01-01' }), { ministryRole: 'member' });
    fireEvent.click(screen.getByRole('button', { name: 'Menu do repertório' }));
    expect(screen.getByRole('menuitem', { name: 'Duplicar' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Apagar' })).not.toBeInTheDocument();
  });

  it('membro em realizado: Data só leitura com o apoio; Salvar muda só o rótulo', async () => {
    const api = withItems([a], { date: '2000-01-01' });
    mount(api, { ministryRole: 'member' });
    fireEvent.click(screen.getByRole('button', { name: 'Menu do repertório' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }));
    expect(screen.getByLabelText('Data')).toHaveAttribute('readonly');
    expect(screen.getByText('Repertório realizado: só o admin muda a data')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Rótulo'), { target: { value: 'Noite' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(api.updateSetlistMeta).toHaveBeenCalledWith(
        'r1',
        expect.objectContaining({ date: '2000-01-01', label: 'Noite' }),
      ),
    );
  });

  it('the ministry admin sees the menu with Editar and Apagar', () => {
    mount(withItems([a, b]), { ministryRole: 'admin' });
    fireEvent.click(screen.getByRole('button', { name: 'Menu do repertório' }));
    expect(screen.getByRole('menuitem', { name: /Editar data/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Apagar' })).toBeInTheDocument();
  });
});

describe('SetlistPage editing', () => {
  it('shows a move handle per item in Organizar', async () => {
    mount(withItems([a, b]));
    organize();
    const handle = await screen.findByRole('button', { name: 'Mover Sonda-me' });
    expect(handle.querySelectorAll('svg circle')).toHaveLength(6);
    expect(screen.getAllByRole('button', { name: /^Mover / })).toHaveLength(2);
  });

  it('has no up/down buttons: reordering is by the handle or the arrow keys', () => {
    mount(withItems([a, b, c]));
    organize();
    expect(screen.queryByRole('button', { name: /^(Subir|Descer)/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Mover / })).toHaveLength(3);
  });

  it('removes an item', async () => {
    const api = withItems([a, b]);
    mount(api);
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    expect(api.applyOp).toHaveBeenCalledWith('r1', { type: 'remove', itemId: 'a' });
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
  });

  it('changes the key through the picker', async () => {
    const api = withItems([a]);
    mount(api);
    fireEvent.click(screen.getByRole('button', { name: /Tom G/ }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getAllByRole('button', { name: /^(G|A)$/ })).toHaveLength(2);
    fireEvent.click(within(dialog).getByRole('button', { name: 'A' }));
    expect(api.applyOp).toHaveBeenCalledWith('r1', { type: 'setKey', itemId: 'a', key: 'A' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it.each([
    [
      'noop',
      () => Promise.resolve({ setlist: makeSetlist({ id: 'r1', items: [a] }), changed: false }),
      'Esse item já tinha sido alterado por outra pessoa.',
    ],
    [
      'full',
      () => Promise.reject(new SetlistFullError()),
      'O repertório está cheio (40 louvores).',
    ],
    ['gone', () => Promise.reject(new SetlistGoneError()), 'Este repertório foi removido.'],
  ])('reports %s', async (_name, applyOp, text) => {
    const failing = fakeSetlistApi([makeSetlist({ id: 'r1', items: [a, b] })], {
      applyOp: vi.fn(applyOp as never),
    });
    mount(failing);
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
  });

  it('adds from the sheet and keeps it open', async () => {
    const api = withItems([]);
    mount(api);
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    fireEvent.click(screen.getByRole('button', { name: /Sonda-me/ }));
    expect(api.applyOp).toHaveBeenCalledWith('r1', {
      type: 'add',
      item: { id: expect.any(String) as string, songId: 's1', key: 'G' },
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1));
  });

  it('uses songs from the catalog for the sheet (no PDF disabled)', () => {
    mount(withItems([]), {
      songs: [makeSong({ id: 'n', title: 'Sem PDF', titleNormalized: 'sem pdf' })],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(screen.getByRole('button', { name: /Sem PDF/ })).toBeDisabled();
  });
});

describe('SetlistPage menu', () => {
  const openMenu = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Menu do repertório' }));

  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-16T15:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  it('Duplicar sugere a data a partir de hoje, mesmo com a página aberta há dias', () => {
    mount(withItems([a]), { ministryRole: 'admin' });
    vi.setSystemTime(new Date('2026-12-01T15:00:00Z'));
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicar' }));
    expect(screen.getByLabelText('Data')).toHaveValue('2026-12-03');
  });

  it('membro que abre Editar depois que a data passou vê Data só leitura', () => {
    mount(withItems([a], { date: '2026-12-02' }), { ministryRole: 'member' });
    vi.setSystemTime(new Date('2026-12-05T15:00:00Z'));
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }));
    expect(screen.getByLabelText('Data')).toHaveAttribute('readonly');
  });

  it('edits date and label', async () => {
    const api = withItems([a]);
    mount(api);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }));
    fireEvent.change(screen.getByLabelText('Rótulo'), { target: { value: 'Novo nome' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(api.updateSetlistMeta).toHaveBeenCalledWith('r1', {
        date: '2026-11-20',
        label: 'Novo nome',
        rehearsalAt: null,
      }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Novo nome');
    expect(screen.getByText('sexta-feira · 20/11')).toBeInTheDocument();
    expect(screen.queryByText('O repertório foi alterado.')).not.toBeInTheDocument();
  });

  it('shows API errors inside the dialog', async () => {
    const api = fakeSetlistApi([makeSetlist({ id: 'r1', items: [a] })], {
      updateSetlistMeta: vi.fn(() => Promise.reject(new Error('x'))),
    });
    mount(api);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toBeInTheDocument();
  });

  it('announces an unavailable key to screen readers', () => {
    // s1 only has G and A: D is gone.
    mount(withItems([{ id: 'a', songId: 's1', key: 'D' }]));
    expect(
      screen.getByRole('button', { name: 'Tom D (indisponível), alterar' }),
    ).toBeInTheDocument();
    cleanup();
    mount(withItems([{ id: 'a', songId: 's1', key: 'D' }]), { ministryRole: 'member' });
    expect(
      screen.getByRole('button', { name: 'Tom D (indisponível), alterar' }),
    ).toBeInTheDocument();
  });

  it('does not show the update banner for the own edit still in flight', () => {
    const api = fakeSetlistApi([makeSetlist({ id: 'r1', items: [a, b, c] })], {
      applyOp: vi.fn(() => new Promise<never>(() => {})),
    });
    mount(api);
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('O repertório foi alterado.')).not.toBeInTheDocument();
  });

  it('duplicates with new item ids and navigates', async () => {
    const api = withItems([a, b]);
    mount(api);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicar' }));
    fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '18:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(api.createSetlist).toHaveBeenCalled());
    const input = (api.createSetlist as ReturnType<typeof vi.fn>).mock.calls[0]![0] as {
      items: SetlistItem[];
      date: string;
      label: string;
    };
    expect(input.items.map((i) => i.songId)).toEqual(['s1', 's2']);
    expect(input.items[0]!.id).not.toBe('a');
    // The copy is for a new service: it must not inherit the old date/label.
    expect(input.label).not.toBe('Culto de domingo');
    expect(input.date).not.toBe('2026-11-20');
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/repertorios/new-1'));
  });

  it('deletes after confirming and goes home with a notice', async () => {
    const api = withItems([a]);
    mount(api);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Apagar' }));
    expect(api.deleteSetlist).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Apagar repertório' }));
    await waitFor(() => expect(api.deleteSetlist).toHaveBeenCalledWith('r1'));
    expect(await screen.findByTestId('home')).toHaveTextContent(
      '?aba=repertorios|Repertório apagado.',
    );
  });

  it('membro vê o ⋯ com Duplicar', () => {
    mount(withItems([a]), { ministryRole: 'member' });
    openMenu();
    expect(screen.getByRole('menuitem', { name: 'Duplicar' })).toBeInTheDocument();
  });

  it('falha ao apagar mostra o erro no diálogo e fica na página', async () => {
    const api = fakeSetlistApi([makeSetlist({ id: 'r1', items: [a], date: '2099-12-31' })], {
      deleteSetlist: vi.fn(() => Promise.reject(new Error('permission-denied'))),
    });
    mount(api, { ministryRole: 'member' });
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Apagar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apagar repertório' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível apagar o repertório.',
    );
    expect(screen.getByTestId('path')).toHaveTextContent('/repertorios/r1');
  });

  it('closes with Escape and gives focus back to the ⋯ button', () => {
    mount(withItems([a]));
    openMenu();
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Menu do repertório' })).toHaveFocus();
  });

  it('closes on pointerdown outside the menu', () => {
    mount(withItems([a]));
    openMenu();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes when focus leaves the menu', () => {
    mount(withItems([a]));
    openMenu();
    const item = screen.getByRole('menuitem', { name: 'Duplicar' });
    fireEvent.blur(item, { relatedTarget: document.body });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('SetlistPage ensaio', () => {
  const openMenu = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Menu do repertório' }));
  const at = new Date('2026-11-22T21:30:00Z');

  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-16T15:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  it('shows the rehearsal line with a clock, not muted before the time', () => {
    vi.setSystemTime(new Date('2026-11-22T12:00:00Z'));
    mount(
      fakeSetlistApi([makeSetlist({ id: 'r1', date: '2026-11-22', items: [a], rehearsalAt: at })]),
    );
    const line = screen.getByText('Ensaio dom · 22/11 às 18h30').closest('.rehearsal-line');
    expect(line).not.toHaveClass('is-muted');
    expect(line!.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('mutes the rehearsal line once the time has passed', () => {
    vi.setSystemTime(new Date('2026-11-22T12:00:00Z'));
    const { container } = mount(
      fakeSetlistApi([makeSetlist({ id: 'r1', date: '2026-11-22', items: [a], rehearsalAt: at })]),
    );
    expect(container.querySelector('.rehearsal-line')).not.toHaveClass('is-muted');
    cleanup();
    vi.setSystemTime(new Date('2026-11-22T22:00:00Z'));
    const again = mount(
      fakeSetlistApi([makeSetlist({ id: 'r1', date: '2026-11-22', items: [a], rehearsalAt: at })]),
    );
    expect(again.container.querySelector('.rehearsal-line')).toHaveClass('is-muted');
  });

  it('shows only the count in the rehearsal line without a time', () => {
    const { container } = mount(withItems([a]));
    const line = container.querySelector('.rehearsal-line');
    expect(line).toHaveTextContent(/^1 louvor$/);
    expect(line!.querySelector('svg')).toBeNull();
  });

  it('shows the rehearsal line to visitors too', () => {
    mount(withItems([a], { date: '2026-11-22', rehearsalAt: at }), { ministryRole: 'member' });
    expect(screen.getByText('Ensaio dom · 22/11 às 18h30')).toBeInTheDocument();
  });

  it('keeps the stored rehearsal when only the label is edited', async () => {
    const api = withItems([a], { rehearsalAt: new Date('2026-11-20T21:30:00Z') });
    mount(api);
    fireEvent.click(screen.getByRole('button', { name: 'Menu do repertório' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }));
    expect(screen.getByLabelText('Hora', { exact: true })).toHaveValue('18:30');
    fireEvent.change(screen.getByLabelText('Rótulo'), { target: { value: 'Rótulo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(api.updateSetlistMeta).toHaveBeenCalledWith('r1', {
        date: '2026-11-20',
        label: 'Rótulo',
        rehearsalAt: new Date('2026-11-20T21:30:00Z'),
      }),
    );
  });

  it('saves the rehearsal time from the edit dialog', async () => {
    const api = withItems([a]);
    mount(api);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }));
    fireEvent.change(screen.getByLabelText('Rótulo'), { target: { value: 'Rótulo' } });
    // Só a hora: o dia é preenchido pelo culto (autofill do diálogo).
    fireEvent.change(screen.getByLabelText('Hora', { exact: true }), {
      target: { value: '18:30' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(api.updateSetlistMeta).toHaveBeenCalledWith('r1', {
        date: '2026-11-20',
        label: 'Rótulo',
        rehearsalAt: new Date('2026-11-20T21:30:00Z'),
      }),
    );
  });

  it('does not raise the update banner for its own rehearsal save', async () => {
    const api = withItems([a]);
    mount(api);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }));
    fireEvent.change(screen.getByLabelText('Dia'), { target: { value: '2026-11-20' } });
    fireEvent.change(screen.getByLabelText('Hora', { exact: true }), {
      target: { value: '18:30' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(api.updateSetlistMeta).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.queryByText('O repertório foi alterado.')).not.toBeInTheDocument();
  });

  it('raises the update banner when only the rehearsal time changes on another device', () => {
    const api = fakeSetlistApi([
      makeSetlist({ id: 'r1', date: '2026-11-22', items: [a], rehearsalAt: at }),
    ]);
    mount(api);
    expect(screen.queryByText('O repertório foi alterado.')).not.toBeInTheDocument();
    act(() =>
      api.push('r1', {
        setlist: makeSetlist({
          id: 'r1',
          date: '2026-11-22',
          items: [a],
          rehearsalAt: new Date('2026-11-22T22:00:00Z'),
        }),
        fromCache: false,
      }),
    );
    expect(screen.getByText('O repertório foi alterado.')).toBeInTheDocument();
  });

  it('edits from the newest state, so a rehearsal set on another device survives a label edit', async () => {
    const api = fakeSetlistApi([makeSetlist({ id: 'r1', date: '2026-11-22', items: [a] })]);
    mount(api);
    act(() =>
      api.push('r1', {
        setlist: makeSetlist({ id: 'r1', date: '2026-11-22', items: [a], rehearsalAt: at }),
        fromCache: false,
      }),
    );
    // The banner shows the other device's change, but the page itself still shows the older state.
    expect(screen.getByText('O repertório foi alterado.')).toBeInTheDocument();
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }));
    expect(screen.getByLabelText('Hora', { exact: true })).toHaveValue('18:30');
    fireEvent.change(screen.getByLabelText('Rótulo'), { target: { value: 'Rótulo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(api.updateSetlistMeta).toHaveBeenCalledWith('r1', {
        date: '2026-11-22',
        label: 'Rótulo',
        rehearsalAt: at,
      }),
    );
  });

  it('duplicates asking for a new rehearsal, without an origin', async () => {
    const api = withItems([a], {
      date: '2026-11-22',
      rehearsalAt: new Date('2026-11-22T21:30:00Z'),
    });
    mount(api);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicar' }));
    // A hora do original não é copiada: a cópia pede a sua.
    expect(screen.getByLabelText('Hora')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Hora'), { target: { value: '18:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(api.createSetlist).toHaveBeenCalledTimes(1));
    const input = vi.mocked(api.createSetlist).mock.calls[0]![0];
    expect(input).toMatchObject({
      date: '2026-11-19',
      label: 'Quinta',
      rehearsalAt: new Date('2026-11-19T21:30:00Z'),
    });
    expect(input).not.toHaveProperty('origin');
    expect(input.items).toHaveLength(1);
  });
});

describe('SetlistPage share button', () => {
  const shareButton = () => screen.queryByRole('button', { name: 'Compartilhar repertório' });
  const withMissing = () => withItems([a, { id: 'x', songId: 'gone', key: 'C' }, b]);

  afterEach(() => {
    unstubShare();
    delete (navigator as { clipboard?: unknown }).clipboard;
  });

  it.each(['member', 'admin'] as const)('shows it for %s', (ministryRole) => {
    mount(withItems([a]), { ministryRole });
    expect(shareButton()).toBeInTheDocument();
  });

  it('hides it when the setlist was removed', () => {
    const api = withItems([a]);
    mount(api);
    act(() => api.push('r1', { setlist: null, fromCache: false }));
    expect(shareButton()).not.toBeInTheDocument();
  });

  it('shares the message through Web Share, with the link inside the text only', async () => {
    const share = vi.fn<(data: ShareData) => Promise<void>>(async () => {});
    stubShare({ share });
    mount(withMissing(), { ministryRole: 'member' });
    fireEvent.click(shareButton()!);
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const arg = share.mock.calls[0]?.[0];
    expect(arg).toEqual({
      text: [
        '🎵 *Culto de domingo* — 20/11',
        '1. Sonda-me (G)',
        '2. Ressuscita-me (F#m)',
        `${window.location.origin}/repertorios/r1`,
      ].join('\n'),
    });
    expect(arg).not.toHaveProperty('url');
  });

  it('ignores a cancelled share sheet silently', async () => {
    stubShare({
      share: async () => {
        throw new DOMException('x', 'AbortError');
      },
    });
    mount(withItems([a]));
    await act(async () => {
      fireEvent.click(shareButton()!);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('Link copiado.')).not.toBeInTheDocument();
  });

  it('shows an alert when sharing fails', async () => {
    stubShare({
      share: async () => {
        throw new DOMException('x', 'NotAllowedError');
      },
    });
    mount(withItems([a]));
    fireEvent.click(shareButton()!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível compartilhar.');
  });

  it('always renders the status live region, silent and empty until the link is copied', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    mount(withItems([a]));
    const shareStatus = () =>
      screen.getAllByRole('status').find((el) => el.matches('p:not(.status)'))!;
    const region = shareStatus();
    expect(region).toBeEmptyDOMElement();
    expect(region).toHaveClass('sr-only');
    fireEvent.click(shareButton()!);
    await screen.findByText('Link copiado.');
    expect(shareStatus()).toBe(region);
    expect(region).toHaveClass('setlist-share-note');
    expect(region).not.toHaveClass('sr-only');
  });

  it('copies the message and confirms when Web Share is missing (computer)', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    mount(withItems([a]));
    fireEvent.click(shareButton()!);
    expect(await screen.findByText('Link copiado.')).toHaveAttribute('role', 'status');
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/repertorios/r1'));
  });

  it('hides the copied confirmation as soon as the next tap starts', async () => {
    const writeText = vi
      .fn<(text: string) => Promise<void>>()
      .mockResolvedValueOnce(undefined)
      .mockReturnValueOnce(new Promise(() => undefined));
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    mount(withItems([a]));
    fireEvent.click(shareButton()!);
    expect(await screen.findByText('Link copiado.')).toBeInTheDocument();
    fireEvent.click(shareButton()!);
    expect(screen.queryByText('Link copiado.')).not.toBeInTheDocument();
  });

  it('hides the copied confirmation by itself after a few seconds', async () => {
    vi.useFakeTimers();
    try {
      const writeText = vi.fn(async () => {});
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
      mount(withItems([a]));
      await act(async () => {
        fireEvent.click(shareButton()!);
      });
      expect(screen.getByText('Link copiado.')).toBeInTheDocument();
      act(() => {
        vi.advanceTimersByTime(4000);
      });
      expect(screen.queryByText('Link copiado.')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the error alert when the clipboard fails too', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: () => Promise.reject(new Error('denied')) },
    });
    mount(withItems([a]));
    fireEvent.click(shareButton()!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível compartilhar.');
  });
});

describe('SetlistPage read-only view (Paper 13)', () => {
  const NOTE = 'Somente leitura · só admins editam o repertório';

  it('shows the song count under the title', () => {
    mount(withItems([a, b]), { ministryRole: 'member' });
    const title = screen.getByRole('heading', { level: 1, name: 'Culto de domingo' });
    expect(title.nextElementSibling).toHaveTextContent('2 louvores');
  });

  it('uses the singular for a single louvor', () => {
    mount(withItems([a]), { ministryRole: 'member' });
    expect(screen.getByText('1 louvor')).toBeInTheDocument();
  });

  it('keeps the name as the link without the chevron inside it', () => {
    mount(withItems([a]), { ministryRole: 'member' });
    const link = screen.getByRole('link', { name: 'Sonda-me' });
    expect(link).toHaveAttribute('href', '/musicas/s1?tom=G&repertorio=r1&item=a');
    expect(link.querySelector('svg')).toBeNull();
    // The grey chevron sits at the right edge of the row, after the key pill.
    const row = screen.getAllByRole('listitem')[0]!;
    expect(row.querySelector('.setlist-item-chevron svg')).not.toBeNull();
  });

  it('membro vê o tom como botão', () => {
    mount(withItems([a]), { ministryRole: 'member' });
    const row = screen.getByRole('listitem');
    expect(within(row).getByRole('button', { name: 'Tom G, alterar' })).toBeInTheDocument();
    expect(row.querySelector('.setlist-item-key')).toHaveTextContent('G');
  });

  it('keeps a removed song dashed and without link or chevron', () => {
    mount(withItems([{ id: 'x', songId: 'gone', key: 'C' }]), { ministryRole: 'member' });
    const row = screen.getByRole('listitem');
    expect(row).toHaveClass('setlist-item-missing');
    expect(within(row).queryByRole('link')).not.toBeInTheDocument();
    expect(row.querySelector('.setlist-item-chevron')).toBeNull();
  });

  it('has no read-only note for visitors', () => {
    mount(withItems([a]), { ministryRole: 'member' });
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });

  it('membro edita como o admin: Organizar, Adicionar e ⋯ visíveis', () => {
    mount(withItems([a]), { ministryRole: 'member' });
    expect(screen.getByRole('button', { name: 'Organizar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Menu do repertório' })).toBeInTheDocument();
  });

  it('shows the count for editors too, and no read-only note', () => {
    mount(withItems([a, b]), { ministryRole: 'admin' });
    expect(screen.getByText('2 louvores')).toBeInTheDocument();
    expect(screen.queryByText(/Somente leitura/)).toBeNull();
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });
});

describe('SetlistPage modos leitura e organizar (#171)', () => {
  it('membro abre em leitura, com Organizar e Adicionar, e o link', () => {
    mount(withItems([a]), { ministryRole: 'member' });
    expect(screen.getByRole('button', { name: 'Organizar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sonda-me' })).toBeInTheDocument();
  });

  it('admin abre em leitura: Organizar visível, sem Remover', () => {
    mount(withItems([a]));
    expect(screen.getByRole('button', { name: 'Organizar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remover Sonda-me' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
  });

  it('a página é a seção .setlist-page, com a lista em .setlist-items e sem cartões de lista', () => {
    const { container } = mount(withItems([a, b]));
    expect(container.querySelector('section.setlist-page')).not.toBeNull();
    expect(container.querySelector('ul.setlist-items')).not.toBeNull();
    expect(container.querySelector('.list-card')).toBeNull();
    expect(container.querySelector('.list')).toBeNull();
  });

  it('vazio para quem edita: cartão com título e texto, sem o "Nenhum louvor" em parágrafo solto', () => {
    const { container } = mount(withItems([]));
    expect(container.querySelector('.empty-card .empty-card-title')).toHaveTextContent(
      'Nenhum louvor ainda',
    );
    expect(container.querySelector('.empty-card .empty-card-text')).toHaveTextContent(
      'Toque em Adicionar para montar o repertório',
    );
  });

  it('vazio organizando: sem cartão, sem dica e sem lista; só o Adicionar louvor', () => {
    const { container } = mount(withItems([]));
    organize();
    expect(container.querySelector('.empty-card')).toBeNull();
    expect(container.querySelector('.setlist-hint')).toBeNull();
    expect(container.querySelector('ul')).toBeNull();
    expect(screen.getByRole('button', { name: 'Adicionar louvor' })).toBeInTheDocument();
  });

  it('o ⋯ é um ícone de três pontos, sem caractere, com o nome "Menu do repertório"', () => {
    mount(withItems([a]));
    const more = screen.getByRole('button', { name: 'Menu do repertório' });
    expect(more.textContent).toBe('');
    expect(more.querySelectorAll('svg circle')).toHaveLength(3);
  });

  it('o Adicionar flutuante leva um ícone de mais (svg) antes do texto', () => {
    mount(withItems([a]));
    const fab = screen.getByRole('button', { name: 'Adicionar' });
    expect(fab.firstElementChild?.tagName.toLowerCase()).toBe('svg');
    expect(fab.textContent).toBe('Adicionar');
  });

  it('o Organizar traz o ícone de setas (↑↓) antes do texto, escondido de leitores de tela', () => {
    mount(withItems([a]));
    const button = screen.getByRole('button', { name: 'Organizar' });
    expect(button.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(button.firstElementChild?.tagName.toLowerCase()).toBe('svg');
  });

  it('Organizar põe o foco no título; Concluir devolve o foco a "Organizar"', () => {
    mount(withItems([a]));
    organize();
    expect(screen.getByRole('heading', { name: 'Organizando' })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    expect(screen.getByRole('button', { name: 'Organizar' })).toHaveFocus();
  });

  it('Remover grava na hora e mostra "<título> removida" com Desfazer', async () => {
    const api = withItems([a, b]);
    mount(api);
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    const toast = (await screen.findByText(toastMessage('Sonda-me removida'))).closest(
      '[role="status"]',
    ) as HTMLElement;
    expect(within(toast).getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
    expect(api.applyOp).toHaveBeenCalledWith('r1', { type: 'remove', itemId: 'a' });
  });

  it('Desfazer chama insert com o mesmo item e o vizinho anterior', async () => {
    const api = withItems([a, b]);
    mount(api);
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    // "Sonda-me" era o primeiro: sem vizinho anterior, o Desfazer volta ao início.
    await waitFor(() =>
      expect(api.applyOp).toHaveBeenLastCalledWith('r1', {
        type: 'insert',
        item: a,
        afterItemId: null,
      }),
    );
  });

  it('Desfazer depois de remover o segundo item volta logo após o primeiro', async () => {
    const api = withItems([a, b]);
    mount(api);
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Ressuscita-me' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    await waitFor(() =>
      expect(api.applyOp).toHaveBeenLastCalledWith('r1', {
        type: 'insert',
        item: b,
        afterItemId: 'a',
      }),
    );
  });

  it('falha ao remover: "Não foi possível remover." com "Tentar de novo" reexecuta a remoção', async () => {
    const api = fakeSetlistApi([makeSetlist({ id: 'r1', items: [a, b] })], {
      applyOp: vi
        .fn()
        .mockRejectedValueOnce(new Error('rede'))
        .mockImplementation(() =>
          Promise.resolve({ setlist: makeSetlist({ id: 'r1', items: [b] }), changed: true }),
        ) as never,
    });
    mount(api);
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível remover.');
    // Aviso no lugar do Desfazer (fixo, raio 18), não a caixa de erro do topo.
    expect(alert).toHaveClass('setlist-alert');
    expect(alert.parentElement?.classList.contains('error-box')).toBe(false);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    fireEvent.click(within(alert).getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(api.applyOp).toHaveBeenCalledTimes(2));
  });

  it('o aviso de falha some ao "Concluir" (não cobre a leitura)', async () => {
    const api = fakeSetlistApi([makeSetlist({ id: 'r1', items: [a, b] })], {
      applyOp: vi.fn().mockRejectedValue(new Error('rede')) as never,
    });
    mount(api);
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('Remover em Organizar leva o foco ao "Desfazer" do aviso', async () => {
    mount(withItems([a, b]));
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    const undo = await screen.findByRole('button', { name: 'Desfazer' });
    await waitFor(() => expect(undo).toHaveFocus());
  });

  it('Desfazer em Organizar leva o foco à alça "Mover" do item que voltou', async () => {
    mount(withItems([a, b]));
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Mover Sonda-me' })).toHaveFocus(),
    );
  });

  it('Desfazer depois de "Concluir" leva o foco ao link do item que voltou', async () => {
    mount(withItems([a, b]));
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Sonda-me' })).toHaveFocus());
  });

  it('falha ao desfazer: "Não foi possível desfazer." com "Tentar de novo" reexecuta o insert', async () => {
    const api = fakeSetlistApi([makeSetlist({ id: 'r1', items: [a, b] })], {
      applyOp: vi
        .fn()
        .mockResolvedValueOnce({ setlist: makeSetlist({ id: 'r1', items: [b] }), changed: true })
        .mockRejectedValueOnce(new Error('rede'))
        .mockResolvedValue({
          setlist: makeSetlist({ id: 'r1', items: [a, b] }),
          changed: true,
        }) as never,
    });
    mount(api);
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Não foi possível desfazer.');
    expect(screen.queryByText('Não foi possível salvar a alteração.')).toBeNull();
    fireEvent.click(within(alert).getByRole('button', { name: 'Tentar de novo' }));
    await waitFor(() => expect(api.applyOp).toHaveBeenCalledTimes(3));
    expect(api.applyOp).toHaveBeenLastCalledWith('r1', {
      type: 'insert',
      item: a,
      afterItemId: null,
    });
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('o aviso de remoção continua depois de "Concluir"', async () => {
    mount(withItems([a, b]));
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    await screen.findByText(toastMessage('Sonda-me removida'));
    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
    expect(screen.getByText(toastMessage('Sonda-me removida'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
  });

  it('uma nova remoção substitui o aviso anterior: só um, com o novo título', async () => {
    mount(withItems([a, b]));
    organize();
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    await screen.findByText(toastMessage('Sonda-me removida'));
    fireEvent.click(screen.getByRole('button', { name: 'Remover Ressuscita-me' }));
    await screen.findByText(toastMessage('Ressuscita-me removida'));
    expect(screen.queryByText(toastMessage('Sonda-me removida'))).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Desfazer' })).toHaveLength(1);
  });

  it('Mover com ↓ anuncia a nova posição', async () => {
    mount(withItems([a, b, c]));
    organize();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Mover Sonda-me' }), { key: 'ArrowDown' });
    expect(await screen.findByText('Posição 2 de 3')).toBeInTheDocument();
  });

  it('quem perde a permissão sai do modo organizar', () => {
    const api = withItems([a, b]);
    const view = mount(api);
    organize();
    expect(screen.getByRole('button', { name: 'Concluir' })).toBeInTheDocument();
    view.rerender(tree(api, { ministryRole: null }));
    expect(screen.queryByRole('button', { name: 'Concluir' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sonda-me' })).toBeInTheDocument();
  });

  it('vazio: editor e membro veem "Nenhum louvor ainda"', () => {
    const { unmount } = mount(withItems([]));
    expect(screen.getByText('Nenhum louvor ainda')).toBeInTheDocument();
    unmount();
    mount(withItems([]), { ministryRole: 'member' });
    expect(screen.getByText('Nenhum louvor ainda')).toBeInTheDocument();
  });

  it('contador "2 louvores" aparece para todos, sem nota "Somente leitura"', () => {
    mount(withItems([a, b]), { ministryRole: 'member' });
    expect(screen.getByText('2 louvores')).toBeInTheDocument();
    expect(screen.queryByText(/Somente leitura/)).toBeNull();
  });
});
