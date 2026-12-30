import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AgendaApi } from './agendaApi';
import { ScheduleAssignmentSheet } from './ScheduleAssignmentSheet';
import type { Role } from './types';

function renderSheet(overrides: Partial<AgendaApi> = {}) {
  const api = {
    listRoles: vi.fn(async () => [] as Role[]),
    listMembers: vi.fn(async () => []),
    createScheduleWithAssignments: vi.fn(async () => ({ scheduleId: 'sid-123' })),
    getMembersUnavailableByDate: vi.fn(async () => new Map()),
    ...overrides,
  } as unknown as AgendaApi;
  const onClose = vi.fn();
  const onCreated = vi.fn();
  render(
    <ScheduleAssignmentSheet
      api={api}
      ministryId="hajaluz"
      createdBy="uid-admin"
      onClose={onClose}
      onCreated={onCreated}
    />,
  );
  return { api, onClose, onCreated };
}

describe('ScheduleAssignmentSheet', () => {
  it('renderiza passo 1 (schedule) inicialmente', () => {
    renderSheet();
    expect(screen.getByText('Nova escala')).toBeInTheDocument();
    expect(screen.getByLabelText('Título')).toBeInTheDocument();
    expect(screen.getByLabelText('Data')).toBeInTheDocument();
    expect(screen.getByLabelText('Horário')).toBeInTheDocument();
  });

  it('botão no passo 1 tem texto "Próximo"', () => {
    renderSheet();
    expect(screen.getByRole('button', { name: 'Próximo' })).toBeInTheDocument();
  });

  it('clica "Próximo" valida e muda para passo 2 (assign)', async () => {
    renderSheet();
    const titleInput = screen.getByLabelText('Título');
    const dateInput = screen.getByLabelText('Data');
    const timeInput = screen.getByLabelText('Horário');

    fireEvent.change(titleInput, { target: { value: 'Culto de domingo' } });
    fireEvent.change(dateInput, { target: { value: '2026-12-27' } });
    fireEvent.change(timeInput, { target: { value: '19:30' } });

    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

    await waitFor(() => {
      expect(screen.queryByLabelText('Título')).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Criar escala' })).toBeInTheDocument();
  });

  it('passo 2: renderiza lista de funções (vazio se nenhuma)', async () => {
    renderSheet({
      listRoles: vi.fn(async () => [
        {
          id: 'vocais',
          name: 'Vocais',
          createdAt: null,
          createdBy: 'uid-admin',
        },
        {
          id: 'teclado',
          name: 'Teclado',
          createdAt: null,
          createdBy: 'uid-admin',
        },
      ]),
      listMembers: vi.fn(async () => [
        { uid: 'm1', displayName: 'Maria', email: null, photoURL: null, roles: ['vocais'] },
        { uid: 'm2', displayName: 'João', email: null, photoURL: null, roles: ['teclado'] },
      ]),
    });

    // Ir para passo 2
    const titleInput = screen.getByLabelText('Título');
    fireEvent.change(titleInput, { target: { value: 'Culto' } });
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-27' } });
    fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '19:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

    await waitFor(() => {
      expect(screen.getByText('Vocais')).toBeInTheDocument();
    });
    expect(screen.getByText('Teclado')).toBeInTheDocument();
  });

  it('passo 2: botão "Criar escala" sempre visível, mesmo com 0 funções', async () => {
    renderSheet({
      listRoles: vi.fn(async () => []),
    });

    // Ir para passo 2
    const titleInput = screen.getByLabelText('Título');
    fireEvent.change(titleInput, { target: { value: 'Culto' } });
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-27' } });
    fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '19:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Criar escala' })).toBeInTheDocument();
    });
  });

  it('clica "Criar escala" chama API e fecha', async () => {
    const { api, onCreated } = renderSheet({
      listRoles: vi.fn(async () => []),
    });

    // Ir para passo 2
    const titleInput = screen.getByLabelText('Título');
    fireEvent.change(titleInput, { target: { value: 'Culto' } });
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-27' } });
    fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '19:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Criar escala' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Criar escala' }));

    await waitFor(() => {
      expect(api.createScheduleWithAssignments).toHaveBeenCalled();
      expect(onCreated).toHaveBeenCalled();
    });
  });

  it('aviso consolidado (role="alert") aparece se membro indisponível', async () => {
    renderSheet({
      listRoles: vi.fn(async () => [
        { id: 'vocais', name: 'Vocais', createdAt: null, createdBy: 'uid-admin' },
      ]),
      listMembers: vi.fn(async () => [
        { uid: 'm1', displayName: 'Maria', email: null, photoURL: null, roles: ['vocais'] },
      ]),
      getMembersUnavailableByDate: vi.fn(async () => new Map([['m1', 'Viagem']])),
    });

    // Ir para passo 2
    const titleInput = screen.getByLabelText('Título');
    fireEvent.change(titleInput, { target: { value: 'Culto' } });
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-27' } });
    fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '19:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

    await waitFor(() => {
      expect(screen.getByText('Maria')).toBeInTheDocument();
    });

    // Selecionar Maria (que está indisponível)
    const checkbox = screen.getByRole('checkbox', { name: 'Maria' });
    fireEvent.click(checkbox);

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(alert).toBeInTheDocument();
      expect(alert.textContent).toContain('indisponível');
    });
  });

  it('rótulo "Indisponível nessa data" ou motivo aparece abaixo de chip desabilitado', async () => {
    renderSheet({
      listRoles: vi.fn(async () => [
        { id: 'vocais', name: 'Vocais', createdAt: null, createdBy: 'uid-admin' },
      ]),
      listMembers: vi.fn(async () => [
        { uid: 'm1', displayName: 'Maria', email: null, photoURL: null, roles: ['vocais'] },
      ]),
      getMembersUnavailableByDate: vi.fn(async () => new Map([['m1', 'Viagem']])),
    });

    // Ir para passo 2
    const titleInput = screen.getByLabelText('Título');
    fireEvent.change(titleInput, { target: { value: 'Culto' } });
    fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2026-12-27' } });
    fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '19:30' } });
    fireEvent.click(screen.getByRole('button', { name: 'Próximo' }));

    await waitFor(() => {
      expect(screen.getByText('Maria')).toBeInTheDocument();
    });
    // O chip de Maria deve estar desabilitado e mostrar o motivo
    expect(screen.getByText('Viagem')).toBeInTheDocument();
  });
});
