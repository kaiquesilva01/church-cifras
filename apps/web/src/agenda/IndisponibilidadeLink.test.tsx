import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { IndisponibilidadeLink } from './IndisponibilidadeLink';

describe('IndisponibilidadeLink', () => {
  it('leva à tela Minha indisponibilidade, com nome acessível', () => {
    render(
      <MemoryRouter>
        <IndisponibilidadeLink />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'Minha indisponibilidade' });
    expect(link).toHaveAttribute('href', '/agenda/indisponibilidade');
    expect(link).toHaveClass('agenda-icon-link');
    expect(link.querySelector('svg')).not.toBeNull();
  });
});
