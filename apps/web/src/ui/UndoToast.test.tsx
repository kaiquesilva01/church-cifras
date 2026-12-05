import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UndoToast } from './UndoToast';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const base = { actionLabel: 'Desfazer', onAction: vi.fn() } as const;

describe('UndoToast', () => {
  it('is a status region with the message and the action', () => {
    render(<UndoToast {...base} message="Brisa removida" onExpire={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Brisa removida');
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
  });

  it('envolve a mensagem em .undo-toast-message (o título pode vir em negrito)', () => {
    render(
      <UndoToast
        {...base}
        message={
          <>
            <b>Brisa</b> removida
          </>
        }
        onExpire={vi.fn()}
      />,
    );
    expect(document.querySelector('.undo-toast-message')).toHaveTextContent('Brisa removida');
    expect(document.querySelector('.undo-toast-message b')).toHaveTextContent('Brisa');
  });

  it('expires after 5 seconds, once', () => {
    const onExpire = vi.fn();
    render(<UndoToast {...base} message="m" onExpire={onExpire} />);
    act(() => vi.advanceTimersByTime(4999));
    expect(onExpire).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('does not expire again when hovered after expiring', () => {
    const onExpire = vi.fn();
    render(<UndoToast {...base} message="m" onExpire={onExpire} />);
    act(() => vi.advanceTimersByTime(5000));
    fireEvent.mouseEnter(screen.getByRole('status'));
    fireEvent.mouseLeave(screen.getByRole('status'));
    act(() => vi.advanceTimersByTime(10_000));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('pauses on hover and resumes with the time left', () => {
    const onExpire = vi.fn();
    render(<UndoToast {...base} message="m" onExpire={onExpire} />);
    act(() => vi.advanceTimersByTime(3000));
    fireEvent.mouseEnter(screen.getByRole('status'));
    act(() => vi.advanceTimersByTime(10_000));
    expect(onExpire).not.toHaveBeenCalled();
    fireEvent.mouseLeave(screen.getByRole('status'));
    act(() => vi.advanceTimersByTime(1999));
    expect(onExpire).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('pauses while focus is inside', () => {
    const onExpire = vi.fn();
    render(<UndoToast {...base} message="m" onExpire={onExpire} />);
    fireEvent.focus(screen.getByRole('button', { name: 'Desfazer' }));
    act(() => vi.advanceTimersByTime(10_000));
    expect(onExpire).not.toHaveBeenCalled();
  });

  it('a new key restarts the timer', () => {
    const onExpire = vi.fn();
    const view = (id: number) => (
      <UndoToast key={id} {...base} message={`m${id}`} onExpire={onExpire} />
    );
    const { rerender } = render(view(1));
    act(() => vi.advanceTimersByTime(4000));
    rerender(view(2));
    act(() => vi.advanceTimersByTime(4000));
    expect(onExpire).not.toHaveBeenCalled();
  });

  it('autoFocus puts the focus on the action button', () => {
    render(<UndoToast {...base} message="m" onExpire={vi.fn()} autoFocus />);
    expect(screen.getByRole('button', { name: 'Desfazer' })).toHaveFocus();
  });

  it('autoFocus does not pause the timer: it expires in 5 seconds', () => {
    const onExpire = vi.fn();
    render(<UndoToast {...base} message="m" onExpire={onExpire} autoFocus />);
    expect(screen.getByRole('button', { name: 'Desfazer' })).toHaveFocus();
    act(() => vi.advanceTimersByTime(4999));
    expect(onExpire).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('a focus that comes after the toast opened still pauses it', () => {
    const onExpire = vi.fn();
    render(<UndoToast {...base} message="m" onExpire={onExpire} autoFocus />);
    fireEvent.blur(screen.getByRole('button', { name: 'Desfazer' }));
    fireEvent.focus(screen.getByRole('button', { name: 'Desfazer' }));
    act(() => vi.advanceTimersByTime(10_000));
    expect(onExpire).not.toHaveBeenCalled();
  });

  it('without autoFocus the focus stays where it was', () => {
    render(<UndoToast {...base} message="m" onExpire={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Desfazer' })).not.toHaveFocus();
  });
});
