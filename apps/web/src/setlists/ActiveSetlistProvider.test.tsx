import { act, render, screen } from '@testing-library/react';
import { StrictMode, useEffect } from 'react';
import { MemoryRouter, Link } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { fakeSetlistApi, makeSetlist } from '../test/fakeSetlistApi';
import { SetlistGoneError } from './setlistApi';
import { ActiveSetlistProvider } from './ActiveSetlistProvider';
import { useActiveSetlist, type ActiveSetlist } from './useActiveSetlist';
import type { Setlist } from './types';

const item = (id: string, songId = 's1') => ({ id, songId, key: 'C' as const });

let current: ActiveSetlist | null = null;
function Probe() {
  const active = useActiveSetlist();
  useEffect(() => {
    current = active;
  });
  return (
    <p data-testid="probe">
      {active
        ? `${active.id}|${active.status}|${active.shown?.label ?? '-'}|${String(active.hasChanges)}|${String(active.removed)}`
        : 'null'}
    </p>
  );
}

function mount(api: ReturnType<typeof fakeSetlistApi>, path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ActiveSetlistProvider api={api}>
        <Probe />
        <Link to="/musicas/s2?repertorio=r1&item=b">next</Link>
        <Link to="/">home</Link>
        <Link to="/repertorios/r2">other</Link>
      </ActiveSetlistProvider>
    </MemoryRouter>,
  );
}
const text = () => screen.getByTestId('probe').textContent;

