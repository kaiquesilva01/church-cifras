import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeGateway, testUser, type FakeGateway } from '../test/fakeGateway';
import { AuthProvider, CLAIM_READ_TIMEOUT_MS, type Membership } from './AuthProvider';
import { useAuth } from './useAuth';

const NONE = { appAdmin: false, hasMinistry: false, canUploadSong: false };

function Probe() {
  const a = useAuth();
  const state = JSON.stringify({
    access: a.access,
    appAdmin: a.appAdmin,
    canUploadSong: a.canUploadSong,
    ministry: a.ministry,
    ministryFailed: a.ministryFailed,
    accessFailed: a.accessFailed,
    ministryMissing: a.ministryMissing,
    ministryPending: a.ministryPending,
    ministryLoading: a.ministryLoading,
    membershipsFailed: a.membershipsFailed,
    status: a.status,
    keys: Object.keys(a),
  });
  return (
    <div>
      <output data-testid="auth">{state}</output>
      <button onClick={() => void a.signOut()}>out</button>
    </div>
  );
}

function read(): Record<string, unknown> {
  return JSON.parse(screen.getByTestId('auth').textContent ?? '{}') as Record<string, unknown>;
}

function setup(): FakeGateway {
  const gateway = createFakeGateway();
  render(
    <AuthProvider gateway={gateway}>
      <Probe />
    </AuthProvider>,
  );
  return gateway;
}

/** Entra com o usuário de teste e deixa as promessas de claims resolverem. */
// Cada emissão em um act próprio: o provedor só assina perfil e vínculos depois de renderizar o usuário.
async function enter(gateway: FakeGateway, appAdmin = false) {
  await act(async () => gateway.emitUser(testUser));
  await act(async () => gateway.emitProfile({ appAdmin }));
}

