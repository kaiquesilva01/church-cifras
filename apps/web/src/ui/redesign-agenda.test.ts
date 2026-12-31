import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const uiDir = import.meta.dirname;
const css = readFileSync(resolve(uiDir, 'redesign-agenda.css'), 'utf8');
const main = readFileSync(resolve(uiDir, '../main.tsx'), 'utf8');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

// body() igual ao de redesign-metronome.test.ts (copiado: o helper não é exportado).
function body(selector: string, source = code): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|\\n|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`).exec(source);
  return match?.[1] ?? '';
}

describe('redesign-agenda.css (issue 192)', () => {
  it('usa só tokens de cor, sem hex', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('não reaproveita o .met-switch do metrônomo nem o prefixo role- (papel de acesso)', () => {
    expect(code).not.toMatch(/\.met-switch/);
    expect(code).not.toMatch(/\.role-/);
  });

  it('desenha a alternância como trilho 52x30 com bolinha; ligada em accent', () => {
    expect(body('.funcao-switch-track')).toMatch(/width:\s*52px/);
    expect(body('.funcao-switch-track')).toMatch(/height:\s*30px/);
    expect(body('.funcao-switch-track')).toMatch(/var\(--color-border-strong\)/);
    expect(body(".funcao-switch[aria-checked='true'] .funcao-switch-track")).toMatch(
      /background:\s*var\(--color-accent\)/,
    );
    expect(body(".funcao-switch[aria-checked='true'] .funcao-switch-knob")).toMatch(
      /translateX\(22px\)/,
    );
  });

  it('alvos de toque de 44 px na linha, na lixeira e na engrenagem', () => {
    expect(body('.funcao-row')).toMatch(/min-height:\s*44px/);
    expect(body('.funcao-trash')).toMatch(/min-width:\s*44px/);
    expect(body('.funcao-trash')).toMatch(/var\(--color-error\)/);
    expect(body('.funcao-gear')).toMatch(/width:\s*44px/);
  });

  it('desliga a transição da bolinha com redução de movimento', () => {
    expect(code.slice(code.indexOf('prefers-reduced-motion'))).toMatch(
      /\.funcao-switch-knob\s*\{\s*transition:\s*none;?\s*\}/,
    );
  });

  it('o cartão de indisponibilidade tem ações de 44 px e o motivo longo quebra linha', () => {
    expect(body('.indisp-acao')).toMatch(/width:\s*44px;\s*height:\s*44px/);
    expect(body('.indisp-acao--remover')).toMatch(/var\(--color-error\)/);
    expect(body('.indisp-selos .indisp-motivo')).toMatch(/white-space:\s*normal/);
  });

  it('o motivo na escala e no seletor é discreto e quebra linha', () => {
    expect(body('.indisp-reason')).toMatch(/var\(--color-muted\)/);
    expect(body('.indisp-reason')).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it('o cartão de escala separa o bloco de data do corpo, com borda inferior em --color-border', () => {
    expect(body('.agenda-card')).toMatch(/display:\s*flex/);
    expect(body('.agenda-card')).toMatch(/border-bottom:\s*1px solid var\(--color-border\)/);
    expect(body('.agenda-card-date')).toMatch(/background:\s*var\(--color-elevated\)/);
    expect(body('.agenda-card-meta')).toMatch(/var\(--color-muted\)/);
  });

  it('o atalho de ícone do cabeçalho é um alvo de 44 px', () => {
    expect(body('.agenda-icon-link')).toMatch(/width:\s*44px/);
    expect(body('.agenda-icon-link')).toMatch(/height:\s*44px/);
  });

  it('o X do ícone de indisponibilidade fica em --color-error', () => {
    expect(body('.unavailable-icon-x')).toMatch(/stroke:\s*var\(--color-error\)/);
  });

  it('o CSS da Agenda não usa o prefixo role- (papel de acesso)', () => {
    expect(code).not.toMatch(/\.agenda-[a-z-]*role/);
    expect(code).not.toMatch(/\.role-/);
  });

  it('o chip de músico é um alvo de 44 px e o indisponível usa os tokens de erro', () => {
    expect(body('.escala-chip')).toMatch(/min-height:\s*44px/);
    expect(body('.escala-chip--conflito')).toMatch(/background:\s*var\(--color-error-soft\)/);
    expect(body('.escala-aviso')).toMatch(/color:\s*var\(--color-warn\)/);
  });

  it('o cartão da escala é clicável por inteiro e mostra o foco', () => {
    expect(body('.agenda-card')).toMatch(/position:\s*relative/);
    expect(css).toMatch(/\.agenda-card:has\(\.agenda-card-link:focus-visible\)/);
  });

  it('excluir escala usa a cor de erro; participação usa os tokens de destaque', () => {
    expect(body('.escala-excluir')).toMatch(/color:\s*var\(--color-error\)/);
    expect(body('.escala-participacao')).toMatch(/background:\s*var\(--color-accent-soft\)/);
  });

  it('link com cara de botão fica centralizado e sem sublinhado', () => {
    expect(body('.escala-link-btn')).toMatch(/justify-content:\s*center/);
    expect(body('.escala-link-btn')).toMatch(/text-decoration:\s*none/);
  });

  it('os botões de presença são alvos de 46 px que quebram a linha em tela estreita', () => {
    expect(body('.presenca-acoes')).toMatch(/flex-wrap:\s*wrap/);
    expect(body('.presenca-acoes .btn')).toMatch(/min-height:\s*46px/);
  });

  it('o Desfazer com a nota da presença cresce em vez de cortar o texto', () => {
    expect(body('.undo-toast:has(.escala-desfazer-nota)')).toMatch(/height:\s*auto/);
  });

  it('no chip indisponível o vermelho fica no fundo e na borda; o texto mantém o contraste', () => {
    expect(body('.escala-chip--conflito')).toMatch(/border-color:\s*var\(--color-error\)/);
    expect(body('.escala-chip--conflito')).not.toMatch(/(^|\s)color:/);
  });

  it('voz em âmbar e banda em azul, no ícone da função e nas iniciais', () => {
    for (const block of ['icone', 'avatar']) {
      expect(code).toMatch(
        new RegExp(`\\.equipe-${block}--voz[^}]*\\{[^}]*var\\(--color-accent-soft\\)`),
      );
      expect(code).toMatch(
        new RegExp(`\\.equipe-${block}--banda[^}]*\\{[^}]*var\\(--color-info-soft\\)`),
      );
    }
  });

  it('na Nova escala só a lista rola; cabeçalho e rodapé ficam', () => {
    expect(body('.passo-equipe')).toMatch(/overflow:\s*hidden/);
    expect(body('.passo-lista')).toMatch(/overflow-y:\s*auto/);
    expect(body('.passo-lista')).toMatch(/min-height:\s*0/);
  });

  it('ações novas são alvos de 44 px ou mais', () => {
    expect(body('.equipe-add')).toMatch(/min-height:\s*44px/);
    expect(body('.passo-editar')).toMatch(/height:\s*44px/);
    expect(body('.passo-repetir')).toMatch(/min-height:\s*44px/);
    expect(body('.seletor-pessoa')).toMatch(/min-height:\s*60px/);
    expect(body('.funcao-opcao > span')).toMatch(/min-height:\s*46px/);
  });

  it('a opção de seção ou ícone mostra o foco do rádio escondido', () => {
    expect(body('.funcao-opcao input:focus-visible + span')).toMatch(/outline:\s*2px solid/);
  });

  it('o main.tsx importa a folha', () => {
    expect(main).toContain("'./ui/redesign-agenda.css'");
  });
});
