import { shortDate } from './scheduleDate';
import type { Schedule } from './types';

export interface TextLine {
  role: string;
  names: readonly string[];
}

/** Texto da escala para o WhatsApp (`*negrito*`). Função sem ninguém não entra. */
export function scheduleText(
  schedule: Pick<Schedule, 'title' | 'date' | 'time'>,
  lines: readonly TextLine[],
): string {
  const team = lines.filter(({ names }) => names.length > 0);
  return [
    `📅 *${schedule.title}*`,
    `${shortDate(schedule.date)} • ${schedule.time}`,
    '',
    '*Equipe:*',
    ...(team.length > 0
      ? team.map(({ role, names }) => `• *${role}:* ${names.join(', ')}`)
      : ['A definir']),
  ].join('\n');
}
