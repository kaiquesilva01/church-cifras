import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ManageMenu, type ManageMenuProps } from './ManageMenu';

function setup(props: Partial<ManageMenuProps> = {}) {
  const onSelect = vi.fn();
  render(
    <ManageMenu
      keyName={null}
      open
      onOpenChange={vi.fn()}
      canManage={false}
      canEditBpm={false}
      hasBpm={false}
      onSelect={onSelect}
      {...props}
    />,
  );
  return { onSelect };
}

function itemLabels(): string[] {
  const group = screen.getByRole('group', { name: 'Gerenciar música' });
  return within(group)
    .getAllByRole('button')
    .map((b) => b.textContent ?? '');
}

describe('ManageMenu BPM items', () => {
  it('a ministry admin without app admin sees only "Definir BPM"', () => {
    setup({ canEditBpm: true, canManage: false });
    expect(itemLabels()).toEqual(['Definir BPM']);
  });

  it('shows "Editar BPM" when the song already has a BPM', () => {
    setup({ canEditBpm: true, hasBpm: true });
    expect(itemLabels()).toEqual(['Editar BPM']);
  });

  it('shows the BPM item before the app admin items', () => {
    setup({ canEditBpm: true, canManage: true, keyName: 'G' });
    expect(itemLabels()).toEqual([
      'Definir BPM',
      'Editar nome e cantor',
      'Apagar tom G',
      'Apagar música',
    ]);
  });

  it('an app admin without BPM rights gets no BPM item', () => {
    setup({ canEditBpm: false, canManage: true });
    expect(itemLabels()).toEqual(['Editar nome e cantor', 'Apagar música']);
  });

  it('choosing "Definir BPM" reports edit-bpm', () => {
    const { onSelect } = setup({ canEditBpm: true });
    fireEvent.click(screen.getByRole('button', { name: 'Definir BPM' }));
    expect(onSelect).toHaveBeenCalledWith('edit-bpm');
  });
});
