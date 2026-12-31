import { Link } from 'react-router';
import { PendingCount, pendingLabel, usePendingSchedules } from '../agenda/PendingSchedules';
import { useMetronomeContext } from '../metronome/MetronomeContext';
import { usePad } from '../pad/usePad';
import { NAV_ICONS } from './navIcons';
import { type NavTab, visibleNavTabs } from './navTabs';

/** Floating bottom bar with the root screens; Repertório only when `showRepertorio`. */
export function BottomNav({ active, showRepertorio }: { active: NavTab; showRepertorio: boolean }) {
  // A Banda toca quando o pad ou o metrônomo toca (o ponto é um só).
  // Os dois hooks sempre rodam (um `||` pularia o segundo e quebraria a ordem dos hooks).
  const padStatus = usePad()?.status;
  const metronomeStatus = useMetronomeContext()?.status;
  const bandPlaying = padStatus === 'playing' || metronomeStatus === 'playing';
  const pending = usePendingSchedules();
  const describe = (tab: NavTab, label: string): string | undefined => {
    if (tab === 'pad' && bandPlaying) return `${label}, tocando`;
    if (tab === 'agenda' && pending > 0) return `${label}, ${pendingLabel(pending)}`;
    return undefined;
  };
  return (
    <nav className="bottom-nav" aria-label="Principal">
      {visibleNavTabs(showRepertorio).map((tab) => (
        <Link
          key={tab.id}
          to={tab.to}
          className="bottom-nav-tab"
          aria-current={tab.id === active ? 'page' : undefined}
          aria-label={describe(tab.id, tab.label)}
        >
          <svg
            width="21"
            height="21"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            {NAV_ICONS[tab.id]}
          </svg>
          {tab.id === 'pad' && bandPlaying && (
            <span className="bottom-nav-dot" aria-hidden="true" />
          )}
          {tab.id === 'agenda' && pending > 0 && (
            <PendingCount count={pending} className="bottom-nav-count" />
          )}
          <span>{tab.label}</span>
        </Link>
      ))}
    </nav>
  );
}