describe('AuthProvider', () => {
  it('starts loading then signed-out', () => {
    const gateway = setup();
    expect(read().status).toBe('loading');
    act(() => gateway.emitUser(null));
    expect(read().status).toBe('signed-out');
  });

  it('signs out', async () => {
    const gateway = setup();
    await enter(gateway);
    fireEvent.click(screen.getByText('out'));
    expect(gateway.signOut).toHaveBeenCalledTimes(1);
  });

  it('does not expose role in the auth state', async () => {
    const gateway = setup();
    await enter(gateway);
    expect(read().keys).not.toContain('role');
  });

  it('access is checking until the claims are read', async () => {
    const gateway = setup();
    gateway.getClaims = () => new Promise(() => {});
    await enter(gateway);
    expect(read().access).toBe('checking');
  });

  it('1. sem vínculo e sem claim: access blocked e ministry null', async () => {
    const gateway = setup();
    gateway.claims = NONE;
    await enter(gateway);
    act(() => gateway.emitMemberships([]));
    await act(async () => undefined);
    expect(read().access).toBe('blocked');
    expect(read().ministry).toBeNull();
  });

  it('2. vínculo observado e claim hasMinistry falso: refresh uma vez e relê os claims', async () => {
    const gateway = setup();
    gateway.claims = NONE;
    gateway.nextClaims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
    await enter(gateway);
    await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
    expect(gateway.refreshToken).toHaveBeenCalledTimes(1);
    expect(read().access).toBe('granted');
  });

  it('2b. vínculo chega antes do claim: checking (não entrada) até o claim novo chegar', async () => {
    const gateway = setup();
    gateway.claims = NONE;
    let finishRefresh: () => void = () => undefined;
    const refreshing = new Promise<void>((resolve) => {
      finishRefresh = resolve;
    });
    gateway.refreshToken = vi.fn(async () => {
      await refreshing;
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
    });
    await enter(gateway);
    await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
    expect(read().access).toBe('checking');
    expect(read().accessFailed).toBe(false);
    await act(async () => finishRefresh());
    expect(gateway.refreshToken).toHaveBeenCalledTimes(1);
    expect(read().access).toBe('granted');
  });

  it('3. claim hasMinistry verdadeiro: ministry com name e city do documento', async () => {
    const gateway = setup();
    gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: true };
    await enter(gateway);
    await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'admin' }]));
    act(() => gateway.emitMinistry({ name: 'Haja Luz', city: 'São Paulo' }));
    expect(read().ministry).toEqual({
      id: 'hajaluz',
      name: 'Haja Luz',
      city: 'São Paulo',
      role: 'admin',
    });
  });

  it('4. appAdmin sem vínculo: granted e ministry null', async () => {
    const gateway = setup();
    gateway.claims = { appAdmin: true, hasMinistry: false, canUploadSong: true };
    await enter(gateway, true);
    await act(async () => gateway.emitMemberships([]));
    expect(read().access).toBe('granted');
    expect(read().ministry).toBeNull();
    expect(read().appAdmin).toBe(true);
  });

  it('5. vínculo que some: forgetLocalData chamado uma vez com o nome do ministério', async () => {
    const gateway = setup();
    gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
    await enter(gateway);
    await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
    act(() => gateway.emitMinistry({ name: 'Haja Luz', city: 'São Paulo' }));
    await act(async () => gateway.emitMemberships([]));
    expect(gateway.forgetLocalData).toHaveBeenCalledTimes(1);
    expect(gateway.forgetLocalData).toHaveBeenCalledWith('Haja Luz');
  });

  it('6. vínculo que aparece não limpa o cache', async () => {
    const gateway = setup();
    await enter(gateway);
    await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
    expect(gateway.forgetLocalData).not.toHaveBeenCalled();
  });

  it('claim divergente do appAdmin do documento: refresh e relê', async () => {
    const gateway = setup();
    gateway.claims = NONE;
    gateway.nextClaims = { appAdmin: true, hasMinistry: false, canUploadSong: true };
    await enter(gateway, true);
    await act(async () => gateway.emitMemberships([]));
    expect(gateway.refreshToken).toHaveBeenCalledTimes(1);
    expect(read().access).toBe('granted');
  });

  it('falha ao ler os vínculos: erro de acesso com retry, sem renovar o token nem apagar o cache', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const gateway = setup();
    gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
    gateway.onMemberships = (_uid, _cb, onError) => {
      onError(new Error('rede'));
      return () => undefined;
    };
    await enter(gateway);
    await act(async () => undefined);
    expect(gateway.refreshToken).not.toHaveBeenCalled();
    // Vínculo não lido não libera acesso (privacidade), mas também não é "acesso pendente".
    expect(read().access).toBe('blocked');
    expect(read().accessFailed).toBe(true);
    expect(gateway.forgetLocalData).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('Falha ao ler os vínculos', expect.any(Error));
    warn.mockRestore();
  });

  it('falha ao ler os vínculos depois de lê-los: erro de acesso, sem apagar o cache', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const gateway = setup();
    gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
    let fail: (e: unknown) => void = () => undefined;
    let emit: (m: Membership[]) => void = () => undefined;
    gateway.onMemberships = (_uid, cb, onError) => {
      fail = onError;
      emit = cb;
      return () => undefined;
    };
    await enter(gateway);
    await act(async () => emit([{ ministryId: 'hajaluz', role: 'member' }]));
    expect(read().access).toBe('granted');
    await act(async () => fail(new Error('rede')));
    expect(read().access).toBe('blocked');
    expect(read().accessFailed).toBe(true);
    expect(gateway.forgetLocalData).not.toHaveBeenCalled();
    // Uma leitura boa depois limpa o erro.
    await act(async () => emit([{ ministryId: 'hajaluz', role: 'member' }]));
    expect(read().access).toBe('granted');
    expect(read().accessFailed).toBe(false);
    warn.mockRestore();
  });

  it('admin da app com falha nos vínculos continua liberado, sem erro de acesso', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const gateway = setup();
    gateway.claims = { appAdmin: true, hasMinistry: false, canUploadSong: true };
    gateway.onMemberships = (_uid, _cb, onError) => {
      onError(new Error('rede'));
      return () => undefined;
    };
    await enter(gateway, true);
    await act(async () => undefined);
    expect(read().access).toBe('granted');
    expect(read().accessFailed).toBe(false);
    warn.mockRestore();
  });

  it('admin da app sem vínculos carregados: ministryLoading falso (sem skeleton), ministryPending verdadeiro', async () => {
    const gateway = setup();
    gateway.claims = { appAdmin: true, hasMinistry: false, canUploadSong: true };
    await enter(gateway, true);
    expect(read().ministryPending).toBe(true);
    expect(read().ministryLoading).toBe(false);
  });

  it('vínculo com documento carregando: ministryLoading verdadeiro até o documento chegar', async () => {
    const gateway = setup();
    gateway.claims = { appAdmin: true, hasMinistry: true, canUploadSong: true };
    await enter(gateway, true);
    await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
    expect(read().ministryLoading).toBe(true);
    act(() => gateway.emitMinistry({ name: 'Haja Luz', city: 'São Paulo' }));
    expect(read().ministryLoading).toBe(false);
  });

  it('falha ao ler os vínculos de admin da app: membershipsFailed verdadeiro', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const gateway = setup();
    gateway.claims = { appAdmin: true, hasMinistry: false, canUploadSong: true };
    gateway.onMemberships = (_uid, _cb, onError) => {
      onError(new Error('rede'));
      return () => undefined;
    };
    await enter(gateway, true);
    expect(read().membershipsFailed).toBe(true);
    expect(read().ministryPending).toBe(false);
    warn.mockRestore();
  });

  it('não assina o documento do ministério enquanto o acesso está checking (aguardando o claim)', async () => {
    const gateway = setup();
    gateway.claims = NONE;
    gateway.refreshToken = vi.fn(() => new Promise<void>(() => undefined));
    const onMinistry = vi.spyOn(gateway, 'onMinistry');
    await enter(gateway);
    await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
    // Vínculo sem claim e refresh pendente: "checking" (aguardando o claim), nunca granted.
    expect(read().access).toBe('checking');
    expect(onMinistry).not.toHaveBeenCalled();
  });

  describe('promoção, ministério e saída', () => {
    it('promoção a admin de ministério: renova o token até canUploadSong chegar', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      gateway.nextClaims = { appAdmin: false, hasMinistry: true, canUploadSong: true };
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      expect(gateway.refreshToken).not.toHaveBeenCalled();
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'admin' }]));
      expect(gateway.refreshToken).toHaveBeenCalledTimes(1);
      expect(read().canUploadSong).toBe(true);
    });

    it('documento do ministério ausente: ministryFailed e ministry null', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      act(() => gateway.emitMinistry(null));
      expect(read().ministryFailed).toBe(true);
      expect(read().ministryMissing).toBe(true);
      expect(read().ministry).toBeNull();
    });

    it('erro de leitura não é documento ausente', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      act(() => gateway.failMinistry());
      expect(read().ministryFailed).toBe(true);
      expect(read().ministryMissing).toBe(false);
    });

    it('outro usuário com o mesmo ministério: ministryFailed falso até o documento chegar', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      act(() => gateway.failMinistry());
      expect(read().ministryFailed).toBe(true);
      // Sai e entra outra pessoa com o mesmo ministério: o erro anterior não pode aparecer.
      act(() => gateway.emitUser(null));
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      await act(async () => gateway.emitUser({ ...testUser, uid: 'u2' }));
      await act(async () => gateway.emitProfile({ appAdmin: false }));
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      expect(read().ministryFailed).toBe(false);
      act(() => gateway.emitMinistry({ name: 'Haja Luz', city: 'São Paulo' }));
      expect(read().ministryFailed).toBe(false);
      expect(read().ministry).toEqual(expect.objectContaining({ id: 'hajaluz', name: 'Haja Luz' }));
    });

    it('removida com claim antigo: bloqueada, sem erro, e apaga o cache uma vez', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      gateway.nextClaims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      act(() => gateway.emitMinistry({ name: 'Haja Luz', city: 'São Paulo' }));
      await act(async () => gateway.emitMemberships([]));
      await act(async () => undefined);
      expect(read().access).toBe('blocked');
      expect(read().accessFailed).toBe(false);
      expect(read().ministryFailed).toBe(false);
      expect(gateway.forgetLocalData).toHaveBeenCalledTimes(1);
      expect(gateway.forgetLocalData).toHaveBeenCalledWith('Haja Luz');
    });

    it('admin da app sem vínculo com claim divergente: sem erro, libera depois do refresh', async () => {
      const gateway = setup();
      gateway.claims = NONE;
      gateway.nextClaims = { appAdmin: true, hasMinistry: false, canUploadSong: true };
      await enter(gateway, true);
      await act(async () => gateway.emitMemberships([]));
      expect(gateway.refreshToken).toHaveBeenCalledTimes(1);
      expect(read().access).toBe('granted');
      expect(read().accessFailed).toBe(false);
      expect(read().ministryFailed).toBe(false);
    });

    it('promovido a admin sem o claim canUploadSong: sem erro de ministério', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      gateway.nextClaims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'admin' }]));
      expect(read().accessFailed).toBe(false);
      expect(read().ministryFailed).toBe(false);
      expect(read().access).toBe('granted');
    });

    it('admin da app que é membro: ministryPending até o documento chegar, e ministry depois', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: true, hasMinistry: true, canUploadSong: true };
      await enter(gateway, true);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'admin' }]));
      expect(read().ministryPending).toBe(true);
      expect(read().ministry).toBeNull();
      expect(read().ministryFailed).toBe(false);
      act(() => gateway.emitMinistry({ name: 'Haja Luz', city: 'São Paulo' }));
      expect(read().ministryPending).toBe(false);
      expect(read().ministry).toEqual({
        id: 'hajaluz',
        name: 'Haja Luz',
        city: 'São Paulo',
        role: 'admin',
      });
    });

    it('admin da app: ministryPending enquanto os vínculos não chegam, e falso se a lista vier vazia', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: true, hasMinistry: false, canUploadSong: true };
      await enter(gateway, true);
      expect(read().access).toBe('granted');
      expect(read().ministryPending).toBe(true);
      expect(read().ministry).toBeNull();
      await act(async () => gateway.emitMemberships([]));
      expect(read().ministryPending).toBe(false);
      expect(read().ministry).toBeNull();
      expect(read().ministryFailed).toBe(false);
    });

    it('vínculo com falha no documento: ministryPending falso', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      expect(read().ministryPending).toBe(true);
      act(() => gateway.failMinistry());
      expect(read().ministryPending).toBe(false);
      expect(read().ministryFailed).toBe(true);
    });

    it('erro ao ler o ministério: ministryFailed; carregando não é falha', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      expect(read().ministryFailed).toBe(false);
      act(() => gateway.failMinistry());
      expect(read().ministryFailed).toBe(true);
    });

    it('sair não apaga o cache pelo vínculo (só a remoção apaga)', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      act(() => gateway.emitMinistry({ name: 'Haja Luz', city: 'São Paulo' }));
      fireEvent.click(screen.getByText('out'));
      expect(gateway.signOut).toHaveBeenCalledTimes(1);
      expect(gateway.forgetLocalData).not.toHaveBeenCalled();
    });
  });

  describe('atualização do token com espera crescente', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('getClaims de entrada que nunca resolve: depois do limite sai de checking para o estado de falha', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const gateway = setup();
      gateway.getClaims = () => new Promise(() => undefined);
      await enter(gateway);
      await act(async () => gateway.emitMemberships([]));
      expect(read().access).toBe('checking');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(CLAIM_READ_TIMEOUT_MS);
      });
      expect(read().access).toBe('blocked');
      warn.mockRestore();
    });

    it.each(['refreshToken', 'getClaims'] as const)(
      '%s que nunca resolve: depois do limite vira erro de acesso, não checking para sempre',
      async (method) => {
        const gateway = setup();
        gateway.claims = NONE;
        if (method === 'refreshToken') {
          gateway.refreshToken = vi.fn(() => new Promise<void>(() => undefined));
        } else {
          // A primeira leitura (ao entrar) responde; a da releitura nunca.
          let reads = 0;
          gateway.getClaims = () => {
            reads += 1;
            return reads === 1 ? Promise.resolve(NONE) : new Promise(() => undefined);
          };
        }
        await enter(gateway);
        await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
        expect(read().access).toBe('checking');
        await act(async () => {
          await vi.advanceTimersByTimeAsync(CLAIM_READ_TIMEOUT_MS);
        });
        expect(read().access).toBe('blocked');
        expect(read().accessFailed).toBe(true);
      },
    );

    it('8. claim que não chega: tenta de novo com espera crescente e para em 6 leituras', async () => {
      const gateway = setup();
      gateway.claims = NONE;
      gateway.nextClaims = NONE;
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      expect(gateway.refreshToken).toHaveBeenCalledTimes(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(gateway.refreshToken).toHaveBeenCalledTimes(2);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000 + 4000 + 8000 + 16000 + 60000);
      });
      expect(gateway.refreshToken).toHaveBeenCalledTimes(6);
    });

    it('aprovado cujo claim nunca chega: erro de acesso depois de 6 leituras', async () => {
      const gateway = setup();
      gateway.claims = NONE;
      gateway.nextClaims = NONE;
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(31000);
      });
      expect(gateway.refreshToken).toHaveBeenCalledTimes(6);
      expect(read().accessFailed).toBe(true);
      expect(read().access).toBe('blocked');
      expect(read().ministryFailed).toBe(false);
    });

    it('refreshToken que lança com vínculo: mesmo erro de acesso', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const gateway = setup();
      gateway.claims = NONE;
      gateway.refreshToken = vi.fn(() => Promise.reject(new Error('rede')));
      await enter(gateway);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      await act(async () => undefined);
      expect(read().accessFailed).toBe(true);
      expect(read().access).toBe('blocked');
      warn.mockRestore();
    });

    it('claim de appAdmin que não chega: bounded, sem erro de acesso', async () => {
      const gateway = setup();
      gateway.claims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      gateway.nextClaims = { appAdmin: false, hasMinistry: true, canUploadSong: false };
      await enter(gateway, true);
      await act(async () => gateway.emitMemberships([{ ministryId: 'hajaluz', role: 'member' }]));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(31000);
      });
      expect(gateway.refreshToken).toHaveBeenCalledTimes(6);
      expect(read().accessFailed).toBe(false);
      expect(read().ministryFailed).toBe(false);
    });
  });
});
