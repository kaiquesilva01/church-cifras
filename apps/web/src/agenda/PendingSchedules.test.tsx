import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/useAuth';
import { authStateFor } from '../test/authState';
import { BottomNav } from '../ui/BottomNav';
import { AgendaContext } from './AgendaContext';
import type { AgendaApi } from './agendaApi';
import { AgendaPage } from './AgendaPage';
import { pendingLabel, pendingScheduleIds, PendingSchedulesProvider } from './PendingSchedules';
import type { MyAssignment } from './presence';

const mine = (scheduleId: string, extra: Partial<MyAssignment> = {}): MyAssignment => ({
  memberId: 'ana',
  roleId: 'vocal',
  scheduleId,
  status: 'pending',
  ...extra,
});
const roles = [{ id: 'vocal' }, { id: 'baixo' }];

describe('pendingScheduleIds', () => {
  it('conta escalas, não funções; fora as respondidas e as de função excluída', () => {
    expect(
      pendingScheduleIds(
        [
          mine('s1'),
          mine('s1', { roleId: 'baixo' }),
          mine('s2', { status: 'confirmed' }),
          mine('s3', { roleId: 'sumiu' }),
          mine('s4'),
        ],
        roles,
      ),
    ).toEqual(['s1', 's4']);
  });

  it('texto no singular e no plural', () => {
    expect(pendingLabel(1)).toBe('1 escala para responder');
    expect(pendingLabel(2)).toBe('2 escalas para responder');
  });
});

describe('PendingSchedulesProvider', () => {
  function setup(listRoles = vi.fn(async () => roles)) {
    const stop = vi.fn();
    let emit: (list: MyAssignment[]) => void = () => undefined;
    let fail: () => void = () => undefined;
    const watchMyAssignments = vi.fn((_m, _u, _from, onChange, onError) => {
      emit = onChange;
      fail = onError;
      return stop;
    });
    const api = {
      watchMyAssignments,
      listRoles,
      listSchedules: vi.fn(async () => []),
      getSchedule: vi.fn(async (_m: string, id: string) => {
        if (id === 'sem-rede') throw new Error('rede');
        return id === 'excluida' ? null : { id };
      }),
    } as unknown as AgendaApi;
    const scope = { api, ministryId: 'm', userId: 'ana', isAdmin: false };
    const view = render(
      <AuthContext.Provider value={authStateFor('member')}>
        <MemoryRouter>
          <AgendaContext.Provider value={scope}>
            <PendingSchedulesProvider>
              <AgendaPage api={api} ministryId="m" userId="ana" isAdmin={false} />
              <BottomNav active="agenda" showRepertorio />
            </PendingSchedulesProvider>
          </AgendaContext.Provider>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    return {
      ...view,
      stop,
      watchMyAssignments,
      emit: (list: MyAssignment[]) => act(async () => emit(list)),
      fail: () => act(async () => fail()),
    };
  }
  const aba = (name: string) => screen.getByRole('link', { name });

  it('mostra o número na barra e em Minha Escala, e some depois de responder', async () => {
    const { emit, watchMyAssignments } = setup();
    expect(watchMyAssignments).toHaveBeenCalledWith(
      'm',
      'ana',
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      expect.any(Function),
      expect.any(Function),
    );
    expect(aba('Escala')).toBeInTheDocument();
    await emit([mine('s1'), mine('s2')]);
    expect(aba('Escala, 2 escalas para responder')).toHaveTextContent('2');
    expect(aba('Minha Escala, 2 escalas para responder')).toHaveTextContent('2');
    await emit([mine('s1', { status: 'confirmed' }), mine('s2', { status: 'absent' })]);
    expect(aba('Escala')).toBeInTheDocument();
    expect(aba('Minha Escala')).toHaveTextContent(/^Minha Escala$/);
  });

  it('atribuição que sobrou de escala excluída não conta', async () => {
    const { emit } = setup();
    await emit([mine('s1'), mine('excluida')]);
    expect(aba('Escala, 1 escala para responder')).toBeInTheDocument();
  });

  it('sem conexão para conferir a escala, ela conta', async () => {
    const { emit } = setup();
    await emit([mine('s1'), mine('sem-rede')]);
    expect(aba('Escala, 2 escalas para responder')).toBeInTheDocument();
  });

  it('ao voltar ao app em outro dia, refaz a leitura a partir do novo dia', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-30T15:00:00Z') });
    try {
      const { stop, watchMyAssignments } = setup();
      vi.setSystemTime(new Date('2026-12-31T15:00:00Z'));
      act(() => void document.dispatchEvent(new Event('visibilitychange')));
      expect(watchMyAssignments.mock.calls.map((call) => call[2])).toEqual([
        '2026-12-30',
        '2026-12-31',
      ]);
      expect(stop).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('mais de nove cabe no selo', async () => {
    const { emit } = setup();
    await emit(Array.from({ length: 12 }, (_, i) => mine(`s${i}`)));
    expect(aba('Escala, 12 escalas para responder')).toHaveTextContent('9+');
  });

  it('funções que chegam atrasadas não trazem de volta um número velho', async () => {
    let resolve: (list: typeof roles) => void = () => undefined;
    const { emit } = setup(vi.fn(() => new Promise<typeof roles>((r) => (resolve = r))));
    await emit([mine('s1')]);
    await emit([]);
    await act(async () => resolve(roles));
    expect(aba('Escala')).toBeInTheDocument();
  });

  it('erro na leitura tira o número; sair encerra a escuta', async () => {
    const { emit, fail, stop, unmount } = setup();
    await emit([mine('s1')]);
    await fail();
    await waitFor(() => expect(aba('Escala')).toBeInTheDocument());
    unmount();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
