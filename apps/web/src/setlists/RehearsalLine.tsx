import { ClockIcon } from './icons';
import { describeRehearsal } from './rehearsal';

/** Linha do ensaio na tela do repertório e no cartão; nada se não há hora nem contagem. */
export function RehearsalLine({
  rehearsalAt,
  now,
  clock = false,
  muted = false,
  count,
}: {
  rehearsalAt?: Date;
  now: Date;
  clock?: boolean;
  muted?: boolean;
  count?: string;
}) {
  if (!rehearsalAt && !count) return null;
  const { text, past } = rehearsalAt
    ? describeRehearsal(rehearsalAt, now)
    : { text: '', past: false };
  return (
    <p className={muted || past ? 'rehearsal-line is-muted' : 'rehearsal-line'}>
      {clock && rehearsalAt && <ClockIcon />}
      {rehearsalAt && <span>{text}</span>}
      {rehearsalAt && count && (
        <span className="rehearsal-sep" aria-hidden="true">
          {'  ·  '}
        </span>
      )}
      {count && <span className="rehearsal-count">{count}</span>}
    </p>
  );
}
