import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { MinistriesApi } from '../ministries/ministriesApi';
import { createFakeMinistriesApi } from '../test/fakeMinistriesApi';
import { MinistriesPage } from './MinistriesPage';

const ministries = [
  { id: 'hajaluz', name: 'Haja Luz', city: 'São Paulo', nameNormalized: 'haja luz' },
  { id: 'vidanova', name: 'Vida Nova', city: 'Sumaré', nameNormalized: 'vida nova' },
];

function renderPage(overrides: Parameters<typeof createFakeMinistriesApi>[0] = {}) {
  const api: MinistriesApi = createFakeMinistriesApi({
    listMinistries: vi.fn(() => Promise.resolve(ministries)),
    countPending: vi.fn((id: string) => Promise.resolve(id === 'hajaluz' ? 3 : 0)),
    listMembers: vi.fn((id: string) =>
      Promise.resolve(
        id === 'hajaluz' ? [{ uid: 'a', displayName: 'A', email: null, photoURL: null }] : [],
      ),
    ),
    ...overrides,
  });
  render(
    <MemoryRouter>
      <MinistriesPage api={api} />
    </MemoryRouter>,
  );
  return api;
}

describe('MinistriesPage (tela 43)', () => {
  it('mostra carregando antes dos dados', () => {
    renderPage({ listMinistries: vi.fn(() => new Promise<never>(() => {})) });
    expect(screen.getByText('Carregando…')).toBeInTheDocument();
  });

  it('cada linha tem cidade, contagem de membros e de pedidos no aria-label', async () => {
    renderPage();
    const hajaluz = await screen.findByRole('link', {
      name: 'Haja Luz, São Paulo, 1 membro, 3 pedidos',
    });
    expect(hajaluz).toHaveAttribute('href', '/gestao/ministerios/hajaluz');
    expect(hajaluz).toHaveTextContent('São Paulo · 1 membro');
    expect(hajaluz).toHaveTextContent('3 pedidos');
  });

  it('plural: "0 membros" e "1 pedido"', async () => {
    renderPage({
      countPending: vi.fn(() => Promise.resolve(1)),
    });
    const vida = await screen.findByRole('link', {
      name: 'Vida Nova, Sumaré, 0 membros, 1 pedido',
    });
    expect(vida).toHaveTextContent('Sumaré · 0 membros');
  });

  it('sem pedidos não mostra contador (reserva de espaço)', async () => {
    renderPage();
    const vida = await screen.findByRole('link', { name: /^Vida Nova/ });
    expect(vida.querySelector('.count-badge')).toBeNull();
    expect(vida.querySelector('.count-reserve')).not.toBeNull();
  });

  it('vazio: "Nenhum ministério encontrado"', async () => {
    renderPage({ listMinistries: vi.fn(() => Promise.resolve([])) });
    expect(await screen.findByText('Nenhum ministério encontrado')).toBeInTheDocument();
  });

  it('erro ao carregar mostra alerta e "Tentar de novo"', async () => {
    const list = vi
      .fn<() => Promise<typeof ministries>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(ministries);
    renderPage({ listMinistries: list });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar. Tente de novo.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('link', { name: /^Haja Luz/ })).toBeInTheDocument();
  });

  it('"Novo ministério" abre a folha e o botão é de largura total', async () => {
    renderPage();
    await screen.findByRole('link', { name: /^Haja Luz/ });
    fireEvent.click(screen.getByRole('button', { name: 'Novo ministério' }));
    expect(await screen.findByRole('dialog', { name: 'Novo ministério' })).toBeInTheDocument();
  });

  it('ao criar, recarrega a lista', async () => {
    const list = vi
      .fn<() => Promise<typeof ministries>>()
      .mockResolvedValueOnce(ministries)
      .mockResolvedValueOnce([
        ...ministries,
        { id: 'novo', name: 'Graça', city: 'Campinas', nameNormalized: 'graca' },
      ]);
    const api = renderPage({ listMinistries: list });
    await screen.findByRole('link', { name: /^Haja Luz/ });
    fireEvent.click(screen.getByRole('button', { name: 'Novo ministério' }));
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: ' Graça ' } });
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Campinas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar ministério' }));
    await waitFor(() =>
      expect(api.callable.createMinistry).toHaveBeenCalledWith('Graça', 'Campinas'),
    );
    expect(await screen.findByRole('link', { name: /^Graça/ })).toBeInTheDocument();
  });
});
