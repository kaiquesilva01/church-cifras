import { render, screen, within } from '@testing-library/react';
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

describe('ScheduleList', () => {
  it('mostra o bloco de dia e mês, o título, o dia da semana com o horário e "Sem repertório"', () => {
    const { container } = render(<ScheduleList schedules={[culto]} />);
    const card = container.querySelector('.agenda-card') as HTMLElement;
    expect(within(card).getByText('27')).toBeInTheDocument();
    expect(within(card).getByText('Dez')).toBeInTheDocument();
    expect(within(card).getByText('Culto de domingo')).toBeInTheDocument();
    expect(within(card).getByText('Domingo · 19:30')).toBeInTheDocument();
    expect(within(card).getByText('Sem repertório')).toBeInTheDocument();
  });

  it('mantém a ordem que a API entregou', () => {
    const { container } = render(<ScheduleList schedules={[ensaio, culto]} />);
    const titles = [...container.querySelectorAll('.agenda-card-title')].map((n) => n.textContent);
    expect(titles).toEqual(['Ensaio', 'Culto de domingo']);
  });

  it('o cartão não é link: sem tela de detalhe até a #198', () => {
    render(<ScheduleList schedules={[culto]} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
