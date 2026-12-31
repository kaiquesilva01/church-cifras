import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { FuncoesPage } from './FuncoesPage';
import type { Role } from './types';

const GUITARRA: Role = {
  id: 'guitarra',
  name: 'Guitarra',
  createdAt: null,
  createdBy: 'uid-admin',
};
const BACKING: Role = {
  id: 'backing-vocal',
  name: 'Backing Vocal',
  createdAt: null,
  createdBy: 'uid-admin',
};

const ANA: MemberEntry = {
  uid: 'ana',
  displayName: 'Ana',
  email: null,
  photoURL: null,
  roles: ['backing-vocal', 'guitarra'],
};

const BRUNO: MemberEntry = {
  uid: 'bruno',
  displayName: 'Bruno',
  email: null,
  photoURL: null,
  roles: [],
};

function fakeApi(overrides: Partial<Record<keyof AgendaApi, unknown>> = {}) {
  return {
    listRoles: vi.fn(async () => [GUITARRA, BACKING]),
    listMembers: vi.fn(async () => [ANA]),
    createRole: vi.fn(async () => undefined),
    deleteRole: vi.fn(async () => undefined),
    setMemberRoles: vi.fn(async () => undefined),
    ...overrides,
  } as unknown as AgendaApi & {
    listRoles: ReturnType<typeof vi.fn>;
    listMembers: ReturnType<typeof vi.fn>;
    deleteRole: ReturnType<typeof vi.fn>;
  };
}

function renderPage(api: AgendaApi) {
  return render(
    <MemoryRouter>
      <FuncoesPage api={api} ministryId="hajaluz" createdBy="uid-admin" backTo="/" />
    </MemoryRouter>,
  );
}

describe('FuncoesPage', () => {
  it('mostra esqueletos enquanto carrega', () => {
    const api = fakeApi({ listRoles: vi.fn(() => new Promise<Role[]>(() => undefined)) });
    const { container } = renderPage(api);

    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.getByText('Carregando…')).toBeInTheDocument();
  });

  it('sem funções: vazio com a frase da especificação; membros com "Sem função"', async () => {
    const api = fakeApi({
      listRoles: vi.fn(async () => []),
      listMembers: vi.fn(async () => [BRUNO]),
    });
    renderPage(api);

    expect(await screen.findByText('Nenhuma função cadastrada')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Crie funções como Guitarra, Backing Vocal ou Sonoplastia para escalar a equipe.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Funções de Bruno: Sem função' }),
    ).toBeInTheDocument();
  });

  it('lista as funções e o resumo de cada membro', async () => {
    renderPage(fakeApi());

    expect(await screen.findByText('Guitarra')).toBeInTheDocument();
    expect(screen.getByText('Backing Vocal')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Funções de Ana: Guitarra, Backing Vocal' }),
    ).toBeInTheDocument();
  });

  it('o nome da função não é botão', async () => {
    renderPage(fakeApi());

    await screen.findByText('Guitarra');
    expect(screen.queryByRole('button', { name: 'Guitarra' })).toBeNull();
  });

  it('tocar na função muda a seção e o ícone', async () => {
    const updateRoleLook = vi.fn(async () => undefined);
    const listRoles = vi
      .fn<() => Promise<Role[]>>()
      .mockResolvedValueOnce([GUITARRA, BACKING])
      .mockReturnValue(new Promise(() => undefined));
    const api = fakeApi({ updateRoleLook, listRoles });
    renderPage(api);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Mudar seção e ícone de Backing Vocal' }),
    );
    const sheet = screen.getByRole('dialog', { name: 'Backing Vocal' });
    expect(within(sheet).getByRole('radio', { name: 'Voz & Liderança' })).toBeChecked();
    fireEvent.click(within(sheet).getByRole('radio', { name: 'Coral' }));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(updateRoleLook).toHaveBeenCalledWith('hajaluz', 'backing-vocal', {
      section: 'voz',
      icon: 'coral',
    });
    await waitFor(() => expect(listRoles).toHaveBeenCalledTimes(2));
    // A releitura ainda não voltou, e a função já mostra o ícone novo.
    fireEvent.click(screen.getByRole('button', { name: 'Mudar seção e ícone de Backing Vocal' }));
    expect(screen.getByRole('radio', { name: 'Coral' })).toBeChecked();
  });

  it('ao mudar o ícone, Shift+Tab no primeiro item dá a volta dentro da folha', async () => {
    renderPage(fakeApi());
    fireEvent.click(await screen.findByRole('button', { name: 'Mudar seção e ícone de Guitarra' }));
    const close = screen.getByRole('button', { name: 'Fechar' });
    close.focus();
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveFocus();
  });

  it('erro ao mudar o ícone: avisa e a folha continua aberta', async () => {
    renderPage(fakeApi({ updateRoleLook: vi.fn(async () => Promise.reject(new Error('rede'))) }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Mudar seção e ícone de Backing Vocal' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar.');
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeEnabled();
  });

  it('erro ao carregar: alerta e Tentar de novo recarrega', async () => {
    const listRoles = vi
      .fn<() => Promise<Role[]>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([GUITARRA, BACKING]);
    const api = fakeApi({ listRoles });
    renderPage(api);

    const alert = await screen.findByRole('alert');
    expect(
      within(alert).getByText('Não foi possível carregar. Tente de novo.'),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    expect(await screen.findByText('Guitarra')).toBeInTheDocument();
    expect(listRoles).toHaveBeenCalledTimes(2);
  });

  it('excluir abre a confirmação com o texto exato e apaga', async () => {
    const api = fakeApi();
    renderPage(api);

    fireEvent.click(await screen.findByRole('button', { name: 'Excluir função Guitarra' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Excluir função "Guitarra"?')).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Quem já tem essa função marcada continua com ela até você desmarcar. Escalas futuras que a usarem vão precisar de ajuste manual.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    await waitFor(() => expect(api.deleteRole).toHaveBeenCalledWith('hajaluz', 'guitarra'));
  });

  it('erro ao excluir mantém a confirmação com a mensagem', async () => {
    const api = fakeApi({ deleteRole: vi.fn(async () => Promise.reject(new Error('falhou'))) });
    renderPage(api);

    fireEvent.click(await screen.findByRole('button', { name: 'Excluir função Guitarra' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Excluir' }));

    expect(
      await within(dialog).findByText('Não foi possível excluir. Tente de novo.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('Nova função abre a folha', async () => {
    renderPage(fakeApi());

    fireEvent.click(await screen.findByRole('button', { name: '+ Nova função' }));

    expect(await screen.findByRole('dialog', { name: 'Nova função' })).toBeInTheDocument();
  });
});
