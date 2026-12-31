import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ScheduleList } from './ScheduleList';
import type { Schedule } from './types';

const culto: Schedule = {
  id: 's1',
  title: 'Culto de domingo',
  date: '2026-12-27',
  time: '19:30',
  createdAt: null,
  createdBy: 'uid-admin',
};
const ensaio: Schedule = {
  id: 's2',
  title: 'Ensaio',
  date: '2026-12-24',
  time: '19:00',
  createdAt: null,
  createdBy: 'uid-admin',
};

const renderList = (schedules: Schedule[]) =>
  render(
    <MemoryRouter>
      <ScheduleList schedules={schedules} />
    </MemoryRouter>,
  );

describe('ScheduleList', () => {
  it('mostra o bloco de dia e mês, o título, o dia da semana com o horário e "Sem repertório"', () => {
    const { container } = renderList([culto]);
    const card = container.querySelector('.agenda-card') as HTMLElement;
    expect(within(card).getByText('27')).toBeInTheDocument();
    expect(within(card).getByText('Dez')).toBeInTheDocument();
    expect(within(card).getByText('Culto de domingo')).toBeInTheDocument();
    expect(within(card).getByText('Domingo · 19:30')).toBeInTheDocument();
    expect(within(card).getByText('Sem repertório')).toBeInTheDocument();
  });

  it('mantém a ordem que a API entregou', () => {
    const { container } = renderList([ensaio, culto]);
    const titles = [...container.querySelectorAll('.agenda-card-title')].map((n) => n.textContent);
    expect(titles).toEqual(['Ensaio', 'Culto de domingo']);
  });

  it('conta a presença; ausentes só quando há algum, e escala vazia não conta nada', () => {
    const counts = new Map([
      ['s1', { confirmed: 2, pending: 0, absent: 1 }],
      ['s2', { confirmed: 0, pending: 0, absent: 0 }],
    ]);
    render(
      <MemoryRouter>
        <ScheduleList schedules={[ensaio, culto]} counts={counts} />
      </MemoryRouter>,
    );
    const [lista, ...outras] = screen.getAllByRole('list', { name: 'Presença' });
    expect(outras).toEqual([]);
    expect(lista).toHaveTextContent('2 confirmados0 pendentes1 ausente');
  });

  it('o cartão abre a escala, com data e horário na descrição do link', () => {
    renderList([culto]);
    const link = screen.getByRole('link', { name: 'Culto de domingo' });
    expect(link).toHaveAttribute('href', '/agenda/s1');
    expect(link).toHaveAccessibleDescription('27 Dez Domingo · 19:30');
  });
});
