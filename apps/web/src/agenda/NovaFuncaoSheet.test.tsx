import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AgendaApi } from './agendaApi';
import { NovaFuncaoSheet } from './NovaFuncaoSheet';

function renderSheet(
  createRole: AgendaApi['createRole'] = vi.fn(async () => undefined),
  existingIds: ReadonlySet<string> = new Set<string>(),
) {
  const api = { createRole } as unknown as AgendaApi;
  const onClose = vi.fn();
  const onCreated = vi.fn();
  render(
    <NovaFuncaoSheet
      api={api}
      ministryId="hajaluz"
      createdBy="uid-admin"
      existingIds={existingIds}
      onClose={onClose}
      onCreated={onCreated}
    />,
  );
  return { createRole, onClose, onCreated };
}

const nameInput = () => screen.getByLabelText('Nome');
const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Criar função' }));

describe('NovaFuncaoSheet', () => {
  it('foca o campo Nome ao abrir', () => {
    renderSheet();
    expect(nameInput()).toHaveFocus();
  });

  it('nome vazio: erro no campo e nenhuma chamada à API', () => {
    const { createRole } = renderSheet();
    submit();
    expect(screen.getByText('Digite o nome da função.')).toBeInTheDocument();
    expect(createRole).not.toHaveBeenCalled();
  });

  it('nome sem letras ou números: mensagem no campo', () => {
    const { createRole } = renderSheet();
    fireEvent.change(nameInput(), { target: { value: '!!!' } });
    submit();
    expect(screen.getByText('Use pelo menos uma letra ou número.')).toBeInTheDocument();
    expect(createRole).not.toHaveBeenCalled();
  });

  it('nome repetido (sem acento e caixa): erro no campo, sem alerta de página', () => {
    const { createRole } = renderSheet(undefined, new Set(['guitarra']));
    fireEvent.change(nameInput(), { target: { value: 'GUITÁRRA' } });
    submit();
    expect(screen.getByText('Já existe uma função com esse nome.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(createRole).not.toHaveBeenCalled();
  });

  it('cria a função com id normalizado e avisa quem chamou', async () => {
    const { createRole, onCreated } = renderSheet();
    fireEvent.change(nameInput(), { target: { value: 'Backing Vocal' } });
    submit();
    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    expect(createRole).toHaveBeenCalledWith('hajaluz', {
      id: 'backing-vocal',
      name: 'Backing Vocal',
      section: 'voz',
      icon: 'microfone',
      createdBy: 'uid-admin',
    });
    expect(onCreated).toHaveBeenCalledWith({
      id: 'backing-vocal',
      name: 'Backing Vocal',
      section: 'voz',
      icon: 'microfone',
      createdAt: null,
      createdBy: 'uid-admin',
    });
  });

  it('seção e ícone acompanham o nome até a pessoa escolher', async () => {
    const { createRole } = renderSheet();
    const option = (name: string) => screen.getByRole('radio', { name });
    fireEvent.change(nameInput(), { target: { value: 'Baixo' } });
    expect(option('Banda')).toBeChecked();
    expect(option('Baixo')).toBeChecked();
    fireEvent.click(option('Violão'));
    fireEvent.change(nameInput(), { target: { value: 'Vocal' } });
    expect(option('Violão')).toBeChecked();
    submit();
    await waitFor(() =>
      expect(createRole).toHaveBeenCalledWith(
        'hajaluz',
        expect.objectContaining({ id: 'vocal', icon: 'violao' }),
      ),
    );
  });

  it('a sugestão preenche o nome; a que já existe não aparece', () => {
    renderSheet(undefined, new Set(['violao']));
    const suggestions = screen.getByRole('group', { name: 'Sugestões de nome' });
    expect(suggestions).not.toHaveTextContent('Violão');
    fireEvent.click(screen.getByRole('button', { name: /Sonoplastia/ }));
    expect(nameInput()).toHaveValue('Sonoplastia');
    expect(nameInput()).toHaveFocus();
    expect(screen.getByRole('radio', { name: 'Mesa de som' })).toBeChecked();
  });

  it('recusa do servidor por permission-denied vira a mesma mensagem de duplicata', async () => {
    const { onCreated } = renderSheet(
      vi.fn(async () => {
        throw { code: 'permission-denied' };
      }),
    );
    fireEvent.change(nameInput(), { target: { value: 'Violino' } });
    submit();
    expect(await screen.findByText('Já existe uma função com esse nome.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(onCreated).not.toHaveBeenCalled();
  });

  it('erro que não é de permissão: alerta de página e a folha continua aberta', async () => {
    renderSheet(
      vi.fn(async () => {
        throw new Error('rede');
      }),
    );
    fireEvent.change(nameInput(), { target: { value: 'Violino' } });
    submit();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível criar a função. Tente de novo.',
    );
    expect(screen.getByRole('dialog', { name: 'Nova função' })).toBeInTheDocument();
  });

  it('Esc fecha sem salvar', () => {
    const { createRole, onClose } = renderSheet();
    fireEvent.change(nameInput(), { target: { value: 'Violino' } });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(createRole).not.toHaveBeenCalled();
  });
});
