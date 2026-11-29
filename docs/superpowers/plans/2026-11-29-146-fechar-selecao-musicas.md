# Fechar a seleção de músicas (#146) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Na janela "Adicionar música" do repertório, o × de fechar fica no cabeçalho e continua visível ao rolar, some o botão "Fechar" do rodapé, e o filtro Tudo mostra Músicas e Harpa numa lista só, sem títulos de seção.

**Architecture:** Só `AddSongSheet` muda de marcação; o `Dialog` compartilhado não muda. O `.dialog` continua sendo a única área de rolagem. O cabeçalho (título, ×, busca e filtros) vira `position: sticky` no topo dele, no padrão "Bloco fixo de busca" do design system (§5). A lista `.add-song-list` perde o próprio `max-height` e `overflow-y`, o que elimina a rolagem aninhada (causa provável do "a rolagem trava"; a confirmar no aparelho). Os chips "Músicas" e "Harpa" mantêm as seções com título.

**Tech Stack:** React + TypeScript (Vitest e Testing Library), CSS com tokens em `apps/web/src/ui/`, Playwright em `e2e/`.

**Spec:** issue #146 (sem spec próprio). Padrões aplicados: `docs/design-system.md` §1, §2, §5, §7 e §10. Estado do app: `docs/sistema.md` (seção Repertórios, linha 58).

## Global Constraints

- Texto de UI em pt-BR; identificadores de código em inglês.
- Só tokens de cor (`var(--color-*)`). Nenhum `#hex` ou `rgb` fora dos tokens (design system §2).
- Alvo de toque do × de 44 px (design system §1 e §10). Botão só com ícone leva `aria-label`; aqui o nome é "Fechar" (§7).
- TypeScript `strict`.
- Teste antes do código em cada tarefa. Branch `fix/146-fechar-selecao-musicas`, worktree própria. Nunca commitar em `main` nem em `develop`; subagente não faz merge.
- Commits em Conventional Commits, em inglês, terminando com `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Mudou texto ou rótulo de UI: `git grep "<texto antigo>" -- apps e2e` e atualizar os specs no mesmo PR (feito na Tarefa 4).

## Review Focus

1. Lista longa no filtro Tudo: o × e a busca continuam alcançáveis ao rolar até o fim. Testes: Tarefa 3 (CSS do cabeçalho sticky) e Tarefa 4 (e2e: rolar e `toBeInViewport`).
2. Lista com rolagem própria dentro do diálogo, o que trava a rolagem no celular. Teste: Tarefa 3 (`.add-song-list` sem `max-height` nem `overflow-y`).
3. Tela de 360 px: cabeçalho com título, × e três chips sem rolagem horizontal. Teste: Tarefa 4 (e2e no describe de 360 px).
4. Busca sem resultado no Tudo: a mensagem continua e não sobra `<ul>` vazia. Teste: Tarefa 1.
5. Esc fecha a janela; × e toque no fundo também fecham, e o foco volta ao acionador pelo `Dialog` (inalterado). Teste: Tarefa 2 (Esc) e `SetlistPage.test.tsx` (clique em "Fechar").

## Notas de conferência

- `apps/web/src/setlists/SetlistPage.test.tsx`: o "Fechar" está na linha 261 (a issue cita 245, que é o início de outro teste). Continua válido sem edição.
- `e2e/setlists.spec.ts`: o teste "admin builds a setlist" começa na linha 184 e o "Fechar" está na linha 210 (a issue cita 183). Continua válido: o botão mantém o nome "Fechar" e é buscado dentro de `sheet`, então não há ambiguidade.
- Nenhum outro "Fechar" existe em `apps/web/src` ou `e2e`, além do da janela, então a busca por nome não fica ambígua.

## Ordem e paralelismo

Sequencial: 1 → 2 → 3 → 4 → 5 → 6 (designer) → 7. Nada roda em paralelo, por pedido da issue; as tarefas 1 e 2 editam o mesmo arquivo, o que já impediria o paralelo.

---

### Task 1: Lista única no filtro Tudo, sem títulos de seção

**Files:**
- Modify: `apps/web/src/setlists/AddSongSheet.tsx`
- Test: `apps/web/src/setlists/AddSongSheet.test.tsx`

**Interfaces:**
- Consumes: `searchSongSections(songs, query)` de `apps/web/src/catalog/search.ts`, que devolve `{ musicas, harpa }`, cada uma ordenada por título e disjunta (Harpa é separada por `isHarpa`).
- Produces: nada novo. As props de `AddSongSheet` não mudam.

- [ ] **Step 1: Write the failing tests**

Em `AddSongSheet.test.tsx`, dentro de `describe('AddSongSheet sections (like Busca)')`, adicione o helper `titles` logo abaixo de `headings`:

```tsx
const titles = () =>
  screen.queryAllByRole('listitem').map((li) => li.querySelector('.song-title')?.textContent);
