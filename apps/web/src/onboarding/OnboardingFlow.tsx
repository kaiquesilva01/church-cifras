import { useContext, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAgendaScope } from '../agenda/AgendaContext';
import { MinhaEscala } from '../agenda/MinhaEscala';
import { useAuth, type CurrentMinistry } from '../auth/useAuth';
import { PushContext, type PushService } from '../push/types';
import { usePushAvisos, type AvisosView } from '../push/usePushAvisos';
import { todayLocal } from '../setlists/dates';
import { NextCultoCard } from '../setlists/NextCultoCard';
import { useSetlistsContext } from '../setlists/SetlistsProvider';
import { NAV_ICONS } from '../ui/navIcons';
import { CHEVRON, MenuIcon } from '../ui/menuIcons';
import { initialsOf } from '../ui/initials';
import { NoticesStep } from './NoticesStep';
import { RolesStep } from './RolesStep';
import { StepFrame } from './StepFrame';
import { ONBOARDING_STEPS, type OnboardingStep } from './types';
import { useMyRoles } from './useMyRoles';
import { useNoticeOffer } from './useNoticeOffer';

export interface OnboardingFlowProps {
  ministry: CurrentMinistry;
  step: OnboardingStep;
  onStep: (step: OnboardingStep) => void;
  onFinish: () => void;
}

const FEATURES = [
  { icon: NAV_ICONS.agenda, name: 'Escala', text: 'Quando você serve e com quem' },
  { icon: NAV_ICONS.repertorio, name: 'Repertório', text: 'Os louvores do culto, cada um no tom' },
  { icon: NAV_ICONS.musicas, name: 'Cifras', text: 'Busque, abra e troque o tom' },
  { icon: NAV_ICONS.pad, name: 'Pad', text: 'O ambiente no tom da música' },
  {
    icon: (
      <>
        <path d="M8 3h8l4 18H4L8 3z" />
        <path d="M12 16l5-10" />
      </>
    ),
    name: 'Metrônomo',
    text: 'A banda no mesmo tempo',
  },
] as const;

const ADMIN_LINKS = [
  { to: '/agenda/funcoes', title: 'Conferir as funções', text: 'Vocal, violão, bateria…' },
  { to: '/agenda', title: 'Criar uma escala', text: 'E repetir a equipe nas próximas' },
  { to: '/pessoas', title: 'Ver a equipe', text: 'Pessoas e pedidos para entrar' },
] as const;

export function OnboardingFlow(props: OnboardingFlowProps) {
  const service = useContext(PushContext);
  return service ? <WithPush {...props} service={service} /> : <Steps {...props} push={null} />;
}

function WithPush({ service, ...props }: OnboardingFlowProps & { service: PushService }) {
  const push = usePushAvisos(service, {
    onEnableSettled: (outcome) => {
      if (outcome === 'active') service.sendTest().catch(() => undefined);
    },
  });
  return <Steps {...props} push={push} />;
}

