# Área clicável nos cartões e linhas do repertório (#148) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recomendado pelo roteiro `entregar-issue`) ou superpowers:executing-plans para implementar este plano tarefa a tarefa. Os passos usam checkbox (`- [ ]`) para acompanhamento.

**Goal:** Tornar o cartão de repertório, o cartão "Próximo culto" e a linha de música do repertório clicáveis por inteiro, com um único link por cartão ou linha (stretched link), sem que os controles de quem edita (tom, ✕, alça) naveguem.

**Architecture:** Só frontend (`apps/web`). O `<a>` que já existe ganha a classe `stretched-link`; o `::after` dele cobre o `li` (que vira `position: relative`). Os controles interativos dentro do `li` sobem com `position: relative; z-index: 1`. Foco e pressionado são do cartão inteiro, via `:has()`. Nenhuma Rules, índice, variável, Function ou dependência nova.

**Tech Stack:** React 19 + TypeScript strict (`apps/web`), CSS em `apps/web/src/ui/redesign-setlists.css`, Vitest + Testing Library (jsdom), Playwright (E2E em `e2e/setlists.spec.ts`).

**Spec:** texto da issue #148 (sem arquivo de spec próprio); desenho de UI em `docs/design-system.md` §5 (Cartão de repertório) e §7 (Acessibilidade); mapa em `docs/sistema.md` (aba Repertórios).

**Commits:** as tarefas não commitam. Um commit da entrega, feito pelo orquestrador, depois do QA.

## Global Constraints

- Só tokens existentes de `styles.css` (`--color-accent`, `--color-elevated`, `--radius`). Nenhum `#hex`, nenhum token novo; por isso a tabela de tokens do `design-system.md` não muda.
- Um único `a` por cartão e por linha; nenhum botão, `input` ou outro `a` dentro dele.
- Nenhum ancestral entre o `li` e o `a` pode ser posicionado (`.setlist-item-main`, `.setlist-row`, `.setlist-tracks` ficam `static`).
- Nome acessível, href e textos iguais aos de hoje. Nenhum texto de UI muda, então não há `git grep` de texto antigo.
- Alvos de toque continuam com 44 px; a área clicável só cresce.
- Teste antes do código em todas as tarefas.

## Review Focus

1. Música removida (`song` ausente): a linha não tem link nem `stretched-link` e não navega. Teste: Tarefa 1, `SetlistItemRow.test.tsx` ("removed song").
2. Catálogo ainda carregando (`songs` ausente) ou repertório sem louvores: o cartão tem um único link e continua clicável na pílula e na área vazia. Teste: Tarefa 1, `SetlistsTab.test.tsx` ("keeps the card link while the catalog is loading").
3. Tom salvo que sumiu da música: o aviso "Tom X removido" não é botão e leva à cifra para quem só lê. Teste: Tarefa 3, "quem só lê".
4. Rótulo longo (60 caracteres) em 360 px: sem rolagem horizontal e o cartão continua clicável no fim. Teste: Tarefa 3, bloco "360 px".
5. Soltar a alça (mouse e teclado) não navega, e a ordem muda. Teste: Tarefa 3, "reordenar".

## Decisões do pré-voo (desvios e pontos abertos)

