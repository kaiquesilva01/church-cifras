import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArrangementExistsError } from '../../catalog/catalogApi';
import { fakeCatalogApi, makeSong } from '../../test/fakeCatalogApi';
import { CifraClubTab } from './CifraClubTab';
import type { CifraClubDeps } from './useCifraClubSearch';
import { CANDIDATE, pageOf } from './testFixtures';

const WITH_CAPO = { tone: 'Bb (com forma de G)', capo: '3ª casa' };
const PARTIAL_WARN = 'Algumas informações não vieram da página: confira título, cantor e tom.';

function setup(
  opts: { page?: ReturnType<typeof pageOf>; api?: Parameters<typeof fakeCatalogApi>[1] } = {},
) {
  const api = fakeCatalogApi([], opts.api);
  const deps: CifraClubDeps = {
    search: vi.fn(() => Promise.resolve([CANDIDATE])),
    importPage: vi.fn(() => Promise.resolve(opts.page ?? pageOf(WITH_CAPO))),
  };
  render(<CifraClubTab api={api} deps={deps} />);
  return { api, deps };
}

async function enabledSave() {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar cifra' })).toBeEnabled());
}

async function findAndPick() {
  fireEvent.change(screen.getByLabelText('Música'), { target: { value: 'sonda' } });
  fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
  fireEvent.click(await screen.findByText('Sonda-me'));
  await screen.findByLabelText('Cantor');
}

describe('CifraClubTab', () => {
  it('busca, escolhe o candidato e monta o formulário; salvar cria a música nova', async () => {
    const { api, deps } = setup();
    await findAndPick();
    expect(deps.search).toHaveBeenCalledWith('sonda');
    expect(deps.importPage).toHaveBeenCalledWith(CANDIDATE.url);
    await enabledSave();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cifra' }));
    await waitFor(() => expect(api.createSongWithTextArrangement).toHaveBeenCalledTimes(1));
    expect(api.createSongWithTextArrangement).toHaveBeenCalledWith(
      expect.objectContaining({ songId: 'new-id', title: 'Sonda-me', key: 'G' }),
    );
  });

  it('no formulário, "‹ Voltar à lista" volta à lista preservando a busca e os candidatos', async () => {
    const { deps } = setup();
    await findAndPick();
    fireEvent.click(screen.getByRole('button', { name: '‹ Voltar à lista' }));
    expect(await screen.findByText('Sonda-me')).toBeVisible();
    expect(screen.queryByLabelText('Cantor')).toBeNull();
    expect(screen.getByLabelText('Música', { selector: 'input' })).toHaveValue('sonda');
    expect(deps.search).toHaveBeenCalledTimes(1);
  });

  it('aviso diferente de missing-body mostra o banner de parcial', async () => {
    setup({ page: pageOf({ ...WITH_CAPO, warnings: ['ambiguous-line'] }) });
    await findAndPick();
    expect(screen.getByText(PARTIAL_WARN)).toBeVisible();
  });

  it('só missing-body não é parcial', async () => {
    setup({ page: pageOf({ ...WITH_CAPO, warnings: ['missing-body'] }) });
    await findAndPick();
    expect(screen.queryByText(PARTIAL_WARN)).toBeNull();
  });

  it('tom feito à mão (blocked): banner de D14, botão desabilitado e nada gravado', async () => {
    const song = makeSong({
      id: 's1',
      title: 'Sonda-me',
      titleNormalized: 'sonda me',
      artistId: 'aline-barros',
      artistName: 'Aline Barros',
      keys: ['G'],
      handmadeKeys: ['G'],
    });
    const { api } = setup({ api: { findSong: vi.fn(() => Promise.resolve(song)) } });
    await findAndPick();
    expect(
      await screen.findByText(/Essa música já tem um arranjo enviado à mão em G/),
    ).toBeVisible();
    const save = screen.getByRole('button', { name: /Salvar|Substituir|Adicionar/ });
    expect(save).toBeDisabled();
    expect(api.createSongWithTextArrangement).not.toHaveBeenCalled();
    expect(api.addTextArrangement).not.toHaveBeenCalled();
  });

  it('texto longo demais: mensagem de D26 ao salvar', async () => {
    const body = 'G ' + 'x'.repeat(20_000);
    setup({ page: pageOf({ body }) });
    await findAndPick();
    // Sem tom no cabeçalho, o tom é escolhido pela pessoa (sem ele, salvar fica desabilitado).
    fireEvent.change(screen.getByLabelText('Tom'), { target: { value: 'G' } });
    await enabledSave();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cifra' }));
    expect(
      await screen.findByText(
        'O texto importado passou de 20.000 caracteres; edite antes de salvar.',
      ),
    ).toBeVisible();
  });

  it('ArrangementExistsError: "Esse tom acabou de ser salvo por outra pessoa."', async () => {
    setup({
      api: {
        createSongWithTextArrangement: vi.fn(() => Promise.reject(new ArrangementExistsError())),
      },
    });
    await findAndPick();
    await enabledSave();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cifra' }));
    expect(await screen.findByText('Esse tom acabou de ser salvo por outra pessoa.')).toBeVisible();
  });

  it('outro erro de gravação: "Não foi possível salvar. Tente de novo."', async () => {
    setup({
      api: {
        createSongWithTextArrangement: vi.fn(() => Promise.reject(new Error('rede'))),
      },
    });
    await findAndPick();
    await enabledSave();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cifra' }));
    expect(await screen.findByText('Não foi possível salvar. Tente de novo.')).toBeVisible();
  });
});
