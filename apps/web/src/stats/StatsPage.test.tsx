import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/useAuth';
import { authStateFor } from '../test/authState';
import { createFakeMinistriesApi } from '../test/fakeMinistriesApi';
import { createFakeStatsApi, GENERAL_STATS, HAJA_RANKING } from '../test/fakeStatsApi';
import type { MinistryItem } from '../ministries/ministriesApi';
import type { StatsApi } from './statsApi';
import type { StatsCallerResult } from './types';
import { StatsPage } from './StatsPage';

const FOOTNOTE =
  'Uma música conta quando entra em um repertório que já fechou, isto é, depois do dia seguinte ao culto. Contada uma vez por repertório.';

const HAJA: MinistryItem = {
  id: 'hajaluz',
  name: 'Haja Luz',
  city: 'São Paulo',
  nameNormalized: 'haja luz',
};

const BOTH = { general: GENERAL_STATS, ministry: HAJA_RANKING };

function appPage(api: StatsApi, ministries: MinistryItem[] | 'fail' = [HAJA]) {
  const ministriesApi = createFakeMinistriesApi({
    listMinistries: () =>
      ministries === 'fail' ? Promise.reject(new Error('x')) : Promise.resolve(ministries),
  });
  return render(
    <MemoryRouter>
      <StatsPage api={api} variant="app" ministriesApi={ministriesApi} />
    </MemoryRouter>,
  );
}

