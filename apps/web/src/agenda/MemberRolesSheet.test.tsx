import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AgendaApi, MemberEntry } from './agendaApi';
import { MemberRolesSheet } from './MemberRolesSheet';
import type { Role } from './types';

const ROLES: Role[] = [
  { id: 'guitarra', name: 'Guitarra', createdAt: null, createdBy: 'uid-admin' },
  { id: 'backing-vocal', name: 'Backing Vocal', createdAt: null, createdBy: 'uid-admin' },
];

const ANA: MemberEntry = {
  uid: 'ana',
  displayName: 'Ana',
  email: null,
  photoURL: null,
  roles: ['guitarra'],
};

function renderSheet({
  setMemberRoles = vi.fn(async () => undefined),
  member = ANA,
  roles = ROLES,
}: {
  setMemberRoles?: AgendaApi['setMemberRoles'];
  member?: MemberEntry;
  roles?: Role[];
} = {}) {
  const api = { setMemberRoles } as unknown as AgendaApi;
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(
    <MemberRolesSheet
      api={api}
      ministryId="hajaluz"
      member={member}
      roles={roles}
      onClose={onClose}
      onSaved={onSaved}
    />,
  );
  return { setMemberRoles, onClose, onSaved };
}

const switchNamed = (name: string) => screen.getByRole('switch', { name });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

describe('MemberRolesSheet', () => {
  it('uma alternância por função, ligada se a pessoa a exerce', () => {
    renderSheet();
    expect(screen.getByRole('heading', { name: 'Funções de Ana' })).toBeInTheDocument();
    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(2);
    expect(switchNamed('Guitarra')).toHaveAttribute('aria-checked', 'true');
    expect(switchNamed('Backing Vocal')).toHaveAttribute('aria-checked', 'false');
  });

  it('desligar e salvar grava as funções restantes, na ordem da lista', async () => {
    const { setMemberRoles, onSaved } = renderSheet();
    fireEvent.click(switchNamed('Backing Vocal'));
    fireEvent.click(switchNamed('Guitarra'));
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(['backing-vocal']));
    expect(setMemberRoles).toHaveBeenCalledWith('hajaluz', 'ana', ['backing-vocal']);
  });

  it('função excluída aparece como linha, pode ser desmarcada e some ao salvar', async () => {
    const { setMemberRoles, onSaved } = renderSheet({
      member: { ...ANA, roles: ['guitarra', 'apagada'] },
    });
    const orphan = switchNamed('Função excluída');
    expect(orphan).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(orphan);
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(['guitarra']));
    expect(setMemberRoles).toHaveBeenCalledWith('hajaluz', 'ana', ['guitarra']);
  });

  it('sem funções cadastradas: vazio dentro da folha, sem alternâncias', () => {
    renderSheet({ member: { ...ANA, roles: [] }, roles: [] });
    expect(screen.getByText('Nenhuma função cadastrada')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Crie funções como Guitarra, Backing Vocal ou Sonoplastia para escalar a equipe.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryAllByRole('switch')).toHaveLength(0);
  });

  it('a 31ª função não liga e mostra o limite', () => {
    const many: Role[] = Array.from({ length: 31 }, (_, i) => ({
      id: `funcao-${i + 1}`,
      name: `Função ${i + 1}`,
      createdAt: null,
      createdBy: 'uid-admin',
    }));
    const marked = many.slice(0, 30).map((r) => r.id);
    renderSheet({ member: { ...ANA, roles: marked }, roles: many });
    fireEvent.click(switchNamed('Função 31'));
    expect(switchNamed('Função 31')).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Limite de 30 funções por pessoa. Desmarque uma para marcar outra.',
    );
  });

  it('erro ao salvar mantém a folha aberta com alerta', async () => {
    const setMemberRoles = vi.fn(async () => {
      throw new Error('falhou');
    });
    const { onSaved, onClose } = renderSheet({ setMemberRoles });
    save();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível salvar. Tente de novo.',
    );
    expect(onSaved).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Esc fecha', () => {
    const { onClose } = renderSheet();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
