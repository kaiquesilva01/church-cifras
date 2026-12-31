import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { todayLocal } from '../setlists/dates';
import type { Setlist } from '../setlists/types';
import { ScreenHeader } from '../ui/ScreenHeader';
import { dayEyebrow } from '../ui/screenDate';
import type { AgendaApi } from './agendaApi';
import { FuncoesGearLink } from './FuncoesGearLink';
import { IndisponibilidadeLink } from './IndisponibilidadeLink';
import { MinhaEscala } from './MinhaEscala';
import { NovaEscalaSheet } from './NovaEscalaSheet';
import { PendingCount, pendingLabel, usePendingSchedules } from './PendingSchedules';
import { countPresence, type PresenceCounts } from './presence';
import { ScheduleList } from './ScheduleList';
import type { Schedule } from './types';

export interface AgendaPageProps {
  api: AgendaApi;
  ministryId: string;
  /** A pessoa logada: dona de Minha Escala e autora das escalas que criar. */
  userId: string;
  isAdmin: boolean;
  /** Repertórios do ministério, para o cartão; `null` enquanto não há a lista. */
  setlists?: readonly Setlist[] | null;
}

export function AgendaPage({ api, ministryId, userId, isAdmin, setlists = null }: AgendaPageProps) {
  const [now] = useState(() => new Date());
  const today = todayLocal(now);
  const [params] = useSearchParams();
  const minhaEscala = params.get('aba') === 'minha-escala';
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [counts, setCounts] = useState<ReadonlyMap<string, PresenceCounts>>(new Map());
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const navigate = useNavigate();
  const { state } = useLocation();
  /** Aviso de quem volta para cá (ex.: "Escala excluída."), uma vez só. */
  const [notice] = useState(() => (state as { notice?: string } | null)?.notice ?? null);
  const noticeRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (notice === null) return;
    noticeRef.current?.focus();
    // Tira do histórico: recarregar ou voltar não repete o aviso.
    void navigate('.', { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao chegar.
  }, []);

  useEffect(() => {
    // A aba Minha Escala lê o que é dela.
    if (minhaEscala) return;
    let active = true;
    api.listSchedules(ministryId).then(
      (list) => {
        if (active) {
          setLoadError(false);
          setSchedules(list);
        }
      },
      () => {
        if (active) setLoadError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [api, ministryId, attempt, minhaEscala]);

  // Presença só das escalas de hoje em diante. É um extra do cartão: se falha, ele fica sem contagem.
  useEffect(() => {
    if (!schedules) return;
    let active = true;
    const upcoming = schedules.filter((s) => s.date >= today);
    const load = async () => {
      if (upcoming.length === 0) return new Map<string, PresenceCounts>();
      // Atribuição de função excluída não conta: a pessoa não a vê nem pode responder.
      const roles = new Set((await api.listRoles(ministryId)).map((role) => role.id));
      const results = await Promise.allSettled(
        upcoming.map(async ({ id }) => {
          const team = await api.listAssignments(ministryId, id);
          return [id, countPresence(team.filter((entry) => roles.has(entry.roleId)))] as const;
        }),
      );
      return new Map(results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])));
    };
    load().then(
      (loaded) => {
        if (active) setCounts(loaded);
      },
      () => {
        if (active) setCounts(new Map());
      },
    );
    return () => {
      active = false;
    };
  }, [api, ministryId, schedules, today]);

  const pending = usePendingSchedules();
  const reload = () => setAttempt((n) => n + 1);

  return (
    <section>
      <ScreenHeader
        eyebrow={dayEyebrow(now)}
        title="Escala"
        actions={
          <>
            <FuncoesGearLink />
            <IndisponibilidadeLink />
          </>
        }
      />
      {notice && !minhaEscala && (
        <p ref={noticeRef} tabIndex={-1} role="status" className="notice">
          {notice}
        </p>
      )}
      <nav aria-label="Seções" className="tabs">
        <Link to="/agenda" className="tab" aria-current={minhaEscala ? undefined : 'page'}>
          Agenda
        </Link>
        <Link
          to="/agenda?aba=minha-escala"
          className="tab"
          aria-current={minhaEscala ? 'page' : undefined}
          aria-label={pending > 0 ? `Minha Escala, ${pendingLabel(pending)}` : undefined}
        >
          Minha Escala
          {pending > 0 && <PendingCount count={pending} />}
        </Link>
      </nav>

      {minhaEscala ? (
        <MinhaEscala api={api} ministryId={ministryId} userId={userId} today={today} />
      ) : (
        <div>
          {loadError && (
            <div role="alert" className="error-box">
              <p>Não foi possível carregar as escalas. Tente de novo.</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setLoadError(false);
                  reload();
                }}
              >
                Tentar de novo
              </button>
            </div>
          )}
          {!loadError && schedules === null && (
            <p role="status" className="status">
              Carregando…
            </p>
          )}
          {schedules !== null && schedules.length === 0 && (
            <div className="empty-card">
              <p className="empty-card-title">Nenhuma escala ainda.</p>
              <p className="empty-card-text">
                {isAdmin
                  ? 'Toque em ＋ Nova escala para criar a primeira.'
                  : 'As escalas aparecem aqui quando forem criadas.'}
              </p>
            </div>
          )}
          {schedules !== null && schedules.length > 0 && (
            <ScheduleList schedules={schedules} counts={counts} setlists={setlists} />
          )}
        </div>
      )}

      {isAdmin && !minhaEscala && (
        <button
          type="button"
          className="fab"
          onClick={(event) => {
            setOpener(event.currentTarget);
            setCreating(true);
          }}
        >
          ＋ Nova escala
        </button>
      )}

      {creating && (
        <NovaEscalaSheet
          api={api}
          ministryId={ministryId}
          createdBy={userId}
          returnTo={opener}
          onClose={() => setCreating(false)}
          onCreated={reload}
          onOpen={(id) => void navigate(`/agenda/${id}`, { state: { editing: true } })}
        />
      )}
    </section>
  );
}
