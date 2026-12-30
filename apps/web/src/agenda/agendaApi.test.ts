import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addDoc, deleteDoc, getDocs, setDoc, updateDoc, where } from 'firebase/firestore';
import { createAgendaApi } from './agendaApi';

// Caminhos como objetos `{ path }`, para afirmar o caminho exato sem o SDK real.
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  query: vi.fn((ref: unknown, ...constraints: unknown[]) => ({ ref, constraints })),
  where: vi.fn((field: string, op: string, value: unknown) => ({ field, op, value })),
  addDoc: vi.fn(async () => ({ id: 'auto-id' })),
  getDocs: vi.fn(),
  setDoc: vi.fn(async () => undefined),
  deleteDoc: vi.fn(async () => undefined),
  updateDoc: vi.fn(async () => undefined),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
}));

const db = {} as never;
const loadFunctions = vi.fn() as never;
const api = () => createAgendaApi({ db, loadFunctions });
const snap = (docs: Array<{ id: string; data: Record<string, unknown> }>) =>
  ({ docs: docs.map((d) => ({ id: d.id, data: () => d.data })) }) as never;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createAgendaApi', () => {
  it('createSchedule grava título, data, horário, createdBy e createdAt do servidor, em id automático', async () => {
    await api().createSchedule('hajaluz', {
      title: 'Culto de domingo',
      date: '2026-12-27',
      time: '19:30',
      createdBy: 'uid-admin',
    });
    expect(addDoc).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/schedules' },
      {
        title: 'Culto de domingo',
        date: '2026-12-27',
        time: '19:30',
        createdBy: 'uid-admin',
        createdAt: 'SERVER_TS',
      },
    );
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

  it('createRole grava só as três chaves que as Rules aceitam, com createdAt do servidor', async () => {
    await api().createRole('hajaluz', {
      id: 'backing-vocal',
      name: 'Backing Vocal',
      createdBy: 'uid-admin',
    });
    expect(setDoc).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/roles/backing-vocal' },
      { name: 'Backing Vocal', createdBy: 'uid-admin', createdAt: 'SERVER_TS' },
    );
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

  it('createUnavailability grava memberId, date, createdBy = memberId e createdAt do servidor', async () => {
    await api().createUnavailability('hajaluz', {
      id: 'ana_2026-12-21',
      memberId: 'ana',
      date: '2026-12-21',
      reason: 'Viagem',
    });
    expect(setDoc).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/unavailability/ana_2026-12-21' },
      {
        memberId: 'ana',
        date: '2026-12-21',
        createdBy: 'ana',
        createdAt: 'SERVER_TS',
        reason: 'Viagem',
      },
    );
  });

  it('createUnavailability sem motivo não grava a chave reason', async () => {
    await api().createUnavailability('hajaluz', {
      id: 'ana_2026-12-21',
      memberId: 'ana',
      date: '2026-12-21',
    });
    const payload = vi.mocked(setDoc).mock.calls[0]?.[1] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('reason');
  });

  it('deleteUnavailability apaga o documento pelo id', async () => {
    await api().deleteUnavailability('hajaluz', 'ana_2026-12-21');
    expect(deleteDoc).toHaveBeenCalledWith({
      path: 'ministries/hajaluz/unavailability/ana_2026-12-21',
    });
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
});
