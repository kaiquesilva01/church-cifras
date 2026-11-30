import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { CallableError } from '../ministries/callable';
import type { MinistriesApi } from '../ministries/ministriesApi';
import { createFakeMinistriesApi } from '../test/fakeMinistriesApi';
import { AdminsPage } from './AdminsPage';

const users = [
  {
    uid: 'kaique',
    displayName: 'Kaique Silva',
    email: 'kaique@exemplo.test',
    photoURL: null,
    appAdmin: true,
  },
  {
    uid: 'lucas',
    displayName: 'Lucas Andrade',
    email: 'lucas@exemplo.test',
    photoURL: null,
    appAdmin: false,
  },
  {
    uid: 'ana',
    displayName: 'Ana Costa',
    email: 'ana@exemplo.test',
    photoURL: null,
    appAdmin: true,
  },
];

function renderPage(overrides: Parameters<typeof createFakeMinistriesApi>[0] = {}) {
  const api: MinistriesApi = createFakeMinistriesApi({
    listAppUsers: vi.fn(() => Promise.resolve(users)),
    ...overrides,
  });
  render(
    <MemoryRouter>
      <AdminsPage api={api} selfUid="kaique" />
    </MemoryRouter>,
  );
  return api;
}

describe('AdminsPage (tela 48)', () => {
  it('mostra carregando antes dos dados', () => {
    renderPage({ listAppUsers: vi.fn(() => new Promise<never>(() => {})) });
    expect(screen.getByText('Carregando…')).toBeInTheDocument();
  });

  it('texto de apresentação e nota sobre o próprio papel', async () => {
    renderPage();
    await screen.findByText('Lucas Andrade');
    expect(
      screen.getByText(
        'Admin da app cria ministérios, vê as estatísticas gerais e corrige cifras de todos. Só aparecem quem já entrou.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Você não pode alterar o próprio papel.')).toBeInTheDocument();
  });

  it('apoio "Admin da app: sim/não" no lugar do e-mail, e pílula Sim/Não', async () => {
    renderPage();
    const lucas = (await screen.findByText('Lucas Andrade')).closest('li')!;
    expect(within(lucas).getByText('Admin da app: não')).toBeInTheDocument();
    expect(
      within(lucas).getByRole('button', { name: 'Admin da app de Lucas Andrade: Não. Alterar' }),
    ).toHaveTextContent('Não');
    const ana = screen.getByText('Ana Costa').closest('li')!;
    expect(within(ana).getByText('Admin da app: sim')).toBeInTheDocument();
    expect(
      within(ana).getByRole('button', { name: /Admin da app de Ana Costa: Sim/ }),
    ).toHaveTextContent('Sim');
  });

  it('a própria linha mostra "Admin da app" em muted, sem ": sim"', async () => {
    renderPage();
    const me = (await screen.findByText('Kaique Silva')).closest('li')!;
    const label = within(me).getByText('Admin da app');
    expect(label.tagName).toBe('SPAN');
    expect(label).toHaveClass('muted');
    expect(within(me).queryByText('Admin da app: sim')).not.toBeInTheDocument();
    expect(within(me).queryByText('Admin da app: não')).not.toBeInTheDocument();
  });

  it('a própria linha é "(você)", sem ação e com aria-disabled', async () => {
    renderPage();
    const me = (await screen.findByText('Kaique Silva')).closest('li')!;
    expect(within(me).getByText('(você)')).toBeInTheDocument();
    const pill = within(me).getByRole('button', { name: /Admin da app de Kaique Silva/ });
    expect(pill).toHaveAttribute('aria-disabled', 'true');
    expect(pill).toHaveAttribute('title', 'Você não pode alterar o próprio acesso');
    fireEvent.click(pill);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('menu da pessoa oferece "Tornar admin da app" e chama setAppAdmin', async () => {
    const api = renderPage();
    await screen.findByText('Lucas Andrade');
    fireEvent.click(screen.getByRole('button', { name: /Admin da app de Lucas Andrade/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Tornar admin da app' }));
    await waitFor(() => expect(api.callable.setAppAdmin).toHaveBeenCalledWith('lucas', true));
    const lucasRow = screen.getByText('Lucas Andrade').closest('li')!;
    await waitFor(() =>
      expect(within(lucasRow).getByText('Admin da app: sim')).toBeInTheDocument(),
    );
    expect(
      within(lucasRow).getByRole('button', { name: /Admin da app de Lucas Andrade: Sim/ }),
    ).toHaveTextContent('Sim');
  });

  it('quem é admin da app oferece "Remover admin da app"', async () => {
    const api = renderPage();
    await screen.findByText('Ana Costa');
    fireEvent.click(screen.getByRole('button', { name: /Admin da app de Ana Costa/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Remover admin da app' }));
    await waitFor(() => expect(api.callable.setAppAdmin).toHaveBeenCalledWith('ana', false));
  });

  it('erro ao trocar mostra a mensagem do servidor', async () => {
    renderPage({
      callable: {
        setAppAdmin: vi.fn(() =>
          Promise.reject(new CallableError('failed-precondition', 'Ninguém se rebaixa sozinho.')),
        ),
      },
    });
    await screen.findByText('Lucas Andrade');
    fireEvent.click(screen.getByRole('button', { name: /Admin da app de Lucas Andrade/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Tornar admin da app' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ninguém se rebaixa sozinho.');
  });

  it('vazio: "Nenhuma pessoa entrou ainda"', async () => {
    renderPage({ listAppUsers: vi.fn(() => Promise.resolve([])) });
    expect(await screen.findByText('Nenhuma pessoa entrou ainda')).toBeInTheDocument();
  });

  it('erro ao carregar mostra alerta e "Tentar de novo"', async () => {
    const list = vi
      .fn<() => Promise<typeof users>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(users);
    renderPage({ listAppUsers: list });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar. Tente de novo.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Lucas Andrade')).toBeInTheDocument();
  });
});
