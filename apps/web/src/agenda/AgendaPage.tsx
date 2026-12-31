import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { ScreenHeader } from '../ui/ScreenHeader';
import { dayEyebrow } from '../ui/screenDate';
import type { AgendaApi } from './agendaApi';
import { FuncoesGearLink } from './FuncoesGearLink';
import { IndisponibilidadeLink } from './IndisponibilidadeLink';
import { NovaEscalaSheet } from './NovaEscalaSheet';
import { ScheduleList } from './ScheduleList';
import type { Schedule } from './types';

export interface AgendaPageProps {
  api: AgendaApi;
  ministryId: string;
  createdBy: string;
  isAdmin: boolean;
}

export function AgendaPage({ api, ministryId, createdBy, isAdmin }: AgendaPageProps) {
  const [now] = useState(() => new Date());
  const [params] = useSearchParams();
  const minhaEscala = params.get('aba') === 'minha-escala';
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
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
    // A aba Minha Escala não lê nada nesta entrega (#197 traz a lista e a presença).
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
        >
          Minha Escala
        </Link>
      </nav>

      {minhaEscala ? (
        <div className="empty-card">
          <p className="empty-card-title">Em breve: suas escalas aqui</p>
          <p className="empty-card-text">Para ver a equipe, abra a aba Agenda e toque na escala.</p>
        </div>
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
          {schedules !== null && schedules.length > 0 && <ScheduleList schedules={schedules} />}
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
          createdBy={createdBy}
          returnTo={opener}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            reload();
          }}
        />
      )}
    </section>
  );
}
