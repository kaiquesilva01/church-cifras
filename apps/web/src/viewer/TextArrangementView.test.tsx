import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TextArrangementView } from './TextArrangementView';

describe('TextArrangementView', () => {
  const text = 'Tom: G\n\n[Intro]\nG   C9\n\nSenhor, tu és\nG  C9';

  it('renders the exact text inside a pre with an aria-label', () => {
    render(<TextArrangementView text={text} title="Sonda-me" />);
    const pre = screen.getByLabelText('Cifra de Sonda-me');
    expect(pre.tagName).toBe('PRE');
    expect(pre.textContent).toBe(text);
  });

  it('uses the class that keeps line breaks (white-space: pre)', () => {
    render(<TextArrangementView text={text} title="Sonda-me" />);
    expect(screen.getByLabelText('Cifra de Sonda-me')).toHaveClass('text-arrangement');
  });
});
