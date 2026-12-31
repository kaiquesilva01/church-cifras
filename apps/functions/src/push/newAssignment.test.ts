import { afterEach, describe, expect, it, vi } from 'vitest';
import { device, fakeDeps, FAKE_NOW, sentTokens, type FakeOptions } from './fakeDeps';
import { announceAssignment, SETTLE_MS, type NewAssignmentDeps } from './newAssignment';

const at = (seconds: number) => new Date(FAKE_NOW.getTime() - 20_000 + seconds * 1000);
const assignment = (extra: Record<string, unknown> = {}) => ({
  scheduleId: 's1',
  memberId: 'ana',
  roleId: 'baixo',
  ministryId: 'hajaluz',
  date: '2026-11-22',
  status: 'pending',
  createdBy: 'adm',
  createdAt: at(0),
  ...extra,
});
const people: FakeOptions = {
  devices: [device('t-ana', 'ana'), device('t-bia', 'bia'), device('t-ana-teste', 'ana', 'teste')],
  ministries: { ana: ['hajaluz'], bia: ['hajaluz'] },
};

function setup(stored: unknown[], fake: FakeOptions = people) {
  const { deps, calls } = fakeDeps(fake);
  const markers = new Map<string, Record<string, unknown>>();
  const listAssignmentsOf = vi.fn(async () => stored);
  const wait = vi.fn(async () => undefined);
  const all: NewAssignmentDeps = {
    ...deps,
    claimMarker: async (id, data) => {
      if (markers.has(id)) return 'exists';
      markers.set(id, data);
      return 'created';
    },
    listAssignmentsOf,
    getSchedule: async () => ({ title: 'Culto de domingo', time: '19:30' }),
    listRoleNames: async () =>
      new Map([
        ['baixo', 'Baixista'],
        ['vocal', 'Vocal'],
      ]),
    wait,
  };
  const announce = (data: unknown) => announceAssignment(all, 'hajaluz', data);
  return { all, announce, calls, markers, listAssignmentsOf, wait };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('announceAssignment', () => {
  it('avisa só a pessoa escalada, com função, escala, dia e hora', async () => {
    const { announce, calls, markers, listAssignmentsOf, wait } = setup([assignment()]);
    expect(await announce(assignment())).toBe('sent');
    expect(wait).toHaveBeenCalledWith(SETTLE_MS);
    expect(listAssignmentsOf).toHaveBeenCalledWith('hajaluz', 'ana', '2026-11-21');
    expect(sentTokens(calls)).toEqual(['t-ana']);
    expect(calls[0]?.[0]?.message).toEqual({
      title: 'Você está na escala',
      body: 'Baixista · Culto de domingo · dom 22/11 às 19h30',
      link: 'https://louvor-hajaluz.web.app/agenda/s1',
      tag: 'escala-s1',
    });
    expect(markers.get(`escala_s1_ana_baixo_${at(0).getTime()}`)).toMatchObject({
      scheduleId: 's1',
      tipo: 'escala',
    });
  });

  it('replicar no mês: um aviso só, com todas as datas em ordem', async () => {
    const stored = [
      assignment({ scheduleId: 's3', date: '2026-12-06', createdAt: at(2) }),
      assignment(),
      assignment({ scheduleId: 's2', date: '2026-11-29', createdAt: at(1) }),
    ];
    const { announce, calls } = setup(stored);
    const results = [];
    for (const a of stored) results.push(await announce(a));
    expect(results).toEqual(['sent', 'grouped', 'grouped']);
    expect(calls.flat()).toHaveLength(1);
    expect(calls[0]?.[0]?.message).toMatchObject({
      title: 'Você está em 3 escalas',
      body: 'dom 22/11, dom 29/11 e dom 06/12. Toque para responder.',
      link: 'https://louvor-hajaluz.web.app/agenda?aba=minha-escala',
    });
  });

  it('duas funções na mesma escala, gravadas no mesmo instante: um aviso com as duas', async () => {
    const stored = [assignment(), assignment({ roleId: 'vocal' })];
    const { announce, calls } = setup(stored);
    expect(await announce(stored[0])).toBe('grouped');
    expect(await announce(stored[1])).toBe('sent');
    expect(calls[0]?.[0]?.message.body).toBe(
      'Baixista e Vocal · Culto de domingo · dom 22/11 às 19h30',
    );
  });

  it('escala antiga sem resposta não entra no aviso da nova', async () => {
    const old = assignment({ scheduleId: 's0', createdAt: at(-3600) });
    const { announce, calls } = setup([old, assignment()]);
    await announce(assignment());
    expect(calls[0]?.[0]?.message.title).toBe('Você está na escala');
  });

  it.each([
    ['removida', []],
    ['já respondida', [assignment({ status: 'confirmed' })]],
    ['de função excluída', [assignment({ roleId: 'sumiu' })]],
  ])('%s durante a espera: não avisa', async (_name, stored) => {
    const { announce, calls } = setup(stored);
    const data = stored[0]?.roleId === 'sumiu' ? stored[0] : assignment();
    expect(await announce(data)).toBe('gone');
    expect(calls).toEqual([]);
  });

  it.each([
    ['removida', []],
    ['respondida', [assignment({ roleId: 'vocal', status: 'absent', createdAt: at(8) })]],
  ])('a mais nova %s durante a espera avisa pela anterior', async (_name, later) => {
    const second = assignment({ roleId: 'vocal', createdAt: at(8) });
    const { all, announce, calls } = setup([assignment(), second]);
    expect(await announce(assignment())).toBe('grouped');
    all.listAssignmentsOf = async () => [assignment(), ...later];
    expect(await announce(second)).toBe('sent');
    expect(calls.flat()).toHaveLength(1);
    expect(calls[0]?.[0]?.message.body).toContain('Baixista · Culto');
  });

  it('outra função na mesma escala, mais tarde: o aviso novo cita as duas', async () => {
    const second = assignment({ roleId: 'vocal', createdAt: at(30) });
    const { all, announce, calls } = setup([assignment()]);
    await announce(assignment());
    all.listAssignmentsOf = async () => [assignment(), second];
    expect(await announce(second)).toBe('sent');
    expect(calls.flat().map(({ message }) => message)).toMatchObject([
      { tag: 'escala-s1' },
      { tag: 'escala-s1', body: 'Baixista e Vocal · Culto de domingo · dom 22/11 às 19h30' },
    ]);
  });

  it('sobra de escala excluída não derruba o aviso das outras', async () => {
    const orphan = assignment({ scheduleId: 'excluida' });
    const next = assignment({ createdAt: at(1) });
    const { all, announce, calls } = setup([orphan, next]);
    all.getSchedule = async (_m, id) =>
      id === 'excluida' ? null : { title: 'Culto de domingo', time: '19:30' };
    expect(await announce(next)).toBe('sent');
    expect(calls[0]?.[0]?.message.title).toBe('Você está na escala');
  });

  it('falha ao ler a escala não gasta a marca: o próximo aviso recupera', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { all, announce, markers } = setup([assignment()]);
    const { getSchedule } = all;
    all.getSchedule = async () => {
      throw new Error('rede');
    };
    expect(await announce(assignment())).toBe('failed');
    expect(markers.size).toBe(0);
    all.getSchedule = getSchedule;
    expect(await announce(assignment())).toBe('sent');
  });

  it('removida e criada de novo: avisa a nova', async () => {
    const again = assignment({ createdAt: at(5) });
    const { announce, calls } = setup([again]);
    expect(await announce(assignment())).toBe('grouped');
    expect(await announce(again)).toBe('sent');
    expect(calls.flat()).toHaveLength(1);
  });

  it('escalas criadas uma a uma: cada aviso traz só o que ainda não foi avisado', async () => {
    const first = assignment();
    const second = assignment({ scheduleId: 's2', date: '2026-11-29', createdAt: at(30) });
    const { all, announce, calls } = setup([first]);
    await announce(first);
    all.listAssignmentsOf = async () => [first, second];
    await announce(second);
    expect(calls.flat().map(({ message }) => message.title)).toEqual([
      'Você está na escala',
      'Você está na escala',
    ]);
  });

  it('dois cultos no mesmo dia: a data aparece uma vez', async () => {
    const night = assignment({ scheduleId: 's2', createdAt: at(1) });
    const { announce, calls } = setup([assignment(), night]);
    await announce(night);
    expect(calls[0]?.[0]?.message).toMatchObject({
      title: 'Você está em 2 escalas',
      body: 'dom 22/11. Toque para responder.',
    });
  });

  it('quem se escala não recebe, e nem espera', async () => {
    const own = assignment({ createdBy: 'ana' });
    const { announce, calls, wait } = setup([own]);
    expect(await announce(own)).toBe('self');
    expect(wait).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('reentrega do mesmo evento não avisa de novo', async () => {
    const { announce, calls } = setup([assignment()]);
    await announce(assignment());
    expect(await announce(assignment())).toBe('already-announced');
    expect(calls.flat()).toHaveLength(1);
  });

  it('respeita o interruptor dos avisos', async () => {
    const { announce, calls } = setup([assignment()], { ...people, config: { enabled: false } });
    expect(await announce(assignment())).toBe('blocked');
    expect(calls).toEqual([]);
  });

  it('dado incompleto não avisa; escala excluída também não', async () => {
    const { all, announce } = setup([assignment()]);
    expect(await announce(undefined)).toBe('invalid');
    expect(await announce(assignment({ createdAt: null }))).toBe('invalid');
    all.getSchedule = async () => null;
    expect(await announce(assignment())).toBe('gone');
  });

  it('falha vira log sem dados da pessoa', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { all, announce } = setup([assignment()]);
    all.listAssignmentsOf = async () => {
      throw Object.assign(new Error('ana'), { code: 9 });
    };
    expect(await announce(assignment())).toBe('failed');
    expect(log).toHaveBeenCalledWith('push: falha ao avisar quem foi escalado', {
      scheduleId: 's1',
      code: 9,
    });
  });
});
