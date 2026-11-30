import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { SetlistNotFound } from './SetlistNotFound';

describe('SetlistNotFound (tela 49)', () => {
  it('"Ver repertórios" é botão primário com o alvo de 44 px (btn btn-primary)', () => {
    render(
      <MemoryRouter>
        <SetlistNotFound />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Ver repertórios' })).toHaveClass(
      'btn',
      'btn-primary',
    );
  });
});
