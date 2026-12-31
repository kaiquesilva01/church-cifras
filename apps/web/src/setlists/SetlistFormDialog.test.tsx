import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgendaContext } from '../agenda/AgendaContext';
import type { AgendaApi } from '../agenda/agendaApi';
import { SetlistFormDialog } from './SetlistFormDialog';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-16T15:00:00Z') });
});
afterEach(() => vi.useRealTimers());

function setup(props: Partial<Parameters<typeof SetlistFormDialog>[0]> = {}) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(
    <SetlistFormDialog
      mode="create"
      busy={false}
      error={null}
      onSave={onSave}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { onSave, onCancel };
}

const dateInput = () => screen.getByLabelText('Data');
const labelInput = () => screen.getByLabelText('Rótulo');
const save = () => screen.getByRole('button', { name: 'Salvar' });
const hourInput = () => screen.getByLabelText('Hora', { exact: true });
const dayInput = () => screen.getByLabelText('Dia', { exact: true });
const clearButton = () => screen.queryByRole('button', { name: 'Limpar dia e hora do ensaio' });
const fillRehearsal = () => fireEvent.change(hourInput(), { target: { value: '18:30' } });
/** Edição sem ensaio: nela o ensaio continua opcional. */
const EDIT = { mode: 'edit', initial: { date: '2026-11-19', label: 'Quinta' } } as const;
const RULE_PARTIAL = 'Para ter ensaio, preencha o dia e a hora; ou limpe os dois.';
const RULE_WINDOW = 'O ensaio precisa ser entre 7 dias antes do culto e o próprio dia do culto.';