describe('ActiveSetlistProvider', () => {
  it('is null without an active setlist', () => {
    mount(fakeSetlistApi(), '/');
    expect(text()).toBe('null');
  });

  it('reads the id from /repertorios/:id', () => {
    mount(fakeSetlistApi([makeSetlist({ id: 'r1', label: 'A' })]), '/repertorios/r1');
    expect(text()).toBe('r1|ready|A|false|false');
  });

  it('reads the id from ?repertorio=', () => {
    mount(
      fakeSetlistApi([makeSetlist({ id: 'r1', label: 'A' })]),
      '/musicas/s1?repertorio=r1&item=a',
    );
    expect(text()).toBe('r1|ready|A|false|false');
  });

  it('reports not-found', () => {
    mount(fakeSetlistApi(), '/repertorios/zz');
    expect(text()).toBe('zz|not-found|-|false|false');
  });

  it('reports error on subscription failure', () => {
    const api = fakeSetlistApi([], {
      subscribeSetlist: (_id, _cb, onError) => {
        onError(new Error('x'));
        return () => {};
      },
    });
    mount(api, '/repertorios/r1');
    expect(text()).toBe('r1|error|-|false|false');
  });

  it('keeps one subscription and shown across viewer navigation, unsubscribes on leaving', () => {
    const api = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'A' })]);
    const unsub = vi.fn();
    const orig = api.subscribeSetlist;
    const spy = vi.fn((...args: Parameters<typeof orig>) => {
      const off = orig(...args);
      return () => {
        unsub();
        off();
      };
    });
    api.subscribeSetlist = spy;
    mount(api, '/musicas/s1?repertorio=r1&item=a');
    act(() => screen.getByText('next').click());
    expect(spy).toHaveBeenCalledTimes(1);
    expect(unsub).not.toHaveBeenCalled();
    expect(text()).toBe('r1|ready|A|false|false');
    act(() => screen.getByText('home').click());
    expect(unsub).toHaveBeenCalledTimes(1);
    expect(text()).toBe('null');
  });

  it('resets state when the id changes', () => {
    const api = fakeSetlistApi([
      makeSetlist({ id: 'r1', label: 'A' }),
      makeSetlist({ id: 'r2', label: 'B' }),
    ]);
    mount(api, '/repertorios/r1');
    act(() => screen.getByText('other').click());
    expect(text()).toBe('r2|ready|B|false|false');
  });

  describe('invalid ids', () => {
    it.each([
      ['/musicas/s1?repertorio=a%2Fb', 'a/b'],
      ['/repertorios/..', '..'],
      [`/repertorios/${'x'.repeat(101)}`, 'x'.repeat(101)],
    ])('%s never subscribes and is not-found', (path, id) => {
      const api = fakeSetlistApi();
      const spy = vi.spyOn(api, 'subscribeSetlist');
      mount(api, path);
      expect(spy).not.toHaveBeenCalled();
      expect(text()).toBe(`${id}|not-found|-|false|false`);
    });

    it('a throwing subscribeSetlist yields error instead of crashing', () => {
      const api = fakeSetlistApi([], {
        subscribeSetlist: () => {
          throw new Error('invalid document path');
        },
      });
      mount(api, '/repertorios/r1');
      expect(text()).toBe('r1|error|-|false|false');
    });
  });

  describe('StrictMode', () => {
    it('keeps balanced subscriptions and no false banner', () => {
      let subs = 0;
      let emit: (s: Setlist | null, fromCache: boolean) => void = () => {};
      const api = fakeSetlistApi([], {
        subscribeSetlist: (_id, cb) => {
          subs++;
          cb({ setlist: makeSetlist({ id: 'r1', label: 'Old' }), fromCache: true });
          emit = (setlist, fromCache) => cb({ setlist, fromCache });
          return () => {
            subs--;
          };
        },
      });
      render(
        <StrictMode>
          <MemoryRouter initialEntries={['/repertorios/r1']}>
            <ActiveSetlistProvider api={api}>
              <Probe />
            </ActiveSetlistProvider>
          </MemoryRouter>
        </StrictMode>,
      );
      expect(subs).toBe(1);
      act(() => emit(makeSetlist({ id: 'r1', label: 'Server' }), false));
      expect(text()).toBe('r1|ready|Server|false|false');
    });
  });

  describe('sync', () => {
    it('cache first, then different server snapshot: no changes, shown is server content', () => {
      let emit: (s: Setlist | null, fromCache: boolean) => void = () => {};
      const api = fakeSetlistApi([], {
        subscribeSetlist: (_id, cb) => {
          cb({ setlist: makeSetlist({ id: 'r1', label: 'Old' }), fromCache: true });
          emit = (setlist, fromCache) => cb({ setlist, fromCache });
          return () => {};
        },
      });
      mount(api, '/repertorios/r1');
      expect(text()).toBe('r1|ready|Old|false|false');
      act(() => emit(makeSetlist({ id: 'r1', label: 'Server' }), false));
      expect(text()).toBe('r1|ready|Server|false|false');
      act(() => emit(makeSetlist({ id: 'r1', label: 'Other person' }), false));
      expect(text()).toBe('r1|ready|Server|true|false');
      act(() => current?.accept());
      expect(text()).toBe('r1|ready|Other person|false|false');
    });

    it('marks removed when deleted after loading', () => {
      const api = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'A' })]);
      mount(api, '/repertorios/r1');
      act(() => api.push('r1', { setlist: null, fromCache: false }));
      expect(text()).toBe('r1|ready|A|false|true');
    });
  });

  describe('edit', () => {
    it('applies optimistically, calls the api and adopts the result', async () => {
      let resolve: (v: { setlist: Setlist; changed: boolean }) => void = () => {};
      const base = makeSetlist({ id: 'r1', label: 'A', items: [item('a')] });
      const api = fakeSetlistApi([base], {
        applyOp: vi.fn(
          () =>
            new Promise<{ setlist: Setlist; changed: boolean }>((r) => {
              resolve = r;
            }),
        ),
      });
      mount(api, '/repertorios/r1');
      let result: Promise<string> = Promise.resolve('');
      act(() => {
        result = current!.edit({ type: 'add', item: item('b') });
      });
      expect(current?.shown?.items.map((i) => i.id)).toEqual(['a', 'b']);
      expect(api.applyOp).toHaveBeenCalledWith('r1', { type: 'add', item: item('b') });
      const merged = { ...base, items: [item('a'), item('b'), item('c')] };
      await act(async () => {
        resolve({ setlist: merged, changed: true });
        await result;
      });
      expect(await result).toBe('ok');
      expect(current?.shown?.items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    });

    it('own in-flight edits never raise hasChanges; another person change after settling does', async () => {
      type Res = { setlist: Setlist; changed: boolean };
      const base = makeSetlist({ id: 'r1', label: 'A', items: [item('a')] });
      const calls: { resolve: (v: Res) => void; reject: (e: unknown) => void }[] = [];
      const api = fakeSetlistApi([base], {
        applyOp: vi.fn(
          () =>
            new Promise<Res>((resolve, reject) => {
              calls.push({ resolve, reject });
            }),
        ),
      });
      mount(api, '/repertorios/r1');
      let p1: Promise<string> = Promise.resolve('');
      let p2: Promise<string> = Promise.resolve('');
      act(() => {
        p1 = current!.edit({ type: 'add', item: item('b') });
      });
      expect(current?.hasChanges).toBe(false);
      act(() => {
        p2 = current!.edit({ type: 'add', item: item('c') });
      });
      expect(current?.hasChanges).toBe(false);
      act(() => current?.accept());
      expect(current?.shown?.items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
      const first = { ...base, items: [item('a'), item('b')] };
      await act(async () => {
        calls[0]!.resolve({ setlist: first, changed: true });
        await p1;
      });
      expect(current?.hasChanges).toBe(false);
      await act(async () => {
        calls[1]!.reject(new Error('net'));
        await p2;
      });
      expect(current?.hasChanges).toBe(false);
      expect(current?.shown?.items.map((i) => i.id)).toEqual(['a', 'b']);
      act(() => api.push('r1', { setlist: { ...first, label: 'Other' }, fromCache: false }));
      expect(current?.hasChanges).toBe(true);
      expect(current?.shown?.label).toBe('A');
    });

    it('restores shown and returns error on failure', async () => {
      const base = makeSetlist({ id: 'r1', items: [item('a')] });
      const api = fakeSetlistApi([base], {
        applyOp: vi.fn(() => Promise.reject(new Error('net'))),
      });
      mount(api, '/repertorios/r1');
      let r = '';
      await act(async () => {
        r = await current!.edit({ type: 'add', item: item('b') });
      });
      expect(r).toBe('error');
      expect(current?.shown?.items.map((i) => i.id)).toEqual(['a']);
    });

    it('returns error when applyOp throws synchronously', async () => {
      const base = makeSetlist({ id: 'r1', items: [item('a')] });
      const api = fakeSetlistApi([base], {
        applyOp: vi.fn(() => {
          throw new Error('unauthenticated');
        }),
      });
      mount(api, '/repertorios/r1');
      let r = '';
      await act(async () => {
        r = await current!.edit({ type: 'add', item: item('b') });
      });
      expect(r).toBe('error');
      expect(current?.shown?.items.map((i) => i.id)).toEqual(['a']);
    });

    it('returns noop when nothing changed', async () => {
      const base = makeSetlist({ id: 'r1', items: [item('a')] });
      const api = fakeSetlistApi([base]);
      mount(api, '/repertorios/r1');
      let r = '';
      await act(async () => {
        r = await current!.edit({ type: 'remove', itemId: 'zzz' });
      });
      expect(r).toBe('noop');
    });

    it('returns full without a network call when the local apply overflows', async () => {
      const items = Array.from({ length: 40 }, (_, i) => item(`i${i}`));
      const api = fakeSetlistApi([makeSetlist({ id: 'r1', items })]);
      mount(api, '/repertorios/r1');
      let r = '';
      await act(async () => {
        r = await current!.edit({ type: 'add', item: item('extra') });
      });
      expect(r).toBe('full');
      expect(api.applyOp).not.toHaveBeenCalled();
      expect(current?.shown?.items).toHaveLength(40);
    });

    it('returns gone on SetlistGoneError', async () => {
      const api = fakeSetlistApi([makeSetlist({ id: 'r1', items: [item('a')] })], {
        applyOp: vi.fn(() => Promise.reject(new SetlistGoneError())),
      });
      mount(api, '/repertorios/r1');
      let r = '';
      await act(async () => {
        r = await current!.edit({ type: 'add', item: item('b') });
      });
      expect(r).toBe('gone');
      expect(current?.shown?.items.map((i) => i.id)).toEqual(['a']);
    });

    it('a late result of an old id does not touch the new id state', async () => {
      type Res = { setlist: Setlist; changed: boolean };
      const r1 = makeSetlist({ id: 'r1', label: 'A', items: [item('a')] });
      const r2 = makeSetlist({ id: 'r2', label: 'B', items: [item('z')] });
      const calls: Record<string, { resolve: (v: Res) => void; reject: (e: unknown) => void }> = {};
      const api = fakeSetlistApi([r1, r2], {
        applyOp: vi.fn(
          (id: string) =>
            new Promise<Res>((resolve, reject) => {
              calls[id] = { resolve, reject };
            }),
        ),
      });
      mount(api, '/repertorios/r1');
      let p1: Promise<string> = Promise.resolve('');
      act(() => {
        p1 = current!.edit({ type: 'add', item: item('b') });
      });
      act(() => screen.getByText('other').click());
      let p2: Promise<string> = Promise.resolve('');
      act(() => {
        p2 = current!.edit({ type: 'add', item: item('y') });
      });
      expect(current?.shown?.items.map((i) => i.id)).toEqual(['z', 'y']);
      await act(async () => {
        calls['r1']!.resolve({ setlist: { ...r1, items: [item('a'), item('b')] }, changed: true });
        await p1;
      });
      expect(current?.shown?.items.map((i) => i.id)).toEqual(['z', 'y']);
      await act(async () => {
        calls['r2']!.reject(new Error('net'));
        await p2;
      });
      expect(current?.shown?.items.map((i) => i.id)).toEqual(['z']);
    });

    describe('overlapping edits', () => {
      type Res = { setlist: Setlist; changed: boolean };
      const setup = () => {
        const base = makeSetlist({ id: 'r1', items: [item('a')] });
        const calls: { resolve: (v: Res) => void; reject: (e: unknown) => void }[] = [];
        const api = fakeSetlistApi([base], {
          applyOp: vi.fn(
            () =>
              new Promise<Res>((resolve, reject) => {
                calls.push({ resolve, reject });
              }),
          ),
        });
        mount(api, '/repertorios/r1');
        const ids = () => current?.shown?.items.map((i) => i.id);
        return { base, calls, ids };
      };

      it('both fail: shown returns to the server content, no phantom state', async () => {
        const { calls, ids } = setup();
        let p1: Promise<string> = Promise.resolve('');
        let p2: Promise<string> = Promise.resolve('');
        act(() => {
          p1 = current!.edit({ type: 'add', item: item('b') });
          p2 = current!.edit({ type: 'add', item: item('c') });
        });
        expect(ids()).toEqual(['a', 'b', 'c']);
        await act(async () => {
          calls[0]!.reject(new Error('net'));
          await p1;
        });
        expect(ids()).toEqual(['a', 'c']);
        await act(async () => {
          calls[1]!.reject(new Error('net'));
          await p2;
        });
        expect(await p1).toBe('error');
        expect(await p2).toBe('error');
        expect(ids()).toEqual(['a']);
        expect(current?.hasChanges).toBe(false);
      });

      it('first succeeds while second is pending: second change is kept', async () => {
        const { base, calls, ids } = setup();
        let p1: Promise<string> = Promise.resolve('');
        act(() => {
          p1 = current!.edit({ type: 'add', item: item('b') });
          void current!.edit({ type: 'add', item: item('c') });
        });
        await act(async () => {
          calls[0]!.resolve({ setlist: { ...base, items: [item('a'), item('b')] }, changed: true });
          await p1;
        });
        expect(await p1).toBe('ok');
        expect(ids()).toEqual(['a', 'b', 'c']);
      });

      it('first fails, second succeeds: shown is the server result of the second', async () => {
        const { base, calls, ids } = setup();
        let p1: Promise<string> = Promise.resolve('');
        let p2: Promise<string> = Promise.resolve('');
        act(() => {
          p1 = current!.edit({ type: 'add', item: item('b') });
          p2 = current!.edit({ type: 'add', item: item('c') });
        });
        await act(async () => {
          calls[0]!.reject(new Error('net'));
          await p1;
        });
        await act(async () => {
          calls[1]!.resolve({ setlist: { ...base, items: [item('a'), item('c')] }, changed: true });
          await p2;
        });
        expect(await p2).toBe('ok');
        expect(ids()).toEqual(['a', 'c']);
        expect(current?.hasChanges).toBe(false);
      });
    });
  });
});

