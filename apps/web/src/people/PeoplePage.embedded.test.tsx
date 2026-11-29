import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { MinistriesApi, PersonRow } from '../ministries/ministriesApi';
import { createFakeMinistriesApi } from '../test/fakeMinistriesApi';
import { PeoplePage, type PeoplePageProps } from './PeoplePage';

const requests: PersonRow[] = [
  { uid: 'camila', displayName: 'Camila Moreira', email: 'camila@exemplo.test', photoURL: null },
];
const members: PersonRow[] = [
  { uid: 'lucas', displayName: 'Lucas Andrade', email: null, photoURL: null, role: 'admin' },
  { uid: 'marina', displayName: 'Marina Souza', email: null, photoURL: null, role: 'member' },
  { uid: 'pedro', displayName: 'Pedro Lima', email: null, photoURL: null, role: 'member' },
  { uid: 'ana', displayName: 'Ana Costa', email: null, photoURL: null, role: 'admin' },
];

function renderPeople(
  extra: Partial<PeoplePageProps> = {},
  api: MinistriesApi = createFakeMinistriesApi({
    listRequests: vi.fn(() => Promise.resolve(requests)),
    listMembers: vi.fn(() => Promise.resolve(members)),
  }),
) {
  render(
    <MemoryRouter>
      <PeoplePage api={api} ministryId="hajaluz" ministryName="Haja Luz" appAdminView {...extra} />
    </MemoryRouter>,
  );
  return api;
}

describe('PeoplePage: visão embutida (detalhe da Gestão)', () => {
  it('embedded esconde o Voltar, o nome do ministério e o título Pessoas', async () => {
    renderPeople({ embedded: true });
    await screen.findByText('Camila Moreira');
    expect(screen.queryByRole('link', { name: /Voltar/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Pessoas' })).not.toBeInTheDocument();
    expect(document.querySelector('.section-eyebrow')).toBeNull();
  });

  it('embedded também esconde o Voltar na falha de carregamento', async () => {
    renderPeople(
      { embedded: true },
      createFakeMinistriesApi({
        listRequests: vi.fn(() => Promise.reject(new Error('offline'))),
      }),
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Voltar/ })).not.toBeInTheDocument();
  });

  it('sem embedded, o Voltar vai para /mais por padrão', async () => {
    renderPeople();
    await screen.findByText('Camila Moreira');
    expect(screen.getByRole('link', { name: /Voltar/ })).toHaveAttribute('href', '/mais');
  });

  it('sem embedded, o Voltar usa backTo', async () => {
    renderPeople({ backTo: '/gestao' });
    await screen.findByText('Camila Moreira');
    expect(screen.getByRole('link', { name: /Voltar/ })).toHaveAttribute('href', '/gestao');
  });

  it('onMembersChange informa a contagem ao carregar e depois de remover', async () => {
    const onMembersChange = vi.fn();
    const api = createFakeMinistriesApi({
      listRequests: vi.fn(() => Promise.resolve(requests)),
      listMembers: vi
        .fn<() => Promise<PersonRow[]>>()
        .mockResolvedValueOnce(members)
        .mockResolvedValue(members.filter((m) => m.uid !== 'pedro')),
    });
    renderPeople({ onMembersChange }, api);
    await screen.findByText('Pedro Lima');
    await waitFor(() => expect(onMembersChange).toHaveBeenLastCalledWith(4));
    fireEvent.click(screen.getByRole('button', { name: /^Papel de Pedro Lima:/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Remover do ministério' }));
    const dialog = screen.getByRole('dialog', { name: 'Remover Pedro Lima de Haja Luz?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remover' }));
    await waitFor(() => expect(onMembersChange).toHaveBeenLastCalledWith(3));
  });
});
