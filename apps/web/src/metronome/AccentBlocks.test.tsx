import { fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AccentBlocks } from './AccentBlocks';
import type { Accent } from './pattern';

describe('AccentBlocks', () => {
  it('renders one button per accent', () => {
    render(<AccentBlocks accents={[3, 1, 1, 2]} onCycle={() => {}} />);
    expect(screen.getAllByRole('button')).toHaveLength(4);
  });

  it('shows no number or text inside the block; the name of the accent is in the label', () => {
    render(<AccentBlocks accents={[3, 2, 1, 0]} onCycle={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons[0]?.textContent).toBe('');
    expect(buttons[0]).toHaveAccessibleName('Tempo 1: forte. Toque para mudar');
    expect(buttons[1]).toHaveAccessibleName('Tempo 2: médio. Toque para mudar');
    expect(buttons[2]).toHaveAccessibleName('Tempo 3: normal. Toque para mudar');
    expect(buttons[3]).toHaveAccessibleName('Tempo 4: mudo. Toque para mudar');
  });

  it('stacks three bars per block and fills from the bottom by the accent level', () => {
    render(<AccentBlocks accents={[3, 2, 1, 0]} onCycle={() => {}} />);
    const buttons = screen.getAllByRole('button');
    for (const button of buttons) {
      expect(button.querySelectorAll('.met-bar')).toHaveLength(3);
    }
    expect(buttons.map((b) => b.querySelectorAll('.met-bar.is-on').length)).toEqual([3, 2, 1, 0]);
    // A primeira barra do DOM é a de baixo (coluna invertida no CSS).
    expect(buttons[1]?.querySelector('.met-bar')).toHaveClass('is-on');
  });

  it('exposes the level of each block as data-level, which the CSS uses to hide the ring on filled beats', () => {
    render(<AccentBlocks accents={[3, 2, 1, 0]} onCycle={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('data-level'))).toEqual(['3', '2', '1', '0']);
  });

  it('gives data-level 1 to an out-of-range accent, the same as it shows', () => {
    render(<AccentBlocks accents={[9, 3] as Accent[]} onCycle={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons[0]?.getAttribute('data-level')).toBe('1');
    expect(buttons[1]?.getAttribute('data-level')).toBe('3');
  });

  it('marks each block with its accent class', () => {
    render(<AccentBlocks accents={[3, 2, 1, 0]} onCycle={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons[0]).toHaveClass('met-block', 'is-forte');
    expect(buttons[1]).toHaveClass('is-medio');
    expect(buttons[2]).toHaveClass('is-normal');
    expect(buttons[3]).toHaveClass('is-mudo');
  });

  it('calls onCycle with the index of the tapped block', () => {
    const onCycle = vi.fn();
    render(<AccentBlocks accents={[3, 1, 1, 1]} onCycle={onCycle} />);
    fireEvent.click(screen.getAllByRole('button')[2]!);
    expect(onCycle).toHaveBeenCalledWith(2);
  });

  it('labels the group with the given label or the default one', () => {
    const { unmount } = render(<AccentBlocks accents={[1]} onCycle={() => {}} />);
    expect(screen.getByRole('group', { name: 'Acentos do compasso' })).toBeInTheDocument();
    unmount();
    render(<AccentBlocks accents={[1]} onCycle={() => {}} label="Acentos da Banda" />);
    expect(screen.getByRole('group', { name: 'Acentos da Banda' })).toBeInTheDocument();
  });

  it('keeps a ref to the group for the beat light', () => {
    const beatsRef = createRef<HTMLDivElement>();
    render(<AccentBlocks accents={[1, 1]} onCycle={() => {}} beatsRef={beatsRef} />);
    expect(beatsRef.current).toBe(screen.getByRole('group'));
    expect(beatsRef.current).toHaveClass('met-blocks');
  });

  it('works without a beats ref', () => {
    expect(() =>
      render(<AccentBlocks accents={[1, 2] as Accent[]} onCycle={() => {}} />),
    ).not.toThrow();
  });

  it('tolerates an accent outside 0 to 3 as a normal block, without breaking the others', () => {
    render(<AccentBlocks accents={[9, 3] as Accent[]} onCycle={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0]).toHaveClass('is-normal');
    expect(buttons[0]).toHaveAccessibleName('Tempo 1: normal. Toque para mudar');
    expect(buttons[1]).toHaveClass('is-forte');
  });
});
