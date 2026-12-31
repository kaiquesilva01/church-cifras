import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CallableError } from '../ministries/callable';
import type { MinistriesApi } from '../ministries/ministriesApi';
import { createFakeMinistriesApi } from '../test/fakeMinistriesApi';
import { NewMinistrySheet } from './NewMinistrySheet';

function renderSheet(
  overrides: Parameters<typeof createFakeMinistriesApi>[0] = {},
  existingNames = ['Haja Luz'],
) {
  const api: MinistriesApi = createFakeMinistriesApi(overrides);
  const onClose = vi.fn();
  const onDone = vi.fn();
  render(
    <NewMinistrySheet api={api} existingNames={existingNames} onClose={onClose} onDone={onDone} />,
  );
  return { api, onClose, onDone };
}

describe('NewMinistrySheet (tela 44)', () => {
  it('título, campos Nome e Cidade, ajuda e as duas ações', () => {
    renderSheet();
    expect(screen.getByRole('dialog', { name: 'Novo ministério' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toBeInTheDocument();
    expect(screen.getByLabelText('Cidade')).toBeInTheDocument();
    expect(
      screen.getByText(
        'O ministério nasce sem membros e com as funções da escala prontas. O líder pede para entrar, você aprova e toca em Tornar admin.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Criar ministério' })).toBeInTheDocument();
  });

  it('foco inicial no campo Nome', () => {
    renderSheet();
    expect(screen.getByLabelText('Nome')).toHaveFocus();
  });

  it('valida nome e cidade vazios sem chamar o servidor', async () => {
    const { api } = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Criar ministério' }));
    expect(await screen.findByText('Informe o nome.')).toBeInTheDocument();
    expect(screen.getByText('Informe a cidade.')).toBeInTheDocument();
    expect(api.callable.createMinistry).not.toHaveBeenCalled();
  });

  it('recusa nome duplicado sem acento e sem maiúscula', async () => {
    const { api } = renderSheet();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'HAJA luz' } });
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Campinas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar ministério' }));
    expect(await screen.findByText('Já existe um ministério com esse nome.')).toBeInTheDocument();
    expect(api.callable.createMinistry).not.toHaveBeenCalled();
  });

  it('recusa 61 caracteres', async () => {
    renderSheet();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'a'.repeat(61) } });
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Campinas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar ministério' }));
    expect(await screen.findByText('Use até 60 caracteres.')).toBeInTheDocument();
  });

  it('cria com nome e cidade já sem espaços e avisa quem chamou', async () => {
    const { api, onDone } = renderSheet();
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: '  Vida Nova ' } });
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: ' Sumaré ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar ministério' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(api.callable.createMinistry).toHaveBeenCalledWith('Vida Nova', 'Sumaré');
    expect(onDone).toHaveBeenCalledWith({ id: 'novo', name: 'Vida Nova', city: 'Sumaré' });
  });

  it('erro do servidor aparece na folha e a folha continua aberta', async () => {
    const { onDone, onClose } = renderSheet({
      callable: {
        createMinistry: vi.fn(() =>
          Promise.reject(
            new CallableError('permission-denied', 'Só o admin da app cria ministérios.'),
          ),
        ),
      },
    });
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Vida Nova' } });
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Sumaré' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar ministério' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Só o admin da app cria ministérios.',
    );
    expect(onDone).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Cancelar e Esc fecham', () => {
    const { onClose } = renderSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('modo edição: título, campos preenchidos, "Salvar" e sem a frase de ajuda, e chama updateMinistry', async () => {
    const onDone = vi.fn();
    const api = createFakeMinistriesApi();
    render(
      <NewMinistrySheet
        api={api}
        existingNames={['Haja Luz', 'Vida Nova']}
        editing={{ id: 'vidanova', name: 'Vida Nova', city: 'Sumaré' }}
        onClose={() => {}}
        onDone={onDone}
      />,
    );
    expect(screen.getByRole('dialog', { name: 'Editar ministério' })).toBeInTheDocument();
    expect(screen.getByLabelText('Nome')).toHaveValue('Vida Nova');
    expect(screen.getByLabelText('Cidade')).toHaveValue('Sumaré');
    expect(screen.queryByText(/nasce sem membros/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Cidade'), { target: { value: 'Campinas' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(api.callable.updateMinistry).toHaveBeenCalledWith('vidanova', 'Vida Nova', 'Campinas');
    expect(api.callable.createMinistry).not.toHaveBeenCalled();
  });

  it('edição não acusa o próprio nome como duplicado', async () => {
    const api = createFakeMinistriesApi();
    render(
      <NewMinistrySheet
        api={api}
        existingNames={['Vida Nova']}
        editing={{ id: 'vidanova', name: 'Vida Nova', city: 'Sumaré' }}
        onClose={() => {}}
        onDone={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => expect(api.callable.updateMinistry).toHaveBeenCalled());
  });
});
