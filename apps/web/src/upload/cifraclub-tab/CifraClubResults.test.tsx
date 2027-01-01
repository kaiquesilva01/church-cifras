import { fireEvent, render, screen } from '@testing-library/react';
import type { CifraClubCandidate } from '@cifras/chords';
import { describe, expect, it, vi } from 'vitest';
import { CifraClubResults } from './CifraClubResults';
import type { SearchState } from './useCifraClubSearch';

const cand = (title: string, artist: string): CifraClubCandidate => ({
  title,
  artist,
  url: `https://www.cifraclub.com.br/${artist.toLowerCase()}/${title.toLowerCase()}/`,
});

function renderWith(state: SearchState) {
  const onPick = vi.fn();
  const onRetry = vi.fn();
  const onBack = vi.fn();
  const view = render(
    <CifraClubResults state={state} onPick={onPick} onRetry={onRetry} onBack={onBack} />,
  );
  return { ...view, onPick, onRetry, onBack };
}

describe('CifraClubResults', () => {
  it('loading: esqueleto com aria-busy e classes de skeleton', () => {
    const { container } = renderWith({ status: 'loading', query: 'sonda' });
    const busy = container.querySelector('[aria-busy="true"]');
    expect(busy).not.toBeNull();
    expect(busy?.querySelector('.skeleton')).not.toBeNull();
    expect(busy?.querySelector('.skeleton-line')).not.toBeNull();
  });

  it('empty: cartão vazio com a busca', () => {
    const { container } = renderWith({ status: 'empty', query: 'zzzz' });
    const card = container.querySelector('.empty-card');
    expect(card).not.toBeNull();
    expect(card).toHaveTextContent('Nenhuma música encontrada para "zzzz".');
  });

  it('error: error-box com Tentar de novo (btn-primary) que chama onRetry', () => {
    const { container, onRetry } = renderWith({
      status: 'error',
      query: 'sonda',
      message: 'Não foi possível buscar agora.',
    });
    const box = container.querySelector('.error-box');
    expect(box).toHaveTextContent('Não foi possível buscar agora.');
    const btn = screen.getByRole('button', { name: 'Tentar de novo' });
    expect(btn).toHaveClass('btn-primary');
    fireEvent.click(btn);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('results: cartões clicáveis com nome e cantor; clique entrega o candidato', () => {
    const sonda = cand('Sonda-me', 'Aline Barros');
    const { onPick } = renderWith({
      status: 'results',
      query: 'sonda',
      candidates: [sonda],
    });
    expect(screen.getByText('Sonda-me')).toBeInTheDocument();
    expect(screen.getByText('Aline Barros')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Sonda-me/ }));
    expect(onPick).toHaveBeenCalledWith(sonda);
  });

  it('extracting: esqueleto com o título escolhido', () => {
    const { container } = renderWith({
      status: 'extracting',
      query: 'sonda',
      candidates: [cand('Sonda-me', 'Aline Barros')],
      picked: cand('Sonda-me', 'Aline Barros'),
    });
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.getByText('Buscando a cifra de Sonda-me…')).toBeInTheDocument();
  });

  it('error: o foco vai para o error-box, sem ficar perdido no body', () => {
    const { container } = renderWith({
      status: 'error',
      query: 'sonda',
      message: 'Não foi possível buscar agora.',
    });
    expect(container.querySelector('.error-box')).toHaveFocus();
  });

  it('results: o foco vai para a lista de candidatos', () => {
    const { container } = renderWith({
      status: 'results',
      query: 'sonda',
      candidates: [cand('Sonda-me', 'Aline Barros')],
    });
    expect(container.querySelector('.entry-card')).toHaveFocus();
  });

  it('extract-error: error-box com Tentar de novo e Voltar à lista', () => {
    const { container, onRetry, onBack } = renderWith({
      status: 'extract-error',
      query: 'sonda',
      candidates: [cand('Sonda-me', 'Aline Barros')],
      picked: cand('Sonda-me', 'Aline Barros'),
      message: 'Não foi possível buscar a cifra agora.',
    });
    expect(container.querySelector('.error-box')).toHaveTextContent(
      'Não foi possível buscar a cifra agora.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à lista' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
