import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fakeCatalogApi } from '../../test/fakeCatalogApi';
import { CANDIDATE, pageOf } from './testFixtures';
import { CifraClubForm } from './CifraClubForm';
import { saveCifraClubText } from './save';

vi.mock('./save', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./save')>()),
  saveCifraClubText: vi.fn(),
}));

function renderForm(page: ReturnType<typeof pageOf>, partial = false) {
  const api = fakeCatalogApi([]);
  render(<CifraClubForm api={api} page={page} candidate={CANDIDATE} partial={partial} />);
  return { api };
}

const WITH_CAPO = { tone: 'Bb (com forma de G)', capo: '3ª casa' };
const CONFIRM_TEXT = /Trocar agora substitui o texto editado/;

describe('CifraClubForm', () => {
  it('mostra o selo "· lido do Cifra Club"', () => {
    renderForm(pageOf(WITH_CAPO));
    expect(screen.getByText('· lido do Cifra Club')).toHaveClass('badge');
  });

  it('toggle Manter/Remover em role="group" com aria-pressed; Manter começa marcado', () => {
    renderForm(pageOf(WITH_CAPO));
    const group = screen.getByRole('group', { name: 'Capotraste' });
    const manter = screen.getByRole('button', { name: 'Manter' });
    const remover = screen.getByRole('button', { name: 'Remover' });
    expect(group).toContainElement(manter);
    expect(manter).toHaveClass('btn');
    expect(manter).toHaveAttribute('aria-pressed', 'true');
    expect(remover).toHaveAttribute('aria-pressed', 'false');
  });

  it('"Remover" fica desabilitado quando o capotraste não é reconhecido (capoRemovable false)', () => {
    renderForm(pageOf({ tone: 'Bb', capo: 'metade' }));
    expect(screen.getByRole('button', { name: 'Remover' })).toBeDisabled();
  });

  it('mostra a suposição do tom das formas quando ela existe (shapeAssumed)', () => {
    renderForm(pageOf({ tone: 'Bb', capo: '3ª casa' }));
    expect(screen.getByText('O tom das formas veio do cabeçalho: Bb.')).toBeVisible();
  });

  it('sem suposição quando a expressão "(com forma de X)" existe (D23)', () => {
    renderForm(pageOf(WITH_CAPO));
    expect(screen.queryByText(/veio do cabeçalho/)).toBeNull();
  });

  it('sem capotraste: sem toggle e sem suposição (D23)', () => {
    renderForm(pageOf({ tone: 'Bb (com forma de G)', capo: null }));
    expect(screen.queryByRole('group', { name: 'Capotraste' })).toBeNull();
    expect(screen.queryByText(/veio do cabeçalho/)).toBeNull();
  });

  it('prévia mostra só 3 linhas', () => {
    const body = ['G  C', 'linha 1', 'linha 2', 'linha 3 final', 'linha 4 escondida'].join('\n');
    const { container } = render(
      <CifraClubForm
        api={fakeCatalogApi([])}
        page={pageOf({ body })}
        candidate={CANDIDATE}
        partial={false}
      />,
    );
    const preview = container.querySelector('pre');
    expect(preview?.textContent?.split('\n')).toHaveLength(3);
    expect(preview).not.toHaveTextContent('linha 4 escondida');
  });

  it('prévia com capotraste mostra o corpo (com acorde), nunca Tom: nem Capotraste:', () => {
    const { container } = render(
      <CifraClubForm
        api={fakeCatalogApi([])}
        page={pageOf(WITH_CAPO)}
        candidate={CANDIDATE}
        partial={false}
      />,
    );
    const preview = container.querySelector('pre');
    expect(preview).toHaveTextContent(/G\s+C/);
    expect(preview).not.toHaveTextContent('Tom:');
    expect(preview).not.toHaveTextContent('Capotraste:');
  });

  it('o campo Tom segue o toggle: manter → forma G; remover → tom soante Bb (D5)', () => {
    renderForm(pageOf(WITH_CAPO));
    const tom = screen.getByLabelText('Tom') as HTMLSelectElement;
    expect(tom.value).toBe('G');
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(tom.value).toBe('Bb');
    fireEvent.click(screen.getByRole('button', { name: 'Manter' }));
    expect(tom.value).toBe('G');
  });

  it('aviso de extração parcial aparece quando partial é true', () => {
    renderForm(pageOf(WITH_CAPO), true);
    expect(
      screen.getByText('Algumas informações não vieram da página: confira título, cantor e tom.'),
    ).toBeVisible();
  });

  it('título e cantor vêm do candidato', async () => {
    renderForm(pageOf(WITH_CAPO));
    await waitFor(() => expect(screen.getByLabelText('Música')).toHaveValue('Sonda-me'));
    expect(screen.getByLabelText('Cantor')).toHaveValue('Aline Barros');
  });

  it('"Editar texto completo" abre o dialog', () => {
    renderForm(pageOf(WITH_CAPO));
    fireEvent.click(screen.getByRole('button', { name: 'Editar texto completo' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('troca de capotraste depois de editar o texto pede confirmação antes de substituir a edição', () => {
    renderForm(pageOf(WITH_CAPO));
    fireEvent.click(screen.getByRole('button', { name: 'Editar texto completo' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Texto da cifra'), {
      target: { value: 'Tom: G\n\nG  C\nEDITADO À MÃO' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Usar este texto' }));
    expect(document.querySelector('pre')).toHaveTextContent('EDITADO À MÃO');

    // Remover não troca nada ainda: o aviso pede confirmação.
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(screen.getByLabelText('Tom')).toHaveValue('G');
    expect(screen.getByRole('button', { name: 'Manter' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('pre')).toHaveTextContent('EDITADO À MÃO');
    expect(screen.getByText(CONFIRM_TEXT)).toBeVisible();

    // Cancelar mantém a edição e apaga o aviso.
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByText(CONFIRM_TEXT)).toBeNull();
    expect(document.querySelector('pre')).toHaveTextContent('EDITADO À MÃO');

    // Confirmar aplica a troca, substitui a edição e apaga o aviso.
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trocar mesmo assim' }));
    expect(screen.getByLabelText('Tom')).toHaveValue('Bb');
    expect(screen.getByRole('button', { name: 'Remover' })).toHaveAttribute('aria-pressed', 'true');
    expect(document.querySelector('pre')).not.toHaveTextContent('EDITADO À MÃO');
    expect(screen.queryByText(CONFIRM_TEXT)).toBeNull();
  });

  it('troca de capotraste sem edição manual aplica direto, sem aviso', () => {
    renderForm(pageOf(WITH_CAPO));
    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(screen.getByLabelText('Tom')).toHaveValue('Bb');
    expect(screen.queryByText(CONFIRM_TEXT)).toBeNull();
  });

  it('resultado blocked ao salvar mostra o aviso de D14', async () => {
    vi.mocked(saveCifraClubText).mockResolvedValueOnce({ status: 'blocked' });
    renderForm(pageOf(WITH_CAPO));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvar cifra' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cifra' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Essa música já tem um arranjo enviado à mão em G',
    );
  });
});
