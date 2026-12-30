import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AuthContext, type AuthState } from '../auth/useAuth';
import { authStateFor } from '../test/authState';
import { FuncoesGearLink } from './FuncoesGearLink';

function renderLink(auth: AuthState) {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter>
        <FuncoesGearLink />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('FuncoesGearLink', () => {
  it('admin do ministério vê o link para /agenda/funcoes', () => {
    renderLink(authStateFor('admin'));
    const link = screen.getByRole('link', { name: 'Funções da escala' });
    expect(link).toHaveAttribute('href', '/agenda/funcoes');
  });

  it('membro comum não vê o link', () => {
    renderLink(authStateFor('member'));
    expect(screen.queryByRole('link', { name: 'Funções da escala' })).toBeNull();
  });

  it('quem não tem ministério não vê o link', () => {
    renderLink(authStateFor(null));
    expect(screen.queryByRole('link', { name: 'Funções da escala' })).toBeNull();
  });

  it('o ícone de etiqueta tem 20 px e traço 1,9', () => {
    const { container } = renderLink(authStateFor('admin'));
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('width', '20');
    expect(svg).toHaveAttribute('height', '20');
    expect(svg).toHaveAttribute('stroke-width', '1.9');
    expect(svg?.querySelector('circle')).toBeNull();
  });
});
