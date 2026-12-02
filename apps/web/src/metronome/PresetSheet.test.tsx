import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Pattern } from './pattern';
import { FACTORY_PRESETS, type Preset } from './presets';
import { PresetSheet } from './PresetSheet';

const PATTERN: Pattern = {
  bpm: 96,
  numerator: 6,
  denominator: 8,
  accents: [3, 1, 1, 2, 1, 1],
  subdivision: 'eighth',
};

const MINHA: Preset = {
  name: 'Minha música',
  bpm: 88,
  numerator: 4,
  denominator: 4,
  accents: [3, 1, 1, 1],
  subdivision: 'quarter',
};

function setup(personal: Preset[] = [MINHA]) {
  const handlers = { onSave: vi.fn(), onDelete: vi.fn(), onLoad: vi.fn(), onClose: vi.fn() };
  render(
    <PresetSheet
      open
      personal={personal}
      pattern={PATTERN}
      onSave={handlers.onSave}
      onDelete={handlers.onDelete}
      onLoad={handlers.onLoad}
      onClose={handlers.onClose}
    />,
  );
  return handlers;
}

const nameField = () => screen.getByLabelText('Nome do preset') as HTMLInputElement;
const row = (name: string) => screen.getByText(name).closest('li') as HTMLElement;

describe('PresetSheet', () => {
  it('renders nothing while closed', () => {
    render(
      <PresetSheet
        open={false}
        personal={[]}
        pattern={PATTERN}
        onSave={vi.fn()}
        onDelete={vi.fn()}
        onLoad={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.queryByRole('dialog', { name: 'Presets' })).toBeNull();
  });

  it('lists the factory presets first, then the personal ones', () => {
    setup();
    const names = screen
      .getAllByRole('listitem')
      .map((li) => li.querySelector('strong')?.textContent);
    expect(names).toEqual([...FACTORY_PRESETS.map((p) => p.name), 'Minha música']);
    expect(within(row('Minha música')).getByText('88 BPM · 4/4')).toBeInTheDocument();
  });

  it('loads a preset from its row', () => {
    const { onLoad } = setup();
    fireEvent.click(within(row('Minha música')).getByRole('button', { name: 'Carregar' }));
    expect(onLoad).toHaveBeenCalledWith(MINHA);
  });

  it('offers Apagar only on personal presets', () => {
    setup();
    expect(
      within(row('Minha música')).getByRole('button', { name: 'Apagar preset Minha música' }),
    ).toBeInTheDocument();
    const factoryRow = row(FACTORY_PRESETS[0]!.name);
    expect(within(factoryRow).queryByRole('button', { name: /Apagar/ })).toBeNull();
  });

  it('suggests the next free name and saves the current pattern under it', () => {
    const { onSave } = setup([MINHA]);
    expect(nameField().value).toBe('Preset 6');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar preset atual' }));
    expect(onSave).toHaveBeenCalledWith({
      name: 'Preset 6',
      bpm: 96,
      numerator: 6,
      denominator: 8,
      accents: [3, 1, 1, 2, 1, 1],
      subdivision: 'eighth',
    });
  });

  it('refuses a name already in use, ignoring case, and does not save', () => {
    const { onSave } = setup();
    fireEvent.change(nameField(), { target: { value: 'minha MÚSICA' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar preset atual' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Já existe um preset com esse nome.');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('refuses a factory name too', () => {
    const { onSave } = setup();
    fireEvent.change(nameField(), { target: { value: 'Groove 5/8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar preset atual' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Já existe um preset com esse nome.');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('asks for confirmation before deleting, then deletes by name', () => {
    const { onDelete } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Apagar preset Minha música' }));
    const dialog = screen.getByRole('dialog', { name: 'Apagar preset?' });
    expect(within(dialog).getByText('“Minha música” sai deste aparelho.')).toBeInTheDocument();
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apagar' }));
    expect(onDelete).toHaveBeenCalledWith('Minha música');
  });

  it('cancelling the confirmation keeps the preset', () => {
    const { onDelete } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Apagar preset Minha música' }));
    const dialog = screen.getByRole('dialog', { name: 'Apagar preset?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(onDelete).not.toHaveBeenCalled();
  });
});
