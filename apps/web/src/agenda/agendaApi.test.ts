import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  deleteDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { createAgendaApi } from './agendaApi';

const { batches, commitResults } = vi.hoisted(() => ({
  batches: [] as Array<Record<'set' | 'delete' | 'commit', ReturnType<typeof vi.fn>>>,
  commitResults: [] as Array<Promise<void>>,
}));

// Caminhos como objetos `{ path }`, para afirmar o caminho exato sem o SDK real.
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  // Só a coleção: id automático, como no SDK.
  collectionGroup: vi.fn((_db: unknown, id: string) => ({ group: id })),
  doc: vi.fn((parent: { path?: string }, ...segments: string[]) =>
    segments.length === 0
      ? { id: 'auto-id', path: `${parent.path}/auto-id` }
      : { path: segments.join('/') },
  ),
  query: vi.fn((ref: unknown, ...constraints: unknown[]) => ({ ref, constraints })),
  where: vi.fn((field: string, op: string, value: unknown) => ({ field, op, value })),
  getDocFromServer: vi.fn(),
  getDocs: vi.fn(),
  getDocsFromServer: vi.fn(),
  onSnapshot: vi.fn(),
  setDoc: vi.fn(async () => undefined),
  deleteDoc: vi.fn(async () => undefined),
  updateDoc: vi.fn(async () => undefined),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
  deleteField: vi.fn(() => 'DELETE_FIELD'),
  writeBatch: vi.fn(() => {
    const batch = {
      set: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      commit: vi.fn(() => commitResults.shift() ?? Promise.resolve()),
    };
    batches.push(batch);
    return batch;
  }),
}));

const db = {} as never;
const api = () => createAgendaApi({ db });
const snap = (docs: Array<{ id: string; data: Record<string, unknown> }>) =>
  ({ docs: docs.map((d) => ({ id: d.id, data: () => d.data })) }) as never;

beforeEach(() => {
  vi.clearAllMocks();
  batches.length = 0;
  commitResults.length = 0;
});

