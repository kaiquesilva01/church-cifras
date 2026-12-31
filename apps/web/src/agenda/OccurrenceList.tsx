import type { MemberEntry } from './agendaApi';
import { memberLabel } from './memberLabel';
import type { Occurrence } from './replication';
import { shortDate } from './scheduleDate';

/** As datas replicadas, dizendo em cada uma quem ficou fora por estar indisponível. */
export function OccurrenceList({
  occurrences,
  members,
}: {
  occurrences: readonly Occurrence[];
  members: readonly MemberEntry[];
}) {
  return (
    <ul className="replica-datas">
      {occurrences.map(({ date, pairs, skipped }) => {
        const names = skipped.flatMap((id) => members.filter((m) => m.uid === id).map(memberLabel));
        return (
          <li key={date}>
            <strong>{shortDate(date)}</strong>
            {names.length > 0 && (
              <span className="replica-fora">
                {` sem ${names.join(', ')} (${names.length === 1 ? 'indisponível' : 'indisponíveis'})`}
                {pairs.length === 0 && ' · fica sem equipe'}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
