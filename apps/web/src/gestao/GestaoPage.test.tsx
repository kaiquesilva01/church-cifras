import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { CallableError } from '../ministries/callable';
import type { MinistriesApi, PersonRow } from '../ministries/ministriesApi';
import { createFakeMinistriesApi } from '../test/fakeMinistriesApi';
import { GestaoPage } from './GestaoPage';

const pending = [
  {
    uid: 'camila',
    displayName: 'Camila Moreira',
    email: 'camila@exemplo.test',
    photoURL: null,
    ministryId: 'hajaluz',
    ministryName: 'Haja Luz',
    ministryCity: 'São Paulo',
  },
  {
    uid: 'joao',
    displayName: 'João Alves',
    email: 'joao@exemplo.test',
    photoURL: null,
    ministryId: 'vidanova',
    ministryName: 'Vida Nova',
    ministryCity: 'Sumaré',
  },
];

const ministries = [
  { id: 'hajaluz', name: 'Haja Luz', city: 'São Paulo', nameNormalized: 'haja luz' },
  { id: 'vidanova', name: 'Vida Nova', city: 'Sumaré', nameNormalized: 'vida nova' },
  { id: 'graca', name: 'Graça Viva', city: 'Campinas', nameNormalized: 'graca viva' },
];

function renderPage(overrides: Parameters<typeof createFakeMinistriesApi>[0] = {}) {
  const api: MinistriesApi = createFakeMinistriesApi({
    listAllPendingRequests: vi.fn(() => Promise.resolve(pending)),
    listMinistries: vi.fn(() => Promise.resolve(ministries)),
    ...overrides,
  });
  render(
    <MemoryRouter>
      <GestaoPage api={api} />
    </MemoryRouter>,
  );
  return api;
}

describe('GestaoPage (tela 42)', () => {
  it('mostra carregando antes dos dados', () => {
    renderPage({ listAllPendingRequests: vi.fn(() => new Promise<never>(() => {})) });
    expect(screen.getByText('Carregando…')).toBeInTheDocument();
  });

  it('mostra os pedidos de todos os ministérios, cada um com o destino, sem nota de "Mais"', async () => {
    renderPage();
    expect(await screen.findByText('Camila Moreira')).toBeInTheDocument();
    expect(screen.getByText('João Alves')).toBeInTheDocument();
    expect(screen.getByText('Haja Luz · São Paulo')).toBeInTheDocument();
    expect(screen.getByText('Vida Nova · Sumaré')).toBeInTheDocument();
    expect(screen.queryByText(/Mais \d+ pedido/)).not.toBeInTheDocument();
    expect(screen.getByText('2', { selector: '.count-badge' })).toBeInTheDocument();
  });

  it('vazio: "Nenhum pedido pendente"', async () => {
    renderPage({ listAllPendingRequests: vi.fn(() => Promise.resolve([])) });
    expect(await screen.findByText('Nenhum pedido pendente')).toBeInTheDocument();
  });

  it('erro ao carregar mostra alerta com "Tentar de novo" que relê', async () => {
    const list = vi
      .fn<() => Promise<PersonRow[]>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([]);
    renderPage({ listAllPendingRequests: list as never });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar. Tente de novo.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Nenhum pedido pendente')).toBeInTheDocument();
  });

  it('"Tentar de novo" da carga é botão primário âmbar (btn btn-primary, 44 px)', async () => {
    renderPage({
      listAllPendingRequests: vi.fn(() => Promise.reject(new Error('offline'))) as never,
    });
    expect(await screen.findByRole('button', { name: 'Tentar de novo' })).toHaveClass(
      'btn',
      'btn-primary',
    );
  });

  it('aprova inline no ministério de destino e tira o cartão da lista', async () => {
    const api = renderPage();
    await screen.findByText('Camila Moreira');
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar Camila Moreira em Haja Luz' }));
    await waitFor(() => expect(api.callable.approve).toHaveBeenCalledWith('hajaluz', 'camila'));
    await waitFor(() => expect(screen.queryByText('Camila Moreira')).not.toBeInTheDocument());
    expect(screen.getByText('✓ Camila Moreira agora é membro de Haja Luz')).toBeInTheDocument();
  });

  it('recusa inline com o ministério de destino', async () => {
    const api = renderPage();
    await screen.findByText('João Alves');
    fireEvent.click(screen.getByRole('button', { name: 'Recusar João Alves em Vida Nova' }));
    await waitFor(() => expect(api.callable.reject).toHaveBeenCalledWith('vidanova', 'joao'));
    await waitFor(() => expect(screen.queryByText('João Alves')).not.toBeInTheDocument());
  });

  it('erro de ação mostra a mensagem do servidor e mantém o pedido', async () => {
    renderPage({
      callable: {
        approve: vi.fn(() =>
          Promise.reject(new CallableError('failed-precondition', 'Esse pedido não existe mais.')),
        ),
      },
    });
    await screen.findByText('Camila Moreira');
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar Camila Moreira em Haja Luz' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esse pedido não existe mais.');
    expect(screen.getByText('Camila Moreira')).toBeInTheDocument();
  });

  it('menu com Ministérios (N ministérios), Estatísticas da app e Admins da app', async () => {
    renderPage();
    await screen.findByText('Camila Moreira');
    const ministriesLink = screen.getByRole('link', { name: /^Ministérios/ });
    expect(ministriesLink).toHaveAttribute('href', '/gestao/ministerios');
    expect(ministriesLink).toHaveTextContent('3 ministérios · criar e editar nome e cidade');
    expect(screen.getByRole('link', { name: /^Estatísticas da app/ })).toHaveTextContent(
      'PDFs, espaço e cifras mais usadas',
    );
    const admins = screen.getByRole('link', { name: /^Admins da app/ });
    expect(admins).toHaveAttribute('href', '/gestao/admins');
    expect(admins).toHaveTextContent('Quem pode gerenciar tudo');
  });

  it('usa "1 ministério" no singular', async () => {
    renderPage({ listMinistries: vi.fn(() => Promise.resolve([ministries[0]!])) });
    await screen.findByText('Camila Moreira');
    expect(screen.getByRole('link', { name: /^Ministérios/ })).toHaveTextContent(
      '1 ministério · criar',
    );
  });

  it('não repete o destino dentro do cartão além do chip', async () => {
    renderPage();
    const card = (await screen.findByText('Camila Moreira')).closest('li');
    expect(within(card!).queryByText(/Pediu em/)).not.toBeInTheDocument();
  });
});
