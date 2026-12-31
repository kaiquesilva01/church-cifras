import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthState, type MinistryRole } from '../auth/useAuth';
import { INSTALL_RECORD_KEY } from '../pwa/installPolicy';
import { authStateFor } from '../test/authState';
import { fakePushService } from '../test/fakePushService';
import { AVISOS_RECORD_KEY } from './avisosPolicy';
import { AvisosCard } from './AvisosCard';
import { createAvisosSession, type AvisosSession } from './avisosSession';
import { PushContext, type AvisosStatus, type PushService } from './types';

const DAY = 24 * 60 * 60 * 1000;

/** `display-mode: standalone` verdadeiro ou falso (jsdom não tem matchMedia). */
function standalone(on: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({ matches: on && query === '(display-mode: standalone)' }),
  });
}

/** Com vínculo no ministério (membro ou admin) o cartão é elegível; sem vínculo, não. */
function auth(ministry: MinistryRole | null): AuthState {
  return authStateFor(ministry);
}

function renderCard(
  service: PushService | null,
  ministry: MinistryRole | null = 'member',
  session: AvisosSession = createAvisosSession(),
) {
  return render(
    <AuthContext.Provider value={auth(ministry)}>
      <PushContext.Provider value={service}>
        <AvisosCard session={session} />
      </PushContext.Provider>
    </AuthContext.Provider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  standalone(true);
});

