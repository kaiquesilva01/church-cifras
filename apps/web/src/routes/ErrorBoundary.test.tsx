import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from './ErrorBoundary';

function Broken(): never {
  throw new Error('falha de teste');
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    // O React registra o erro capturado no console; o teste só precisa do fallback.
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('"Tentar de novo" do fallback é botão primário com o alvo de 44 px (btn btn-primary)', () => {
    render(
      <ErrorBoundary onReload={() => {}}>
        <Broken />
      </ErrorBoundary>,
    );
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toHaveClass(
      'btn',
      'btn-primary',
    );
  });
});
