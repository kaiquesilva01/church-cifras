import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { PendingCount, pendingLabel, usePendingSchedules } from '../agenda/PendingSchedules';
import { useMetronomeContext } from '../metronome/MetronomeContext';
import { usePad } from '../pad/usePad';
import { type NavTab, visibleNavTabs } from './navTabs';

const ICONS: Record<NavTab, ReactNode> = {
  musicas: (
    <>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </>
  ),
  repertorio: (
    <>
      <polygon points="12 2 2 7 12 12 22 7 12 2" />
      <polyline points="2 17 12 22 22 17" />
      <polyline points="2 12 12 17 22 12" />
    </>
  ),
  agenda: (
    <>
      {/* Calendário do Feather Icons (MIT), de Cole Bemis, adaptado ao traço da barra. */}
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </>
  ),
  pad: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
    </>
  ),
  mais: (
    <>
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </>
  ),
};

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
            {ICONS[tab.id]}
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
