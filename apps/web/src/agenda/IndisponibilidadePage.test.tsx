import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { AgendaApi } from './agendaApi';
import { IndisponibilidadePage } from './IndisponibilidadePage';
import type { Unavailability } from './types';

const item = (date: string, reason?: string, memberId = 'ana'): Unavailability => ({
  id: `${memberId}_${date}`,
  memberId,
  date,
  ...(reason !== undefined ? { reason } : {}),
  createdAt: null,
  createdBy: memberId,
});

/** Api falsa; cada método pode ser sobrescrito pelo teste. */
function renderPage(overrides: Partial<AgendaApi> = {}, isAdmin = false) {
  const api = {
    listUnavailability: vi.fn(async () => [] as Unavailability[]),
    createUnavailability: vi.fn(async () => undefined),
    deleteUnavailability: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as AgendaApi;
  render(
    <MemoryRouter>
      <IndisponibilidadePage
        api={api}
        ministryId="hajaluz"
        memberId="ana"
        memberName="Ana"
        isAdmin={isAdmin}
      />
    </MemoryRouter>,
  );
  return { api };
}

describe('IndisponibilidadePage', () => {
  it('mostra esqueleto enquanto carrega', () => {
    renderPage({
      listUnavailability: vi.fn(() => new Promise<Unavailability[]>(() => {})),
    });
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it('sem registros: vazio com o texto da especificação', async () => {
    renderPage();
    expect(await screen.findByText('Nenhuma indisponibilidade registrada')).toBeInTheDocument();
    expect(
      screen.getByText('Registre as datas em que você não pode se apresentar.'),
    ).toBeInTheDocument();
  });

  it('lista em ordem crescente, passadas e futuras, com data e motivo', async () => {
    renderPage({
      listUnavailability: vi.fn(async () => [item('2026-12-21', 'Viagem'), item('2027-01-10')]),
    });
    await screen.findByText('seg · 21/12/2026');
    const names = Array.from(document.querySelectorAll('.funcao-row-name')).map(
      (el) => el.textContent,
    );
    expect(names).toEqual(['seg · 21/12/2026', 'dom · 10/01/2027']);
    const firstRow = document.querySelectorAll('.funcao-row')[0] as HTMLElement;
    expect(firstRow.textContent).toContain('Viagem');
  });

  it('item sem motivo não mostra segunda linha', async () => {
    renderPage({ listUnavailability: vi.fn(async () => [item('2027-01-10')]) });
    await screen.findByText('dom · 10/01/2027');
    expect(document.querySelector('.indisp-reason')).toBeNull();
  });

  it('erro ao carregar: alerta e Tentar de novo recarrega', async () => {
    const listUnavailability = vi
      .fn<AgendaApi['listUnavailability']>()
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce([item('2026-12-21', 'Viagem')]);
    renderPage({ listUnavailability });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar. Tente de novo.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('seg · 21/12/2026')).toBeInTheDocument();
    expect(listUnavailability).toHaveBeenCalledTimes(2);
  });

  it('remover apaga direto, sem caixa de confirmação', async () => {
    const { api } = renderPage({
      listUnavailability: vi.fn(async () => [item('2026-12-21', 'Viagem')]),
    });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remover indisponibilidade de seg · 21/12/2026' }),
    );
    await waitFor(() => expect(screen.queryByText('seg · 21/12/2026')).toBeNull());
    expect(api.deleteUnavailability).toHaveBeenCalledWith('hajaluz', 'ana_2026-12-21');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('erro ao remover: alerta inline abaixo da lista e o item continua', async () => {
    renderPage({
      listUnavailability: vi.fn(async () => [item('2026-12-21', 'Viagem')]),
      deleteUnavailability: vi.fn(async () => {
        throw new Error('rede');
      }),
    });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remover indisponibilidade de seg · 21/12/2026' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível remover. Tente de novo.',
    );
    expect(screen.getByText('seg · 21/12/2026')).toBeInTheDocument();
  });

  it('+ Nova indisponibilidade abre a folha com Músico travado', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: '+ Nova indisponibilidade' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Nova indisponibilidade');
    expect(screen.getByLabelText('Músico')).toHaveValue('Ana');
  });

  it('depois de registrar, a lista é recarregada', async () => {
    const listUnavailability = vi
      .fn<AgendaApi['listUnavailability']>()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([item('2026-12-21')]);
    const { api } = renderPage({ listUnavailability });
    fireEvent.click(await screen.findByRole('button', { name: '+ Nova indisponibilidade' }));
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-21' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));
    expect(await screen.findByText('seg · 21/12/2026')).toBeInTheDocument();
    expect(listUnavailability).toHaveBeenCalledTimes(2);
    expect(api.createUnavailability).toHaveBeenCalledTimes(1);
  });
});

describe('IndisponibilidadePage do admin', () => {
  const member = (uid: string, displayName: string) => ({
    uid,
    displayName,
    email: null,
    photoURL: null,
    roles: [],
  });
  const adminApi = (items: Unavailability[]) => ({
    listAllUnavailability: vi.fn(async () => items),
    listMembers: vi.fn(async () => [member('ana', 'Ana'), member('bia', 'Bia')]),
  });
  const team = () => screen.findByRole('region', { name: 'Indisponibilidade da equipe' });

  it('mostra de quem é cada data da equipe, com o motivo', async () => {
    renderPage(adminApi([item('2026-12-21', 'Viagem', 'bia')]), true);
    const row = within(await team()).getByRole('listitem');
    expect(row).toHaveTextContent('Bia');
    expect(row).toHaveTextContent('seg · 21/12/2026');
    expect(row).toHaveTextContent('Viagem');
  });

  it('separa as próprias datas das da equipe e só deixa remover as próprias', async () => {
    renderPage(adminApi([item('2026-12-21', undefined, 'bia'), item('2027-01-10')]), true);
    const region = await team();
    expect(within(region).queryByText('dom · 10/01/2027')).toBeNull();
    expect(within(region).queryByRole('button')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Remover indisponibilidade de dom · 10/01/2027' }),
    ).toBeInTheDocument();
  });

  it('data já registrada por outra pessoa não impede o admin de registrar a própria', async () => {
    const { api } = renderPage(adminApi([item('2026-12-21', undefined, 'bia')]), true);
    fireEvent.click(await screen.findByRole('button', { name: '+ Nova indisponibilidade' }));
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-21' } });
    fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));
    await waitFor(() => expect(api.createUnavailability).toHaveBeenCalledTimes(1));
  });

  it('quem saiu do ministério aparece sem nome, sem quebrar a lista', async () => {
    renderPage(adminApi([item('2026-12-21', undefined, 'saiu')]), true);
    expect(within(await team()).getByRole('listitem')).toHaveTextContent(
      'Pessoa fora do ministério',
    );
  });

  it('equipe sem registros mostra o vazio', async () => {
    renderPage(adminApi([]), true);
    expect(await team()).toHaveTextContent('Ninguém da equipe registrou indisponibilidade.');
  });

  it('o membro não vê a seção nem lê a dos outros', async () => {
    const all = adminApi([]);
    renderPage(all);
    await screen.findByText('Nenhuma indisponibilidade registrada');
    expect(screen.queryByRole('region', { name: 'Indisponibilidade da equipe' })).toBeNull();
    expect(all.listAllUnavailability).not.toHaveBeenCalled();
  });
});
