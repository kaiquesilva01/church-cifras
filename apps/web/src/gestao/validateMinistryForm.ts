import { normalizeForSearch as normalize } from '../ministries/normalize';

export type MinistryFormErrors = { name?: string; city?: string };

/** Nome e cidade são obrigatórios, depois de trim(), com até 60 caracteres. Nome duplicado é checado pela lista carregada. */
export function validateMinistryForm(
  input: { name: string; city: string },
  existingNames: string[],
): MinistryFormErrors | null {
  const name = input.name.trim();
  const city = input.city.trim();
  const errors: MinistryFormErrors = {};
  if (name === '') errors.name = 'Informe o nome.';
  else if (name.length > 60) errors.name = 'Use até 60 caracteres.';
  else if (existingNames.some((n) => normalize(n) === normalize(name)))
    errors.name = 'Já existe um ministério com esse nome.';
  if (city === '') errors.city = 'Informe a cidade.';
  else if (city.length > 60) errors.city = 'Use até 60 caracteres.';
  return Object.keys(errors).length > 0 ? errors : null;
}