- **Raio do `::after`:** o spec pede `border-radius: inherit`, mas o pseudo-elemento herda do `<a>` (que tem raio 0), não do `li`. O raio vai explícito por cartão, com os mesmos valores das regras dos cartões: `24px` (`.setlist-card`), `13px` (`.setlist-item`), `var(--radius)` (`.next-culto .list-card`).
- **Pressionado no Próximo culto:** usa `--color-elevated` durante o toque, trocando o âmbar só nesse instante. Se o designer preferir manter o âmbar, a única alteração é a regra `.next-culto .list-card:has(.setlist-row:active)`.
- **Paper:** o leiaute não muda. O designer confere se os estados pressionado e foco entram no Paper (Repertório, escuro e claro). Sem isso no PR, escrever "Paper pendente: estado pressionado e foco do cartão".
- **Teste no celular:** a entrega altera `apps/web/src/setlists/`, então exige `teste-celular-ok` (só com o "ok" da pessoa). Roteiro para o PR: tocar a pílula, a prévia e a área vazia do cartão; tocar número, cantor, aviso de tom e chevron da linha (quem só lê); tocar tom, ✕ e alça (quem edita: não navega, faz a função); arrastar a alça no toque e soltar; conferir que não aparece caixa azul de toque.
- **Tamanho do `docs/sistema.md`:** o arquivo tem 301 linhas (alvo de cerca de 300). A linha nova passa de 300; se o `code-reviewer` cobrar, encurtar uma frase da própria seção Repertórios.

## Verificação da entrega (ao fim)

- `npm test -w apps/web` (Vitest, inclui os testes novos)
- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `npm run test:harness`
- E2E: `npm run build -w @cifras/functions && npx firebase emulators:exec --only auth,firestore,storage,functions --project demo-church-cifras "npm run e2e -w @cifras/e2e -- setlists.spec.ts"`. Sem Java 21 no Windows, rodar no contêiner (`docker compose run --rm --no-deps emulators ...`) ou deixar o CI rodar.

---

## Grupos e dependências

- **Grupo A (paralelo):** Tarefa 1 e Tarefa 2. Não têm arquivo em comum: a 1 mexe em `apps/web/src/setlists/`, a 2 em `apps/web/src/ui/` e `docs/`.
- **Grupo B (depois do A):** Tarefa 3, que só mexe em `e2e/setlists.spec.ts`. O código dela pode ser escrito antes, mas só fica verde com as Tarefas 1 e 2 prontas. Antes delas, os cliques na pílula e na linha devem falhar (vermelho esperado).

---

### Task 1: Marcação do stretched link (cartões e linha)

**Files:**
- Modify: `apps/web/src/setlists/SetlistsTab.tsx:40` (className do `Link` do cartão)
- Modify: `apps/web/src/setlists/NextCultoCard.tsx:26` (className do `Link` do cartão)
- Modify: `apps/web/src/setlists/SetlistItemRow.tsx:49` (className do `Link` da música)
- Test: `apps/web/src/setlists/SetlistsTab.test.tsx` (casos novos no `describe`)
- Test: `apps/web/src/setlists/NextCultoCard.test.tsx` (caso novo; trocar o import para `{ render, screen, within }`)
- Test: `apps/web/src/setlists/SetlistItemRow.test.tsx` (criar)

**Interfaces:**
- Consumes: `itemHref(setlistId, item)` de `apps/web/src/setlists/navigation.ts`; tipo `RowDrag` de `apps/web/src/setlists/SortableItems.tsx`.
- Produces (contrato de DOM, consumido pela Tarefa 2 e pela Tarefa 3): cada cartão de repertório, cada cartão do Próximo culto e cada linha com música tem **um** `a` com as classes `stretched-link` + a atual (`setlist-row` no cartão, `setlist-item-link` na linha). Nenhum botão dentro desse `a`. A linha de música sem catálogo continua sem `a`.

- [ ] **Step 1: Escrever os testes do cartão de repertório (vermelho)**

Acrescentar dentro de `describe('SetlistsTab', ...)` em `SetlistsTab.test.tsx`:

```tsx
  it('gives each card one link, stretched over the card, with nothing interactive inside it', () => {
    renderTab([
      makeSetlist({
        id: 'up',
        date: '2026-11-22',
        label: 'Futuro',
        items: [{ id: 'i1', songId: 's1', key: 'G' }],
      }),
    ]);
    const link = screen.getByRole('link', { name: /Futuro/ });
    const card = link.closest('li')!;
    expect(link).toHaveClass('stretched-link');
    expect(within(card).getAllByRole('link')).toHaveLength(1);
    expect(link.querySelector('a, button, input')).toBeNull();
    expect(link).not.toContainElement(card.querySelector('.status-pill') as HTMLElement);
  });

  it('keeps the card link while the catalog is loading and for an empty setlist', () => {
    renderTab([makeSetlist({ id: 'up', date: '2026-11-22', label: 'Vazio' })]);
    const link = screen.getByRole('link', { name: /Vazio/ });
    expect(link).toHaveClass('stretched-link');
    expect(within(link.closest('li')!).getAllByRole('link')).toHaveLength(1);
  });
```