describe('SetlistFormDialog', () => {
  it('defaults to the next culto date and its label', () => {
    setup();
    expect(dateInput()).toHaveValue('2026-11-19');
    expect(labelInput()).toHaveValue('Quinta');
  });

  it('usa o today recebido do pai (mesmo dia da página), não o do relógio ao montar', () => {
    // Relógio em 16/11 daria 19/11; o pai diz 22/11 (domingo, culto do dia).
    setup({ today: '2026-11-22' });
    expect(dateInput()).toHaveValue('2026-11-22');
  });

  it('barra data antiga pelo today do pai', () => {
    setup({ today: '2026-12-01' });
    fireEvent.change(dateInput(), { target: { value: '2026-11-01' } });
    expect(screen.getByText(/já expiraria/)).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it('label follows the date until edited', () => {
    setup();
    fireEvent.change(dateInput(), { target: { value: '2026-11-22' } });
    expect(labelInput()).toHaveValue('Domingo');
    fireEvent.change(labelInput(), { target: { value: 'Santa ceia' } });
    fireEvent.change(dateInput(), { target: { value: '2026-11-19' } });
    expect(labelInput()).toHaveValue('Santa ceia');
  });

  it('limits the label input length', () => {
    setup();
    expect(screen.getByLabelText('Rótulo')).toHaveAttribute('maxlength', '60');
  });

  it('uses initial values for edit and duplicate', () => {
    setup({ mode: 'edit', initial: { date: '2026-11-25', label: 'Especial' } });
    expect(dateInput()).toHaveValue('2026-11-25');
    expect(labelInput()).toHaveValue('Especial');
  });

  it('disables save for empty or too long label', () => {
    setup();
    fireEvent.change(labelInput(), { target: { value: '   ' } });
    expect(save()).toBeDisabled();
    fireEvent.change(labelInput(), { target: { value: 'x'.repeat(61) } });
    expect(save()).toBeDisabled();
    fireEvent.change(labelInput(), { target: { value: 'x'.repeat(60) } });
    expect(save()).toBeEnabled();
  });

  it('disables save for malformed date', () => {
    setup();
    fireEvent.change(dateInput(), { target: { value: '' } });
    expect(save()).toBeDisabled();
  });

  it('warns and disables for a date older than 29 days', () => {
    setup();
    fireEvent.change(dateInput(), { target: { value: '2026-10-01' } });
    expect(screen.getByText(/já expiraria/)).toBeInTheDocument();
    expect(save()).toBeDisabled();
    fireEvent.change(dateInput(), { target: { value: '2026-10-18' } });
    expect(screen.queryByText(/já expiraria/)).not.toBeInTheDocument();
    expect(save()).toBeEnabled();
  });

  it('calls onSave with trimmed values', () => {
    const { onSave } = setup();
    fireEvent.change(labelInput(), { target: { value: '  Culto jovem ' } });
    fillRehearsal();
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith({
      date: '2026-11-19',
      label: 'Culto jovem',
      rehearsalAt: new Date('2026-11-19T21:30:00Z'),
    });
  });

  it('shows the error and calls onCancel', () => {
    const { onCancel } = setup({ error: 'Falhou.' });
    expect(screen.getByRole('alert')).toHaveTextContent('Falhou.');
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('fecha pelo × e pelo Esc', () => {
    const { onCancel } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it('o toque fora da folha não fecha: perderia o que já foi preenchido', () => {
    const { onCancel } = setup();
    fireEvent.click(document.querySelector('.sheet-scrim') as HTMLElement);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('gravando, × e Esc não fecham', () => {
    const { onCancel } = setup({ busy: true });
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('titles follow the mode', () => {
    setup({ mode: 'duplicate', initial: { date: '2026-11-25', label: 'A' } });
    expect(screen.getByRole('heading', { name: 'Duplicar repertório' })).toBeInTheDocument();
  });

  describe('hora do ensaio', () => {
    it('hora sem dia preenche o dia com a data do culto e grava em Brasília', () => {
      const { onSave } = setup();
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      expect(dayInput()).toHaveValue('2026-11-19');
      fireEvent.click(save());
      expect(onSave).toHaveBeenCalledWith({
        date: '2026-11-19',
        label: 'Quinta',
        rehearsalAt: new Date('2026-11-19T21:30:00Z'),
      });
    });

    it('dia sem hora bloqueia com a regra de par', () => {
      setup(EDIT);
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.change(dayInput(), { target: { value: '' } });
      expect(screen.getByText(RULE_PARTIAL)).toBeInTheDocument();
      expect(save()).toBeDisabled();
    });

    it('janela bloqueia dia fora e aceita as bordas', () => {
      setup();
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.change(dayInput(), { target: { value: '2026-11-11' } });
      expect(screen.getByText(RULE_WINDOW)).toBeInTheDocument();
      expect(save()).toBeDisabled();
      fireEvent.change(dayInput(), { target: { value: '2026-11-12' } });
      expect(screen.queryByText(RULE_WINDOW)).not.toBeInTheDocument();
      expect(save()).toBeEnabled();
      fireEvent.change(dayInput(), { target: { value: '2026-11-19' } });
      expect(screen.queryByText(RULE_WINDOW)).not.toBeInTheDocument();
      expect(save()).toBeEnabled();
    });

    it('data do culto acompanha o ensaio só quando era o mesmo dia', () => {
      setup();
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.change(dateInput(), { target: { value: '2026-11-22' } });
      expect(dayInput()).toHaveValue('2026-11-22');
      fireEvent.change(dayInput(), { target: { value: '2026-11-15' } });
      fireEvent.change(dateInput(), { target: { value: '2026-11-26' } });
      expect(dayInput()).toHaveValue('2026-11-15');
      expect(screen.getByText(RULE_WINDOW)).toBeInTheDocument();
    });

    it('Limpar apaga dia e hora e grava rehearsalAt null', () => {
      const { onSave } = setup(EDIT);
      expect(clearButton()).toBeNull();
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.click(clearButton() as HTMLElement);
      expect(dayInput()).toHaveValue('');
      expect(hourInput()).toHaveValue('');
      expect(save()).toBeEnabled();
      fireEvent.click(save());
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ rehearsalAt: null }));
    });

    it('anuncia o erro da janela com role alert', () => {
      setup();
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.change(dayInput(), { target: { value: '2026-11-11' } });
      expect(screen.getByRole('alert')).toHaveTextContent(RULE_WINDOW);
    });

    it('anuncia a regra de par com role status e aria-live polite, sem alert', () => {
      setup(EDIT);
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.change(dayInput(), { target: { value: '' } });
      const msg = screen.getByRole('status');
      expect(msg).toHaveTextContent(RULE_PARTIAL);
      expect(msg).toHaveAttribute('aria-live', 'polite');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('escolher só o dia já mostra a regra de par como status, não como alert', () => {
      setup(EDIT);
      fireEvent.change(dayInput(), { target: { value: '2026-11-18' } });
      expect(screen.getByRole('status')).toHaveTextContent(RULE_PARTIAL);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('a região de status já existe, vazia, ao abrir o diálogo', () => {
      setup();
      expect(screen.getByRole('status').textContent).toBe('');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('o erro da janela continua com role alert e a região de status fica sem a regra de par', () => {
      setup();
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.change(dayInput(), { target: { value: '2026-11-11' } });
      expect(screen.getByRole('alert')).toHaveTextContent(RULE_WINDOW);
      expect(screen.getByRole('status').textContent).toBe('');
    });

    it('aria-describedby de Dia e Hora aponta para a ajuda e para o aviso exibido', () => {
      setup(EDIT);
      expect(dayInput()).toHaveAttribute('aria-describedby', 'setlist-rehearsal-help');
      fireEvent.change(dayInput(), { target: { value: '2026-11-18' } });
      expect(dayInput()).toHaveAttribute(
        'aria-describedby',
        'setlist-rehearsal-help setlist-rehearsal-status',
      );
      expect(hourInput()).toHaveAttribute(
        'aria-describedby',
        'setlist-rehearsal-help setlist-rehearsal-status',
      );
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.change(dayInput(), { target: { value: '2026-11-11' } });
      expect(dayInput()).toHaveAttribute(
        'aria-describedby',
        'setlist-rehearsal-help setlist-rehearsal-err',
      );
      expect(hourInput()).toHaveAttribute(
        'aria-describedby',
        'setlist-rehearsal-help setlist-rehearsal-err',
      );
    });

    it('dia que acompanha a data continua acompanhando quando a data fica vazia e volta válida', () => {
      setup();
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.change(dateInput(), { target: { value: '' } });
      fireEvent.change(dateInput(), { target: { value: '2026-11-22' } });
      expect(dayInput()).toHaveValue('2026-11-22');
      expect(save()).toBeEnabled();
    });

    it('dia escolhido à mão não acompanha a data mesmo depois de ela ficar vazia', () => {
      setup();
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.change(dayInput(), { target: { value: '2026-11-15' } });
      fireEvent.change(dateInput(), { target: { value: '' } });
      fireEvent.change(dateInput(), { target: { value: '2026-11-22' } });
      expect(dayInput()).toHaveValue('2026-11-15');
    });

    it('Limpar devolve o foco ao campo Dia', () => {
      setup(EDIT);
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      fireEvent.click(clearButton() as HTMLElement);
      expect(document.activeElement).toBe(dayInput());
    });

    it('hora fora do formato HH:MM mantém Salvar desabilitado', () => {
      setup();
      // jsdom mantém "18:30:15" num type="time" (o navegador também aceita segundos) e isValidHour recusa.
      fireEvent.change(hourInput(), { target: { value: '18:30:15' } });
      expect(hourInput()).toHaveValue('18:30:15');
      expect(save()).toBeDisabled();
    });

    it('com data do culto inválida não mostra a regra de par', () => {
      setup();
      fireEvent.change(dateInput(), { target: { value: '' } });
      fireEvent.change(hourInput(), { target: { value: '18:30' } });
      expect(screen.queryByText(RULE_PARTIAL)).not.toBeInTheDocument();
      expect(save()).toBeDisabled();
    });

    it('edição preenche dia e hora a partir de rehearsalAt', () => {
      setup({
        mode: 'edit',
        initial: {
          date: '2026-11-22',
          label: 'Domingo',
          rehearsalAt: new Date('2026-11-22T21:30:00Z'),
        },
      });
      expect(dayInput()).toHaveValue('2026-11-22');
      expect(hourInput()).toHaveValue('18:30');
    });

    describe('obrigatório ao criar', () => {
      it('Salvar sem ensaio avisa, leva o foco ao Dia e não grava', () => {
        const { onSave } = setup();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        fireEvent.click(save());
        expect(onSave).not.toHaveBeenCalled();
        expect(screen.getByRole('alert')).toHaveTextContent('Informe o dia e a hora do ensaio.');
        expect(dayInput()).toHaveFocus();
        expect(dayInput()).toBeInvalid();
        expect(hourInput()).toBeInvalid();
        fillRehearsal();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        fireEvent.click(save());
        expect(onSave).toHaveBeenCalledTimes(1);
      });

      it('só com o dia, pede a hora e leva o foco a ela', () => {
        const { onSave } = setup();
        fireEvent.change(dayInput(), { target: { value: '2026-11-18' } });
        expect(screen.getByRole('status').textContent).toBe('');
        fireEvent.click(save());
        expect(screen.getByRole('alert')).toHaveTextContent('Informe a hora do ensaio.');
        expect(hourInput()).toHaveFocus();
        expect(dayInput()).not.toHaveAttribute('aria-invalid');
        expect(onSave).not.toHaveBeenCalled();
      });

      it('vale também ao duplicar', () => {
        const { onSave } = setup({ mode: 'duplicate' });
        fireEvent.click(save());
        expect(onSave).not.toHaveBeenCalled();
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });

      it('não oferece limpar', () => {
        setup();
        fillRehearsal();
        expect(clearButton()).toBeNull();
      });
    });

    it('editar um repertório gravado sem ensaio continua possível', () => {
      const { onSave } = setup(EDIT);
      fireEvent.click(save());
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ rehearsalAt: null }));
    });

    it('com dia e hora, confirma o ensaio e os lembretes', () => {
      setup();
      fillRehearsal();
      expect(
        screen.getByText('Ensaio qui · 19/11 às 18h30, com lembretes para quem ativou os avisos.'),
      ).toBeInTheDocument();
    });

    it('ensaio que já passou não promete lembretes', () => {
      setup();
      fillRehearsal();
      fireEvent.change(dayInput(), { target: { value: '2026-11-15' } });
      expect(screen.getByText('Ensaio dom · 15/11 às 18h30.')).toBeInTheDocument();
    });

    it('duplicar começa sem ensaio', () => {
      setup({ mode: 'duplicate', initial: { date: '2026-11-25', label: 'A' } });
      expect(hourInput()).toHaveValue('');
    });

    it('o cartão mostra o selo e fica em erro só enquanto falta o ensaio', () => {
      setup();
      const card = screen.getByRole('group', { name: 'Ensaio (obrigatório)' });
      expect(card).toHaveTextContent('Obrigatório');
      expect(card).not.toHaveClass('rep-ensaio--erro');
      fireEvent.click(save());
      expect(card).toHaveClass('rep-ensaio--erro');
      fillRehearsal();
      expect(card).not.toHaveClass('rep-ensaio--erro');
    });

    it('na edição sem ensaio o selo diz Opcional', () => {
      setup(EDIT);
      expect(screen.getByRole('group', { name: 'Ensaio (opcional)' })).toHaveTextContent(
        'Opcional',
      );
    });

    it('mostra a ajuda do grupo', () => {
      setup();
      expect(
        screen.getByText('Lembretes automáticos na véspera, no dia e 1 hora antes.'),
      ).toBeInTheDocument();
    });

    it('usa tipos date e time com a janela nos limites', () => {
      setup();
      expect(dayInput()).toHaveAttribute('type', 'date');
      expect(dayInput()).toHaveAttribute('min', '2026-11-12');
      expect(dayInput()).toHaveAttribute('max', '2026-11-19');
      expect(hourInput()).toHaveAttribute('type', 'time');
    });
  });

  describe('data travada (membro em repertório realizado)', () => {
    it('com dateLocked, o campo Data é só leitura: segue focável e com o apoio ligado', () => {
      setup({ mode: 'edit', initial: { date: '2000-01-01', label: 'Domingo' }, dateLocked: true });
      expect(dateInput()).toHaveAttribute('readonly');
      expect(dateInput()).toBeEnabled();
      expect(screen.getByText('Repertório realizado: só o admin muda a data')).toBeInTheDocument();
      expect(dateInput()).toHaveAttribute('aria-describedby', 'setlist-date-help');
      dateInput().focus();
      expect(dateInput()).toHaveFocus();
    });

    it('com dateLocked, mudar a data pelo evento não altera o valor', () => {
      setup({ mode: 'edit', initial: { date: '2000-01-01', label: 'Domingo' }, dateLocked: true });
      fireEvent.change(dateInput(), { target: { value: '2000-02-02' } });
      expect(dateInput()).toHaveValue('2000-01-01');
    });

    it('sem dateLocked, o campo Data é editável e não há apoio', () => {
      setup({ mode: 'edit', initial: { date: '2099-12-31', label: 'Domingo' } });
      expect(dateInput()).toBeEnabled();
      expect(
        screen.queryByText('Repertório realizado: só o admin muda a data'),
      ).not.toBeInTheDocument();
    });

    it('edição sem mudar a data: Salvar não trava pela regra dos 29 dias', () => {
      const { onSave } = setup({
        mode: 'edit',
        initial: { date: '2000-01-01', label: 'Domingo' },
        dateLocked: true,
      });
      fireEvent.change(labelInput(), { target: { value: 'Noite' } });
      fireEvent.click(save());
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ date: '2000-01-01', label: 'Noite' }),
      );
    });

    it('edição que muda a data para uma antiga continua barrada', () => {
      setup({ mode: 'edit', initial: { date: '2099-12-31', label: 'Domingo' } });
      fireEvent.change(dateInput(), { target: { value: '2000-01-01' } });
      expect(screen.getByText(/já expiraria/)).toBeInTheDocument();
      expect(save()).toBeDisabled();
    });

    it('edição não muda o rótulo quando a data muda (rótulo é do usuário)', () => {
      setup({ mode: 'edit', initial: { date: '2099-12-31', label: 'Culto da noite' } });
      fireEvent.change(dateInput(), { target: { value: '2099-12-30' } });
      expect(labelInput()).toHaveValue('Culto da noite');
    });
  });
});

describe('SetlistFormDialog, escala', () => {
  const schedule = (id: string, title: string, date: string) => ({
    id,
    title,
    date,
    time: '19:30',
    createdAt: null,
    createdBy: 'u',
  });
  const domingo = schedule('s1', 'Culto de domingo', '2026-11-22');
  const quinta = schedule('s2', 'Ensaio geral', '2026-11-19');

  function setupWithAgenda(
    props: Partial<Parameters<typeof SetlistFormDialog>[0]> = {},
    {
      isAdmin = false,
      api = {},
    }: { isAdmin?: boolean; api?: Partial<Record<keyof AgendaApi, unknown>> } = {},
  ) {
    const onSave = vi.fn();
    const agendaApi = {
      listSchedules: vi.fn(async () => [quinta, domingo]),
      listRoles: vi.fn(async () => []),
      listMembers: vi.fn(async () => []),
      listUnavailabilityOn: vi.fn(async () => []),
      createScheduleWithAssignments: vi.fn(async () => 's9'),
      ...api,
    };
    render(
      <AgendaContext.Provider
        value={{ api: agendaApi as unknown as AgendaApi, ministryId: 'm', userId: 'u', isAdmin }}
      >
        <SetlistFormDialog
          mode="create"
          busy={false}
          error={null}
          onSave={onSave}
          onCancel={vi.fn()}
          {...props}
        />
      </AgendaContext.Provider>,
    );
    return { onSave, agendaApi };
  }
  const select = () => screen.getByLabelText('Escala');
  const pick = async (id: string) => {
    await screen.findByRole('option', { name: /Culto de domingo/ });
    fireEvent.change(select(), { target: { value: id } });
  };

  it('escolher a escala traz a data e o título, e a data deixa de mudar', async () => {
    const { onSave } = setupWithAgenda();
    await pick('s1');
    expect(dateInput()).toHaveValue('2026-11-22');
    expect(dateInput()).toHaveAttribute('readonly');
    expect(labelInput()).toHaveValue('Culto de domingo');
    fillRehearsal();
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith({
      date: '2026-11-22',
      label: 'Culto de domingo',
      rehearsalAt: new Date('2026-11-22T21:30:00Z'),
      scheduleId: 's1',
    });
  });

  it('continua opcional: sem escala grava nulo e a data volta a mudar', async () => {
    const { onSave } = setupWithAgenda();
    await pick('s1');
    fireEvent.change(select(), { target: { value: '' } });
    expect(dateInput()).not.toHaveAttribute('readonly');
    fillRehearsal();
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ scheduleId: null }));
  });

  it('não troca o rótulo que a pessoa digitou', async () => {
    setupWithAgenda();
    fireEvent.change(labelInput(), { target: { value: 'Santa ceia' } });
    await pick('s1');
    expect(labelInput()).toHaveValue('Santa ceia');
  });

  it('editar: a escala gravada que foi excluída não sai sozinha', async () => {
    const { onSave } = setupWithAgenda({
      mode: 'edit',
      initial: { date: '2026-11-22', label: 'Domingo', scheduleId: 'sumiu' },
    });
    expect(
      await screen.findByRole('option', { name: 'Escala não encontrada' }),
    ).toBeInTheDocument();
    fireEvent.click(save());
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty('scheduleId');
  });

  it('editar sem mexer na escala não a envia: não desfaz a ligação feita por outra pessoa', async () => {
    const { onSave } = setupWithAgenda({
      mode: 'edit',
      initial: { date: '2026-11-22', label: 'Domingo' },
    });
    await screen.findByRole('option', { name: /Culto de domingo/ });
    fireEvent.change(labelInput(), { target: { value: 'Santa ceia' } });
    fireEvent.click(save());
    expect(onSave.mock.calls[0]?.[0]).not.toHaveProperty('scheduleId');
  });

  it('editar e tirar a escala envia nulo', async () => {
    const { onSave } = setupWithAgenda({
      mode: 'edit',
      initial: { date: '2026-11-22', label: 'Domingo', scheduleId: 's1' },
    });
    await pick('');
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ scheduleId: null }));
  });

  it('data travada: só escalas do mesmo dia', async () => {
    setupWithAgenda(
      { mode: 'edit', dateLocked: true, initial: { date: '2026-11-22', label: 'Domingo' } },
      { isAdmin: true },
    );
    await screen.findByRole('option', { name: /Culto de domingo/ });
    expect(screen.queryByRole('option', { name: /Ensaio geral/ })).toBeNull();
    expect(screen.queryByRole('button', { name: '+ Nova escala' })).toBeNull();
  });

  it('erro ao carregar as escalas: avisa, deixa tentar de novo e não trava o resto', async () => {
    const listSchedules = vi
      .fn()
      .mockRejectedValueOnce(new Error('rede'))
      .mockResolvedValueOnce([domingo]);
    setupWithAgenda({}, { api: { listSchedules } });
    expect(await screen.findByRole('alert')).toHaveTextContent('carregar as escalas');
    expect(save()).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByRole('option', { name: /Culto de domingo/ })).toBeInTheDocument();
  });

  it('com escala escolhida, + Nova escala fica desabilitado', async () => {
    setupWithAgenda({}, { isAdmin: true });
    await pick('s1');
    const novaEscala = screen.getByRole('button', { name: '+ Nova escala' });
    expect(novaEscala).toBeDisabled();
    fireEvent.change(select(), { target: { value: '' } });
    expect(novaEscala).toBeEnabled();
  });

  it('Esc na Nova escala volta ao repertório, sem fechar os dois', async () => {
    const onCancel = vi.fn();
    setupWithAgenda({ onCancel }, { isAdmin: true });
    fireEvent.click(screen.getByRole('button', { name: '+ Nova escala' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(await screen.findByRole('dialog', { name: 'Novo repertório' })).toBeInTheDocument();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('membro não vê + Nova escala', async () => {
    setupWithAgenda();
    await screen.findByRole('option', { name: /Culto de domingo/ });
    expect(screen.queryByRole('button', { name: '+ Nova escala' })).toBeNull();
  });

  it('+ Nova escala volta com ela escolhida e o que já estava preenchido', async () => {
    const vigilia = { ...domingo, id: 's9', title: 'Vigília', date: '2026-11-27', time: '22:00' };
    const replicada = { ...vigilia, id: 's10', date: '2026-12-04' };
    const listSchedules = vi
      .fn()
      .mockResolvedValueOnce([quinta, domingo])
      .mockResolvedValue([quinta, domingo, vigilia, replicada]);
    const { onSave, agendaApi } = setupWithAgenda({}, { isAdmin: true, api: { listSchedules } });
    await screen.findByRole('option', { name: /Culto de domingo/ });
    fireEvent.change(labelInput(), { target: { value: 'Santa ceia' } });
    fireEvent.click(screen.getByRole('button', { name: '+ Nova escala' }));
    const sheet = screen.getByRole('dialog', { name: 'Nova escala' });
    expect(within(sheet).getByLabelText('Data')).toHaveValue('2026-11-19');
    fireEvent.change(within(sheet).getByLabelText('Título'), { target: { value: 'Vigília' } });
    fireEvent.change(within(sheet).getByLabelText('Data'), { target: { value: '2026-11-27' } });
    fireEvent.change(within(sheet).getByLabelText('Horário'), { target: { value: '22:00' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Continuar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Criar vazia' }));
    await waitFor(() =>
      expect(screen.getByRole('dialog', { name: 'Novo repertório' })).toBeInTheDocument(),
    );
    expect(agendaApi.createScheduleWithAssignments).toHaveBeenCalledTimes(1);
    expect(select()).toHaveValue('s9');
    await waitFor(() => expect(select()).toHaveFocus());
    expect(await screen.findByRole('option', { name: /4 dez.*Vigília/ })).toBeInTheDocument();
    expect(labelInput()).toHaveValue('Santa ceia');
    expect(dateInput()).toHaveValue('2026-11-27');
    fillRehearsal();
    fireEvent.click(save());
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ scheduleId: 's9', label: 'Santa ceia', date: '2026-11-27' }),
    );
  });
});