afterEach(() => {
  delete (window as { matchMedia?: unknown }).matchMedia;
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('AvisosCard', () => {
  it('não renderiza nada sem serviço de avisos (sem VAPID)', () => {
    const { container } = renderCard(null);
    expect(container).toBeEmptyDOMElement();
  });

  it('nunca consulta o estado sem vínculo no ministério', () => {
    const service = fakePushService();
    const { container } = renderCard(service, null);
    expect(container).toBeEmptyDOMElement();
    expect(service.load).not.toHaveBeenCalled();
  });

  it('nunca consulta o estado fora do app instalado', () => {
    standalone(false);
    const service = fakePushService();
    const { container } = renderCard(service);
    expect(container).toBeEmptyDOMElement();
    expect(service.load).not.toHaveBeenCalled();
  });

  it('nunca consulta o estado enquanto dispensado por 30 dias', () => {
    localStorage.setItem(AVISOS_RECORD_KEY, JSON.stringify({ dismissedAt: Date.now() - DAY }));
    const service = fakePushService();
    const { container } = renderCard(service);
    expect(container).toBeEmptyDOMElement();
    expect(service.load).not.toHaveBeenCalled();
  });

  it('fica vazio enquanto verifica e aparece com o estado disponível', async () => {
    let answer!: (status: AvisosStatus) => void;
    const service = fakePushService({
      load: vi.fn(() => new Promise<AvisosStatus>((resolve) => (answer = resolve))),
    });
    renderCard(service);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    await act(async () => answer('available'));
    expect(screen.getByRole('region', { name: 'Ative os avisos' })).toBeInTheDocument();
    expect(
      screen.getByText('Repertório novo, lembrete do ensaio e sua escala'),
    ).toBeInTheDocument();
  });

  it('o toque chama enable na mesma chamada, e o segundo toque não pede de novo', async () => {
    const service = fakePushService({
      enable: vi.fn(() => new Promise<AvisosStatus>(() => {})),
    });
    renderCard(service);
    fireEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
    expect(service.enable).toHaveBeenCalledTimes(1);
    const busy = screen.getByRole('button', { name: 'Ativando…' });
    expect(busy).toBeDisabled();
    fireEvent.click(busy);
    expect(service.enable).toHaveBeenCalledTimes(1);
  });

  it('sucesso: o cartão some, o aviso de teste sai uma vez e a sessão fecha', async () => {
    const service = fakePushService({ enable: vi.fn(async () => 'active' as const) });
    const session = createAvisosSession();
    renderCard(service, 'member', session);
    fireEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
    await waitFor(() => expect(service.sendTest).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(session.isClosed()).toBe(true);
  });

  it('toque no instante em que o cartão aparece: o aviso de teste sai do mesmo jeito (#270)', async () => {
    let answer: (status: AvisosStatus) => void = () => {};
    const service = fakePushService({
      load: vi.fn(() => new Promise<AvisosStatus>((resolve) => (answer = resolve))),
      enable: vi.fn(async () => 'active' as const),
    });
    const session = createAvisosSession();
    renderCard(service, 'member', session);
    // Fora do act, como no navegador: o cartão entra na tela antes de os efeitos dele rodarem.
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    env.IS_REACT_ACT_ENVIRONMENT = false;
    const observer = new MutationObserver(() => {
      const button = screen.queryByRole('button', { name: 'Ativar' });
      if (!button) return;
      observer.disconnect();
      button.click();
    });
    try {
      observer.observe(document.body, { childList: true, subtree: true });
      answer('available');
      await vi.waitFor(() => expect(service.sendTest).toHaveBeenCalledTimes(1));
      expect(service.enable).toHaveBeenCalledTimes(1);
      expect(session.isClosed()).toBe(true);
    } finally {
      observer.disconnect();
      env.IS_REACT_ACT_ENVIRONMENT = true;
    }
  });

  it.each([
    ['active', 1],
    ['blocked', 0],
    ['available', 0],
  ] as const)(
    'sair da aba durante "Ativando…" com desfecho "%s": avisos de teste enviados: %i (#275)',
    async (outcome, tests) => {
      let answer: (status: AvisosStatus) => void = () => {};
      const service = fakePushService({
        enable: vi.fn(() => new Promise<AvisosStatus>((resolve) => (answer = resolve))),
      });
      const session = createAvisosSession();
      const { unmount } = renderCard(service, 'member', session);
      fireEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
      expect(screen.getByRole('button', { name: 'Ativando…' })).toBeInTheDocument();
      unmount();
      await act(async () => answer(outcome));
      expect(session.isClosed()).toBe(true);
      expect(service.sendTest).toHaveBeenCalledTimes(tests);
    },
  );

  it('a aba renderiza de novo durante a ativação: "Ativando…" continua na tela (#275)', async () => {
    const service = fakePushService({
      enable: vi.fn(() => new Promise<AvisosStatus>(() => {})),
    });
    const session = createAvisosSession();
    const tree = () => (
      <AuthContext.Provider value={auth('member')}>
        <PushContext.Provider value={service}>
          <AvisosCard session={session} />
        </PushContext.Provider>
      </AuthContext.Provider>
    );
    const { rerender } = render(tree());
    fireEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
    rerender(tree());
    expect(screen.getByRole('button', { name: 'Ativando…' })).toBeInTheDocument();
  });

  it('voltar à aba antes de a ativação terminar: o convite não reaparece e sai um só aviso de teste (#275)', async () => {
    let answer: (status: AvisosStatus) => void = () => {};
    const service = fakePushService({
      enable: vi.fn(() => new Promise<AvisosStatus>((resolve) => (answer = resolve))),
    });
    const session = createAvisosSession();
    const { unmount } = renderCard(service, 'member', session);
    fireEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
    unmount();

    renderCard(service, 'member', session);
    await act(async () => {});
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    await act(async () => answer('active'));
    expect(service.enable).toHaveBeenCalledTimes(1);
    expect(service.sendTest).toHaveBeenCalledTimes(1);
  });

  it('sair da aba durante "Ativando…" e a ativação falhar: a sessão fecha, sem aviso de teste (#275)', async () => {
    let fail: (reason: Error) => void = () => {};
    const service = fakePushService({
      enable: vi.fn(() => new Promise<AvisosStatus>((_, reject) => (fail = reject))),
    });
    const session = createAvisosSession();
    const { unmount } = renderCard(service, 'member', session);
    fireEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
    unmount();
    await act(async () => fail(new Error('boom')));
    expect(session.isClosed()).toBe(true);
    expect(service.sendTest).not.toHaveBeenCalled();
  });

  it.each(['blocked', 'error'] as const)(
    'desfecho "%s" some e não volta ao remontar na mesma sessão, sem mensagem nova',
    async (outcome) => {
      const service = fakePushService({ enable: vi.fn(async () => outcome) });
      const session = createAvisosSession();
      const { unmount } = renderCard(service, 'member', session);
      fireEvent.click(await screen.findByRole('button', { name: 'Ativar' }));
      await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument());
      expect(service.sendTest).not.toHaveBeenCalled();
      unmount();

      renderCard(service, 'member', session);
      await waitFor(() => expect(service.load).toHaveBeenCalledTimes(1));
      expect(screen.queryByRole('region')).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    },
  );

  it('"Agora não" grava a chave própria por 30 dias e não mexe na do convite de instalação', async () => {
    renderCard(fakePushService());
    fireEvent.click(await screen.findByRole('button', { name: 'Agora não' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(AVISOS_RECORD_KEY) ?? 'null')).toEqual({
      dismissedAt: expect.any(Number),
    });
    expect(localStorage.getItem(INSTALL_RECORD_KEY)).toBeNull();
  });

  it('sem armazenamento, "Agora não" ainda esconde o cartão nesta sessão', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    const session = createAvisosSession();
    renderCard(fakePushService(), 'member', session);
    fireEvent.click(await screen.findByRole('button', { name: 'Agora não' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(session.isClosed()).toBe(true);
  });
});