- [ ] **Step 2: Escrever o teste do Próximo culto (vermelho)**

Acrescentar em `NextCultoCard.test.tsx`, dentro do `describe`:

```tsx
  it('stretches the one link of the card over the whole card', () => {
    renderCard();
    const link = screen.getByRole('link', { name: /Domingo · 22\/11/ });
    expect(link).toHaveClass('stretched-link');
    expect(within(link.closest('li')!).getAllByRole('link')).toHaveLength(1);
  });
```

- [ ] **Step 3: Escrever os testes da linha de música (vermelho)**

Criar `apps/web/src/setlists/SetlistItemRow.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { SongSummary } from '../catalog/types';
import { SetlistItemRow, type SetlistItemRowProps } from './SetlistItemRow';
import type { RowDrag } from './SortableItems';
import type { SetlistItem } from './types';

const song = {
  id: 's1',
  title: 'Sonda-me',
  titleNormalized: 'sonda-me',
  artistId: 'a',
  artistName: 'Cantor',
  keys: ['G', 'C'],
  handmadeKeys: ['G'],
} as SongSummary;
const item: SetlistItem = { id: 'a', songId: 's1', key: 'G' };
const drag: RowDrag = {
  setNodeRef: () => undefined,
  style: {},
  handle: (title) => (
    <button type="button" className="btn btn-icon setlist-item-handle" aria-label={`Arrastar ${title}`}>
      ≡
    </button>
  ),
};

const renderRow = (props: Partial<SetlistItemRowProps> = {}) =>
  render(
    <MemoryRouter>
      <ul>
        <SetlistItemRow
          setlistId="r1"
          item={item}
          song={song}
          position={1}
          editable={false}
          onRemove={vi.fn()}
          onPickKey={vi.fn()}
          {...props}
        />
      </ul>
    </MemoryRouter>,
  );

describe('SetlistItemRow', () => {
  it('the read-only row has one stretched link to the cifra', () => {
    renderRow();
    const link = screen.getByRole('link', { name: 'Sonda-me' });
    expect(link).toHaveClass('stretched-link');
    expect(link).toHaveAttribute('href', '/musicas/s1?tom=G&repertorio=r1&item=a');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('the editing row keeps the handle, the key and the remove button out of the link', () => {
    renderRow({ editable: true, drag });
    const link = screen.getByRole('link', { name: 'Sonda-me' });
    expect(link).toHaveClass('stretched-link');
    expect(link.querySelector('button')).toBeNull();
    for (const name of ['Arrastar Sonda-me', 'Tom G, alterar', 'Remover Sonda-me']) {
      expect(link.contains(screen.getByRole('button', { name }))).toBe(false);
    }
  });

  it('a tap on the key calls onPickKey and a tap on ✕ calls onRemove', () => {
    const onPickKey = vi.fn();
    const onRemove = vi.fn();
    renderRow({ editable: true, drag, onPickKey, onRemove });
    fireEvent.click(screen.getByRole('button', { name: 'Tom G, alterar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
    expect(onPickKey).toHaveBeenCalledOnce();
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('a removed song has no link and no stretched link', () => {
    const { container } = renderRow({ song: undefined });
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.querySelector('.stretched-link')).toBeNull();
    expect(screen.getByText('Música removida')).toBeInTheDocument();
  });
});
```

- [ ] **Step 4: Rodar os testes e ver falhar**