describe('createAgendaApi', () => {
  const schedule = {
    title: 'Culto de domingo',
    date: '2026-12-27',
    time: '19:30',
    createdBy: 'uid-admin',
  };
  const schedulePath = 'ministries/hajaluz/schedules/auto-id';
  const bigTeam = Array.from({ length: 20 }, (_, i) => ({ memberId: `p${i}`, roleId: 'vocal' }));

  it('createScheduleWithAssignments grava a escala e as atribuições no mesmo lote', async () => {
    const id = await api().createScheduleWithAssignments('hajaluz', schedule, [
      { memberId: 'ana', roleId: 'vocal' },
    ]);
    expect(id).toBe('auto-id');
    expect(batches).toHaveLength(1);
    expect(batches[0]!.set).toHaveBeenCalledWith(expect.objectContaining({ path: schedulePath }), {
      ...schedule,
      createdAt: 'SERVER_TS',
    });
    expect(batches[0]!.set).toHaveBeenCalledWith(
      { path: `${schedulePath}/assignments/ana_vocal` },
      {
        memberId: 'ana',
        roleId: 'vocal',
        ministryId: 'hajaluz',
        scheduleId: 'auto-id',
        date: '2026-12-27',
        status: 'pending',
        createdBy: 'uid-admin',
        createdAt: 'SERVER_TS',
      },
    );
    expect(batches[0]!.commit).toHaveBeenCalledTimes(1);
  });

  it('createScheduleWithAssignments sem ninguém escalado grava só a escala', async () => {
    await api().createScheduleWithAssignments('hajaluz', schedule, []);
    expect(batches).toHaveLength(1);
    expect(batches[0]!.set).toHaveBeenCalledTimes(1);
  });

  it('equipe grande: a escala vai no primeiro lote e o resto nos seguintes', async () => {
    await api().createScheduleWithAssignments('hajaluz', schedule, bigTeam);
    expect(batches).toHaveLength(2);
    const sets = batches.flatMap((b) => b.set.mock.calls);
    expect(sets).toHaveLength(1 + bigTeam.length);
    expect(batches[1]!.set).not.toHaveBeenCalledWith(
      expect.objectContaining({ path: schedulePath }),
      expect.anything(),
    );
  });

  it('se um lote seguinte falha, desfaz a escala e as atribuições e repassa o erro', async () => {
    commitResults.push(Promise.resolve(), Promise.reject(new Error('negado')));
    await expect(api().createScheduleWithAssignments('hajaluz', schedule, bigTeam)).rejects.toThrow(
      'negado',
    );
    const undo = batches[2]!;
    expect(undo.delete).toHaveBeenCalledTimes(1 + bigTeam.length);
    expect(undo.delete).toHaveBeenCalledWith(expect.objectContaining({ path: schedulePath }));
    for (const { memberId } of bigTeam) {
      expect(undo.delete).toHaveBeenCalledWith({
        path: `${schedulePath}/assignments/${memberId}_vocal`,
      });
    }
    expect(undo.commit).toHaveBeenCalledTimes(1);
  });

  it('se o desfazer também falha, o erro repassado é o original', async () => {
    commitResults.push(
      Promise.resolve(),
      Promise.reject(new Error('negado')),
      Promise.reject(new Error('desfazer')),
    );
    await expect(api().createScheduleWithAssignments('hajaluz', schedule, bigTeam)).rejects.toThrow(
      'negado',
    );
  });

  it('se o primeiro lote falha, não há o que desfazer', async () => {
    commitResults.push(Promise.reject(new Error('negado')));
    await expect(api().createScheduleWithAssignments('hajaluz', schedule, bigTeam)).rejects.toThrow(
      'negado',
    );
    expect(batches).toHaveLength(1);
  });

  it('listUnavailabilityOn filtra pela data e lê do servidor, não do cache', async () => {
    vi.mocked(getDocsFromServer).mockResolvedValueOnce(
      snap([
        {
          id: 'ana_2026-12-27',
          data: { memberId: 'ana', date: '2026-12-27', reason: 'Viagem', createdBy: 'ana' },
        },
      ]),
    );
    const items = await api().listUnavailabilityOn('hajaluz', '2026-12-27');
    expect(where).toHaveBeenCalledWith('date', '==', '2026-12-27');
    expect(items).toMatchObject([{ memberId: 'ana', reason: 'Viagem' }]);
  });

  it('listAllUnavailability traz a de todos, por data crescente', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce(
      snap([
        { id: 'bia_2027-01-10', data: { memberId: 'bia', date: '2027-01-10' } },
        { id: 'ana_2026-12-21', data: { memberId: 'ana', date: '2026-12-21' } },
      ]),
    );
    const items = await api().listAllUnavailability('hajaluz');
    expect(where).not.toHaveBeenCalled();
    expect(items.map((i) => i.memberId)).toEqual(['ana', 'bia']);
  });

  it('listSchedules ordena por data e horário; campos ausentes viram texto vazio', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce(
      snap([
        {
          id: 's2',
          data: { title: 'Ensaio', date: '2026-12-24', time: '19:00', createdBy: 'u' },
        },
        {
          id: 's1',
          data: { title: 'Culto de domingo', date: '2026-12-27', time: '19:30', createdBy: 'u' },
        },
        { id: 's3', data: { title: 'Sem hora', date: '2026-12-24', createdBy: 'u' } },
      ]),
    );
    const schedules = await api().listSchedules('hajaluz');
    expect(schedules.map((s) => s.id)).toEqual(['s3', 's2', 's1']);
    expect(schedules[0]).toMatchObject({ id: 's3', time: '' });
    expect(schedules[2]).toMatchObject({ id: 's1', title: 'Culto de domingo', createdAt: null });
  });

  it('createRole grava só as chaves que as Rules aceitam, com createdAt do servidor', async () => {
    await api().createRole('hajaluz', {
      id: 'backing-vocal',
      name: 'Backing Vocal',
      section: 'voz',
      icon: 'microfone',
      createdBy: 'uid-admin',
    });
    expect(setDoc).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/roles/backing-vocal' },
      {
        name: 'Backing Vocal',
        section: 'voz',
        icon: 'microfone',
        createdBy: 'uid-admin',
        createdAt: 'SERVER_TS',
      },
    );
  });

  it('updateRoleLook muda só a seção e o ícone', async () => {
    await api().updateRoleLook('hajaluz', 'guitarra', { section: 'banda', icon: 'violao' });
    expect(updateDoc).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/roles/guitarra' },
      { section: 'banda', icon: 'violao' },
    );
  });

  it('listRoles lê seção e ícone; valor desconhecido é ignorado', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce(
      snap([
        { id: 'a', data: { name: 'A', createdBy: 'u', section: 'voz', icon: 'coroa' } },
        { id: 'b', data: { name: 'B', createdBy: 'u', section: 'palco', icon: 'toString' } },
      ]),
    );
    const [a, b] = await api().listRoles('hajaluz');
    expect(a).toMatchObject({ section: 'voz', icon: 'coroa' });
    expect(b?.section).toBeUndefined();
    expect(b?.icon).toBeUndefined();
  });

  it('deleteRole apaga o documento da função', async () => {
    await api().deleteRole('hajaluz', 'guitarra');
    expect(deleteDoc).toHaveBeenCalledWith({ path: 'ministries/hajaluz/roles/guitarra' });
  });

  it('setMemberRoles atualiza só o campo roles do membro', async () => {
    await api().setMemberRoles('hajaluz', 'ana', ['guitarra', 'backing-vocal']);
    expect(updateDoc).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/members/ana' },
      { roles: ['guitarra', 'backing-vocal'] },
    );
  });

  it('listRoles ordena por nome em pt-BR e aceita createdAt ausente', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce(
      snap([
        { id: 'sonoplastia', data: { name: 'Sonoplastia', createdBy: 'u' } },
        { id: 'backing-vocal', data: { name: 'Backing Vocal', createdBy: 'u' } },
      ]),
    );
    const roles = await api().listRoles('hajaluz');
    expect(roles.map((r) => r.id)).toEqual(['backing-vocal', 'sonoplastia']);
    expect(roles[0]?.createdAt).toBeNull();
  });

  it('listMembers devolve roles como lista de texto; campo ausente vira []', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce(
      snap([
        { id: 'ana', data: { displayName: 'Ana', roles: ['guitarra', 7] } },
        { id: 'bruno', data: { displayName: 'Bruno' } },
      ]),
    );
    const members = await api().listMembers('hajaluz');
    expect(members.find((m) => m.uid === 'ana')?.roles).toEqual(['guitarra']);
    expect(members.find((m) => m.uid === 'bruno')?.roles).toEqual([]);
  });

  it('saveUnavailability grava, muda o motivo e tira datas num lote só', async () => {
    await api().saveUnavailability('hajaluz', 'ana', {
      add: ['2026-12-22'],
      update: ['2026-12-21'],
      remove: ['2026-12-20'],
      reason: 'Viagem',
    });
    const [batch] = batches as unknown as Array<Record<string, ReturnType<typeof vi.fn>>>;
    const ref = (date: string) => ({ path: `ministries/hajaluz/unavailability/ana_${date}` });
    expect(batch?.delete).toHaveBeenCalledWith(ref('2026-12-20'));
    expect(batch?.update).toHaveBeenCalledWith(ref('2026-12-21'), { reason: 'Viagem' });
    expect(batch?.set).toHaveBeenCalledWith(ref('2026-12-22'), {
      memberId: 'ana',
      date: '2026-12-22',
      createdBy: 'ana',
      createdAt: 'SERVER_TS',
      reason: 'Viagem',
    });
    expect(batch?.commit).toHaveBeenCalledTimes(1);
  });

  it('saveUnavailability para outra pessoa grava quem registrou', async () => {
    await api().saveUnavailability('hajaluz', 'bia', { add: ['2026-12-22'], createdBy: 'ana' });
    const [batch] = batches as unknown as Array<Record<string, ReturnType<typeof vi.fn>>>;
    expect(batch?.set).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/unavailability/bia_2026-12-22' },
      { memberId: 'bia', date: '2026-12-22', createdBy: 'ana', createdAt: 'SERVER_TS' },
    );
  });

  it('saveUnavailability sem motivo: não grava a chave reason e a apaga de quem tinha', async () => {
    await api().saveUnavailability('hajaluz', 'ana', {
      add: ['2026-12-22'],
      update: ['2026-12-21'],
      reason: '',
    });
    const [batch] = batches as unknown as Array<Record<string, ReturnType<typeof vi.fn>>>;
    expect(batch?.set?.mock.calls[0]?.[1]).not.toHaveProperty('reason');
    expect(batch?.update?.mock.calls[0]?.[1]).toEqual({ reason: 'DELETE_FIELD' });
  });

  it('listUnavailability filtra por memberId e ordena por data crescente', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce(
      snap([
        { id: 'ana_2027-01-10', data: { memberId: 'ana', date: '2027-01-10', createdBy: 'ana' } },
        {
          id: 'ana_2026-12-21',
          data: { memberId: 'ana', date: '2026-12-21', reason: 'Viagem', createdBy: 'ana' },
        },
      ]),
    );
    const items = await api().listUnavailability('hajaluz', 'ana');
    expect(where).toHaveBeenCalledWith('memberId', '==', 'ana');
    expect(items.map((i) => i.date)).toEqual(['2026-12-21', '2027-01-10']);
    expect(items[0]).toMatchObject({ id: 'ana_2026-12-21', reason: 'Viagem', memberId: 'ana' });
    expect(items[1]).not.toHaveProperty('reason');
  });

  const S1 = 'ministries/hajaluz/schedules/s1';

  it('getSchedule lê a escala; documento inexistente vira null', async () => {
    vi.mocked(getDocFromServer).mockResolvedValueOnce({
      id: 's1',
      exists: () => true,
      data: () => schedule,
    } as never);
    expect(await api().getSchedule('hajaluz', 's1')).toMatchObject({ id: 's1', ...schedule });
    expect(getDocFromServer).toHaveBeenCalledWith({ path: S1 });
    vi.mocked(getDocFromServer).mockResolvedValueOnce({ exists: () => false } as never);
    expect(await api().getSchedule('hajaluz', 's1')).toBeNull();
  });

  it('listAssignments devolve pessoa, função e presença de cada atribuição', async () => {
    vi.mocked(getDocsFromServer).mockResolvedValueOnce(
      snap([{ id: 'ana_vocal', data: { memberId: 'ana', roleId: 'vocal', status: 'pending' } }]),
    );
    expect(await api().listAssignments('hajaluz', 's1')).toEqual([
      { memberId: 'ana', roleId: 'vocal', status: 'pending' },
    ]);
    expect(getDocsFromServer).toHaveBeenCalledWith({ path: `${S1}/assignments` });
  });

  it('listMyAssignments consulta o grupo só da pessoa, no ministério, a partir da data', async () => {
    vi.mocked(getDocsFromServer).mockResolvedValueOnce(
      snap([
        {
          id: 'ana_vocal',
          data: { memberId: 'ana', roleId: 'vocal', scheduleId: 's1', status: 'confirmed' },
        },
      ]),
    );
    expect(await api().listMyAssignments('hajaluz', 'ana', '2026-12-30')).toEqual([
      { memberId: 'ana', roleId: 'vocal', scheduleId: 's1', status: 'confirmed' },
    ]);
    expect(getDocsFromServer).toHaveBeenCalledWith({
      ref: { group: 'assignments' },
      constraints: [
        { field: 'memberId', op: '==', value: 'ana' },
        { field: 'ministryId', op: '==', value: 'hajaluz' },
        { field: 'date', op: '>=', value: '2026-12-30' },
      ],
    });
  });

  it('watchMyAssignments ouve a mesma consulta e repassa o encerramento', () => {
    const stop = vi.fn();
    const onError = vi.fn();
    const onChange = vi.fn();
    vi.mocked(onSnapshot).mockReturnValueOnce(stop as never);
    expect(api().watchMyAssignments('hajaluz', 'ana', '2026-12-30', onChange, onError)).toBe(stop);
    const [ref, next, fail] = vi.mocked(onSnapshot).mock.calls[0] as unknown as [
      unknown,
      (s: unknown) => void,
      unknown,
    ];
    expect(ref).toEqual({
      ref: { group: 'assignments' },
      constraints: [
        { field: 'memberId', op: '==', value: 'ana' },
        { field: 'ministryId', op: '==', value: 'hajaluz' },
        { field: 'date', op: '>=', value: '2026-12-30' },
      ],
    });
    expect(fail).toBe(onError);
    next(snap([{ id: 'ana_vocal', data: { memberId: 'ana', roleId: 'vocal', scheduleId: 's1' } }]));
    expect(onChange).toHaveBeenCalledWith([
      { memberId: 'ana', roleId: 'vocal', scheduleId: 's1', status: 'pending' },
    ]);
  });

  it('respondAssignment grava só a resposta e o tempo do servidor, como a Rule exige', async () => {
    await api().respondAssignment('hajaluz', 's1', { memberId: 'ana', roleId: 'vocal' }, 'absent');
    expect(updateDoc).toHaveBeenCalledWith(
      { path: `${S1}/assignments/ana_vocal` },
      { status: 'absent', statusAt: 'SERVER_TS' },
    );
  });

  it('na tela da escala, funções e membros também vêm do servidor: sem conexão, dá erro', async () => {
    vi.mocked(getDocsFromServer).mockRejectedValueOnce(new Error('rede'));
    await expect(api().listRoles('hajaluz', 'server')).rejects.toThrow('rede');
    vi.mocked(getDocsFromServer).mockRejectedValueOnce(new Error('rede'));
    await expect(api().listMembers('hajaluz', 'server')).rejects.toThrow('rede');
  });

  it('addAssignment grava pendente, com as cópias da escala que a Rule confere', async () => {
    await api().addAssignment('hajaluz', { id: 's1', date: '2026-12-27' }, 'uid-admin', {
      memberId: 'ana',
      roleId: 'vocal',
    });
    expect(setDoc).toHaveBeenCalledWith(
      { path: `${S1}/assignments/ana_vocal` },
      {
        memberId: 'ana',
        roleId: 'vocal',
        ministryId: 'hajaluz',
        scheduleId: 's1',
        date: '2026-12-27',
        status: 'pending',
        createdBy: 'uid-admin',
        createdAt: 'SERVER_TS',
      },
    );
  });

  it('removeAssignment apaga só aquele par', async () => {
    await api().removeAssignment('hajaluz', 's1', { memberId: 'ana', roleId: 'vocal' });
    expect(deleteDoc).toHaveBeenCalledTimes(1);
    expect(deleteDoc).toHaveBeenCalledWith({ path: `${S1}/assignments/ana_vocal` });
  });

  const refs = (...ids: string[]) =>
    ({ docs: ids.map((id) => ({ ref: { path: `${S1}/assignments/${id}` } })) }) as never;

  it('deleteSchedule lê a equipe do servidor e apaga tudo num lote só', async () => {
    vi.mocked(getDocsFromServer)
      .mockResolvedValueOnce(refs('ana_vocal', 'bia_vocal'))
      .mockResolvedValue(refs());
    await api().deleteSchedule('hajaluz', 's1');
    expect(batches).toHaveLength(1);
    expect(batches[0]!.delete.mock.calls.map(([ref]) => ref.path)).toEqual([
      S1,
      `${S1}/assignments/ana_vocal`,
      `${S1}/assignments/bia_vocal`,
    ]);
    expect(getDocs).not.toHaveBeenCalled();
  });

  it('deleteSchedule apaga também quem outro admin escalou durante a exclusão', async () => {
    vi.mocked(getDocsFromServer)
      .mockResolvedValueOnce(refs('ana_vocal'))
      .mockResolvedValueOnce(refs())
      .mockResolvedValueOnce(refs('caio_vocal'))
      .mockResolvedValueOnce(refs());
    await api().deleteSchedule('hajaluz', 's1');
    expect(batches).toHaveLength(2);
    expect(batches[1]!.delete.mock.calls.map(([ref]) => ref.path)).toEqual([
      `${S1}/assignments/caio_vocal`,
    ]);
  });

  it('deleteSchedule: com a escala já apagada, a falha da segunda leitura não vira erro', async () => {
    vi.mocked(getDocsFromServer)
      .mockResolvedValueOnce(refs())
      .mockResolvedValueOnce(refs())
      .mockRejectedValue(new Error('rede'));
    await expect(api().deleteSchedule('hajaluz', 's1')).resolves.toBeUndefined();
  });

  it('deleteSchedule apaga no mesmo lote o repertório ligado, achado pelo scheduleId', async () => {
    const setlist = { docs: [{ ref: { path: 'ministries/hajaluz/setlists/r1' } }] } as never;
    vi.mocked(getDocsFromServer)
      .mockResolvedValueOnce(refs('ana_vocal'))
      .mockResolvedValueOnce(setlist)
      .mockResolvedValue(refs());
    await api().deleteSchedule('hajaluz', 's1');
    expect(vi.mocked(getDocsFromServer).mock.calls[1]![0]).toEqual({
      ref: expect.objectContaining({ path: 'ministries/hajaluz/setlists' }),
      constraints: [{ field: 'scheduleId', op: '==', value: 's1' }],
    });
    expect(batches).toHaveLength(1);
    expect(batches[0]!.delete.mock.calls.map(([ref]) => ref.path)).toEqual([
      S1,
      `${S1}/assignments/ana_vocal`,
      'ministries/hajaluz/setlists/r1',
    ]);
  });

  it('deleteSchedule: sem ler a equipe, não apaga nada', async () => {
    vi.mocked(getDocsFromServer).mockRejectedValue(new Error('rede'));
    await expect(api().deleteSchedule('hajaluz', 's1')).rejects.toThrow('rede');
    expect(batches).toHaveLength(0);
  });
});
