import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MinistryLoadError } from './MinistryLoadError';

describe('MinistryLoadError', () => {
  it('"Tentar de novo" é botão primário com o alvo de 44 px (btn btn-primary)', () => {
    render(<MinistryLoadError access />);
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toHaveClass(
      'btn',
      'btn-primary',
    );
  });
});
