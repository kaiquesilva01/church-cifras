import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BandaTabs } from './BandaTabs';

function renderTabs(over: Partial<Parameters<typeof BandaTabs>[0]> = {}) {
  const onChange = vi.fn();
  render(
    <BandaTabs
      tab="pad"
      onChange={onChange}
      padPlaying={false}
      metronomePlaying={false}
      {...over}
    />,
  );
  return { onChange };
}

describe('BandaTabs', () => {
  it('is a tablist named "Seções da Banda" with Pad and Metrônomo tabs', () => {
    renderTabs();
    const list = screen.getByRole('tablist', { name: 'Seções da Banda' });
    expect(list).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Pad', 'Metrônomo']);
  });

  it('marks the selected tab and points both tabs at the panel', () => {
    renderTabs({ tab: 'metronomo' });
    const pad = screen.getByRole('tab', { name: 'Pad' });
    const metronome = screen.getByRole('tab', { name: 'Metrônomo' });
    expect(metronome).toHaveAttribute('aria-selected', 'true');
    expect(pad).toHaveAttribute('aria-selected', 'false');
    expect(pad).toHaveAttribute('aria-controls', 'banda-panel');
    expect(metronome).toHaveAttribute('aria-controls', 'banda-panel');
  });

  it('uses a roving tabindex: only the selected tab is in the tab order', () => {
    renderTabs({ tab: 'pad' });
    expect(screen.getByRole('tab', { name: 'Pad' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Metrônomo' })).toHaveAttribute('tabindex', '-1');
  });

  it('calls onChange when a tab is clicked', () => {
    const { onChange } = renderTabs({ tab: 'pad' });
    fireEvent.click(screen.getByRole('tab', { name: 'Metrônomo' }));
    expect(onChange).toHaveBeenCalledWith('metronomo');
  });

  it('moves between tabs with the arrow keys', () => {
    const { onChange } = renderTabs({ tab: 'pad' });
    const pad = screen.getByRole('tab', { name: 'Pad' });
    fireEvent.keyDown(pad, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith('metronomo');
    fireEvent.keyDown(pad, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith('metronomo');
  });

  it('moves focus to the tab that the arrow key selected', () => {
    renderTabs({ tab: 'metronomo' });
    const metronome = screen.getByRole('tab', { name: 'Metrônomo' });
    metronome.focus();
    fireEvent.keyDown(metronome, { key: 'ArrowLeft' });
    expect(screen.getByRole('tab', { name: 'Pad' })).toHaveFocus();
  });

  it('shows a green dot on the tab whose section plays, described for screen readers', () => {
    const { unmount } = render(
      <BandaTabs tab="pad" onChange={vi.fn()} padPlaying metronomePlaying={false} />,
    );
    expect(screen.getByRole('tab', { name: 'Pad, tocando' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Metrônomo' })).toBeInTheDocument();
    const dot = screen.getByRole('tab', { name: 'Pad, tocando' }).querySelector('.banda-tab-dot');
    expect(dot).toHaveAttribute('aria-hidden', 'true');
    unmount();
    render(<BandaTabs tab="pad" onChange={vi.fn()} padPlaying={false} metronomePlaying />);
    expect(screen.getByRole('tab', { name: 'Metrônomo, tocando' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Pad' })).toBeInTheDocument();
  });

  it('shows no dot when nothing plays', () => {
    const { container } = render(
      <BandaTabs tab="pad" onChange={vi.fn()} padPlaying={false} metronomePlaying={false} />,
    );
    expect(container.querySelector('.banda-tab-dot')).toBeNull();
  });
});