describe('ActiveSetlistProvider after a ministry switch', () => {
  it('resets to loading when the api changes, even for the same setlist id', () => {
    const a = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'A' })]);
    const b = fakeSetlistApi([], { subscribeSetlist: () => () => {} });
    const tree = (api: ReturnType<typeof fakeSetlistApi>) => (
      <MemoryRouter initialEntries={['/repertorios/r1']}>
        <ActiveSetlistProvider api={api}>
          <Probe />
        </ActiveSetlistProvider>
      </MemoryRouter>
    );
    const { rerender } = render(tree(a));
    expect(text()).toBe('r1|ready|A|false|false');
    rerender(tree(b));
    expect(text()).toBe('r1|loading|-|false|false');
  });
});

describe('ActiveSetlistProvider: chamadas de uma API antiga depois da troca', () => {
  const tree = (api: ReturnType<typeof fakeSetlistApi>) => (
    <MemoryRouter initialEntries={['/repertorios/r1']}>
      <ActiveSetlistProvider api={api}>
        <Probe />
      </ActiveSetlistProvider>
    </MemoryRouter>
  );

  it('um snapshot tardio de A, depois da troca para B, não muda o que aparece', () => {
    let lateA: ((snap: { setlist: Setlist | null; fromCache: boolean }) => void) | undefined;
    const a = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'A' })], {
      subscribeSetlist: (_id, cb) => {
        lateA = cb;
        return () => {};
      },
    });
    const b = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'B' })]);
    const { rerender } = render(tree(a));
    rerender(tree(b));
    expect(text()).toBe('r1|ready|B|false|false');
    act(() => lateA!({ setlist: makeSetlist({ id: 'r1', label: 'A-tardio' }), fromCache: false }));
    expect(text()).toBe('r1|ready|B|false|false');
  });

  it('um erro tardio de A, depois da troca para B, é ignorado', () => {
    let lateErrorA: ((e: unknown) => void) | undefined;
    const a = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'A' })], {
      subscribeSetlist: (_id, _cb, onError) => {
        lateErrorA = onError;
        return () => {};
      },
    });
    const b = fakeSetlistApi([], { subscribeSetlist: () => () => {} });
    const { rerender } = render(tree(a));
    rerender(tree(b));
    expect(text()).toBe('r1|loading|-|false|false');
    act(() => lateErrorA!(new Error('falha de A')));
    expect(text()).toBe('r1|loading|-|false|false');
  });

  it('uma edição de A que termina depois da troca não escreve no repertório de B', async () => {
    const base = makeSetlist({ id: 'r1', label: 'A', items: [item('a')] });
    let resolveA!: (r: { setlist: Setlist; changed: boolean }) => void;
    const a = fakeSetlistApi([base], {
      applyOp: () =>
        new Promise((resolve) => {
          resolveA = resolve;
        }),
    });
    const b = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'B', items: [item('b')] })]);
    const { rerender } = render(tree(a));
    await act(async () => {
      void current!.edit({ type: 'remove', itemId: 'a' });
    });
    rerender(tree(b));
    expect(text()).toBe('r1|ready|B|false|false');
    await act(async () => {
      resolveA({ setlist: { ...base, label: 'A-editado', items: [] }, changed: true });
    });
    expect(text()).toBe('r1|ready|B|false|false');
  });

  it('uma edição de A rejeitada depois da troca não reverte o repertório de B', async () => {
    const base = makeSetlist({ id: 'r1', label: 'A', items: [item('a')] });
    let rejectA!: (e: unknown) => void;
    const a = fakeSetlistApi([base], {
      applyOp: () =>
        new Promise((_resolve, reject) => {
          rejectA = reject;
        }),
    });
    const b = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'B', items: [item('b')] })]);
    const { rerender } = render(tree(a));
    await act(async () => {
      void current!.edit({ type: 'remove', itemId: 'a' });
    });
    rerender(tree(b));
    await act(async () => {
      rejectA(new Error('rede'));
    });
    expect(text()).toBe('r1|ready|B|false|false');
  });

  it('a rejeição de A não reverte o repertório de B, mesmo com B editando e recebendo dados novos', async () => {
    const baseA = makeSetlist({ id: 'r1', label: 'A', items: [item('a')] });
    let rejectA!: (e: unknown) => void;
    const a = fakeSetlistApi([baseA], {
      applyOp: () =>
        new Promise((_resolve, reject) => {
          rejectA = reject;
        }),
    });
    // B: uma edição já confirmada (base X = [b, x]), depois um dado novo do servidor (Y = [b, y]).
    const b = fakeSetlistApi([makeSetlist({ id: 'r1', label: 'B', items: [item('b')] })]);
    const { rerender } = render(tree(a));
    await act(async () => {
      void current!.edit({ type: 'remove', itemId: 'a' });
    });
    rerender(tree(b));
    await act(async () => {
      await current!.edit({ type: 'add', item: item('x') });
    });
    expect(current?.shown?.items.map((i) => i.id)).toEqual(['b', 'x']);
    act(() =>
      b.push('r1', {
        setlist: makeSetlist({ id: 'r1', label: 'B', items: [item('b'), item('y')] }),
        fromCache: false,
      }),
    );
    act(() => current?.accept());
    expect(current?.shown?.items.map((i) => i.id)).toEqual(['b', 'y']);
    await act(async () => {
      rejectA(new Error('rede'));
    });
    // A rejeição de A não pode trazer de volta a base antiga de B (X), só o que B mostra (Y).
    expect(current?.shown?.items.map((i) => i.id)).toEqual(['b', 'y']);
    expect(text()).toBe('r1|ready|B|false|false');
  });

  it('a rejeição tardia de A não conta como fim de uma edição em voo de B', async () => {
    const baseA = makeSetlist({ id: 'r1', label: 'A', items: [item('a')] });
    const baseB = makeSetlist({ id: 'r1', label: 'B', items: [item('b')] });
    let rejectA!: (e: unknown) => void;
    const a = fakeSetlistApi([baseA], {
      applyOp: () =>
        new Promise((_resolve, reject) => {
          rejectA = reject;
        }),
    });
    const b = fakeSetlistApi([baseB], { applyOp: () => new Promise(() => {}) });
    const { rerender } = render(tree(a));
    await act(async () => {
      void current!.edit({ type: 'remove', itemId: 'a' });
    });
    rerender(tree(b));
    await act(async () => {
      void current!.edit({ type: 'remove', itemId: 'b' });
    });
    expect(text()).toBe('r1|ready|B|false|false');
    await act(async () => {
      rejectA(new Error('rede'));
    });
    // A edição de B continua em voo: ainda não há mudança confirmada para mostrar.
    expect(text()).toBe('r1|ready|B|false|false');
  });
});

