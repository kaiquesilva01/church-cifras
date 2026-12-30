import { describe, expect, it } from 'vitest';
import { NAV_TABS, activeNavTab, visibleNavTabs } from './navTabs';

describe('activeNavTab', () => {
  it('maps the five root screens to their tab', () => {
    expect(activeNavTab('/', '', true)).toBe('musicas');
    expect(activeNavTab('/', '?aba=cantores', true)).toBe('musicas');
    expect(activeNavTab('/', '?q=graça', true)).toBe('musicas');
    expect(activeNavTab('/', '?aba=repertorios', true)).toBe('repertorio');
    expect(activeNavTab('/agenda', '', true)).toBe('agenda');
    expect(activeNavTab('/agenda', '?aba=minha-escala', true)).toBe('agenda');
    expect(activeNavTab('/pad', '', true)).toBe('pad');
    expect(activeNavTab('/mais', '', true)).toBe('mais');
  });

  it('does not mark Repertório active when the tab is hidden', () => {
    expect(activeNavTab('/', '?aba=repertorios', false)).toBe('musicas');
  });

  it('hides the bar on details and forms', () => {
    for (const path of [
      '/musicas/abc',
      '/repertorios/r1',
      '/cantores/gabriela-rocha',
      '/nova',
      '/importar',
      '/pessoas',
      '/login',
    ]) {
      expect(activeNavTab(path, '', true)).toBeNull();
    }
  });

  it('a tela Funções fica sem barra inferior', () => {
    expect(activeNavTab('/agenda/funcoes', '', true)).toBeNull();
  });

  it('a tela Minha indisponibilidade fica sem barra inferior', () => {
    expect(activeNavTab('/agenda/indisponibilidade', '', true)).toBeNull();
  });

  it('a Agenda só fica ativa na raiz exata, não em telas /agenda/...', () => {
    expect(activeNavTab('/agenda/qualquer-coisa', '', true)).toBeNull();
  });

  it('lists the tabs in the design order', () => {
    expect(NAV_TABS.map((t) => t.label)).toEqual([
      'Músicas',
      'Repertório',
      'Escala',
      'Banda',
      'Mais',
    ]);
  });

  it('drops Repertório from the bar when it is hidden', () => {
    expect(visibleNavTabs(true).map((t) => t.id)).toEqual([
      'musicas',
      'repertorio',
      'agenda',
      'pad',
      'mais',
    ]);
    expect(visibleNavTabs(false).map((t) => t.id)).toEqual(['musicas', 'agenda', 'pad', 'mais']);
  });
});
