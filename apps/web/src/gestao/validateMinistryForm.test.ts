import { describe, expect, it } from 'vitest';
import { validateMinistryForm } from './validateMinistryForm';

describe('validateMinistryForm', () => {
  it('aceita nome e cidade válidos (sem erro)', () => {
    expect(validateMinistryForm({ name: 'Vida Nova', city: 'Sumaré' }, [])).toBeNull();
  });

  it('exige nome e cidade depois de trim()', () => {
    expect(validateMinistryForm({ name: '   ', city: '  ' }, [])).toEqual({
      name: 'Informe o nome.',
      city: 'Informe a cidade.',
    });
  });

  it('aceita até 60 caracteres e recusa 61', () => {
    expect(validateMinistryForm({ name: 'a'.repeat(60), city: 'b'.repeat(60) }, [])).toBeNull();
    expect(validateMinistryForm({ name: 'a'.repeat(61), city: 'b'.repeat(61) }, [])).toEqual({
      name: 'Use até 60 caracteres.',
      city: 'Use até 60 caracteres.',
    });
  });

  it('nome duplicado ignora maiúsculas e acentos', () => {
    expect(validateMinistryForm({ name: '  VIDA nova ', city: 'Sumaré' }, ['Vida Nová'])).toEqual({
      name: 'Já existe um ministério com esse nome.',
    });
  });

  it('cidade repetida não é erro', () => {
    expect(validateMinistryForm({ name: 'Graça', city: 'Sumaré' }, ['Vida Nova'])).toBeNull();
  });
});
