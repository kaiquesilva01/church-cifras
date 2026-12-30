import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AgendaApi } from './agendaApi';
import { NovaIndisponibilidadeSheet } from './NovaIndisponibilidadeSheet';

function renderSheet({
  createUnavailability = vi.fn(async () => undefined),
  takenDates = new Set<string>(),
}: {
  createUnavailability?: AgendaApi['createUnavailability'];
  takenDates?: ReadonlySet<string>;
} = {}) {
  const api = { createUnavailability } as unknown as AgendaApi;
  const onClose = vi.fn();
  const onCreated = vi.fn();
  render(
    <NovaIndisponibilidadeSheet
      api={api}
      ministryId="hajaluz"
      memberId="ana"
      memberName="Ana"
      takenDates={takenDates}
      onClose={onClose}
      onCreated={onCreated}
    />,
  );
  return { createUnavailability, onClose, onCreated };
}

const dateInput = () => screen.getByLabelText('Data');
const reasonInput = () => screen.getByLabelText('Motivo (opcional)');
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Registrar' }));

describe('NovaIndisponibilidadeSheet', () => {
  it('foca o campo Data ao abrir', () => {
    renderSheet();
    expect(dateInput()).toHaveFocus();
  });

  it('mostra Músico travado com o nome da pessoa', () => {
    renderSheet();
    const musico = screen.getByLabelText('Músico') as HTMLInputElement;
    expect(musico.readOnly).toBe(true);
    expect(musico.value).toBe('Ana');
  });

  it('data vazia: erro no campo e nenhuma chamada à API', () => {
    const { createUnavailability } = renderSheet();
    submit();
    expect(screen.getByText('Escolha a data.')).toBeInTheDocument();
    expect(createUnavailability).not.toHaveBeenCalled();
  });

  it('data que já tem registro: erro no campo, sem alerta de página', () => {
    const { createUnavailability } = renderSheet({ takenDates: new Set(['2026-12-21']) });
    fireEvent.change(dateInput(), { target: { value: '2026-12-21' } });
    submit();
    expect(screen.getByText('Você já registrou indisponibilidade nessa data.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(createUnavailability).not.toHaveBeenCalled();
  });

  it('motivo com mais de 120 caracteres: erro no campo', () => {
    const { createUnavailability } = renderSheet();
    fireEvent.change(dateInput(), { target: { value: '2026-12-21' } });
    fireEvent.change(reasonInput(), { target: { value: 'a'.repeat(121) } });
    submit();
    expect(screen.getByText('Use até 120 caracteres.')).toBeInTheDocument();
    expect(createUnavailability).not.toHaveBeenCalled();
  });

  it('registra com id memberId_date e motivo aparado', async () => {
    const { createUnavailability, onCreated } = renderSheet();
    fireEvent.change(dateInput(), { target: { value: '2026-12-21' } });
    fireEvent.change(reasonInput(), { target: { value: '  Viagem  ' } });
    submit();
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(createUnavailability).toHaveBeenCalledWith('hajaluz', {
      id: 'ana_2026-12-21',
      memberId: 'ana',
      date: '2026-12-21',
      reason: 'Viagem',
    });
    expect(onCreated).toHaveBeenCalledWith({
      id: 'ana_2026-12-21',
      memberId: 'ana',
      date: '2026-12-21',
      reason: 'Viagem',
      createdAt: null,
      createdBy: 'ana',
    });
  });

  it('motivo vazio: a chamada não leva a chave reason', async () => {
    const { createUnavailability, onCreated } = renderSheet();
    fireEvent.change(dateInput(), { target: { value: '2026-12-21' } });
    submit();
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    const input = vi.mocked(createUnavailability).mock.calls[0]?.[1] as Record<string, unknown>;
    expect(input).toEqual({ id: 'ana_2026-12-21', memberId: 'ana', date: '2026-12-21' });
    expect(input).not.toHaveProperty('reason');
  });

  it('recusa do servidor por permission-denied vira a mesma mensagem de duplicata no campo', async () => {
    const { onCreated } = renderSheet({
      createUnavailability: vi.fn(async () => {
        throw { code: 'permission-denied' };
      }),
    });
    fireEvent.change(dateInput(), { target: { value: '2026-12-21' } });
    submit();
    expect(
      await screen.findByText('Você já registrou indisponibilidade nessa data.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('erro que não é de permissão: alerta do sheet e a folha continua aberta', async () => {
    const { onCreated } = renderSheet({
      createUnavailability: vi.fn(async () => {
        throw new Error('rede');
      }),
    });
    fireEvent.change(dateInput(), { target: { value: '2026-12-21' } });
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível registrar. Tente de novo.',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('Esc fecha sem registrar', () => {
    const { createUnavailability, onClose } = renderSheet();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(createUnavailability).not.toHaveBeenCalled();
  });
});
