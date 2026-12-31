import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AgendaApi } from './agendaApi';
import {
  NovaIndisponibilidadeSheet,
  type NovaIndisponibilidadeSheetProps,
} from './NovaIndisponibilidadeSheet';

type Save = AgendaApi['saveUnavailability'];

function renderSheet({
  save = vi.fn<Save>(async () => undefined),
  ...props
}: { save?: Save } & Partial<NovaIndisponibilidadeSheetProps> = {}) {
  const onClose = vi.fn();
  const onSaved = vi.fn();
  render(
    <NovaIndisponibilidadeSheet
      api={
        { saveUnavailability: save, listAssignments: vi.fn(async () => []) } as unknown as AgendaApi
      }
      ministryId="hajaluz"
      memberId="ana"
      memberName="Ana"
      takenIds={new Set()}
      onClose={onClose}
      onSaved={onSaved}
      {...props}
    />,
  );
  return { save, onClose, onSaved };
}

const field = (label: string) => screen.getByLabelText(label);
const fill = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const REASON = 'Motivo (opcional)';
const schedule = (date: string) => ({
  id: 's1',
  title: 'Culto',
  date,
  time: '19:00',
  createdAt: null,
  createdBy: 'adm',
});

afterEach(() => vi.restoreAllMocks());

describe('NovaIndisponibilidadeSheet', () => {
  it('foca o campo Data ao abrir e mostra de quem é', () => {
    renderSheet();
    expect(field('Data')).toHaveFocus();
    expect(screen.getByRole('dialog', { name: 'Nova indisponibilidade' })).toHaveTextContent('Ana');
  });

  it('data vazia: erro no campo e nenhuma chamada à API', () => {
    const { save } = renderSheet();
    press('Registrar');
    expect(screen.getByText('Escolha a data.')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it('data já registrada: avisa ao escolher e não grava', () => {
    const { save } = renderSheet({ takenIds: new Set(['ana_2026-12-21']) });
    fill('Data', '2026-12-21');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Já há indisponibilidade registrada nessa data.',
    );
    press('Registrar');
    expect(field('Data')).toHaveAttribute('aria-invalid', 'true');
    expect(save).not.toHaveBeenCalled();
  });

  it('motivo com mais de 120 caracteres: erro no campo', () => {
    const { save } = renderSheet();
    fill('Data', '2026-12-21');
    fill(REASON, 'a'.repeat(121));
    press('Registrar');
    expect(screen.getByText('Use até 120 caracteres.')).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it('registra um dia, com o motivo aparado', async () => {
    const { save, onSaved } = renderSheet();
    fill('Data', '2026-12-21');
    fill(REASON, '  Viagem  ');
    press('Registrar');
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(['2026-12-21'], 'ana'));
    expect(save).toHaveBeenCalledWith('hajaluz', 'ana', {
      add: ['2026-12-21'],
      update: [],
      remove: [],
      reason: 'Viagem',
    });
  });

  it('membro não escolhe a pessoa', () => {
    renderSheet();
    expect(screen.queryByLabelText('Pessoa')).toBeNull();
  });

  describe('admin', () => {
    const others = [{ id: 'bia', name: 'Bia' }];

    it('começa nele e registra para quem escolher, em nome dele', async () => {
      const { save, onSaved } = renderSheet({ others });
      expect(field('Pessoa')).toHaveValue('ana');
      fill('Pessoa', 'bia');
      fill('Data', '2026-12-21');
      press('Registrar');
      await waitFor(() => expect(onSaved).toHaveBeenCalledWith(['2026-12-21'], 'bia'));
      expect(save).toHaveBeenCalledWith('hajaluz', 'bia', {
        add: ['2026-12-21'],
        update: [],
        remove: [],
        reason: '',
        createdBy: 'ana',
      });
    });

    it('a data repetida e a escala são as da pessoa escolhida', () => {
      renderSheet({
        others,
        takenIds: new Set(['bia_2026-12-21']),
        duties: {
          schedules: [schedule('2026-12-21')],
          busy: new Set(['bia_2026-12-21']),
          partial: false,
        },
      });
      fill('Data', '2026-12-21');
      expect(screen.getByRole('status')).not.toHaveTextContent('Já há indisponibilidade');
      fill('Pessoa', 'bia');
      expect(screen.getByRole('status')).toHaveTextContent('Já há indisponibilidade');
      expect(screen.getByRole('status')).toHaveTextContent('Bia está na escala: Culto.');
    });

    it('ao editar, a pessoa é fixa', () => {
      renderSheet({
        others,
        editing: { memberId: 'bia', createdBy: 'ana', dates: ['2026-12-21'] },
      });
      expect(screen.queryByLabelText('Pessoa')).toBeNull();
      expect(screen.getByRole('dialog')).toHaveTextContent('Bia');
      expect(screen.queryByText('Você')).toBeNull();
    });
  });

  it('sugestão preenche o motivo; tocar de novo limpa', () => {
    renderSheet();
    press('Trabalho');
    expect(field(REASON)).toHaveValue('Trabalho');
    press('Trabalho');
    expect(field(REASON)).toHaveValue('');
  });

  it('período: grava cada dia e pula os já registrados, com aviso', async () => {
    const { save, onSaved } = renderSheet({ takenIds: new Set(['ana_2027-01-01']) });
    press('Período');
    fill('De', '2026-12-31');
    fill('Até', '2027-01-02');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Um dia já está registrado e continua como antes.',
    );
    press('Registrar');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(vi.mocked(save).mock.calls[0]?.[2]).toMatchObject({ add: ['2026-12-31', '2027-01-02'] });
  });

  it.each([
    ['', 'Escolha até quando.'],
    ['2026-12-30', 'O fim precisa ser igual ou depois do início.'],
    ['2027-03-01', 'Registre até 31 dias de cada vez.'],
  ])('período com fim "%s": %s', (end, message) => {
    const { save } = renderSheet();
    press('Período');
    fill('De', '2026-12-31');
    fill('Até', end);
    press('Registrar');
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(field('Até')).toHaveFocus();
    expect(save).not.toHaveBeenCalled();
  });

  it('editar: tira os dias que saíram, inclui os novos e muda o motivo dos que ficam', async () => {
    const { save, onSaved } = renderSheet({
      editing: {
        memberId: 'ana',
        createdBy: 'ana',
        dates: ['2027-01-01', '2027-01-02'],
        reason: 'Viagem',
      },
    });
    expect(screen.getByRole('dialog', { name: 'Editar indisponibilidade' })).toBeInTheDocument();
    expect(field('De')).toHaveValue('2027-01-01');
    fill('De', '2027-01-02');
    fill('Até', '2027-01-03');
    press('Viagem');
    press('Salvar');
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(save).toHaveBeenCalledWith('hajaluz', 'ana', {
      add: ['2027-01-03'],
      update: ['2027-01-02'],
      remove: ['2027-01-01'],
      reason: '',
    });
  });

  it('avisa se há escala no dia e, com mais força, se a pessoa está nela', () => {
    const schedules = [schedule('2027-01-03')];
    renderSheet({ duties: { schedules, busy: new Set(), partial: false } });
    fill('Data', '2027-01-03');
    expect(screen.getByRole('status')).toHaveTextContent('Há escala nesse dia: Culto.');
  });

  it('avisa quem está escalado no dia', () => {
    renderSheet({
      duties: {
        schedules: [schedule('2027-01-03')],
        busy: new Set(['ana_2027-01-03']),
        partial: false,
      },
    });
    fill('Data', '2027-01-03');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Você está na escala: Culto. Avise quem cuida da escala.',
    );
  });

  it('recusa do servidor por permission-denied vira duplicata no campo', async () => {
    const { onSaved } = renderSheet({
      save: vi.fn(() => Promise.reject({ code: 'permission-denied' })),
    });
    fill('Data', '2026-12-21');
    press('Registrar');
    expect(
      await screen.findByText('Já há indisponibilidade registrada nessa data.'),
    ).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('outro erro: alerta e a folha continua aberta', async () => {
    renderSheet({ save: vi.fn(() => Promise.reject(new Error('rede'))) });
    fill('Data', '2026-12-21');
    press('Registrar');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível registrar. Tente de novo.',
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('editar recusado: pede para conferir a lista e avisa a tela, sem culpar a data', async () => {
    const onFailed = vi.fn();
    renderSheet({
      editing: { memberId: 'ana', createdBy: 'ana', dates: ['2027-01-01'] },
      save: vi.fn(() => Promise.reject({ code: 'permission-denied' })),
      onFailed,
    });
    fill('Data', '2027-01-02');
    press('Salvar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar.');
    expect(onFailed).toHaveBeenCalledTimes(1);
  });

  it('sem conexão: avisa em vez de esperar para sempre', () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const { save } = renderSheet();
    fill('Data', '2026-12-21');
    press('Registrar');
    expect(screen.getByRole('alert')).toHaveTextContent('Sem conexão');
    expect(save).not.toHaveBeenCalled();
  });

  it('Esc e Fechar saem sem registrar', () => {
    const { save, onClose } = renderSheet();
    fireEvent.keyDown(document, { key: 'Escape' });
    press('Fechar');
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(save).not.toHaveBeenCalled();
  });
});
