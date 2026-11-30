import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/useAuth';
import type { MinistriesApi, MinistryItem } from '../ministries/ministriesApi';
import { useDismissable } from '../ui/useDismissable';
import { CHEVRON } from '../ui/menuIcons';
import { formatBytes, type Stats, type StatsApi, type TopSong } from './statsApi';
import type { StatsCallerResult } from './types';

type Range = 'allTime' | 'last30Days';
type RankingSource = Pick<Stats, 'topAllTime' | 'topLast30Days'>;

const RANGES: { value: Range; label: string }[] = [
  { value: 'allTime', label: 'Todo o período' },
  { value: 'last30Days', label: 'Últimos 30 dias' },
];

const EMPTY_MESSAGE: Record<Range, string> = {
  allTime: 'Ainda não há cifras usadas nesse período.',
  last30Days: 'Nenhuma cifra usada nos últimos 30 dias.',
};

const RANKING_KEY: Record<Range, keyof RankingSource> = {
  allTime: 'topAllTime',
  last30Days: 'topLast30Days',
};

const ALL_MINISTRIES = 'Todos os ministérios';
const ERROR_MESSAGE = 'Não foi possível carregar. Tente de novo.';

export type StatsPageProps = {
  api: StatsApi;
  /** `app`: admin da app, com cartões gerais e filtro de ministério. `ministry`: admin do ministério, só o ranking. */
  variant: 'app' | 'ministry';
  /** Lista do filtro de ministério (só na variante `app`). Falha não bloqueia a página. */
  ministriesApi?: Pick<MinistriesApi, 'listMinistries'>;
};

function formatCount(value: number): string {
  return value.toLocaleString('pt-BR');
}

function StorageIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
    </svg>
  );
}

/**
 * Carrega as estatísticas para a chave (ministério e tentativa). Estado guardado com a chave:
 * enquanto a chave não bate com a atual, está carregando (sem setState síncrono no efeito).
 * `general` guarda o último geral recebido, para os cartões não voltarem a esqueleto ao trocar de ministério.
 * Na variante `app`, o escopo 'ministry' só vai com o geral já recebido: sem ele, pede sem escopo, que
 * devolve geral e ranking (senão os cartões ficariam vazios para sempre).
 */
function useStatsLoad(
  api: StatsApi,
  ministryId: string | undefined,
  enabled: boolean,
  variant: 'app' | 'ministry',
) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<
    { key: string; result: StatsCallerResult } | { key: string; failed: true } | null
  >(null);
  const [general, setGeneral] = useState<Stats | null>(null);
  // Espelha `general` para o efeito ler o valor atual sem entrar nas dependências (não refaz a carga).
  const generalRef = useRef<Stats | null>(null);
  const key = `${ministryId ?? ''}|${attempt}|${enabled ? 'on' : 'off'}`;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    // Sem filtro, o geral; com ministério, só o ranking dele (scope 'ministry' pula os gerais no servidor).
    const request =
      ministryId === undefined
        ? api.getStats()
        : variant === 'app' && generalRef.current === null
          ? api.getStats(ministryId)
          : api.getStats(ministryId, 'ministry');
    request.then(
      (result) => {
        if (!active) return;
        setLoad({ key, result });
        if (result.general) {
          generalRef.current = result.general;
          setGeneral(result.general);
        }
      },
      () => {
        if (active) setLoad({ key, failed: true });
      },
    );
    return () => {
      active = false;
    };
  }, [api, ministryId, enabled, key, variant]);

  const current = load?.key === key ? load : null;
  return {
    result: current && 'result' in current ? current.result : null,
    general,
    failed: current !== null && 'failed' in current,
    retry: () => setAttempt((n) => n + 1),
  };
}

function RankingRow({ song, position }: { song: TopSong; position: number }) {
  return (
    <li>
      <Link to={`/musicas/${song.songId}`} className="stats-row">
        <span className="stats-rank">{position}</span>
        <span className="stats-row-text">
          <span className="stats-row-title">{song.title}</span>
          <span className="stats-row-artist">{song.artistName}</span>
        </span>
        <span className="stats-count">
          <span className="stats-count-number">{formatCount(song.uses)}</span>
          <span className="stats-count-label">{song.uses === 1 ? ' uso' : ' usos'}</span>
        </span>
      </Link>
    </li>
  );
}

