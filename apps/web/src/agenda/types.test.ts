import { describe, expectTypeOf, it } from 'vitest';
import type {
  Assignment,
  AssignmentStatus,
  MemberRoles,
  Role,
  Schedule,
  Unavailability,
} from './types';

describe('tipos da agenda', () => {
  it('status de presença são exatamente pending, confirmed e absent', () => {
    expectTypeOf<AssignmentStatus>().toEqualTypeOf<'pending' | 'confirmed' | 'absent'>();
  });

  it('Role, Schedule e Unavailability têm id string e createdAt Date | null', () => {
    expectTypeOf<Role['id']>().toEqualTypeOf<string>();
    expectTypeOf<Role['createdAt']>().toEqualTypeOf<Date | null>();
    expectTypeOf<Schedule['id']>().toEqualTypeOf<string>();
    expectTypeOf<Schedule['date']>().toEqualTypeOf<string>();
    expectTypeOf<Schedule['time']>().toEqualTypeOf<string>();
    expectTypeOf<Unavailability['memberId']>().toEqualTypeOf<string>();
    expectTypeOf<Unavailability['reason']>().toEqualTypeOf<string | undefined>();
  });

  it('Assignment traz as cópias de ministryId, scheduleId e date; statusAt é opcional', () => {
    expectTypeOf<Assignment['ministryId']>().toEqualTypeOf<string>();
    expectTypeOf<Assignment['scheduleId']>().toEqualTypeOf<string>();
    expectTypeOf<Assignment['date']>().toEqualTypeOf<string>();
    expectTypeOf<Assignment['status']>().toEqualTypeOf<AssignmentStatus>();
    expectTypeOf<Assignment['statusAt']>().toEqualTypeOf<Date | undefined>();
  });

  it('documentos novos têm createdBy: string (uid de quem criou)', () => {
    expectTypeOf<Role['createdBy']>().toEqualTypeOf<string>();
    expectTypeOf<Unavailability['createdBy']>().toEqualTypeOf<string>();
    expectTypeOf<Schedule['createdBy']>().toEqualTypeOf<string>();
    expectTypeOf<Assignment['createdBy']>().toEqualTypeOf<string>();
  });

  it('MemberRoles guarda a lista de ids de função', () => {
    expectTypeOf<MemberRoles['roles']>().toEqualTypeOf<string[]>();
  });
});
