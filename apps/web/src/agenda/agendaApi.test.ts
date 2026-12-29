import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { createAgendaApi } from './agendaApi';

// Caminhos como objetos `{ path }`, para afirmar o caminho exato sem o SDK real.
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  getDocs: vi.fn(),
  setDoc: vi.fn(async () => undefined),
  deleteDoc: vi.fn(async () => undefined),
  updateDoc: vi.fn(async () => undefined),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
}));

const db = {} as never;
const api = () => createAgendaApi({ db });
const snap = (docs: Array<{ id: string; data: Record<string, unknown> }>) =>
  ({ docs: docs.map((d) => ({ id: d.id, data: () => d.data })) }) as never;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createAgendaApi', () => {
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
});
