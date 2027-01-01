import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { CatalogApi } from '../catalog/catalogApi';
import { SongsProvider } from '../catalog/SongsProvider';
import { fakeCatalogApi, sampleSongs } from '../test/fakeCatalogApi';
import type { CifraClubDeps } from './cifraclub-tab/useCifraClubSearch';
import { NovaCifraPage } from './NovaCifraPage';
import type { ReadPdf } from './UploadPage';

function setup(options: { canSearch: boolean }) {
  const api: CatalogApi = fakeCatalogApi(sampleSongs);
  const readPdf: ReadPdf = vi.fn();
  const deps: CifraClubDeps = {
    search: vi.fn(() => Promise.resolve([])),
    importPage: vi.fn(),
  };
  const page = (canSearch: boolean) => (
    <MemoryRouter>
      <SongsProvider api={api}>
        <NovaCifraPage
          api={api}
          readPdf={readPdf}
          canSearch={canSearch}
          deps={deps}
          onSaved={vi.fn()}
        />
      </SongsProvider>
    </MemoryRouter>
  );
  const view = render(page(options.canSearch));
  return { rerenderWith: (canSearch: boolean) => view.rerender(page(canSearch)) };
}

describe('NovaCifraPage', () => {
  it('monta as duas abas como botões com aria-pressed quando pode buscar', () => {
    setup({ canSearch: true });
    const nav = screen.getByRole('navigation', { name: 'Seções' });
    const pdf = screen.getByRole('button', { name: 'Enviar PDF' });
    const cc = screen.getByRole('button', { name: 'Buscar no Cifra Club' });
    expect(nav).toContainElement(pdf);
    expect(nav).toContainElement(cc);
    expect(pdf).toHaveClass('tab');
    expect(cc).toHaveClass('tab');
    expect(pdf).toHaveAttribute('aria-pressed', 'true');
    expect(cc).toHaveAttribute('aria-pressed', 'false');
    expect(pdf).not.toHaveAttribute('aria-current');
    expect(cc).not.toHaveAttribute('aria-current');
  });

  it('começa na aba PDF e esconde a aba Cifra Club com hidden, sem desmontar', () => {
    setup({ canSearch: true });
    expect(screen.getByLabelText('Música')).toBeInTheDocument();
    const cifraSection = screen.getByLabelText('Música').closest('section')!.parentElement;
    expect(cifraSection).toHaveAttribute('hidden');
    const pdfSection = screen.getByText(/Escolha o PDF da cifra/).closest('section')!.parentElement;
    expect(pdfSection).not.toHaveAttribute('hidden');
  });

  it('troca de aba sem desmontar: o texto digitado na busca continua depois de ir e voltar', () => {
    setup({ canSearch: true });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar no Cifra Club' }));
    expect(screen.getByRole('button', { name: 'Buscar no Cifra Club' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.change(screen.getByLabelText('Música', { selector: 'input' }), {
      target: { value: 'Sonda-me' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar PDF' }));
    expect(screen.getByRole('button', { name: 'Enviar PDF' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Buscar no Cifra Club' }));
    expect(screen.getByLabelText('Música', { selector: 'input' })).toHaveValue('Sonda-me');
  });

  it('sem canSearch não mostra a aba Cifra Club nem o segmento', () => {
    setup({ canSearch: false });
    expect(screen.queryByRole('navigation', { name: 'Seções' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Buscar no Cifra Club' })).toBeNull();
    expect(screen.getByText(/Escolha o PDF da cifra/)).toBeInTheDocument();
  });

  it('título e "‹ Voltar" aparecem uma única vez e continuam visíveis nas duas abas', () => {
    setup({ canSearch: true });
    expect(screen.getAllByRole('heading', { name: 'Nova cifra' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: '‹ Voltar' })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Nova cifra' })).toBeVisible();
    expect(screen.getByRole('link', { name: '‹ Voltar' })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Buscar no Cifra Club' }));
    expect(screen.getAllByRole('heading', { name: 'Nova cifra' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: '‹ Voltar' })).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Nova cifra' })).toBeVisible();
    expect(screen.getByRole('link', { name: '‹ Voltar' })).toBeVisible();
  });

  it('se canSearch virar false com a aba de busca ativa, mostra o envio de PDF', () => {
    const view = setup({ canSearch: true });
    fireEvent.click(screen.getByRole('button', { name: 'Buscar no Cifra Club' }));
    view.rerenderWith(false);
    expect(screen.getByText(/Escolha o PDF da cifra/)).toBeVisible();
    expect(screen.queryByLabelText('Música')).toBeNull();
  });
});