Run: `npm test -w apps/web -- SetlistsTab NextCultoCard SetlistItemRow`
Expected: FAIL nos casos com `toHaveClass('stretched-link')` ("expected element to have class stretched-link"). Os casos de "removida" e "chamadas" já passam; o de "botões" falha já no `toHaveClass`.

- [ ] **Step 5: Adicionar a classe nos três `a`**

Em `SetlistsTab.tsx:40`, trocar `className="list-main setlist-row"` por `className="list-main setlist-row stretched-link"`.

Em `NextCultoCard.tsx:26`, trocar `className="list-main setlist-row"` por `className="list-main setlist-row stretched-link"`.

Em `SetlistItemRow.tsx:49`, trocar `className="song-title setlist-item-link"` por `className="song-title setlist-item-link stretched-link"`.

Nada mais muda nesses arquivos: nome acessível, href, conteúdo e ordem dos nós ficam iguais.

- [ ] **Step 6: Rodar os testes e ver passar**

Run: `npm test -w apps/web -- SetlistsTab NextCultoCard SetlistItemRow`
Expected: PASS em todos os casos.

---

### Task 2: CSS do cartão clicável e documentação

**Files:**
- Modify: `apps/web/src/ui/redesign-setlists.css` (bloco novo no fim do arquivo, "Cartão clicável")
- Test: `apps/web/src/ui/stretchedLinkCss.test.ts` (criar)
- Modify: `docs/design-system.md` (linha nova na tabela da §5 logo após "Cartão de repertório"; bullet novo na §7 depois do bullet "Foco visível")
- Modify: `docs/sistema.md` (bullet novo na seção "### Repertórios", logo depois do bullet "Aba Repertórios")

**Interfaces:**
- Consumes: classes existentes `.setlist-card`, `.setlist-row`, `.setlist-item`, `.setlist-item-link`, `.setlist-item-main`, `.next-culto .list-card`, `.btn`; e a classe `stretched-link` da Tarefa 1 (só como texto no seletor).
- Produces: nenhuma API. As regras são verificadas pelo teste de CSS aqui e pelo comportamento na Tarefa 3.

- [ ] **Step 1: Escrever o teste de CSS (vermelho)**

Criar `apps/web/src/ui/stretchedLinkCss.test.ts`:

```ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(import.meta.dirname, 'redesign-setlists.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
/**
 * Bloco da regra cujo seletor termina em `lastSelector` (o texto inclui o ` {`).
 * Sem regex: seletores com `:has()` e espaços são literais.
 */
const block = (lastSelector: string): string => {
  const start = css.indexOf(lastSelector);
  expect(start, lastSelector).toBeGreaterThan(-1);
  return css.slice(start, css.indexOf('}', start));
};

describe('cartão clicável (stretched link)', () => {
  it('o ::after cobre o li inteiro e recebe o raio do cartão, não o do a', () => {
    expect(block('.stretched-link::after {')).toMatch(/position:\s*absolute;\s*inset:\s*0/);
    expect(block('.setlist-card .stretched-link::after {')).toMatch(/border-radius:\s*24px/);
    expect(block('.setlist-item .stretched-link::after {')).toMatch(/border-radius:\s*13px/);
    expect(block('.next-culto .list-card .stretched-link::after {')).toMatch(
      /border-radius:\s*var\(--radius\)/,
    );
  });

  it('o cartão e a linha são posicionados; a linha não tem ancestral posicionado', () => {
    expect(css).toMatch(
      /\.setlist-card,\s*\.setlist-item,\s*\.next-culto \.list-card \{\s*position:\s*relative;/,
    );
    expect(block('.setlist-item-main {')).not.toMatch(/position:/);
  });

  it('os controles de quem edita ficam por cima do link', () => {
    expect(block('.setlist-item .btn {')).toMatch(/position:\s*relative;\s*z-index:\s*1/);
  });

  it('o toque não mostra a caixa azul padrão no link', () => {
    expect(block('.stretched-link {')).toMatch(/-webkit-tap-highlight-color:\s*transparent/);
  });

  it('foco no cartão inteiro: anel âmbar no li e nenhum anel no link', () => {
    expect(block('.setlist-card:has(.setlist-row:focus-visible) {')).toMatch(
      /outline:\s*2px solid var\(--color-accent\);\s*outline-offset:\s*2px/,
    );
    expect(block('.setlist-item:has(.setlist-item-link:focus-visible) {')).toMatch(
      /outline:\s*2px solid var\(--color-accent\)/,
    );
    expect(block('.next-culto .list-card:has(.setlist-row:focus-visible) {')).toMatch(
      /outline:\s*2px solid var\(--color-accent\)/,
    );
    expect(
      block('.setlist-card:has(.setlist-row:focus-visible) .setlist-row:focus-visible {'),
    ).toMatch(/outline:\s*none/);
    expect(
      block('.setlist-item:has(.setlist-item-link:focus-visible) .setlist-item-link:focus-visible {'),
    ).toMatch(/outline:\s*none/);
    expect(
      block('.next-culto .list-card:has(.setlist-row:focus-visible) .setlist-row:focus-visible {'),
    ).toMatch(/outline:\s*none/);
  });

  it('pressionado no cartão inteiro: fundo --color-elevated', () => {
    expect(block('.setlist-card:has(.setlist-row:active) {')).toMatch(
      /background:\s*var\(--color-elevated\)/,
    );
    expect(block('.setlist-item:has(.setlist-item-link:active) {')).toMatch(
      /background:\s*var\(--color-elevated\)/,
    );
    expect(block('.next-culto .list-card:has(.setlist-row:active) {')).toMatch(
      /background:\s*var\(--color-elevated\)/,
    );
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -w apps/web -- stretchedLinkCss`
Expected: FAIL com "expected -1 to be greater than -1" (a regra não existe no CSS ainda).

- [ ] **Step 3: Acrescentar o bloco de CSS ao fim de `apps/web/src/ui/redesign-setlists.css`**

A regra genérica `.stretched-link::after` vem primeiro: o teste acha a primeira ocorrência do texto.

```css
/* Cartão clicável: o link ocupa o cartão ou a linha inteira (stretched link). Só o ::after recebe
   o toque; os controles de quem edita ficam por cima. Nenhum ancestral entre o li e o a é posicionado. */
.stretched-link {
  -webkit-tap-highlight-color: transparent;
}

.stretched-link::after {
  content: '';
  position: absolute;
  inset: 0;
}

.setlist-card,
.setlist-item,
.next-culto .list-card {
  position: relative;
}

/* O pseudo-elemento herda do a (raio 0), não do li: o raio do cartão é repetido aqui. */
.setlist-card .stretched-link::after {
  border-radius: 24px;
}

.setlist-item .stretched-link::after {
  border-radius: 13px;
}

.next-culto .list-card .stretched-link::after {
  border-radius: var(--radius);
}

.setlist-item .btn {
  position: relative;
  z-index: 1;
}

.setlist-card:has(.setlist-row:focus-visible) {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.setlist-item:has(.setlist-item-link:focus-visible) {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.next-culto .list-card:has(.setlist-row:focus-visible) {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}

.setlist-card:has(.setlist-row:focus-visible) .setlist-row:focus-visible {
  outline: none;
}

.setlist-item:has(.setlist-item-link:focus-visible) .setlist-item-link:focus-visible {
  outline: none;
}

.next-culto .list-card:has(.setlist-row:focus-visible) .setlist-row:focus-visible {
  outline: none;
}

.setlist-card:has(.setlist-row:active) {
  background: var(--color-elevated);
}

.setlist-item:has(.setlist-item-link:active) {
  background: var(--color-elevated);
}

.next-culto .list-card:has(.setlist-row:active) {
  background: var(--color-elevated);
}
```

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -w apps/web -- stretchedLinkCss redesign-setlists`
Expected: PASS (o `redesign-setlists.test.ts` existente continua verde).

- [ ] **Step 5: Atualizar `docs/design-system.md`**

Na §5, logo depois da linha **Cartão de repertório**, acrescentar a linha:

`| **Cartão clicável** | o link de um cartão ou de uma linha ocupa o cartão inteiro (`a.stretched-link`, com `::after` cobrindo o `li`, que é `position: relative`). Foco: anel `--color-accent` de 2 px no cartão, sem anel no link (`:has(:focus-visible)`). Pressionado: fundo `--color-elevated` (`:has(:active)`). Controles dentro do cartão (alça, tom, ✕) têm `position: relative; z-index: 1` e nunca ficam dentro de um link. Vale para o cartão de repertório, o Próximo culto e a linha de música do repertório | `redesign-setlists.css` (bloco "Cartão clicável") |`

Na §7, depois do bullet "Foco visível", acrescentar:

`- Cartão clicável (§5): o foco e o pressionado valem para o cartão inteiro, e o link mantém o nome de hoje. Nenhum botão fica dentro de um link.`

- [ ] **Step 6: Atualizar `docs/sistema.md`**

Na seção "### Repertórios", logo depois do bullet "Aba Repertórios", acrescentar:

`- Toque em qualquer ponto do cartão de repertório, do Próximo culto ou da linha de música abre o repertório ou a cifra; só tom, alça e ✕ (para quem edita) têm função própria.`

---

### Task 3: E2E com hit-test real (Playwright)

**Files:**
- Modify: `e2e/setlists.spec.ts` (blocos novos no fim do arquivo; sem helper novo fora dele)

**Interfaces:**
- Consumes (já importados no arquivo): `seedSong(title, artist, keys)` → `{ id, title, artist }`; `seedSetlist(date, label, items, opts)` → id; `addDays`, `todayInSaoPaulo`, `lettersTag`; `seedThree(tag)` (músicas `Aurora`, `Brisa`, `Cais` com tons C e D); helpers locais `rows`, `rowFor`, `rowTitles`, `moveItem`, `fitsWidth`; `signInAs`, `registerVisitor`, `promoteToMember`, `signInWithPopup`, `expectRole`, `LABEL`.
- Produces: nenhum código para outra tarefa; os testes são a verificação final.

- [ ] **Step 1: Escrever os testes E2E (vermelho antes da Tarefa 1 e 2)**

Acrescentar ao fim de `e2e/setlists.spec.ts`:

```ts
test.describe('cartão e linha clicáveis', () => {
  async function openRepertorioTab(page: Page) {
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Repertório' }).click();
  }

  test('repertório: pílula, prévia, "+ N" e área vazia abrem o repertório', async ({ page }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    // Cinco louvores (um repete): a prévia mostra quatro e o cartão mostra "+ 1".
    const id = await seedSetlist(
      addDays(todayInSaoPaulo(), 1),
      `Culto ${tag}`,
      [0, 1, 2, 0, 1].map((n) => ({ songId: songs[n]!.id, key: 'C' })),
    );
    await signInAs(page, 'admin');
    await openRepertorioTab(page);
    const card = page.locator('li.setlist-card', { hasText: `Culto ${tag}` });
    await expect(card.getByRole('link')).toHaveCount(1);
    const spots = [
      card.locator('.status-pill'),
      card.locator('.setlist-tracks'),
      card.locator('.setlist-tracks > li.muted'),
      card.locator('.setlist-row .song-title'),
    ];
    for (const spot of spots) {
      await openRepertorioTab(page);
      await spot.click({ position: { x: 2, y: 2 }, force: true });
      await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
    }
    // Área vazia: a faixa de respiro no topo do cartão.
    await openRepertorioTab(page);
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    await card.click({ position: { x: Math.round(box.width / 2), y: 6 } });
    await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
  });

  test('Próximo culto: título e área vazia abrem o repertório, com um só link', async ({ page }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    const id = await seedSetlist(addDays(todayInSaoPaulo(), 1), `Culto ${tag}`, [
      { songId: songs[0]!.id, key: 'C' },
    ]);
    await signInAs(page, 'admin');
    const card = page.locator('.next-culto li.list-card');
    await expect(card.getByRole('link')).toHaveCount(1);
    await card.locator('.song-title').click({ position: { x: 2, y: 2 }, force: true });
    await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
    await page.goto('/');
    await expect(card).toBeVisible();
    const box = (await card.boundingBox())!;
    await card.click({ position: { x: Math.round(box.width / 2), y: 6 } });
    await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
  });

  test('quem só lê: número, nome, cantor, aviso de tom, área vazia e chevron abrem a cifra', async ({
    page,
    browser,
  }, testInfo) => {
    const tag = lettersTag();
    const song = await seedSong(`Aurora ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }]);
    // Tom D não existe na música: a linha mostra o aviso "Tom D removido".
    const id = await seedSetlist(todayInSaoPaulo(), `Culto ${tag}`, [{ songId: song.id, key: 'D' }]);
    const member = await registerVisitor(`membro-linha-${tag}`);
    await promoteToMember(browser, testInfo, member);
    await signInWithPopup(page, member);
    await expectRole(page, LABEL.member);
    await page.goto(`/repertorios/${id}`);
    const row = rowFor(page, `Aurora ${tag}`);
    await expect(row).toBeVisible();
    const box = (await row.boundingBox())!;
    const spots = [
      row.locator('.setlist-item-number'),
      row.locator('.setlist-item-artist'),
      row.locator('.setlist-item-warn'),
      row.locator('.setlist-item-chevron'),
    ];
    for (const spot of spots) {
      await page.goto(`/repertorios/${id}`);
      await spot.click({ position: { x: 2, y: 2 }, force: true });
      await expect(page).toHaveURL(/\/musicas\//);
    }
    // Área vazia: a faixa de respiro no topo da linha.
    await page.goto(`/repertorios/${id}`);
    await row.click({ position: { x: Math.round(box.width / 2), y: 4 } });
    await expect(page).toHaveURL(/\/musicas\//);
  });

  test('quem edita: tom e ✕ fazem a função e não navegam', async ({ page }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    const id = await seedSetlist(todayInSaoPaulo(), `Culto ${tag}`, [
      { songId: songs[0]!.id, key: 'C' },
      { songId: songs[1]!.id, key: 'C' },
    ]);
    await signInAs(page, 'admin');
    await page.goto(`/repertorios/${id}`);
    const url = page.url();
    await rowFor(page, songs[0]!.title).getByRole('button', { name: 'Tom C, alterar' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    expect(page.url()).toBe(url);
    await page.keyboard.press('Escape');
    await rowFor(page, songs[1]!.title)
      .getByRole('button', { name: `Remover ${songs[1]!.title}` })
      .click();
    await expect(rows(page)).toHaveCount(1);
    expect(page.url()).toBe(url);
  });

  test('reordenar pelo teclado na alça não navega e muda a ordem', async ({ page }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    const id = await seedSetlist(todayInSaoPaulo(), `Culto ${tag}`, [
      { songId: songs[0]!.id, key: 'C' },
      { songId: songs[1]!.id, key: 'C' },
    ]);
    await signInAs(page, 'admin');
    await page.goto(`/repertorios/${id}`);
    const url = page.url();
    await moveItem(page, songs[1]!.title, 'up');
    await expect(rowTitles(page)).toHaveText([songs[1]!.title, songs[0]!.title]);
    expect(page.url()).toBe(url);
  });

  test('reordenar com o mouse na alça não navega ao soltar', async ({ page }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    const id = await seedSetlist(todayInSaoPaulo(), `Culto ${tag}`, [
      { songId: songs[0]!.id, key: 'C' },
      { songId: songs[1]!.id, key: 'C' },
    ]);
    await signInAs(page, 'admin');
    await page.goto(`/repertorios/${id}`);
    await expect(rows(page)).toHaveCount(2);
    const url = page.url();
    const from = (await rowFor(page, songs[1]!.title)
      .getByRole('button', { name: `Arrastar ${songs[1]!.title}` })
      .boundingBox())!;
    const to = (await rowFor(page, songs[0]!.title).boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, to.y + 4, { steps: 12 });
    await page.mouse.up();
    await expect(rowTitles(page)).toHaveText([songs[1]!.title, songs[0]!.title]);
    expect(page.url()).toBe(url);
  });
});

test.describe('cartão e linha clicáveis (360 px)', () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test('360 px: rótulo longo, pílula e número da linha abrem o destino, sem rolagem horizontal', async ({
    page,
  }) => {
    const tag = lettersTag();
    const songs = await seedThree(tag);
    const label = `Culto ${tag} ${'é'.repeat(40)}`.slice(0, 60);
    const id = await seedSetlist(todayInSaoPaulo(), label, [{ songId: songs[0]!.id, key: 'C' }]);
    await signInAs(page, 'admin');
    await page.goto('/');
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Repertório' }).click();
    const card = page.locator('li.setlist-card', { hasText: `Culto ${tag}` });
    expect(await fitsWidth(page)).toBe(true);
    await card.locator('.status-pill').click({ position: { x: 2, y: 2 }, force: true });
    await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
    await page.goto(`/repertorios/${id}`);
    expect(await fitsWidth(page)).toBe(true);
    await rowFor(page, songs[0]!.title).locator('.setlist-item-number').click({ position: { x: 2, y: 2 }, force: true });
    await expect(page).toHaveURL(/\/musicas\//);
  });
});
```

Notas para quem implementa: `seedThree` devolve títulos `Aurora <tag>`, `Brisa <tag>`, `Cais <tag>`. Se o `KeyPicker` não tiver `role="dialog"` (ele usa `Dialog` de `apps/web/src/viewer/Dialog.tsx`; conferir lá), trocar a asserção por `getByRole('heading', { name: ... })` com o título da janela.

- [ ] **Step 2: Rodar o E2E e ver os cliques falharem (antes das Tarefas 1 e 2)**

Run: `npm run build -w @cifras/functions && npx firebase emulators:exec --only auth,firestore,storage,functions --project demo-church-cifras "npm run e2e -w @cifras/e2e -- setlists.spec.ts"`
Expected: FAIL nos casos de pílula, prévia, "+ N", número, cantor, aviso e área vazia (a URL não muda); no Próximo culto, só a área vazia falha (o título já é link). Os casos de tom, ✕ e reordenar já passam.

- [ ] **Step 3: Com as Tarefas 1 e 2 prontas, rodar o E2E e ver passar**

Run: o mesmo comando do Step 2.
Expected: PASS em todos os casos, incluindo os de 360 px. Nenhum teste existente do arquivo muda (o `a.setlist-row` e o `li.setlist-item` seguem iguais).

- [ ] **Step 4: Verificação final da entrega**

Run, em ordem: `npm test -w apps/web`, `npm run lint`, `npm run typecheck`, `npm run build`, `npm run test:harness`.
Expected: todos verdes. O `test:harness` não muda, porque nenhum token foi criado.

Depois, o orquestrador abre o PR (`Resolve #148`) com o roteiro de teste no celular das "Decisões do pré-voo" no corpo, e pede o `teste-celular-ok` à pessoa.

## Ajustes do pré-voo (02/12)

- Cliques em elementos dentro do `li` (pílula, prévia, número, cantor, aviso, chevron) usam `force: true`: com o `::after` do link por cima, o check de hit target do Playwright acusaria "<a> intercepts pointer events". O clique real nas coordenadas cai no link. Cliques no próprio `li` e nos botões não precisam.
- O Próximo culto não tem `.status-pill`: o teste usa o título e a área vazia.
- O limite do `docs/sistema.md` no harness é 350 linhas.
