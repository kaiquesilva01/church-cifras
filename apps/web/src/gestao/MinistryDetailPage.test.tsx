import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { MinistriesApi, PersonRow } from '../ministries/ministriesApi';
import { createFakeMinistriesApi } from '../test/fakeMinistriesApi';
import { MinistryDetailPage } from './MinistryDetailPage';

const ministries = [
  { id: 'hajaluz', name: 'Haja Luz', city: 'São Paulo', nameNormalized: 'haja luz' },
  { id: 'vidanova', name: 'Vida Nova', city: 'Sumaré', nameNormalized: 'vida nova' },
];

const lucas: PersonRow = {
  uid: 'lucas',
  displayName: 'Lucas Andrade',
  email: null,
  photoURL: null,
  role: 'admin',
};
const marina: PersonRow = {
  uid: 'marina',
  displayName: 'Marina Souza',
  email: null,
  photoURL: null,
  role: 'member',
};

function renderPage(overrides: Parameters<typeof createFakeMinistriesApi>[0] = {}) {
  const api: MinistriesApi = createFakeMinistriesApi({
    listMinistries: vi.fn(() => Promise.resolve(ministries)),
    listMembers: vi.fn(() => Promise.resolve([lucas])),
    countMembers: vi.fn(() => Promise.resolve(1)),
    listRequests: vi.fn(() => Promise.resolve([])),
    ...overrides,
  });
  render(
    <MemoryRouter>
      <MinistryDetailPage api={api} ministryId="hajaluz" />
    </MemoryRouter>,
  );
  return api;
}

describe('MinistryDetailPage (tela 45)', () => {
  it('mostra carregando antes dos dados', () => {
    renderPage({ listMinistries: vi.fn(() => new Promise<never>(() => {})) });
    expect(screen.getByText('Carregando…')).toBeInTheDocument();
  });

  it('cabeçalho com eyebrow, nome, cidade e a contagem de membros (countMembers, não listMembers)', async () => {
    // Fixture consistente: uma pessoa na lista, então a contagem é 1 (a página recalcula com a lista).
    const api = renderPage({ countMembers: vi.fn(() => Promise.resolve(1)) });
    expect(await screen.findByRole('heading', { name: 'Haja Luz' })).toBeInTheDocument();
    expect(screen.getByText('Gestão · Ministérios')).toBeInTheDocument();
    expect(await screen.findByText('São Paulo · 1 membro')).toBeInTheDocument();
    expect(api.countMembers).toHaveBeenCalledWith('hajaluz');
  });

  it('reusa PeoplePage do ministério, em visão de admin da app, sem "(você)"', async () => {
    const api = renderPage();
    expect(await screen.findByRole('heading', { name: 'Pedidos pendentes' })).toBeInTheDocument();
    // As listas são lidas num efeito, depois do título: espera a pessoa antes de conferir a chamada.
    expect(await screen.findByText('Lucas Andrade')).toBeInTheDocument();
    expect(api.listMembers).toHaveBeenCalledWith('hajaluz');
    expect(screen.queryByText('(você)')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Papel de Lucas Andrade:/ })).not.toHaveAttribute(
      'aria-disabled',
    );
  });

  it('um único "‹ Voltar" (para /gestao/ministerios) e sem o título "Pessoas" repetido', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Haja Luz' });
    const backs = screen.getAllByRole('link', { name: /Voltar/ });
    expect(backs).toHaveLength(1);
    expect(backs[0]).toHaveAttribute('href', '/gestao/ministerios');
    expect(screen.queryByRole('heading', { name: 'Pessoas' })).not.toBeInTheDocument();
  });

  it('a contagem do cabeçalho acompanha remoções feitas na lista de pessoas', async () => {
    const listMembers = vi
      .fn<() => Promise<PersonRow[]>>()
      .mockResolvedValueOnce([lucas, marina])
      .mockResolvedValue([lucas]);
    const api = renderPage({ listMembers, countMembers: vi.fn(() => Promise.resolve(2)) });
    expect(await screen.findByText('São Paulo · 2 membros')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: /^Papel de Marina Souza:/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remover do ministério' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover' }));
    await waitFor(() =>
      expect(api.callable.removeMember).toHaveBeenCalledWith('hajaluz', 'marina'),
    );
    expect(await screen.findByText('São Paulo · 1 membro')).toBeInTheDocument();
  });

  it('erro ao carregar o ministério mostra alerta e "Tentar de novo"', async () => {
    const list = vi
      .fn<() => Promise<typeof ministries>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(ministries);
    renderPage({ listMinistries: list });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar. Tente de novo.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('heading', { name: 'Haja Luz' })).toBeInTheDocument();
  });

  it('ministério que não existe mostra aviso, sem pessoas', async () => {
    renderPage({ listMinistries: vi.fn(() => Promise.resolve([])) });
    expect(await screen.findByText('Ministério não encontrado')).toBeInTheDocument();
  });

  it('"Editar" abre a folha preenchida e salva com updateMinistry', async () => {
    const api = renderPage();
    await screen.findByRole('heading', { name: 'Haja Luz' });
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(await screen.findByRole('dialog', { name: 'Editar ministério' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('Haja Luz');
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Campinas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() =>
      expect(api.callable.updateMinistry).toHaveBeenCalledWith('hajaluz', 'Haja Luz', 'Campinas'),
    );
    expect(await screen.findByText('Campinas · 1 membro')).toBeInTheDocument();
  });
});