describe('ActiveSetlistProvider: edições simultâneas', () => {
  type Res = { setlist: Setlist; changed: boolean };
  type Call = { resolve: (v: Res) => void; reject: (e: unknown) => void };

  const setup = (items = [item('a')]) => {
    const base = makeSetlist({ id: 'r1', label: 'A', items });
    const calls: Call[] = [];
    const api = fakeSetlistApi([base], {
      applyOp: vi.fn(
        () =>
          new Promise<Res>((resolve, reject) => {
            calls.push({ resolve, reject });
          }),
      ),
    });
    mount(api, '/repertorios/r1');
    const ids = () => current?.shown?.items.map((i) => i.id);
    return { base, api, calls, ids };
  };

  it('uma adição logo depois de outra espera a anterior e as duas ficam, na ordem', async () => {
    const { base, api, calls, ids } = setup();
    let p1: Promise<string> = Promise.resolve('');
    let p2: Promise<string> = Promise.resolve('');
    act(() => {
      p1 = current!.edit({ type: 'add', item: item('b') });
      p2 = current!.edit({ type: 'add', item: item('c') });
    });
    // enquanto espera, as duas já aparecem e só a primeira chegou ao servidor
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(api.applyOp).toHaveBeenCalledTimes(1);
    await act(async () => {
      calls[0]!.resolve({ setlist: { ...base, items: [item('a'), item('b')] }, changed: true });
      await p1;
    });
    expect(api.applyOp).toHaveBeenCalledTimes(2);
    expect(api.applyOp).toHaveBeenNthCalledWith(2, 'r1', { type: 'add', item: item('c') });
    await act(async () => {
      calls[1]!.resolve({
        setlist: { ...base, items: [item('a'), item('b'), item('c')] },
        changed: true,
      });
      await p2;
    });
    expect(await p1).toBe('ok');
    expect(await p2).toBe('ok');
    expect(ids()).toEqual(['a', 'b', 'c']);
    expect(current?.hasChanges).toBe(false);
  });

  it('a edição que falha volta sozinha e a seguinte ainda é aplicada', async () => {
    const { base, api, calls, ids } = setup();
    let p1: Promise<string> = Promise.resolve('');
    let p2: Promise<string> = Promise.resolve('');
    act(() => {
      p1 = current!.edit({ type: 'add', item: item('b') });
      p2 = current!.edit({ type: 'add', item: item('c') });
    });
    await act(async () => {
      calls[0]!.reject(new Error('net'));
      await p1;
    });
    expect(await p1).toBe('error');
    expect(api.applyOp).toHaveBeenCalledTimes(2);
    expect(ids()).toEqual(['a', 'c']);
    await act(async () => {
      calls[1]!.resolve({ setlist: { ...base, items: [item('a'), item('c')] }, changed: true });
      await p2;
    });
    expect(await p2).toBe('ok');
    expect(ids()).toEqual(['a', 'c']);
    expect(current?.hasChanges).toBe(false);
  });

  it('três edições seguidas são aplicadas uma por vez, sem perder nenhuma', async () => {
    const { base, api, calls, ids } = setup();
    const ps: Promise<string>[] = [];
    act(() => {
      ps.push(current!.edit({ type: 'add', item: item('b') }));
      ps.push(current!.edit({ type: 'add', item: item('c') }));
      ps.push(current!.edit({ type: 'add', item: item('d') }));
    });
    expect(api.applyOp).toHaveBeenCalledTimes(1);
    const server = [item('a')];
    for (const [i, id] of ['b', 'c', 'd'].entries()) {
      server.push(item(id));
      await act(async () => {
        calls[i]!.resolve({ setlist: { ...base, items: [...server] }, changed: true });
        await ps[i];
      });
    }
    expect(api.applyOp).toHaveBeenCalledTimes(3);
    expect(await Promise.all(ps)).toEqual(['ok', 'ok', 'ok']);
    expect(ids()).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('ActiveSetlistProvider: fila de edições e troca de API', () => {
  type Res = { setlist: Setlist; changed: boolean };

  it('edições em fila de A não atrasam B e nenhuma chega ao repertório de B', async () => {
    const baseA = makeSetlist({ id: 'r1', label: 'A', items: [item('a')] });
    const baseB = makeSetlist({ id: 'r1', label: 'B', items: [item('x')] });
    const aCalls: { resolve: (v: Res) => void }[] = [];
    const a = fakeSetlistApi([baseA], {
      applyOp: vi.fn(
        () =>
          new Promise<Res>((resolve) => {
            aCalls.push({ resolve });
          }),
      ),
    });
    const b = fakeSetlistApi([baseB]);
    const tree = (api: ReturnType<typeof fakeSetlistApi>) => (
      <MemoryRouter initialEntries={['/repertorios/r1']}>
        <ActiveSetlistProvider api={api}>
          <Probe />
        </ActiveSetlistProvider>
      </MemoryRouter>
    );
    const { rerender } = render(tree(a));
    act(() => {
      void current!.edit({ type: 'remove', itemId: 'a' });
      void current!.edit({ type: 'add', item: item('a2') });
    });
    expect(a.applyOp).toHaveBeenCalledTimes(1);
    rerender(tree(b));
    await act(async () => {
      void current!.edit({ type: 'add', item: item('y') });
    });
    expect(b.applyOp).toHaveBeenCalledTimes(1);
    expect(b.applyOp).toHaveBeenCalledWith('r1', { type: 'add', item: item('y') });
    expect(current?.shown?.items.map((i) => i.id)).toEqual(['x', 'y']);
    await act(async () => {
      aCalls[0]!.resolve({ setlist: { ...baseA, items: [] }, changed: true });
    });
    expect(text()).toBe('r1|ready|B|false|false');
    expect(current?.shown?.items.map((i) => i.id)).toEqual(['x', 'y']);
    expect(b.applyOp).toHaveBeenCalledTimes(1);
  });

  it('A → B → A: a nova edição em A espera a antiga e o contador de pendentes não deriva', async () => {
    const baseA = makeSetlist({ id: 'r1', label: 'A', items: [item('a')] });
    const baseB = makeSetlist({ id: 'r1', label: 'B', items: [item('x')] });
    const aCalls: { resolve: (v: Res) => void }[] = [];
    const a = fakeSetlistApi([baseA], {
      applyOp: vi.fn(
        () =>
          new Promise<Res>((resolve) => {
            aCalls.push({ resolve });
          }),
      ),
    });
    const b = fakeSetlistApi([baseB]);
    const tree = (api: ReturnType<typeof fakeSetlistApi>) => (
      <MemoryRouter initialEntries={['/repertorios/r1']}>
        <ActiveSetlistProvider api={api}>
          <Probe />
        </ActiveSetlistProvider>
      </MemoryRouter>
    );
    const { rerender } = render(tree(a));
    act(() => {
      void current!.edit({ type: 'remove', itemId: 'a' });
    });
    rerender(tree(b));
    rerender(tree(a));
    act(() => {
      void current!.edit({ type: 'add', item: item('n') });
    });
    // a edição antiga de A ainda está em voo: a nova não vai ao servidor
    expect(a.applyOp).toHaveBeenCalledTimes(1);
    await act(async () => {
      aCalls[0]!.resolve({ setlist: { ...baseA, items: [] }, changed: true });
    });
    expect(a.applyOp).toHaveBeenCalledTimes(2);
    expect(a.applyOp).toHaveBeenLastCalledWith('r1', { type: 'add', item: item('n') });
    expect(current?.hasChanges).toBe(false);
    // a nova edição segue em voo: uma mudança de outra pessoa não vira banner
    act(() => {
      a.push('r1', { setlist: { ...baseA, label: 'Outra', items: [] }, fromCache: false });
    });
    expect(current?.hasChanges).toBe(false);
    await act(async () => {
      aCalls[1]!.resolve({ setlist: { ...baseA, items: [item('n')] }, changed: true });
    });
  });
});
