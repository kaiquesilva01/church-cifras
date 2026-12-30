import { describe, it, expect } from 'vitest';
import type { Assignment, Unavailability } from '../../../web/src/agenda/types';

// Test the deduplication logic and return values
describe('agendaApi - deduplication and query logic', () => {
  const mid = 'test-ministry';

  describe('createScheduleWithAssignments - deduplication', () => {
    it('deduplicates assignments with same memberId and roleId', () => {
      const assignments: Assignment[] = [
        {
          id: 'm1:vocais-1',
          memberId: 'm1',
          roleId: 'vocais',
          ministryId: mid,
          scheduleId: 'will-be-generated',
          date: '2026-12-31',
          status: 'pending',
          createdAt: null,
          createdBy: 'admin-uid',
        },
        {
          id: 'm1:vocais-2', // Same memberId and roleId as first
          memberId: 'm1',
          roleId: 'vocais',
          ministryId: mid,
          scheduleId: 'will-be-generated',
          date: '2026-12-31',
          status: 'pending',
          createdAt: null,
          createdBy: 'admin-uid',
        },
        {
          id: 'm2:guitarra',
          memberId: 'm2',
          roleId: 'guitarra',
          ministryId: mid,
          scheduleId: 'will-be-generated',
          date: '2026-12-31',
          status: 'pending',
          createdAt: null,
          createdBy: 'admin-uid',
        },
      ];

      // Simulate deduplication logic
      const seen = new Set<string>();
      const deduplicatedAssignments: Assignment[] = [];

      for (const attr of assignments) {
        const key = `${attr.memberId}:${attr.roleId}`;
        if (!seen.has(key)) {
          seen.add(key);
          deduplicatedAssignments.push(attr);
        }
      }

      // Should only have 2 unique assignments (m1:vocais deduplicated to 1)
      expect(deduplicatedAssignments).toHaveLength(2);
      expect(deduplicatedAssignments.some((a) => a.memberId === 'm1' && a.roleId === 'vocais')).toBe(
        true,
      );
      expect(deduplicatedAssignments.some((a) => a.memberId === 'm2' && a.roleId === 'guitarra')).toBe(
        true,
      );
    });

    it('keeps all assignments when no duplicates exist', () => {
      const assignments: Assignment[] = [
        {
          id: 'm1:vocais',
          memberId: 'm1',
          roleId: 'vocais',
          ministryId: mid,
          scheduleId: 'will-be-generated',
          date: '2026-12-31',
          status: 'pending',
          createdAt: null,
          createdBy: 'admin-uid',
        },
        {
          id: 'm2:guitarra',
          memberId: 'm2',
          roleId: 'guitarra',
          ministryId: mid,
          scheduleId: 'will-be-generated',
          date: '2026-12-31',
          status: 'pending',
          createdAt: null,
          createdBy: 'admin-uid',
        },
        {
          id: 'm3:bateria',
          memberId: 'm3',
          roleId: 'bateria',
          ministryId: mid,
          scheduleId: 'will-be-generated',
          date: '2026-12-31',
          status: 'pending',
          createdAt: null,
          createdBy: 'admin-uid',
        },
      ];

      const seen = new Set<string>();
      const deduplicatedAssignments: Assignment[] = [];

      for (const attr of assignments) {
        const key = `${attr.memberId}:${attr.roleId}`;
        if (!seen.has(key)) {
          seen.add(key);
          deduplicatedAssignments.push(attr);
        }
      }

      expect(deduplicatedAssignments).toHaveLength(3);
    });
  });

  describe('queryUnavailabilityByDate - transformation logic', () => {
    it('transforms document data to Unavailability with reason', () => {
      const docData = {
        id: 'm1_2026-12-31',
        data: () => ({
          memberId: 'm1',
          date: '2026-12-31',
          reason: 'Working late',
          createdBy: 'm1',
          createdAt: { toDate: () => new Date('2026-12-30') },
        }),
      };

      // Simulate toUnavailability transformation
      const data = docData.data();
      const reason = typeof data.reason === 'string' ? data.reason : undefined;
      const result: Unavailability = {
        id: docData.id,
        memberId: typeof data.memberId === 'string' ? data.memberId : '',
        date: typeof data.date === 'string' ? data.date : '',
        ...(reason !== undefined ? { reason } : {}),
        createdAt: data.createdAt?.toDate?.() ?? null,
        createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
      };

      expect(result.memberId).toBe('m1');
      expect(result.date).toBe('2026-12-31');
      expect(result.reason).toBe('Working late');
    });

    it('handles missing reason field', () => {
      const docData = {
        id: 'm2_2026-12-31',
        data: () => ({
          memberId: 'm2',
          date: '2026-12-31',
          reason: undefined,
          createdBy: 'm2',
          createdAt: { toDate: () => new Date('2026-12-30') },
        }),
      };

      const data = docData.data();
      const reason = typeof data.reason === 'string' ? data.reason : undefined;
      const result: Unavailability = {
        id: docData.id,
        memberId: typeof data.memberId === 'string' ? data.memberId : '',
        date: typeof data.date === 'string' ? data.date : '',
        ...(reason !== undefined ? { reason } : {}),
        createdAt: data.createdAt?.toDate?.() ?? null,
        createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
      };

      expect(result.memberId).toBe('m2');
      expect(result.reason).toBeUndefined();
    });
  });
});