```

Troque o teste `shows Músicas before Harpa with the whole catalog when the search is empty` por estes dois (mantenha as asserções de botão `15 Hino` e `Sonda-me` no primeiro, se quiser preservá-las):

```tsx
it('shows Músicas and Harpa in one list under Tudo, Músicas first, with no section titles', () => {
  renderWithHarpa();
  expect(headings()).toEqual(['Adicionar música']);
  expect(titles()).toEqual(['Grande é o Senhor', 'Ressuscita-me', 'Sonda-me', '15 Hino']);
});

it('shows no empty list under Tudo when nothing matches', () => {
  renderWithHarpa('xyz');
  expect(screen.getByText('Nada encontrado para “xyz”.')).toBeInTheDocument();
  expect(document.querySelector('.add-song-list')).toBeNull();
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -w @cifras/web -- AddSongSheet`
Expected: FAIL no primeiro teste novo; `headings()` ainda devolve `['Adicionar música', 'Músicas', 'Harpa']`.

- [ ] **Step 3: Implement in `AddSongSheet.tsx`**

- Remova `const shownCount = ...` e no lugar dele declare `const listed = [...(showMusicas ? musicas : []), ...(showHarpa ? harpa : [])];`. Use `listed.length` onde estava `shownCount` (na condição da mensagem vazia).
- Extraia `songList(list: SongSummary[])`, que devolve o `<ul className="list add-song-list">` com os mesmos `<li>` e botões de hoje (sem mudar o markup dos itens).
- `section(title, list)` passa a ser `<><h2 className="section-title">{title}</h2>{songList(list)}</>`.
- Substitua as duas linhas `{showMusicas && ...}` e `{showHarpa && ...}` por:

```tsx
{filter === 'Tudo' ? (
  listed.length > 0 && songList(listed)
) : (
  <>
    {showMusicas && musicas.length > 0 && section('Músicas', musicas)}
    {showHarpa && harpa.length > 0 && section('Harpa', harpa)}
  </>
)}
```

Não remova o `.dialog-actions` aqui; isso é a Tarefa 2.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test -w @cifras/web -- AddSongSheet`
Expected: PASS. `filters by chip with local state` e `has the Tudo | Músicas | Harpa chips` continuam verdes sem edição: os chips Músicas e Harpa mantêm as seções.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/setlists/AddSongSheet.tsx apps/web/src/setlists/AddSongSheet.test.tsx
git commit -m "feat(setlists): show Músicas and Harpa in one list under Tudo

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 2: × no cabeçalho e fim do rodapé "Fechar"

**Files:**
- Modify: `apps/web/src/setlists/AddSongSheet.tsx`
- Test: `apps/web/src/setlists/AddSongSheet.test.tsx`

**Interfaces:**
- Consumes: `Dialog` (`apps/web/src/viewer/Dialog.tsx`, props `titleId` e `onClose`), inalterado. O Esc é tratado pelo `useFocusTrap` no `document`.
- Produces (contrato de marcação usado pelo CSS da Tarefa 3):
  `div.dialog-head` > [`div.dialog-head-row` > (`h2#add-song-title.dialog-title` + `button.dialog-close[aria-label="Fechar"]`), `SearchInput`, `div.filter-row`].

- [ ] **Step 1: Write the failing tests**

Em `AddSongSheet.test.tsx`, dentro de `describe('AddSongSheet')`, troque o teste `closes` por:

```tsx
it('closes from the × in the header and has no footer button', () => {
  const { onClose } = renderSheet();
  const dialog = screen.getByRole('dialog');
  fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(dialog.querySelector('.dialog-actions')).toBeNull();
  expect(screen.getByRole('button', { name: 'Fechar' }).closest('.dialog-head')).not.toBeNull();
});

it('closes with Escape', () => {
  const { onClose } = renderSheet();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
});
```

- [ ] **Step 2: Run the tests and see them fail**

Run: `npm test -w @cifras/web -- AddSongSheet`
Expected: FAIL em `closes from the × in the header...`: `.dialog-actions` ainda existe e não há `.dialog-head`.

- [ ] **Step 3: Implement in `AddSongSheet.tsx`**

- Envolva o título, o `SearchInput` e o `filter-row` num `<div className="dialog-head">`. Dentro dele, o título e o × ficam num `<div className="dialog-head-row">`:

```tsx
<div className="dialog-head">
  <div className="dialog-head-row">
    <h2 id="add-song-title" className="dialog-title">
      Adicionar música
    </h2>
    <button type="button" className="dialog-close" aria-label="Fechar" onClick={onClose}>
      <span aria-hidden="true">×</span>
    </button>
  </div>
  {/* SearchInput e div.filter-row, como estão hoje */}
</div>
```

- Remova o bloco `<div className="dialog-actions">…</div>` inteiro (o botão "Fechar" de texto sai).
- Não mude o `id` nem o texto do título: o `aria-labelledby` do `Dialog` e o `getByRole('dialog', { name: 'Adicionar música' })` do e2e dependem deles.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test -w @cifras/web -- AddSongSheet SetlistPage`
Expected: PASS. `SetlistPage.test.tsx` (`adds from the sheet and keeps it open`, que clica em "Fechar") segue verde sem edição.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/setlists/AddSongSheet.tsx apps/web/src/setlists/AddSongSheet.test.tsx
git commit -m "feat(setlists): move the add-song close button to the sheet header

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Cabeçalho fixo e uma só rolagem (CSS)

**Files:**
- Create: `apps/web/src/ui/addSongSheetCss.test.ts`
- Modify: `apps/web/src/ui/redesign-forms.css` (seção `/* Dialogs */`, logo depois de `.dialog-title`, ~linha 133)
- Modify: `apps/web/src/ui/styles.css` (regra `.add-song-list`, ~linhas 1342-1347)

**Interfaces:**
- Consumes: as classes `.dialog-head`, `.dialog-head-row` e `.dialog-close` da Tarefa 2.
- Produces: nada para outras tarefas.

- [ ] **Step 1: Write the failing test**

Crie `apps/web/src/ui/addSongSheetCss.test.ts`, no padrão de `viewerLayoutCss.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const base = readFileSync(resolve(import.meta.dirname, 'styles.css'), 'utf8');
const forms = readFileSync(resolve(import.meta.dirname, 'redesign-forms.css'), 'utf8');

// Só a regra com o seletor exato: `{` logo depois dele, então .dialog-head não pega .dialog-head-row.
const rule = (css: string, selector: string): string => {
  const start = css.indexOf(`\n${selector} {`);
  return start < 0 ? '' : css.slice(start, css.indexOf('}', start));
};

// jsdom não tem layout: o scroll real é conferido no e2e; aqui fica o CSS que o torna possível.
describe('add-song sheet css', () => {
  it('lets the dialog scroll as one, with no list scrolling inside it', () => {
    expect(rule(base, '.add-song-list')).not.toMatch(/max-height|overflow-y/);
  });

  it('keeps the header (title, ×, search and filters) at the top while the dialog scrolls', () => {
    const head = rule(forms, '.dialog-head');
    expect(head).toMatch(/position:\s*sticky/);
    expect(head).toMatch(/top:\s*0/);
    expect(head).toMatch(/margin:\s*-20px -20px 0/);
    expect(head).toMatch(/background:\s*var\(--color-surface\)/);
  });

  it('gives the header × a 44px touch target', () => {
    expect(rule(forms, '.dialog-close')).toMatch(/width:\s*44px/);
    expect(rule(forms, '.dialog-close')).toMatch(/height:\s*44px/);
  });
});
```

- [ ] **Step 2: Run the test and see it fail**

Run: `npm test -w @cifras/web -- addSongSheetCss`
Expected: FAIL nos três casos: `.add-song-list` ainda tem `max-height`, e as regras `.dialog-head` e `.dialog-close` não existem.

- [ ] **Step 3: Implement the CSS**

1. Em `styles.css`, na regra `.add-song-list`, remova as duas linhas `max-height: 50vh;` e `overflow-y: auto;`. Ficam `padding-bottom: 0;` e `gap: 0;`. A rolagem passa a ser só a do `.dialog` (`max-height: 90vh`, `overflow-y: auto`, já existentes).

2. Em `redesign-forms.css`, logo depois do bloco `.dialog-title`, adicione:

```css
/* Lista longa (Adicionar música): o cabeçalho fica no topo ao rolar. O .dialog é a única rolagem. */
.dialog-head {
  position: sticky;
  top: 0;
  z-index: 1;
  /* Desfaz o padding de 20px do .dialog: o cabeçalho vai até as bordas e não deixa o texto passar por cima. */
  margin: -20px -20px 0;
  padding: 20px 20px 0;
  background: var(--color-surface);
}

.dialog-head-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.dialog-head-row .dialog-title {
  flex: 1;
  min-width: 0;
  margin: 0;
}

/* × de diálogo: alvo de 44 px com disco de 22 px, como o × da busca (.search-clear). */
.dialog-close {
  display: inline-flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin: 0 -11px 0 0;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-muted);
  cursor: pointer;
}

.dialog-close > span {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border: 1px solid var(--color-border-strong);
  border-radius: 50%;
  background: var(--color-elevated);
  color: var(--color-muted);
  font-size: 15px;
  line-height: 1;
}
```

O `margin-right: -11px` alinha o disco de 22 px com a margem de 20 px do conteúdo, já que o botão tem 44 px.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test -w @cifras/web -- addSongSheetCss themeTokens`
Expected: PASS. `themeTokens.test.ts` confirma que o CSS novo usa só tokens dos dois temas.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/ui/addSongSheetCss.test.ts apps/web/src/ui/redesign-forms.css apps/web/src/ui/styles.css
git commit -m "fix(setlists): keep the add-song header visible while the sheet scrolls

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 4: E2E do × após rolar e em 360 px

**Files:**
- Modify: `e2e/setlists.spec.ts` (teste `admin builds a setlist`, linhas ~203-211; describe `rehearsal time (360 px)`, linha ~751)

**Interfaces:**
- Consumes: `role="dialog"` com nome "Adicionar música" e botão "Fechar" no cabeçalho (Tarefa 2), e o `.dialog` como rolagem (Tarefa 3).
- Produces: nada.

- [ ] **Step 1: Write the failing assertion**

No teste `admin builds a setlist`, logo antes de `await sheet.getByRole('button', { name: 'Fechar' }).click();` (linha ~210), insira:

```ts
  // A janela rola inteira e o × do cabeçalho continua alcançável no fim da lista.
  await sheet.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect(sheet.getByRole('button', { name: 'Fechar' })).toBeInViewport();
  expect((await sheet.getByRole('button', { name: 'Fechar' }).boundingBox())?.width).toBeGreaterThanOrEqual(44);
```

Sem a Tarefa 3, o `toBeInViewport` falha: o × sai do recorte do `.dialog` ao rolar. Por isso a asserção prova o cabeçalho sticky.

- [ ] **Step 2: Add the 360 px check**

Dentro de `test.describe('rehearsal time (360 px)')` (linha ~751), que já tem `test.use({ viewport: { width: 360, height: 800 } })`, adicione um teste que abre a janela pelo mesmo caminho do teste admin ("＋ Adicionar") e confere:

```ts
expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
await expect(sheet.getByRole('button', { name: 'Fechar' })).toBeVisible();
```

Leia o setup desse describe antes de copiar o login e o repertório dele.

- [ ] **Step 3: Run the e2e and see it pass**

Run: `npm run test:e2e`
Expected: PASS nos specs de setlists. Localmente exige Java 21 e Node 22 (ou o contêiner, conforme `AGENTS.md`); se não houver, a CI roda. Confirme também com `git grep "Fechar" -- apps e2e`: só devem aparecer a janela, `SetlistPage.test.tsx` e o e2e.

- [ ] **Step 4: Commit**

```bash
git add e2e/setlists.spec.ts
git commit -m "test(e2e): check the add-song header after scrolling and at 360 px

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Docs do sistema e do design system

**Files:**
- Modify: `docs/sistema.md` (linha 58, "Editar (só admin do ministério)…")
- Modify: `docs/design-system.md` (§5, linhas "Bloco fixo de busca" e "Diálogos")

**Interfaces:**
- Consumes: os nomes de classe e textos definidos nas tarefas 2 e 3.
- Produces: nada.

- [ ] **Step 1: Edit `docs/sistema.md`, linha 58**

No trecho "adicionar pela folha de busca (entra no fim, no tom feito à mão; músicas sem PDF desabilitadas; "já está" nas repetidas)", acrescente em seguida:

"A janela tem o × no cabeçalho (fica no topo ao rolar, com busca e filtros; sem botão de rodapé). No filtro Tudo, Músicas e Harpa aparecem numa lista só, sem títulos (músicas primeiro); os chips Músicas e Harpa mostram o título da seção."

Confira que o arquivo continua perto de 300 linhas (`wc -l docs/sistema.md`).

- [ ] **Step 2: Edit `docs/design-system.md`, §5**

- Linha "Bloco fixo de busca": acrescente "também na janela Adicionar música (cabeçalho `.dialog-head`)".
- Linha "Diálogos": acrescente "Lista longa (Adicionar música): `.dialog-head` fixo no topo, com título, × `.dialog-close` (`aria-label` "Fechar", alvo 44 px, disco 22 px), busca e filtros; sem botão de rodapé; o `.dialog` é a única rolagem. Esc e × fecham."

- [ ] **Step 3: Verify**

Run: `npx prettier --check docs/sistema.md docs/design-system.md`
Expected: sem diferenças.

- [ ] **Step 4: Commit**

```bash
git add docs/sistema.md docs/design-system.md
git commit -m "docs: describe the add-song sheet header and the Tudo list

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Paper da janela "Adicionar louvor" (designer)

Não é tarefa de `frontend-dev`. Roda depois das tarefas 1 a 5 e antes do PR, para o desenho refletir o resultado final (design system §9, passo 2).

**Files:** nenhum no repositório. Paper, arquivo "Church - Cifras" (id `01M7BN04NKJ00S1T4XVC8HRGRS`), artboard `14 · Adicionar louvor` (só o escuro: a tela não é raiz, então não tem versão `L<n>`).

- [ ] **Step 1:** Carregar `get_guide({ topic: "paper-mcp-instructions" })` antes de qualquer outra ferramenta do Paper.
- [ ] **Step 2:** Atualizar o artboard: título com × de 44 px à direita no cabeçalho, busca e filtros fixos no topo, lista única no Tudo sem títulos, sem "Fechar" no rodapé. Só tokens. Conferir com `get_screenshot` e chamar `finish_working_on_nodes`.
- [ ] **Step 3:** Se o Paper MCP estiver indisponível, escrever no corpo do PR: "Paper pendente: 14 · Adicionar louvor (× no cabeçalho, lista única no Tudo, sem rodapé)", e atualizar assim que possível.

---

### Task 7: Verificação e PR (orquestrador)

**Files:** nenhum novo.

- [ ] **Step 1: Verificação local**

Run, na worktree:
- `npm test`
- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `npm run format:check`

Expected: todos verdes. Teste das Rules e do harness não se aplicam (sem mudança em Rules, Functions ou harness).

- [ ] **Step 2: Checklist de UI (design system §10)**

Confirme: × com 44 px e `aria-label`; tokens nos dois temas; sem rolagem horizontal em 360 px (Tarefa 4); estados vazio e sem resultado (Tarefa 1).

- [ ] **Step 3: Push e PR**

Run:
- `git push -u origin fix/146-fechar-selecao-musicas`
- `gh pr create --base develop --draft --title "fix(setlists): fechar a janela Adicionar música no cabeçalho" --body-file <arquivo temporário fora do repositório>`

O corpo segue `.github/pull_request_template.md`, com `Resolve #146`, o que muda para a pessoa (× no topo, lista única no Tudo, sem "Fechar" no rodapé) e o teste no celular.

- [ ] **Step 4: Teste no celular**

O PR toca `apps/web/src/setlists/`, então precisa de `teste-celular-ok`, só após o "ok" da pessoa. Roteiro para ela:
1. Repertório → "＋ Adicionar" → rolar até o fim: o × fica no topo, sem botão de rodapé.
2. Filtro Tudo: uma lista só, sem títulos, músicas antes da harpa.
3. Chips Músicas e Harpa: continuam com título de seção.
4. Esc, × e toque no fundo fecham a janela.
5. Em 360 px não há rolagem lateral.

Fila do site de teste: `no-site-teste` só se estiver livre. Espera o "ok" antes do merge na develop.