function ministryPage(api: StatsApi, withMinistry = true) {
  return render(
    <AuthContext.Provider
      value={{
        ...authStateFor('admin'),
        ministry: withMinistry ? authStateFor('admin').ministry : null,
      }}
    >
      <MemoryRouter>
        <StatsPage api={api} variant="ministry" />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

async function openMinistryMenu() {
  fireEvent.click(await screen.findByRole('button', { name: /Ministério/ }));
}

describe('StatsPage (variante app)', () => {
  it('mostra o carregamento e depois o título, o voltar para /gestao e a eyebrow', async () => {
    const api = createFakeStatsApi(BOTH);
    appPage(api);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Carregando…');
    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Estatísticas' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Admin da app')).toBeInTheDocument();
    const back = screen.getByRole('link', { name: '‹ Voltar' });
    expect(back).toHaveAttribute('href', '/gestao');
    expect(back).toHaveClass('back');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('mostra os cartões gerais: PDFs, à mão e gerados, músicas, armazenamento e média', async () => {
    appPage(createFakeStatsApi(BOTH));
    expect(await screen.findByText('248')).toBeInTheDocument();
    expect(screen.getByText('176 à mão · 72 gerados')).toBeInTheDocument();
    expect(screen.getByText('300')).toBeInTheDocument();
    expect(screen.getByText('no acervo')).toBeInTheDocument();
    expect(screen.getByText('62,4 MB')).toBeInTheDocument();
    expect(screen.getByText('só PDFs · média de 258 KB por arquivo')).toBeInTheDocument();
  });

  it('chama getStats sem id em "Todos os ministérios" e lê o ranking geral', async () => {
    const api = createFakeStatsApi(BOTH);
    appPage(api);
    await screen.findByRole('heading', { level: 1, name: 'Estatísticas' });
    expect(api.getStats).toHaveBeenCalledTimes(1);
    expect(api.getStats.mock.calls[0]).toEqual([]);
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Sonda-me');
    expect(items[0]).toHaveTextContent('38 usos');
    expect(screen.getByRole('button', { name: /Ministério/ })).toHaveTextContent(
      'Todos os ministérios',
    );
  });

  it('o ranking do ministério escolhido vem de ministry e os cartões continuam gerais', async () => {
    const api = createFakeStatsApi(BOTH);
    appPage(api);
    await screen.findByRole('heading', { level: 1, name: 'Estatísticas' });
    await openMinistryMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Haja Luz' }));
    await waitFor(() => expect(api.getStats).toHaveBeenLastCalledWith('hajaluz', 'ministry'));
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('Galileu');
    expect(screen.getByText('248')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ministério/ })).toHaveTextContent('Haja Luz');
  });

  it('voltar para "Todos os ministérios" chama getStats() de novo e mostra o ranking geral', async () => {
    const api = createFakeStatsApi(BOTH);
    appPage(api);
    await openMinistryMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Haja Luz' }));
    await screen.findByText('Galileu');
    await openMinistryMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Todos os ministérios' }));
    await screen.findByText('Sonda-me');
    expect(api.getStats).toHaveBeenLastCalledWith();
  });

  it('"Últimos 30 dias" troca para topLast30Days do ranking escolhido', async () => {
    const api = createFakeStatsApi(BOTH);
    appPage(api);
    await screen.findByRole('heading', { level: 1, name: 'Estatísticas' });
    fireEvent.click(screen.getByRole('button', { name: 'Últimos 30 dias' }));
    expect(screen.getByRole('button', { name: 'Últimos 30 dias' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('Grande é o Senhor');
    expect(items[0]).toHaveTextContent('4 usos');
  });

  it('com a lista de ministérios que falhou, o filtro fica só com "Todos os ministérios"', async () => {
    appPage(createFakeStatsApi(BOTH), 'fail');
    expect(await screen.findByRole('heading', { level: 1, name: 'Estatísticas' })).toBeVisible();
    expect(screen.getByText('248')).toBeInTheDocument();
    await openMinistryMenu();
    const menuItems = screen.getAllByRole('menuitem');
    expect(menuItems).toHaveLength(1);
    expect(menuItems[0]).toHaveTextContent('Todos os ministérios');
  });

  it('o filtro lista os ministérios carregados depois de "Todos os ministérios"', async () => {
    appPage(createFakeStatsApi(BOTH), [HAJA, { ...HAJA, id: 'videira', name: 'Videira' }]);
    await openMinistryMenu();
    const names = screen.getAllByRole('menuitem').map((item) => item.textContent);
    expect(names).toEqual(['Todos os ministérios', 'Haja Luz', 'Videira']);
  });

  it('mostra a caixa de erro com "Tentar de novo", que chama getStats outra vez', async () => {
    let fail = true;
    const api: StatsApi = {
      getStats: () => (fail ? Promise.reject(new Error('x')) : Promise.resolve(BOTH)),
    };
    appPage(api);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar. Tente de novo.',
    );
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('248')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('ranking vazio mostra a mensagem do período e mantém a nota', async () => {
    appPage(createFakeStatsApi({ ...BOTH, general: { ...GENERAL_STATS, topAllTime: [] } }));
    expect(
      await screen.findByText('Ainda não há cifras usadas nesse período.'),
    ).toBeInTheDocument();
    expect(screen.getByText(FOOTNOTE)).toBeVisible();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('cada item do ranking leva à música', async () => {
    appPage(createFakeStatsApi(BOTH));
    expect(await screen.findByRole('link', { name: /Sonda-me/ })).toHaveAttribute(
      'href',
      '/musicas/s1',
    );
  });
});

/** `a` vem antes de `b` no documento. */
function before(a: Element, b: Element): boolean {
  return Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
}

describe('StatsPage (fix round 1)', () => {
  it('Esc fecha o menu do filtro e devolve o foco ao gatilho', async () => {
    appPage(createFakeStatsApi(BOTH));
    const trigger = await screen.findByRole('button', { name: /Ministério/ });
    fireEvent.click(trigger);
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  it('toque fora fecha o menu do filtro', async () => {
    appPage(createFakeStatsApi(BOTH));
    fireEvent.click(await screen.findByRole('button', { name: /Ministério/ }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('ao abrir, o foco vai para o primeiro item do menu', async () => {
    appPage(createFakeStatsApi(BOTH));
    fireEvent.click(await screen.findByRole('button', { name: /Ministério/ }));
    expect(document.activeElement).toBe(
      screen.getByRole('menuitem', { name: 'Todos os ministérios' }),
    );
  });

  it('o filtro continua visível quando a chamada do ministério falha, e volta ao geral', async () => {
    const api: StatsApi = {
      getStats: (id) => (id ? Promise.reject(new Error('x')) : Promise.resolve(BOTH)),
    };
    appPage(api);
    await screen.findByText('248');
    fireEvent.click(screen.getByRole('button', { name: /Ministério/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Haja Luz' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveClass('error-box');
    expect(alert).toHaveTextContent('Não foi possível carregar. Tente de novo.');
    expect(screen.getByRole('button', { name: /Ministério/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ministério/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Todos os ministérios' }));
    expect(await screen.findByText('Sonda-me')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('os cartões gerais ficam enquanto o ranking do ministério carrega', async () => {
    let resolveMinistry: (value: StatsCallerResult) => void = () => {};
    const api: StatsApi = {
      getStats: (id) =>
        id
          ? new Promise<StatsCallerResult>((resolve) => {
              resolveMinistry = resolve;
            })
          : Promise.resolve(BOTH),
    };
    appPage(api);
    await screen.findByText('248');
    fireEvent.click(screen.getByRole('button', { name: /Ministério/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Haja Luz' }));
    expect(await screen.findByRole('status')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText('248')).toBeInTheDocument();
    expect(document.querySelector('.stats-card-pdfs')).not.toBeNull();
    resolveMinistry({ general: GENERAL_STATS, ministry: HAJA_RANKING });
    expect(await screen.findByText('Galileu')).toBeInTheDocument();
  });

  it('ordem: título, segmento, filtro e depois o ranking', async () => {
    appPage(createFakeStatsApi(BOTH));
    const title = await screen.findByRole('heading', { level: 2, name: 'Cifras mais usadas' });
    const segment = screen.getByRole('button', { name: 'Últimos 30 dias' });
    const filter = screen.getByRole('button', { name: /Ministério/ });
    const list = screen.getByRole('list');
    expect(before(title, segment)).toBe(true);
    expect(before(segment, filter)).toBe(true);
    expect(before(filter, list)).toBe(true);
  });
});

describe('StatsPage (variante ministry)', () => {
  it('mostra só o ranking do ministério: sem cartões nem filtro', async () => {
    const api = createFakeStatsApi(BOTH);
    ministryPage(api);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Estatísticas' }),
    ).toBeInTheDocument();
    expect(api.getStats).toHaveBeenCalledWith('hajaluz', 'ministry');
    expect(screen.queryByText('PDFs')).not.toBeInTheDocument();
    expect(screen.queryByText('no acervo')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ministério/ })).not.toBeInTheDocument();
    expect(screen.queryByText('248')).not.toBeInTheDocument();
  });

  it('lê o ranking de result.ministry, com a eyebrow, o voltar para /mais e a nota', async () => {
    ministryPage(createFakeStatsApi({ general: null, ministry: HAJA_RANKING }));
    expect(await screen.findByText('Haja Luz')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Cifras mais usadas' })).toBeVisible();
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent('Galileu');
    expect(screen.getByRole('link', { name: '‹ Voltar' })).toHaveAttribute('href', '/mais');
    expect(screen.getByText(FOOTNOTE)).toBeVisible();
  });

  it('"Últimos 30 dias" usa topLast30Days do ministério', async () => {
    ministryPage(createFakeStatsApi({ general: null, ministry: HAJA_RANKING }));
    await screen.findByText('Galileu');
    fireEvent.click(screen.getByRole('button', { name: 'Últimos 30 dias' }));
    expect(within(screen.getByRole('list')).getByRole('listitem')).toHaveTextContent('2 usos');
  });

  it('sem ministério no vínculo mostra o erro genérico e não chama a API', async () => {
    const api = createFakeStatsApi(BOTH);
    ministryPage(api, false);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar. Tente de novo.',
    );
    expect(api.getStats).not.toHaveBeenCalled();
  });
});

describe('StatsPage (variante app: escopo do filtro)', () => {
  /** Comportamento do servidor: sem escopo devolve geral e ranking; com 'ministry' pula os gerais. */
  function serverLikeApi(first: () => Promise<StatsCallerResult>) {
    return vi.fn((id?: string, scope?: 'all' | 'ministry'): Promise<StatsCallerResult> => {
      if (id === undefined) return first();
      return Promise.resolve(
        scope === 'ministry' ? { general: null, ministry: HAJA_RANKING } : BOTH,
      );
    });
  }

  it('(a) filtro escolhido antes da primeira resposta: os cartões aparecem depois da carga filtrada', async () => {
    const getStats = serverLikeApi(() => new Promise<StatsCallerResult>(() => {}));
    appPage({ getStats });
    fireEvent.click(screen.getByRole('button', { name: /Ministério/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Haja Luz' }));
    expect(getStats).toHaveBeenLastCalledWith('hajaluz');
    expect(await screen.findByText('248')).toBeInTheDocument();
    expect(screen.getByText('Galileu')).toBeInTheDocument();
  });

  it('(b) com o geral já carregado, trocar o filtro manda scope ministry e os cartões ficam', async () => {
    const api = createFakeStatsApi(BOTH);
    appPage(api);
    await screen.findByText('248');
    fireEvent.click(screen.getByRole('button', { name: /Ministério/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Haja Luz' }));
    await waitFor(() => expect(api.getStats).toHaveBeenLastCalledWith('hajaluz', 'ministry'));
    expect(await screen.findByText('Galileu')).toBeInTheDocument();
    expect(screen.getByText('248')).toBeInTheDocument();
  });

  it('(c) primeira carga falhou: trocar o filtro não manda escopo e os cartões aparecem', async () => {
    const getStats = serverLikeApi(() => Promise.reject(new Error('x')));
    appPage({ getStats });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ministério/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Haja Luz' }));
    expect(getStats).toHaveBeenLastCalledWith('hajaluz');
    expect(await screen.findByText('248')).toBeInTheDocument();
    expect(screen.getByText('Galileu')).toBeInTheDocument();
  });
});