function Steps({
  ministry,
  step,
  onStep,
  onFinish,
  push,
}: OnboardingFlowProps & { push: AvisosView | null }) {
  const { user } = useAuth();
  const scope = useAgendaScope();
  const setlists = useSetlistsContext();
  const isAdmin = ministry.role === 'admin';
  const myRoles = useMyRoles(scope, !isAdmin);
  const notice = useNoticeOffer(push);
  const [now] = useState(() => new Date());

  // Passo sem nada a oferecer some, e o total diminui.
  const noRoles =
    !isAdmin && (!scope || (myRoles.state.status === 'ready' && myRoles.state.roles.length === 0));
  const noNotice = notice.offer === 'none';
  const isEmpty = (s: OnboardingStep) =>
    (s === 'first' && noRoles) || (s === 'notices' && noNotice);
  const visible = ONBOARDING_STEPS.filter((s) => !isEmpty(s));
  const at = ONBOARDING_STEPS.indexOf(step);
  const go = (offset: 1 | -1) => {
    let i = at + offset;
    while (isEmpty(ONBOARDING_STEPS[i]!)) i += offset;
    onStep(ONBOARDING_STEPS[i]!);
  };

  // Só depois de carregar se sabe que o passo está vazio: segue para o próximo.
  const skip = isEmpty(step);
  useEffect(() => {
    if (skip) go(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `go` muda a cada render; só `skip` importa
  }, [skip]);
  if (skip) return null;

  const frame = {
    progress: { current: visible.indexOf(step), total: visible.length - 1 },
    onBack: () => go(-1),
    onSkipAll: onFinish,
  };

  if (step === 'welcome') {
    const firstName = user?.displayName?.split(' ')[0];
    return (
      <StepFrame
        key={step}
        eyebrow={firstName ? `Olá, ${firstName}` : undefined}
        title="Tudo do louvor em um só app"
        onSkipAll={onFinish}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => go(1)}>
            Começar
          </button>
        }
      >
        <MinistryCard ministry={ministry} />
        <ul className="onb-features">
          {FEATURES.map((f) => (
            <li key={f.name}>
              <MenuIcon>{f.icon}</MenuIcon>
              <span className="entry-row-text">
                <span className="entry-row-name">{f.name}</span>
                <span className="entry-row-city">{f.text}</span>
              </span>
            </li>
          ))}
        </ul>
      </StepFrame>
    );
  }

  if (step === 'first' && isAdmin) {
    return (
      <StepFrame
        key={step}
        {...frame}
        title="Prepare o ministério"
        text="Você é admin. Abra um atalho agora ou faça isso depois; este passo espera por você em Músicas."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => go(1)}>
            Continuar
          </button>
        }
      >
        <div className="entry-card">
          {ADMIN_LINKS.map((item) => (
            <Link key={item.to} to={item.to} className="entry-row onb-row">
              <span className="entry-row-text">
                <span className="entry-row-name">{item.title}</span>
                <span className="entry-row-city">{item.text}</span>
              </span>
              {CHEVRON}
            </Link>
          ))}
        </div>
      </StepFrame>
    );
  }

  if (step === 'first' && scope) {
    return (
      <RolesStep
        key={step}
        scope={scope}
        data={myRoles.state}
        frame={frame}
        onRetry={myRoles.retry}
        onSaved={myRoles.saved}
        onNext={() => go(1)}
      />
    );
  }

  const roleNames =
    myRoles.state.status === 'ready'
      ? myRoles.state.roles
          .filter((r) => myRoles.state.status === 'ready' && myRoles.state.mine.includes(r.id))
          .map((r) => r.name)
      : [];

  if (step === 'notices') {
    return <NoticesStep key={step} notice={notice} frame={frame} onNext={() => go(1)} />;
  }

  return (
    <StepFrame
      key={step}
      {...frame}
      title="Seu próximo culto"
      actions={
        <button type="button" className="btn btn-primary" onClick={onFinish}>
          Ir para o app
        </button>
      }
    >
      <MinistryCard ministry={ministry} roles={roleNames} />
      {scope && (
        <MinhaEscala
          api={scope.api}
          ministryId={scope.ministryId}
          userId={scope.userId}
          today={todayLocal(now)}
          limit={1}
        />
      )}
      {setlists.status === 'ready' && (
        <NextCultoCard setlists={setlists.setlists} today={todayLocal(now)} now={now} />
      )}
    </StepFrame>
  );
}

/** O cartão que se completa: primeiro o ministério, depois as funções. */
function MinistryCard({ ministry, roles = [] }: { ministry: CurrentMinistry; roles?: string[] }) {
  return (
    <div className="onb-ministry">
      <span className="min-tile" aria-hidden="true">
        {initialsOf(ministry.name)}
      </span>
      <span className="entry-row-text">
        <span className="section-eyebrow onb-eyebrow">Seu ministério</span>
        <span className="entry-row-name">{ministry.name}</span>
        {roles.length > 0 && <span className="entry-row-city">{roles.join(' · ')}</span>}
      </span>
    </div>
  );
}
