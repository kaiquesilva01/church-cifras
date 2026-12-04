import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RehearsalLine } from './RehearsalLine';
import { rehearsalInstant } from './rehearsal';

const now = new Date('2026-11-22T12:00:00Z'); // 09:00 em Brasília
const at = rehearsalInstant('2026-11-22', '18:30');

describe('RehearsalLine', () => {
  it('não renderiza nada sem hora', () => {
    const { container } = render(<RehearsalLine now={now} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra o texto e, com clock, um relógio escondido de leitores de tela', () => {
    const { container } = render(<RehearsalLine rehearsalAt={at} now={now} clock />);
    expect(screen.getByText('Ensaio dom · 22/11 às 18h30')).toBeInTheDocument();
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.rehearsal-line')).not.toHaveClass('is-muted');
  });

  it('fica muted depois da hora', () => {
    const { container } = render(
      <RehearsalLine rehearsalAt={at} now={new Date('2026-11-22T22:00:00Z')} clock />,
    );
    expect(container.querySelector('.rehearsal-line')).toHaveClass('is-muted');
  });

  it('mostra a contagem sem hora de ensaio, sem relógio', () => {
    const { container } = render(<RehearsalLine now={now} count="3 louvores" />);
    expect(screen.getByText('3 louvores')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
  });

  it('põe a contagem num span próprio, depois do texto do ensaio, na mesma linha', () => {
    render(<RehearsalLine rehearsalAt={at} now={now} clock count="3 louvores" />);
    const count = screen.getByText('3 louvores');
    expect(count).toHaveClass('rehearsal-count');
    expect(count).toHaveTextContent(/^3 louvores$/);
    expect(count.closest('p')).toHaveTextContent(/às 18h30\s*·\s*3 louvores/);
  });

  it('o separador tem dois espaços de cada lado (o CSS preserva os espaços)', () => {
    const { container } = render(<RehearsalLine rehearsalAt={at} now={now} count="4 louvores" />);
    expect(container.querySelector('.rehearsal-sep')?.textContent).toBe('  ·  ');
  });

  it('fica muted quando pedido (cartão), mesmo antes da hora, e sem relógio por padrão', () => {
    const { container } = render(<RehearsalLine rehearsalAt={at} now={now} muted />);
    expect(container.querySelector('.rehearsal-line')).toHaveClass('is-muted');
    expect(container.querySelector('svg')).toBeNull();
  });
});