function CardsSkeleton() {
  return (
    <div aria-hidden="true" className="stats-skeleton">
      <div className="stats-acervo">
        <div className="stats-card" style={{ flex: 2 }}>
          <span className="skeleton skeleton-title" style={{ width: 96 }} />
          <span className="skeleton skeleton-title" style={{ width: 120, height: 28 }} />
          <span className="skeleton skeleton-line" style={{ width: 136 }} />
        </div>
        <div className="stats-card" style={{ flex: 1.2 }}>
          <span className="skeleton skeleton-title" style={{ width: 72 }} />
          <span className="skeleton skeleton-title" style={{ width: 64, height: 28 }} />
          <span className="skeleton skeleton-line" style={{ width: 80 }} />
        </div>
      </div>
      <div className="stats-card stats-storage">
        <span className="skeleton skeleton-tile" />
        <div className="stats-storage-text">
          <span className="skeleton skeleton-title" style={{ width: 96 }} />
          <span className="skeleton skeleton-line" style={{ width: 136 }} />
        </div>
      </div>
    </div>
  );
}

/** Esqueleto só do ranking (3.11); o `role="status"` fica aqui, o único enquanto carrega. */
function RankingSkeleton() {
  return (
    <div role="status" aria-busy="true" className="stats-ranking-skeleton">
      <span className="sr-only">Carregando…</span>
      <div aria-hidden="true">
        {[120, 96, 136].map((width) => (
          <div key={width} className="stats-row">
            <span className="skeleton skeleton-line" style={{ width: 16 }} />
            <span className="stats-row-text">
              <span className="skeleton skeleton-title" style={{ width }} />
              <span className="skeleton skeleton-line" style={{ width: 80 }} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ErrorBox({ onRetry }: { onRetry?: () => void }) {
  return (
    <div role="alert" className="error-box">
      <span>{ERROR_MESSAGE}</span>
      {onRetry && (
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}

type ScreenProps = {
  backTo: string;
  eyebrow: string;
  showCards: boolean;
  /** Cartões gerais; o último recebido fica enquanto outro ranking carrega. */
  general: Stats | null;
  ranking: RankingSource | null;
  loading: boolean;
  failed: boolean;
  onRetry?: () => void;
  filter?: ReactNode;
};

function StatsScreen({
  backTo,
  eyebrow,
  showCards,
  general,
  ranking,
  loading,
  failed,
  onRetry,
  filter,
}: ScreenProps) {
  const [range, setRange] = useState<Range>('allTime');
  const rows = ranking ? ranking[RANKING_KEY[range]] : [];

  let rankingBody: ReactNode;
  if (failed) {
    rankingBody = <ErrorBox onRetry={onRetry} />;
  } else if (loading) {
    rankingBody = <RankingSkeleton />;
  } else if (rows.length === 0) {
    rankingBody = <p className="stats-empty">{EMPTY_MESSAGE[range]}</p>;
  } else {
    rankingBody = (
      <ol className="menu-card stats-ranking">
        {rows.map((song, index) => (
          <RankingRow key={song.songId} song={song} position={index + 1} />
        ))}
      </ol>
    );
  }

  return (
    <section className="stats-page">
      <Link to={backTo} className="back">
        ‹ Voltar
      </Link>
      <div className="stats-title">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="screen-title">Estatísticas</h1>
      </div>
      {showCards &&
        (general ? (
          <>
            <div className="stats-acervo">
              <div className="stats-card stats-card-pdfs">
                <p className="eyebrow">PDFs</p>
                <p className="stats-figure">{formatCount(general.pdfCount)}</p>
                <p className="stats-sub">
                  {`${formatCount(general.handmadeCount)} à mão · ${formatCount(general.generatedCount)} ${general.generatedCount === 1 ? 'gerado' : 'gerados'}`}
                </p>
              </div>
              <div className="stats-card stats-card-songs">
                <p className="eyebrow">Músicas</p>
                <p className="stats-figure">{formatCount(general.songCount)}</p>
                <p className="stats-sub">no acervo</p>
              </div>
            </div>
            <div className="stats-card stats-storage">
              <span className="stats-storage-icon">
                <StorageIcon />
              </span>
              <div className="stats-storage-text">
                <p className="eyebrow">Armazenamento</p>
                <p className="stats-storage-value">{formatBytes(general.storageBytes)}</p>
                <p className="stats-sub">
                  {general.pdfCount > 0
                    ? `só PDFs · média de ${formatBytes(general.storageBytes / general.pdfCount)} por arquivo`
                    : 'só PDFs'}
                </p>
              </div>
            </div>
          </>
        ) : (
          loading && <CardsSkeleton />
        ))}

      <section className="stats-ranking-block">
        <h2 className="stats-ranking-title">Cifras mais usadas</h2>
        <div className="stats-segmented">
          {RANGES.map((option) => (
            <button
              key={option.value}
              type="button"
              className="stats-segment"
              aria-pressed={range === option.value}
              onClick={() => setRange(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
        {filter}
        {rankingBody}
        <p className="stats-note">
          Uma música conta quando entra em um repertório que já fechou, isto é, depois do dia
          seguinte ao culto. Contada uma vez por repertório.
        </p>
      </section>
    </section>
  );
}

function MinistryFilter({
  ministries,
  ministryId,
  onChange,
}: {
  ministries: MinistryItem[];
  ministryId: string | undefined;
  onChange(id: string | undefined): void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const close = useCallback(() => setOpen(false), []);
  const dismiss = useDismissable({ open, onClose: close, root, trigger });

  // Ao abrir, o foco vai para o primeiro item do menu (como no menu de ação de Pessoas).
  useEffect(() => {
    if (open) root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [open]);

  const chosen = ministries.find((m) => m.id === ministryId);
  const options: { id: string | undefined; name: string }[] = [
    { id: undefined, name: ALL_MINISTRIES },
    ...ministries.map((m) => ({ id: m.id, name: m.name })),
  ];
  return (
    <div ref={root} className="stats-filter-anchor" onBlur={dismiss.onBlur}>
      <button
        ref={trigger}
        type="button"
        className="stats-filter"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="stats-filter-label">Ministério</span>
        <span className="stats-filter-value">
          {chosen ? chosen.name : ALL_MINISTRIES}
          <span className="stats-filter-chevron">{CHEVRON}</span>
        </span>
      </button>
      {open && (
        <div role="menu" className="action-menu stats-filter-menu">
          {options.map((option) => (
            <button
              key={option.id ?? 'all'}
              type="button"
              role="menuitem"
              className="action-menu-item"
              onClick={() => {
                setOpen(false);
                onChange(option.id);
                trigger.current?.focus();
              }}
            >
              {option.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AppStatsPage({
  api,
  ministriesApi,
}: {
  api: StatsApi;
  ministriesApi?: Pick<MinistriesApi, 'listMinistries'>;
}) {
  const [ministryId, setMinistryId] = useState<string | undefined>(undefined);
  const [ministries, setMinistries] = useState<MinistryItem[]>([]);
  const { result, general, failed, retry } = useStatsLoad(api, ministryId, true, 'app');

  useEffect(() => {
    if (!ministriesApi) return;
    let active = true;
    ministriesApi.listMinistries().then(
      (items) => {
        if (active) setMinistries(items);
      },
      () => {
        // Sem lista, o filtro fica só com "Todos os ministérios"; a página segue.
      },
    );
    return () => {
      active = false;
    };
  }, [ministriesApi]);

  // Cartões são sempre os gerais; o ranking vem do geral ou do ministério escolhido.
  const ranking = ministryId === undefined ? result?.general : result?.ministry;
  return (
    <StatsScreen
      backTo="/gestao"
      eyebrow="Admin da app"
      showCards
      general={general}
      ranking={ranking ?? null}
      loading={!result && !failed}
      failed={failed}
      onRetry={retry}
      filter={
        <MinistryFilter ministries={ministries} ministryId={ministryId} onChange={setMinistryId} />
      }
    />
  );
}

function MinistryStatsPage({ api }: { api: StatsApi }) {
  const { ministry } = useAuth();
  const { result, failed, retry } = useStatsLoad(api, ministry?.id, ministry !== null, 'ministry');
  const noMinistry = ministry === null;
  return (
    <StatsScreen
      backTo="/mais"
      eyebrow={ministry?.name ?? ''}
      showCards={false}
      general={null}
      ranking={result?.ministry ?? null}
      loading={!noMinistry && !result && !failed}
      failed={noMinistry || failed}
      onRetry={noMinistry ? undefined : retry}
    />
  );
}

export function StatsPage({ api, variant, ministriesApi }: StatsPageProps) {
  if (variant === 'ministry') return <MinistryStatsPage api={api} />;
  return <AppStatsPage api={api} ministriesApi={ministriesApi} />;
}
