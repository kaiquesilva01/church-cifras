import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ announce: vi.fn(async () => 'sent'), opts: undefined as unknown }));

vi.mock('firebase-functions/v2/firestore', () => ({
  onDocumentCreated: (opts: unknown, handler: unknown) => {
    h.opts = opts;
    return handler;
  },
}));
vi.mock('./newAssignment', () => ({ announceAssignment: h.announce }));
vi.mock('./assignmentDeps', () => ({ createNewAssignmentDeps: () => ({}) }));

import { onAssignmentCreated } from './assignmentTrigger';

describe('onAssignmentCreated: fiação', () => {
  it('escuta a criação de atribuições em São Paulo, sem retry, e repassa evento e dados', async () => {
    expect(h.opts).toEqual({
      document: 'ministries/{ministryId}/schedules/{scheduleId}/assignments/{assignmentId}',
      region: 'southamerica-east1',
      retry: false,
    });
    const handler = onAssignmentCreated as unknown as (event: unknown) => Promise<unknown>;
    const data = { memberId: 'ana' };
    await handler({ id: 'e1', params: { ministryId: 'hajaluz' }, data: { data: () => data } });
    expect(h.announce).toHaveBeenCalledWith({}, 'e1', 'hajaluz', data);
  });
});
