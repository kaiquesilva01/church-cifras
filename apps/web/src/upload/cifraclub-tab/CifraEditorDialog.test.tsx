import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CifraEditorDialog } from './CifraEditorDialog';

function renderDialog(overrides: Partial<Parameters<typeof CifraEditorDialog>[0]> = {}) {
  const props = {
    text: 'Tom: Bb (com forma de G)\nCapotraste: 3ª casa\n\nG  C\nLetra',
    capo: '3ª casa',
    keepCapo: true,
    capoRemovable: true,
    shapeKeyName: 'G',
    realKeyName: 'Bb',
    onKeepCapo: vi.fn(),
    onUse: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  render(<CifraEditorDialog {...props} />);
  return props;
}

describe('CifraEditorDialog', () => {
  it('é um dialog modal com título, × "Fechar" e textarea mono de pré', () => {
    const { onClose } = { onClose: renderDialog().onClose };
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('aria-labelledby');
    const close = screen.getByRole('button', { name: 'Fechar' });
    expect(close).toHaveClass('dialog-close');
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
    const area = screen.getByRole('textbox');
    expect(area.tagName).toBe('TEXTAREA');
    expect(area).toHaveClass('input', 'input--mono');
    expect(area).toHaveStyle({ whiteSpace: 'pre' });
  });

  it('aria-describedby do textarea aponta para o texto do capotraste', () => {
    renderDialog();
    const area = screen.getByRole('textbox');
    const id = area.getAttribute('aria-describedby');
    expect(id).toBeTruthy();
    expect(document.getElementById(id!)).toHaveTextContent(
      /acordes continuam como no Cifra Club \(forma G\); remover reescreve para o tom real \(Bb\)/,
    );
  });

  it('"Usar este texto" devolve o texto editado', () => {
    const { onUse } = renderDialog();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Tom: G\n\nG  C' } });
    fireEvent.click(screen.getByRole('button', { name: 'Usar este texto' }));
    expect(onUse).toHaveBeenCalledWith('Tom: G\n\nG  C');
  });

  it('fechar sem usar não chama onUse', () => {
    const { onUse, onClose } = renderDialog();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'outro' } });
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalled();
    expect(onUse).not.toHaveBeenCalled();
  });

  it('com "remover" o texto explicativo muda e o campo Tom é citado', () => {
    renderDialog({ keepCapo: false });
    const area = screen.getByRole('textbox');
    const text = document.getElementById(area.getAttribute('aria-describedby')!);
    expect(text).toHaveTextContent(
      'remover reescreve os acordes para o tom real (Bb); o campo Tom muda',
    );
  });

  it('o toggle "Remover" fica desabilitado quando capoRemovable é false', () => {
    renderDialog({ capoRemovable: false, shapeKeyName: null, realKeyName: null });
    expect(screen.getByRole('button', { name: 'Remover' })).toBeDisabled();
  });

  it('trocar o toggle dentro do dialog chama onKeepCapo', () => {
    const { onKeepCapo } = renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(onKeepCapo).toHaveBeenCalledWith(false);
  });

  it('o textarea tem rótulo acessível "Texto da cifra"', () => {
    renderDialog();
    expect(screen.getByLabelText('Texto da cifra')).toBe(screen.getByRole('textbox'));
  });

  it('sem forma conhecida (manter), o texto explicativo não mostra "null"', () => {
    renderDialog({ shapeKeyName: null, realKeyName: null, keepCapo: true });
    const area = screen.getByRole('textbox');
    const text = document.getElementById(area.getAttribute('aria-describedby')!);
    expect(text?.textContent).toContain('acordes continuam como vieram da página');
    expect(text?.textContent).not.toContain('null');
  });

  it('sem tom real (remover), o texto explicativo não mostra "null"', () => {
    renderDialog({ shapeKeyName: 'G', realKeyName: null, keepCapo: false });
    const area = screen.getByRole('textbox');
    const text = document.getElementById(area.getAttribute('aria-describedby')!);
    expect(text?.textContent).toContain('não foi possível calcular o tom real');
    expect(text?.textContent).not.toContain('null');
  });

  it('com troca pendente, mostra o aviso dentro do dialog e chama onConfirmCapo', () => {
    const { onConfirmCapo } = renderDialog({
      pendingCapo: false,
      onConfirmCapo: vi.fn(),
      onCancelCapo: vi.fn(),
    });
    expect(screen.getByText(/Trocar agora substitui o texto editado/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Trocar mesmo assim' }));
    expect(onConfirmCapo).toHaveBeenCalledTimes(1);
  });

  it('devolve o foco ao opener ao fechar, mesmo sem foco nele ao abrir (iOS)', () => {
    const opener = document.createElement('button');
    document.body.append(opener);
    function Harness() {
      const [open, setOpen] = useState(true);
      return open ? (
        <CifraEditorDialog
          text="G  C"
          capo={null}
          keepCapo
          capoRemovable={false}
          shapeKeyName={null}
          realKeyName={null}
          onKeepCapo={vi.fn()}
          onUse={vi.fn()}
          opener={opener}
          onClose={() => setOpen(false)}
        />
      ) : null;
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(opener).toHaveFocus();
    opener.remove();
  });
});
