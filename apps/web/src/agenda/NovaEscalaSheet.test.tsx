import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AgendaApi } from './agendaApi';
import { NovaEscalaSheet } from './NovaEscalaSheet';

function renderSheet(createSchedule: AgendaApi['createSchedule'] = vi.fn(async () => undefined)) {
  const api = { createSchedule } as unknown as AgendaApi;
  const onClose = vi.fn();
  const onCreated = vi.fn();
  render(
    <NovaEscalaSheet
      api={api}
      ministryId="hajaluz"
      createdBy="uid-admin"
      onClose={onClose}
      onCreated={onCreated}
    />,
  );
  return { createSchedule, onClose, onCreated };
}

const titleInput = () => screen.getByLabelText('Título');
const dateInput = () => screen.getByLabelText('Data');
const timeInput = () => screen.getByLabelText('Horário');
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Criar escala' }));

describe('NovaEscalaSheet', () => {
  it('foca o campo Título ao abrir', () => {
    renderSheet();
    expect(titleInput()).toHaveFocus();
  });

  it('título vazio: erro no campo e nenhuma chamada à API', () => {
    const { createSchedule } = renderSheet();
    submit();
    expect(screen.getByText('Digite o título da escala.')).toBeInTheDocument();
    expect(createSchedule).not.toHaveBeenCalled();
  });

  it('título com mais de 80 caracteres: erro no campo', () => {
    const { createSchedule } = renderSheet();
    fireEvent.change(titleInput(), { target: { value: 'a'.repeat(81) } });
    fireEvent.change(dateInput(), { target: { value: '2026-12-27' } });
    fireEvent.change(timeInput(), { target: { value: '19:30' } });
    submit();
    expect(screen.getByText('Use até 80 caracteres.')).toBeInTheDocument();
    expect(createSchedule).not.toHaveBeenCalled();
  });

  it('data e horário vazios: um erro para cada campo', () => {
    const { createSchedule } = renderSheet();
    fireEvent.change(titleInput(), { target: { value: 'Culto de domingo' } });
    submit();
    expect(screen.getByText('Escolha a data.')).toBeInTheDocument();
    expect(screen.getByText('Escolha o horário.')).toBeInTheDocument();
    expect(createSchedule).not.toHaveBeenCalled();
  });

  it('cria a escala com título aparado, data e horário', async () => {
    const { createSchedule } = renderSheet();
    fireEvent.change(titleInput(), { target: { value: '  Culto de domingo  ' } });
    fireEvent.change(dateInput(), { target: { value: '2026-12-27' } });
    fireEvent.change(timeInput(), { target: { value: '19:30' } });
    submit();
    await waitFor(() =>
      expect(createSchedule).toHaveBeenCalledWith('hajaluz', {
        title: 'Culto de domingo',
        date: '2026-12-27',
        time: '19:30',
        createdBy: 'uid-admin',
      }),
    );
  });

  it('depois de criar, avisa quem chamou e não mostra erro', async () => {
    const { onCreated } = renderSheet();
    fireEvent.change(titleInput(), { target: { value: 'Culto de domingo' } });
    fireEvent.change(dateInput(), { target: { value: '2026-12-27' } });
    fireEvent.change(timeInput(), { target: { value: '19:30' } });
    submit();
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('erro do servidor: alerta do formulário e a folha continua aberta', async () => {
    const { onCreated } = renderSheet(vi.fn(async () => Promise.reject(new Error('rede'))));
    fireEvent.change(titleInput(), { target: { value: 'Culto de domingo' } });
    fireEvent.change(dateInput(), { target: { value: '2026-12-27' } });
    fireEvent.change(timeInput(), { target: { value: '19:30' } });
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível criar a escala. Tente de novo.',
    );
    expect(onCreated).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('Esc fecha sem criar', () => {
    const { createSchedule, onClose } = renderSheet();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(createSchedule).not.toHaveBeenCalled();
  });
});
