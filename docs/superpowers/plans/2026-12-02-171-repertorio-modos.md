# Repertório: modos leitura/organizar, pad e metrônomo com volume · Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a tela do repertório abre sempre em leitura; quem edita entra em "Organizando" para remover (com Desfazer), reordenar e trocar o tom; pad e metrônomo tocando aparecem em blocos com parar e faixa de volume.

**Architecture:** uma op nova `insert` (Desfazer) no mesmo caminho de `applyOp`, sem mudar formato de dados nem Rules; um componente genérico `UndoToast` em `ui/`; `PlaybackBlocks` lê `usePad()` e `useMetronomeContext()` e substitui o `PadMini`; `SetlistItemRow` ganha modo leitura/organizar; `SetlistPage` orquestra modo, foco, toast, vazio, contador e aviso de posição.

**Tech Stack:** React 18 + TypeScript strict, react-router, dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`), Vitest + @testing-library/react, Playwright (e2e, roda no CI).

**Spec:** `docs/superpowers/specs/2026-11-16-repertorios-design.md` (§3 ganha ressalva, §6.4 vale como está). Issue #171 (critérios 1 a 22 na Análise Agêntica). Telas: `docs/design/171-repertorio/*.png` (12g, 12h, 12i, 12j, 12k).

## Global Constraints

- Só tokens de cor de `apps/web/src/ui/styles.css` (nos dois temas); nenhum `#hex` novo em CSS ou TSX. Token novo não entra nesta entrega.
- Alvos de toque ≥ 44 px; exceção: pílula de tom na lista, 28 px. Texto de UI em pt-BR; identificadores em inglês.
- 360 px sem rolagem horizontal; `prefers-reduced-motion` sem transição no aviso.
- Nenhuma mudança em Security Rules, índices, variáveis de ambiente ou `firestore.rules`. Nenhuma dependência nova.
- Remover e Desfazer gravam na hora (uma transação por operação, via `applyOp`); não há "salvar" separado.
- Commits em `feat/171-repertorio-modos` (nunca em `main` ou `develop`), Conventional Commits em inglês, terminados com `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Todo teste novo é escrito e visto falhando antes do código.

## Review Focus

1. **Remover sem querer no meio do culto:** remover grava na hora, sem confirmação, e Desfazer volta com o mesmo `id` e o mesmo tom logo após o vizinho anterior (ou no início, se ele sumiu). Coberto em T1 (op), T5 (toast), T10 (fluxo e teste de Desfazer com o `afterItemId` certo).
2. **Desfazer com repertório cheio (40 louvores) ou falha de rede:** a falha mostra `error-box` e o item volta; `full` não apaga nada. Coberto em T10.
3. **Alça com teclado durante arraste por teclado:** ↑/↓ não movem duas vezes quando o dnd-kit já está arrastando (`isDragging`). Coberto em T9.
4. **Som tocando por outra origem (cifra) e parar um som parar o outro:** o bloco aparece para qualquer dono; "Parar pad" não para o metrônomo e vice-versa. Coberto em T8.
5. **Membro vê controle de edição, link em "Organizando" ou modo preso após perda de permissão:** `organizing` exige `canEdit`; sem permissão o modo volta a leitura; em organizar a linha não tem link. Coberto em T9 e T10.

## Decisões do tech-lead (que o implementador não deve reabrir)

- **`insert` sem vizinho válido vai para o início** (diferente do `move`, que vai ao fim). Mesmo `id` já na lista é no-op, como em `add`.
- **`setlistApi.ts` não muda:** `applyOp` já chama `applySetlistOp`; a op nova entra por `ops.ts` e `types.ts`.
- **`PadMini.tsx` é removido**, substituído por `PlaybackBlocks.tsx` (um componente só para os blocos). Não há filtro de dono.
- **Alça:** é um `button` com `aria-label="Mover <título>"`. Pointer e toque arrastam pelo dnd-kit; com foco, ↑/↓ movem um passo via `move` (sem precisar de Space). Space continua ativando o arraste por teclado do dnd-kit.
- **Dica do modo Organizar:** segue o Paper 12h ("Segure e arraste pelos pontinhos para mudar a ordem"). A dica de leitura some em Organizar. Ver "Pontos a confirmar".
- **Blocos aparecem também em erro** (tocar tenta de novo), porque o critério 16 pede o estado de erro. Ver "Pontos a confirmar".

---

## Grupos de execução

| Grupo | Tarefas | Arquivos | Pode rodar em paralelo? |
| --- | --- | --- | --- |
| 1 | T1, T2, T3, T4, T5, T6, T7 | disjuntos (ver cada tarefa) | sim |
| 2 | T8, T9 | disjuntos entre si; dependem só de interfaces do Grupo 1 | sim |
| 3 | T10 | `SetlistPage*`, `PadMini*` (remoção) | não (depende de T4, T5, T8, T9) |
| 4 | T11 | `e2e/*.spec.ts` | não (depende de T10) |

---

### Task 1: Operação `insert` (Desfazer)

**Files:**
- Modify: `apps/web/src/setlists/types.ts` (união `SetlistOp`)
- Modify: `apps/web/src/setlists/ops.ts` (novo `case 'insert'`)
- Test: `apps/web/src/setlists/ops.test.ts`

**Interfaces:**
- Consumes: `SetlistItem`, `MAX_ITEMS`, `SetlistFullError` (já existentes).
- Produces: `SetlistOp` ganha `{ type: 'insert'; item: SetlistItem; afterItemId: string | null }`. `applySetlistOp` trata `insert`. `setlistApi.applyOp` e `fakeSetlistApi` já delegam a `applySetlistOp`, sem mudança.

- [ ] **Step 1: Escrever os testes que falham**

Acrescentar em `ops.test.ts`:

```ts
describe('applySetlistOp insert', () => {
  const z: SetlistItem = { id: 'z', songId: 's-z', key: 'D' };

  it('inserts right after the neighbour, with the same id and key', () => {
    const input = list('a', 'b', 'c');
    const r = applySetlistOp(input, { type: 'insert', item: z, afterItemId: 'a' });
    expect(r.changed).toBe(true);
    expect(ids(r.items)).toEqual(['a', 'z', 'b', 'c']);
    expect(r.items[1]).toEqual(z);
    expect(ids(input)).toEqual(['a', 'b', 'c']);
  });

  it('null or a missing neighbour goes to the start', () => {
    expect(ids(applySetlistOp(list('a', 'b'), { type: 'insert', item: z, afterItemId: null }).items))
      .toEqual(['z', 'a', 'b']);
    expect(ids(applySetlistOp(list('a', 'b'), { type: 'insert', item: z, afterItemId: 'zz' }).items))
      .toEqual(['z', 'a', 'b']);
  });

  it('an id already in the list is a no-op', () => {
    const r = applySetlistOp(list('a', 'z'), { type: 'insert', item: z, afterItemId: null });
    expect(r.changed).toBe(false);
    expect(ids(r.items)).toEqual(['a', 'z']);
  });

  it('with 40 items throws SetlistFullError', () => {
    const full = Array.from({ length: 40 }, (_, i) => mk(`i${i}`));
    expect(() => applySetlistOp(full, { type: 'insert', item: z, afterItemId: null })).toThrow(
      SetlistFullError,
    );
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -w apps/web -- src/setlists/ops.test.ts`
Expected: FAIL (tipo `insert` inexistente ou resultado sem `z`).

- [ ] **Step 3: Implementar**

Em `types.ts`, acrescentar à união `SetlistOp`: `| { type: 'insert'; item: SetlistItem; afterItemId: string | null }`.

Em `ops.ts`, novo `case 'insert'` no `switch`, antes de fechar o `switch`:
- se `items` já tem `op.item.id` → `return unchanged`;
- se `items.length >= MAX_ITEMS` → `throw new SetlistFullError()`;
- `at = 0`; se `op.afterItemId !== null`, `idx = items.findIndex(i => i.id === op.afterItemId)`; `at = idx === -1 ? 0 : idx + 1`;
- retorna `{ items: [...items.slice(0, at), op.item, ...items.slice(at)], changed: true }`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -w apps/web -- src/setlists/ops.test.ts`
Expected: PASS. Depois: `npm run typecheck` (o `switch` precisa cobrir o tipo novo).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/setlists/types.ts apps/web/src/setlists/ops.ts apps/web/src/setlists/ops.test.ts
git commit -m "feat(setlists): op insert para desfazer remoção"
```

---

### Task 2: Passo de reordenação por teclado (`afterIdForStep`)

**Files:**
- Modify: `apps/web/src/setlists/dnd.ts`
- Test: `apps/web/src/setlists/dnd.test.ts`

**Interfaces:**
- Consumes: `SetlistItem`.
- Produces: `afterIdForStep(items: SetlistItem[], itemId: string, delta: -1 | 1): string | null | undefined`. `undefined` = não mexe (primeiro sobe, último desce, id ausente); `null` = vai para o início; senão, o `afterItemId` para a op `move`.

- [ ] **Step 1: Testes que falham** (em `dnd.test.ts`)

```ts
import { applySetlistOp } from './ops';
import { afterIdForStep } from './dnd';

const abc = (['a', 'b', 'c'] as const).map((id) => ({ id, songId: `s-${id}`, key: 'C' as const }));
const moved = (id: string, delta: -1 | 1) => {
  const after = afterIdForStep(abc, id, delta);
  return applySetlistOp(abc, { type: 'move', itemId: id, afterItemId: after! }).items.map((i) => i.id);
};

it.each([
  ['a', 1, ['b', 'a', 'c']],
  ['b', -1, ['b', 'a', 'c']],
  ['c', -1, ['a', 'c', 'b']],
  ['b', 1, ['a', 'c', 'b']],
] as const)('moving %s by %i gives %j', (id, delta, expected) => {
  expect(moved(id, delta)).toEqual(expected);
});

it('is undefined at the edges and for a missing id', () => {
  expect(afterIdForStep(abc, 'a', -1)).toBeUndefined();
  expect(afterIdForStep(abc, 'c', 1)).toBeUndefined();
  expect(afterIdForStep(abc, 'zz', 1)).toBeUndefined();
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -w apps/web -- src/setlists/dnd.test.ts` → FAIL (`afterIdForStep` não exportada).

- [ ] **Step 3: Implementar** em `dnd.ts`:

```ts
export function afterIdForStep(
  items: SetlistItem[],
  itemId: string,
  delta: -1 | 1,
): string | null | undefined {
  const from = items.findIndex((i) => i.id === itemId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= items.length) return undefined;
  if (delta > 0) return items[to]!.id;
  return items[to - 1]?.id ?? null;
}
```

- [ ] **Step 4: Rodar e ver passar** → `npm test -w apps/web -- src/setlists/dnd.test.ts` PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/setlists/dnd.ts apps/web/src/setlists/dnd.test.ts
git commit -m "feat(setlists): passo de reordenação por teclado"
```

---

### Task 3: `PadVolume` com `label`

**Files:**
- Modify: `apps/web/src/pad/PadVolume.tsx`
- Create: `apps/web/src/pad/PadVolume.test.tsx`

**Interfaces:**
- Consumes: nada.
- Produces: `PadVolume({ volume: number; onChange(v: number): void; label?: string })`. `label` default `'Volume do pad'` (chamadores atuais, `PadControl` e `PadPage`, não mudam). O bloco do metrônomo passa `label="Volume do metrônomo"`.

- [ ] **Step 1: Testes que falham**

```tsx
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PadVolume } from './PadVolume';

describe('PadVolume', () => {
  it('uses "Volume do pad" by default', () => {
    render(<PadVolume volume={0.6} onChange={vi.fn()} />);
    expect(screen.getByRole('slider', { name: 'Volume do pad' })).toHaveValue('60');
  });

  it('takes a custom label and reports 0 to 1', () => {
    const onChange = vi.fn();
    render(<PadVolume volume={0.6} onChange={onChange} label="Volume do metrônomo" />);
    const slider = screen.getByRole('slider', { name: 'Volume do metrônomo' });
    fireEvent.change(slider, { target: { value: '30' } });
    expect(onChange).toHaveBeenCalledWith(0.3);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/pad/PadVolume.test.tsx` (FAIL: nome fixo, sem `label`).

- [ ] **Step 3: Implementar**: adicionar `label = 'Volume do pad'` às props (tipo `label?: string`) e trocar `aria-label="Volume do pad"` por `aria-label={label}`. Atualizar o comentário do arquivo ("usado pelo pad e pelo metrônomo").

- [ ] **Step 4: Rodar e ver passar** → PASS. Rodar também `npm test -w apps/web -- src/pad` para confirmar que `PadControl` e `PadPage` seguem verdes.

- [ ] **Step 5: Commit** → `git add apps/web/src/pad/PadVolume.tsx apps/web/src/pad/PadVolume.test.tsx && git commit -m "feat(pad): PadVolume aceita rótulo"`

---

### Task 4: Contagem "N louvores" junto do ensaio (`RehearsalLine`)

**Files:**
- Modify: `apps/web/src/setlists/RehearsalLine.tsx`
- Test: `apps/web/src/setlists/RehearsalLine.test.tsx`

**Interfaces:**
- Consumes: `describeRehearsal` (existente), `ClockIcon`.
- Produces: `RehearsalLine({ rehearsalAt?, now, clock?, muted?, count?: string })`. Sem `rehearsalAt` e sem `count`, não renderiza (como hoje). Com `count`, mostra a contagem mesmo sem hora. Com as duas, `"Ensaio dom · 22/11 às 18h30 · 3 louvores"`. O cartão do Próximo culto não passa `count`, então não muda.

- [ ] **Step 1: Testes que falham** (acrescentar em `RehearsalLine.test.tsx`)

```tsx
it('shows the song count even without a rehearsal time', () => {
  const { container } = render(<RehearsalLine now={new Date()} count="3 louvores" />);
  expect(screen.getByText('3 louvores')).toBeInTheDocument();
  expect(container.querySelector('svg')).toBeNull();
});

it('puts the count after the rehearsal text on the same line', () => {
  render(<RehearsalLine rehearsalAt={rehearsal} now={now} clock count="3 louvores" />);
  expect(screen.getByText('3 louvores').closest('p')).toHaveTextContent(/às 18h30\s*·\s*3 louvores/);
});
```
(`rehearsal` e `now` seguem as constantes que o arquivo já usa.)

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/setlists/RehearsalLine.test.tsx` (FAIL).

- [ ] **Step 3: Implementar**: `if (!rehearsalAt && !count) return null;`. Calcular `text`/`past` só com `rehearsalAt`. Renderizar `{clock && rehearsalAt && <ClockIcon />}`, `{rehearsalAt && <span>{text}</span>}` e `{count && <span className="rehearsal-count">{rehearsalAt ? ' · ' : ''}{count}</span>}`.

- [ ] **Step 4: Rodar e ver passar** → PASS (incluindo os testes antigos de `RehearsalLine` e do `NextCultoCard`).

- [ ] **Step 5: Commit** → `feat(setlists): contagem de louvores na linha do ensaio`

---

### Task 5: Aviso com Desfazer (`UndoToast`, genérico)

**Files:**
- Create: `apps/web/src/ui/UndoToast.tsx`
- Create: `apps/web/src/ui/UndoToast.test.tsx`

**Interfaces:**
- Consumes: nada.
- Produces: `UndoToast({ message: string; actionLabel: string; onAction(): void; onExpire(): void; durationMs?: number })`. Default `durationMs = 5000`. Container `role="status"`. O pai dá `key` novo a cada aviso (reinicia o tempo e substitui o anterior).

**Comportamento:** o tempo corre enquanto não há hover no container nem foco dentro dele. Ao pausar, guarda o tempo restante; ao voltar, continua de onde parou. Expira chamando `onExpire` uma vez. O botão de ação tem `min-height: 44px` (classe `undo-toast-action`).

- [ ] **Step 1: Testes que falham** (com `vi.useFakeTimers()` no `beforeEach` e `vi.useRealTimers()` no `afterEach`)

```tsx
it('is a status region with the message and the action', () => {
  render(<UndoToast message="Brisa removida" actionLabel="Desfazer" onAction={vi.fn()} onExpire={vi.fn()} />);
  expect(screen.getByRole('status')).toHaveTextContent('Brisa removida');
  expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
});

it('expires after 5 seconds, once', () => {
  const onExpire = vi.fn();
  render(<UndoToast message="m" actionLabel="Desfazer" onAction={vi.fn()} onExpire={onExpire} />);
  act(() => vi.advanceTimersByTime(4999));
  expect(onExpire).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(onExpire).toHaveBeenCalledTimes(1);
});

it('pauses on hover and resumes with the time left', () => {
  const onExpire = vi.fn();
  render(<UndoToast message="m" actionLabel="Desfazer" onAction={vi.fn()} onExpire={onExpire} />);
  act(() => vi.advanceTimersByTime(3000));
  fireEvent.mouseEnter(screen.getByRole('status'));
  act(() => vi.advanceTimersByTime(10_000));
  expect(onExpire).not.toHaveBeenCalled();
  fireEvent.mouseLeave(screen.getByRole('status'));
  act(() => vi.advanceTimersByTime(1999));
  expect(onExpire).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(onExpire).toHaveBeenCalledTimes(1);
});

it('pauses while focus is inside (keyboard user on Desfazer)', () => {
  const onExpire = vi.fn();
  render(<UndoToast message="m" actionLabel="Desfazer" onAction={vi.fn()} onExpire={onExpire} />);
  fireEvent.focus(screen.getByRole('button', { name: 'Desfazer' }));
  act(() => vi.advanceTimersByTime(10_000));
  expect(onExpire).not.toHaveBeenCalled();
});

it('a new key restarts the timer', () => {
  const onExpire = vi.fn();
  const view = (id: number) => (
    <UndoToast key={id} message={`m${id}`} actionLabel="Desfazer" onAction={vi.fn()} onExpire={onExpire} />
  );
  const { rerender } = render(view(1));
  act(() => vi.advanceTimersByTime(4000));
  rerender(view(2));
  act(() => vi.advanceTimersByTime(4000));
  expect(onExpire).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/ui/UndoToast.test.tsx` (FAIL: módulo inexistente).

- [ ] **Step 3: Implementar**. Usar um `useEffect` que depende de `paused` (estado: hover ou foco). Quando não pausado, guarda `startedAt = Date.now()` e agenda `setTimeout(() => onExpireRef.current(), remainingRef.current)`. No cleanup, limpa o timer e desconta `Date.now() - startedAt` de `remainingRef`. `onExpire` entra por ref (`onExpireRef.current = onExpire` a cada render) para não reiniciar o timer. Handlers no container: `onMouseEnter/onMouseLeave` e `onFocus/onBlur` (o `onBlur` só despausa se `event.relatedTarget` está fora de `currentTarget`). Estrutura: `<div role="status" className="undo-toast"><span>{message}</span><button type="button" className="undo-toast-action" onClick={onAction}>{actionLabel}</button></div>`.

- [ ] **Step 4: Rodar e ver passar** → PASS.

- [ ] **Step 5: Commit** → `feat(ui): aviso com Desfazer genérico`

---

### Task 6: CSS dos modos, blocos, faixa de volume e aviso

**Files:**
- Modify: `apps/web/src/ui/redesign-setlists.css`
- Modify: `apps/web/src/ui/styles.css` (remover o bloco `.pad-mini`, linhas ~1407 a 1433)
- Modify: `apps/web/src/ui/redesign-setlists.test.ts`

**Interfaces:**
- Consumes: nomes de classe definidos neste plano (T8, T9, T10 os usam).
- Produces: as classes abaixo. Sem `#hex`, só tokens que existem em `styles.css`.

Classes e regras (valores exatos):

- `.setlist-header-actions`: `display: flex; align-items: center; gap: 8px;`
- `.setlist-organize`: `min-height: 44px; padding: 0 14px; border: 1px solid var(--color-border-strong); border-radius: 999px; background: var(--color-elevated); font-weight: 700;`
- `.setlist-organizing-title`: `margin: 0; font-size: 1.125rem; font-weight: 800;`
- `.setlist-done`: `min-height: 44px; border-radius: 999px;` (usa `.btn-primary` por fora)
- `.setlist-item.is-organizing`: sem mudança de cor; a linha não tem link.
- `.setlist-item-remove`: `width: 44px; height: 44px; flex: none; padding: 0; border-radius: 999px; background: var(--color-error-soft); color: var(--color-error); border: 0;`
- `.setlist-item.is-readonly .setlist-item-key` (trocar o seletor `span.setlist-item-key` por `.setlist-item-key` para cobrir o `button` do editor; `min-height: 28px` no `button`, `font: inherit` e `cursor: pointer`).
- `.setlist-hint`: `margin: 12px 0 0; color: var(--color-muted); font-size: 0.8125rem; text-align: center;`
- `.setlist-add-card`: `display: flex; align-items: center; justify-content: center; width: 100%; min-height: 44px; margin-top: 12px; border: 1px dashed var(--color-accent-border); border-radius: 18px; background: transparent; color: var(--color-accent-text); font-weight: 700;`
- `.setlist-empty-title`: `margin: 0 0 4px; font-weight: 700;`
- `.rehearsal-count`: `color: var(--color-muted);`
- `.playback-blocks`: `display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px;`
- `.playback-block`: `display: flex; flex: 1 1 calc(50% - 4px); align-items: center; min-width: 0; border: 1px solid var(--color-border); border-radius: 18px; background: var(--color-surface);`
- `.playback-block.is-full`: `flex-basis: 100%;`
- `.playback-block.is-open`: `border-color: var(--color-accent);`
- `.playback-block.is-error`: `border-color: var(--color-error); background: var(--color-error-soft);`
- `.playback-block-body`: `flex: 1; display: flex; flex-direction: column; align-items: flex-start; min-height: 44px; padding: 6px 10px 6px 14px; border: 0; background: transparent; color: var(--color-text); text-align: left;`
- `.playback-block-label`: `font-size: 0.6875rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--color-muted);`
- `.playback-block-value`: `font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-weight: 700;`
- `.playback-block-stop`: `width: 44px; height: 44px; margin-right: 6px; flex: none; border: 0; border-radius: 999px; background: var(--color-error-soft); color: var(--color-error);`
- `.playback-volume`: `display: flex; align-items: center; gap: 10px; margin-bottom: 12px; padding: 8px 14px; border: 1px solid var(--color-accent-border); border-radius: 18px; background: var(--color-surface); flex-wrap: wrap;` com `input[type='range']` `flex: 1; min-width: 120px;`
- `.playback-volume-name`: `font-weight: 700;`; `.playback-volume-value`: mono, 700, `color: var(--color-muted)`.
- `.undo-toast`: `position: fixed; left: 12px; right: 12px; bottom: 88px; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 6px 4px 18px; border: 1px solid var(--color-border-strong); border-radius: 999px; background: var(--color-surface); box-shadow: var(--shadow-pop); font-size: 0.9375rem;`
- `.undo-toast-action`: `min-height: 44px; padding: 0 14px; border: 0; background: transparent; color: var(--color-accent-text); font-weight: 800;`
- Remover de `redesign-setlists.css` as regras `.pad-mini`, `.pad-mini-stop` e `.setlist-count`, `.setlist-readonly-note` (só se nenhum outro arquivo as usa após T10; T10 confirma com `git grep`).

- [ ] **Step 1: Testes que falham** (em `redesign-setlists.test.ts`)

```ts
import { readFileSync } from 'node:fs';
// (usa `css`, `uiDir` e `ruleFor` já definidos no arquivo)
const styles = readFileSync(resolve(uiDir, 'styles.css'), 'utf8');

it('os seletores novos só usam tokens que existem em styles.css', () => {
  const defined = new Set([...styles.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  for (const [, token] of css.matchAll(/var\((--[\w-]+)/g)) {
    expect(defined.has(token), token).toBe(true);
  }
});

it('o CSS de repertório não tem cor fixa', () => {
  expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
});

it('o bloco de volume e o aviso têm o alvo de 44 px no botão de ação', () => {
  expect(ruleFor('undo-toast-action')).toMatch(/min-height:\s*44px/);
  expect(ruleFor('playback-block-stop')).toMatch(/width:\s*44px/);
});

it('o aviso é fixo acima da área do botão flutuante', () => {
  expect(ruleFor('undo-toast')).toMatch(/position:\s*fixed/);
});
```

Antes de rodar, confirmar a base: `git grep -n "#[0-9a-fA-F]\{3,8\}" -- apps/web/src/ui/redesign-setlists.css`. Se já houver `#hex` anterior, o teste de "sem cor fixa" restringe-se aos seletores novos (lista de `playback-`, `undo-`, `setlist-organize`, `setlist-item-remove`, `setlist-add-card`, `setlist-hint`, `rehearsal-count`).

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/ui/redesign-setlists.test.ts` (FAIL nos seletores novos).

- [ ] **Step 3: Implementar** as regras da lista acima nos lugares indicados; remover o bloco `.pad-mini` de `styles.css` e de `redesign-setlists.css`.

- [ ] **Step 4: Rodar e ver passar** → `npm test -w apps/web -- src/ui` PASS (inclui `themeTokens.test.ts`, que confere os dois temas).

- [ ] **Step 5: Commit** → `style(setlists): modos e blocos de reprodução`

---

### Task 7: Documentação (spec, sistema e design system)

**Files:**
- Modify: `docs/superpowers/specs/2026-11-16-repertorios-design.md` (§3, Não-objetivos)
- Modify: `docs/sistema.md` (linhas 23, 58 e 198 em especial)
- Modify: `docs/design-system.md` (§5 e §8)

**Interfaces:** nenhuma (só texto).

- [ ] **Step 1: Verificar a linha de base**: `wc -l docs/sistema.md` (hoje 301; o alvo é "até cerca de 300"). A entrega não pode crescer o arquivo: encurtar onde o texto repete o que já está em outra seção.

- [ ] **Step 2: Spec §3**: na linha "Histórico de versões ou 'desfazer' de edições [decisão nossa]", acrescentar a ressalva:

> **Ressalva (#171):** "desfazer" vale só para a remoção de um louvor, por 5 s, na tela do repertório (op `insert`, §6.4). O resto das edições continua sem histórico.

- [ ] **Step 3: `docs/sistema.md`**: na linha do repertório (`/repertorios/:id`) e na seção Repertórios (edição): leitura é o modo padrão para todos; "Organizar" (só quem edita) traz remover com "Desfazer" por 5 s, tom e alça; blocos Pad e Tempo aparecem quando o pad ou o metrônomo toca, com parar e faixa de volume. Na seção Pad ambiente (linha ~198), trocar "controle compacto do repertório" por "blocos do repertório". Conferir `wc -l` ≤ 301.

- [ ] **Step 4: `docs/design-system.md`**: §5 acrescentar duas linhas, "Blocos de reprodução (repertório)" (Pad e Tempo, largura cheia com um só, lado a lado com dois; ■ de 44 px; toque no bloco abre a faixa de volume com `aria-expanded`/`aria-controls`; erro com borda de `--color-error`) e "Aviso com Desfazer" (`UndoToast`, pílula, 5 s, `role="status"`). §8: incluir as telas 12g a 12k no mapa, marcando "12l, 12m e L20 pendentes" se o Paper ainda não estiver atualizado.

- [ ] **Step 5: Verificar**: `npm run test:harness` (o teste confere os tokens documentados; nenhum token novo aqui).

- [ ] **Step 6: Commit** → `docs(repertorio): modos, blocos de reprodução e ressalva do desfazer`

---

### Task 8: `PlaybackBlocks` (blocos Pad e Tempo com faixa de volume)

**Files:**
- Create: `apps/web/src/setlists/PlaybackBlocks.tsx`
- Create: `apps/web/src/setlists/PlaybackBlocks.test.tsx`

**Interfaces:**
- Consumes: `usePad()` e `PadContextValue` (`apps/web/src/pad/usePad.ts`); `useMetronomeContext()` e `MetronomeContextValue` (`apps/web/src/metronome/MetronomeContext.ts`); `METRONOME_ERROR` (`apps/web/src/metronome/useMetronome.ts`); `PadVolume({ volume, onChange, label })` (T3). `metronome.pattern` = `{ bpm, numerator, denominator }`.
- Produces: `export function PlaybackBlocks(): JSX.Element | null`. Sem props. Renderiza `null` quando nenhum som está ativo.

**Regras:**
- Pad ativo: `status` em `playing`, `loading` ou `error`. Metrônomo ativo: `status` em `playing`, `loading` ou `error`. Qualquer `owner` vale.
- Um só ativo → bloco com a classe `is-full`. Dois → lado a lado.
- Conteúdo do bloco (texto do botão de corpo):
  - Pad tocando: rótulo `Pad` e valor `pad.note` (ex.: `G`). Sozinho: `Pad · G`.
  - Pad carregando: valor `…`. Pad erro: `Pad indisponível · tentar de novo`.
  - Metrônomo tocando: rótulo `Tempo`, valor `${bpm} BPM`. Sozinho: `Metrônomo · ${numerator}/${denominator} · ${bpm} BPM`.
  - Metrônomo carregando: valor `…`. Erro: `Tempo indisponível · tentar de novo`.
- ■ (`.playback-block-stop`, 44 px, `aria-label` "Parar pad" / "Parar metrônomo"): pad → `pad.toggle(pad.note ?? 'C', pad.owner ?? { kind: 'free' })`; metrônomo → `metronome.toggle()`. Aparece em playing e loading (cancela); não aparece em erro.
- Toque no corpo: em erro, tenta de novo (pad → mesmo `toggle` do ■; metrônomo → `metronome.toggle()`); em playing/loading, abre a faixa de volume do próprio bloco. Mesmo bloco fecha; o outro troca.
- `aria-expanded` no corpo (`open === sound`); `aria-controls="playback-volume"` só quando aberto (o id do painel só existe aberto).
- Faixa: `<div id="playback-volume" className="playback-volume">` com ícone (aria-hidden), `<span className="playback-volume-name">` ("Pad" ou "Metrônomo"), `<PadVolume label="Volume do pad" | "Volume do metrônomo" volume={…} onChange={…} />` e `<span className="playback-volume-value" aria-hidden="true">{pct}%</span>`. Volume de pad: `pad.volume`/`pad.setVolume`. Metrônomo: `metronome.volume`/`metronome.setVolume`.
- Fecha sozinha quando o som para (effect: `open === 'pad' && !padActive` → fecha; idem metrônomo).
- Esc: no contêiner `div.playback-blocks` (`onKeyDown`); fecha a faixa e devolve o foco ao corpo do bloco correspondente (refs).

- [ ] **Step 1: Testes que falham** (`PlaybackBlocks.test.tsx`). Helpers: `fakePad(over)` retorna `PadContextValue` (ver `PadMini.test.tsx` como modelo); `fakeMetronome(over)` retorna `{ status: 'off', volume: 0.6, pattern: { bpm: 72, numerator: 4, denominator: 4, accents: [], subdivision: 'quarter' }, toggle: vi.fn(), setVolume: vi.fn(), track: null, … } as unknown as MetronomeContextValue`. `Providers` envolve `PadContext.Provider` e `MetronomeContext.Provider`; `ui(pad, metronome)` devolve `<Providers …><PlaybackBlocks /></Providers>`; `rerender(ui(…))` para mudar o estado.

Casos (nomes e asserções):

```tsx
it('renders nothing when neither sound plays', () => {
  const { container } = render(ui(fakePad({ status: 'off' }), fakeMetronome({ status: 'off' })));
  expect(container).toBeEmptyDOMElement();
});

it('shows only the pad block, full width, when only the pad plays (any owner)', () => {
  render(ui(fakePad({ owner: { kind: 'song', songId: 's1' }, note: 'G' }), fakeMetronome()));
  expect(screen.getByRole('button', { name: 'Parar pad' })).toBeInTheDocument();
  expect(document.querySelector('.playback-block')).toHaveClass('is-full');
});

it('shows both blocks side by side when both play', () => {
  render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
  expect(document.querySelectorAll('.playback-block')).toHaveLength(2);
  expect(document.querySelector('.playback-block')).not.toHaveClass('is-full');
  expect(screen.getByRole('button', { name: 'Parar metrônomo' })).toBeInTheDocument();
});

it('"Parar pad" stops only the pad', () => {
  const toggle = vi.fn(); const metToggle = vi.fn();
  render(ui(fakePad({ note: 'G', toggle }), fakeMetronome({ status: 'playing', toggle: metToggle })));
  fireEvent.click(screen.getByRole('button', { name: 'Parar pad' }));
  expect(toggle).toHaveBeenCalledWith('G', expect.anything());
  expect(metToggle).not.toHaveBeenCalled();
});

it('tapping a block opens its volume, tapping the other switches, tapping again closes', () => {
  render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
  const padBody = screen.getByRole('button', { name: /Pad G/ });
  fireEvent.click(padBody);
  expect(padBody).toHaveAttribute('aria-expanded', 'true');
  expect(padBody).toHaveAttribute('aria-controls', 'playback-volume');
  expect(screen.getByRole('slider', { name: 'Volume do pad' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Tempo 72 BPM/ }));
  expect(screen.getByRole('slider', { name: 'Volume do metrônomo' })).toBeInTheDocument();
  expect(screen.queryByRole('slider', { name: 'Volume do pad' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Tempo 72 BPM/ }));
  expect(screen.queryByRole('slider')).toBeNull();
  expect(screen.getByRole('button', { name: /Tempo 72 BPM/ })).not.toHaveAttribute('aria-controls');
});

it('the slider changes that sound only', () => {
  const setVolume = vi.fn(); const metSet = vi.fn();
  render(ui(fakePad({ setVolume }), fakeMetronome({ status: 'playing', setVolume: metSet })));
  fireEvent.click(screen.getByRole('button', { name: /Pad G/ }));
  fireEvent.change(screen.getByRole('slider', { name: 'Volume do pad' }), { target: { value: '30' } });
  expect(setVolume).toHaveBeenCalledWith(0.3);
  expect(metSet).not.toHaveBeenCalled();
});

it('the volume panel closes when its sound stops', () => {
  const { rerender } = render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
  fireEvent.click(screen.getByRole('button', { name: /Pad G/ }));
  rerender(ui(fakePad({ status: 'off', owner: null }), fakeMetronome({ status: 'playing' })));
  expect(screen.queryByRole('slider', { name: 'Volume do pad' })).toBeNull();
});

it('Esc closes the panel and returns focus to its block', () => {
  render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
  const padBody = screen.getByRole('button', { name: /Pad G/ });
  fireEvent.click(padBody);
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Volume do pad' }), { key: 'Escape' });
  expect(screen.queryByRole('slider')).toBeNull();
  expect(padBody).toHaveFocus();
});

it('loading shows … and ■ still cancels', () => {
  const toggle = vi.fn();
  render(ui(fakePad({ status: 'loading', note: null, toggle }), fakeMetronome()));
  expect(screen.getByRole('button', { name: /Pad …/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Parar pad' }));
  expect(toggle).toHaveBeenCalledTimes(1);
});

it('error shows the message and a tap tries again without opening the volume', () => {
  const toggle = vi.fn();
  render(ui(fakePad({ status: 'error', toggle }), fakeMetronome()));
  expect(screen.getByText('Pad indisponível · tentar de novo')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Parar pad' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Pad indisponível/ }));
  expect(toggle).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('slider')).toBeNull();
});
```

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/setlists/PlaybackBlocks.test.tsx` (FAIL: módulo inexistente).

- [ ] **Step 3: Implementar** conforme "Regras". Um componente, estado `open: 'pad' | 'metronome' | null`, duas refs para os corpos, um `useEffect` que fecha a faixa quando o som ativo muda. Calcular `padActive`/`metActive` antes do `return null`; os hooks `useState`, `useRef` e `useEffect` ficam acima do `return null`.

- [ ] **Step 4: Rodar e ver passar** → PASS. `npm run typecheck`.

- [ ] **Step 5: Commit** → `feat(setlists): blocos de pad e tempo com faixa de volume`

---

### Task 9: Linha em modo leitura/organizar (`SetlistItemRow`) e alça com setas (`SortableItems`)

**Files:**
- Modify: `apps/web/src/setlists/SetlistItemRow.tsx`
- Modify: `apps/web/src/setlists/SetlistItemRow.test.tsx`
- Modify: `apps/web/src/setlists/SortableItems.tsx`
- Modify: `apps/web/src/setlists/SortableItems.test.tsx`
- Modify: `apps/web/src/setlists/icons.tsx` (novo `MinusIcon`: linha `M7 12h10`, mesmo `SVG_PROPS` dos outros)

**Interfaces:**
- Consumes: `afterIdForStep` (T2); `RowDrag` (existente); `OpenChevronIcon`, `CloseIcon`, `MinusIcon`.
- Produces:
  - `SetlistItemRow({ setlistId, item, song, position, editable, organizing, onRemove, onPickKey, drag? })`. `editable` = pode editar (tom é botão). `organizing` = modo Organizar (exige `editable`; quem chama garante).
  - `SortableItems({ items, editable, titles?, onMove, renderRow })`: `editable` agora significa "arrastável", ou seja, `true` só em Organizar. Ele já é repassado assim pelo pai (T10).
  - `RowDrag.handle(title)` devolve o botão da alça: `aria-label="Mover <título>"`, classe `btn btn-icon setlist-item-handle`, `aria-roledescription="item reordenável"`.

**Comportamento da linha:**
- **Leitura** (`!organizing`): `li.list-card.setlist-item.is-readonly`. Número (`.setlist-item-number`), título e cantor num único `Link` `stretched-link` para a cifra (sem chevron dentro do link). Tom: se `editable` é `button.btn.setlist-item-key` com `aria-label` "Tom G, alterar" (sufixo " (indisponível)" quando o tom sumiu) que chama `onPickKey`; se não, `span.setlist-item-key` com o texto. Chevron `span.setlist-item-chevron` à direita (aria-hidden) quando há música. Música removida: sem link, `✕` em `aria-hidden` no lugar do tom, sem chevron.
- **Organizar** (`organizing`): `li.list-card.setlist-item.is-organizing`. Ordem: `button.btn.setlist-item-remove` com `aria-label="Remover <título>"` e `<MinusIcon />` (chama `onRemove`); título e cantor como `span` (sem link), com "Tom X removido" se for o caso; tom `button` (chama `onPickKey`); alça `drag.handle(title)`. Sem número, sem chevron.
- `title` = `song?.title ?? 'Música removida'`.

**Comportamento da alça** (em `SortableRow`):
- `const { isDragging, … } = useSortable(...)`.
- `onKeyDown` do botão: primeiro `listeners?.onKeyDown?.(event)`; depois, se `event.defaultPrevented || isDragging` → retorna; senão, `ArrowUp` (delta -1) ou `ArrowDown` (delta 1): `event.preventDefault()`, `after = afterIdForStep(items, item.id, delta)`; se `after !== undefined`, `onMove(item.id, after)`.
- `SortableRow` recebe `items` e `onMove` (repassados pelo `SortableItems`). `handle` aplica `{...attributes} {...listeners}` antes de `onKeyDown={…}`.

- [ ] **Step 1: Testes que falham**

`SetlistItemRow.test.tsx` (reescrever os casos):

```tsx
it('read mode: one stretched link to the cifra, no remove button', () => {
  renderRow();
  expect(screen.getByRole('link', { name: 'Sonda-me' })).toHaveClass('stretched-link');
  expect(screen.queryByRole('button', { name: 'Remover Sonda-me' })).toBeNull();
});

it('read mode for an editor: the key is a button, still no remove and no handle', () => {
  renderRow({ editable: true, drag });
  expect(screen.getByRole('button', { name: 'Tom G, alterar' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Remover Sonda-me' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Mover Sonda-me' })).toBeNull();
});

it('organizing: no link, remove button 44 px on the left, key and handle', () => {
  renderRow({ editable: true, organizing: true, drag });
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getByRole('button', { name: 'Remover Sonda-me' })).toHaveClass('setlist-item-remove');
  expect(screen.getByRole('button', { name: 'Tom G, alterar' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Mover Sonda-me' })).toBeInTheDocument();
});

it('a tap on the key calls onPickKey and a tap on − calls onRemove', () => { /* como antes, com organizing: true */ });

it('a removed song has no link and no stretched link', () => { /* como antes */ });
```

`SortableItems.test.tsx` (acrescentar):

```tsx
it('an arrow key on the handle moves the item one place, outside a drag', () => {
  const onMove = vi.fn();
  // render SortableItems com items [a, b, c], editable, renderRow que usa o `drag.handle` real
  fireEvent.keyDown(screen.getByRole('button', { name: 'Mover B' }), { key: 'ArrowUp' });
  expect(onMove).toHaveBeenCalledWith('b', null);
});

it('an arrow key does nothing while a keyboard drag is running', () => {
  // mesmo cenário, com o dnd-kit em arraste (isDragging = true; mockar useSortable)
  expect(onMove).not.toHaveBeenCalled();
});
```

(Mockar `useSortable` com `vi.mock('@dnd-kit/sortable', …)` só no caso de arraste; no outro, usar o real.)

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/setlists/SetlistItemRow.test.tsx src/setlists/SortableItems.test.tsx` (FAIL).

- [ ] **Step 3: Implementar** conforme as seções "Comportamento". A alça troca o `aria-label` de "Arrastar <título>" para "Mover <título>". O `ptBrAccessibility` não muda.

- [ ] **Step 4: Rodar e ver passar** → PASS. `npm run typecheck`.

- [ ] **Step 5: Commit** → `feat(setlists): linha em leitura e organizar, alça com setas`

---

### Task 10: `SetlistPage` (modos, foco, Desfazer, vazio, contador, dica, FAB, aviso de posição)

**Files:**
- Modify: `apps/web/src/setlists/SetlistPage.tsx`
- Modify: `apps/web/src/setlists/SetlistPage.test.tsx`
- Modify: `apps/web/src/setlists/SetlistPage.pad.test.tsx`
- Delete: `apps/web/src/pad/PadMini.tsx`, `apps/web/src/pad/PadMini.test.tsx` (só depois de `git grep -n "PadMini" -- apps` mostrar apenas esses arquivos)

**Interfaces:**
- Consumes: `UndoToast` (T5), `PlaybackBlocks` (T8), `SetlistItemRow` e `SortableItems` (T9), `RehearsalLine` com `count` (T4), `applySetlistOp` e op `insert` (T1), `afterIdForStep` (indireto, via T9), `ActiveSetlist` (`useActiveSetlist`), `songCount` (`format.ts`).
- Produces: a tela. Sem API nova.

**Estado e regras (tudo acima de qualquer `return` antecipado: o arquivo já segue essa ordem):**

```ts
const [mode, setMode] = useState<'read' | 'organize'>('read');
const [undo, setUndo] = useState<{ id: number; item: SetlistItem; afterItemId: string | null; message: string } | null>(null);
const undoSeq = useRef(0);
const [announce, setAnnounce] = useState('');
const titleRef = useRef<HTMLHeadingElement>(null);
const organizeRef = useRef<HTMLButtonElement>(null);
const modeRef = useRef(mode);
const canEdit = canEditSetlist(auth) && active !== null && !active.removed;
const organizing = mode === 'organize' && canEdit;   // derivado: sem permissão não organiza
useEffect(() => { if (!canEdit) setMode('read'); }, [canEdit]);
useEffect(() => {                                   // foco ao trocar de modo; não no primeiro render
  if (modeRef.current === mode) return;
  modeRef.current = mode;
  if (mode === 'organize') titleRef.current?.focus();
  else organizeRef.current?.focus();
}, [mode]);
```

- `run` passa a devolver o resultado: `const run = async (op: SetlistOp): Promise<EditResult>` (`type EditResult = Awaited<ReturnType<ActiveSetlist['edit']>>`), mantendo a mensagem de erro.
- Remover (`removeItem(index)`): lê `item = items[index]` e `afterItemId = index > 0 ? items[index - 1]!.id : null`, chama `run({ type: 'remove', itemId })`; se `'ok'`, `setUndo({ id: ++undoSeq.current, item, afterItemId, message: song ? \`${song.title} removida\` : 'Louvor removido' })`.
- Desfazer (`undoRemove`): `const u = undo; setUndo(null); if (u) await run({ type: 'insert', item: u.item, afterItemId: u.afterItemId })`.
- Mover (`moveItem(itemId, afterItemId)`): `const next = applySetlistOp(items, { type: 'move', itemId, afterItemId }).items;` `const r = await run({ type: 'move', itemId, afterItemId });` se `'ok'`: `setAnnounce(\`Posição ${next.findIndex(i => i.id === itemId) + 1} de ${next.length}\`)`.
- Aviso de posição: `<p role="status" aria-live="polite" className="sr-only">{announce}</p>`.

**Cabeçalho:**
- Leitura: `Voltar` (link) à esquerda; à direita `div.setlist-header-actions` com `button.btn.setlist-organize` "Organizar" (`ref={organizeRef}`, só `canEdit`) e o menu ⋯ (só `canEdit`, como hoje).
- Organizar: à esquerda `h2.setlist-organizing-title` "Organizando" (`ref={titleRef}`, `tabIndex={-1}`); à direita `button.btn.btn-primary.setlist-done` "Concluir" (`onClick={() => setMode('read')}`). Sem Voltar, sem ⋯.

**Corpo, nesta ordem:** cabeçalho; sobretítulo; `h1`; `<RehearsalLine rehearsalAt={shown.rehearsalAt} now={now} clock count={songCount(shown)} />` (contagem nos dois modos); `{!organizing && <PlaybackBlocks />}`; aviso de removido; `UpdateBanner` (nos dois modos); erro como `<div role="alert" className="error-box">`; lista; área de vazio; dica; botão "Adicionar louvor" (organizar) ou FAB (leitura); compartilhar (só leitura e não removido); aviso de posição; `UndoToast`.

**Lista:**
- Vazio: `div.empty-card` com `p.setlist-empty-title` "Nenhum louvor ainda" e `p` "Toque em ＋ Adicionar para montar o repertório." (quem edita); membro: `p` "O repertório ainda não foi montado". Vale nos dois modos.
- Com itens: `<SortableItems items={items} editable={organizing} titles={…} onMove={moveItem} renderRow={(item, index, drag) => <SetlistItemRow key={item.id} setlistId={active.id} item={item} song={songsById.get(item.songId)} position={index + 1} editable={canEdit} organizing={organizing} onRemove={() => void removeItem(index)} onPickKey={() => setPickingKeyOf(item.id)} drag={drag} />} />`.

**Dica (`p.setlist-hint`):** leitura + quem edita: "Toque na música para abrir · no tom para mudar"; leitura + membro: "Toque na música para abrir"; organizar: "Segure e arraste pelos pontinhos para mudar a ordem".

**Botões de adicionar:** organizar e `canEdit`: `button.setlist-add-card` "＋ Adicionar louvor" abre `AddSongSheet` (`setDialog('add')`). Leitura e `canEdit`: o FAB `.fab.setlist-fab` "＋ Adicionar", como hoje.

**Toast:** `{undo && canEdit && <UndoToast key={undo.id} message={undo.message} actionLabel="Desfazer" onAction={() => void undoRemove()} onExpire={() => setUndo(null)} />}`. Continua após Concluir e some ao sair do repertório (desmontagem).

- [ ] **Step 1: Testes que falham** (`SetlistPage.test.tsx`; helper no topo do arquivo: `const organize = () => fireEvent.click(screen.getByRole('button', { name: 'Organizar' }));`)

Novos casos:

```tsx
it('membro: abre em leitura, sem Organizar, sem FAB, com link', () => { /* membro: queryByRole Organizar null; FAB null; link 'Sonda-me' */ });
it('admin abre em leitura: Organizar visível, sem Remover, FAB visível', () => {});
it('Organizar põe o foco no título "Organizando"; Concluir devolve o foco a "Organizar"', () => {
  organize();
  expect(screen.getByRole('heading', { name: 'Organizando' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
  expect(screen.getByRole('button', { name: 'Organizar' })).toHaveFocus();
});
it('Remover grava na hora e mostra "<título> removida" com Desfazer', async () => {
  organize();
  fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Sonda-me removida');
  expect(api.applyOp).toHaveBeenCalledWith('r1', { type: 'remove', itemId: 'b' });
});
it('Desfazer chama insert com o mesmo item e o vizinho anterior', async () => {
  organize();
  fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
  expect(api.applyOp).toHaveBeenLastCalledWith('r1', { type: 'insert', item: b, afterItemId: 'a' });
});
it('Desfazer do primeiro item vai com afterItemId null', async () => { /* remove 'a' → insert afterItemId null */ });
it('falha ao remover: o item volta e aparece error-box', async () => { /* applyOp rejeita; findByRole('alert') com .error-box */ });
it('Mover com ↓ atualiza a posição anunciada', async () => {
  organize();
  fireEvent.keyDown(screen.getByRole('button', { name: 'Mover Brisa' }), { key: 'ArrowDown' });
  expect(await screen.findByText('Posição 2 de 3', { selector: '[aria-live]' })).toBeInTheDocument();
});
it('quem perde a permissão sai do modo', () => { /* rerender com canEdit false → sem Concluir */ });
it('vazio: editor vê "Nenhum louvor ainda"; membro vê "O repertório ainda não foi montado"', () => {});
it('contador "N louvores" aparece para o membro, sem nota "Somente leitura"', () => {
  expect(screen.getByText('3 louvores')).toBeInTheDocument();
  expect(screen.queryByText(/Somente leitura/)).toBeNull();
});
```

Atualizar os casos antigos: "Remover X", "Arrastar X" (→ "Mover X"), "Adicionar louvor" (agora em organizar), FAB em leitura, `.setlist-count` (→ contagem na linha do ensaio), texto "Nenhum louvor neste repertório ainda." (→ novo texto), e `Parar` (→ `Parar pad`).

`SetlistPage.pad.test.tsx`: no lugar de `pad-mini`, `expect(document.querySelector('.playback-blocks')?.previousElementSibling).toHaveClass('rehearsal-line')` e `within(blocks).getByRole('button', { name: 'Parar pad' })`.

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/setlists/SetlistPage`.

- [ ] **Step 3: Implementar** conforme as seções acima. Remover `PadMini` e o import dele.

- [ ] **Step 4: Rodar e ver passar** → `npm test -w apps/web -- src/setlists src/pad src/ui` PASS. `npm run typecheck`. `git grep -n "PadMini\|pad-mini\|Arrastar \|Somente leitura\|setlist-count" -- apps e2e` deve voltar vazio (exceto o que o próprio plano mantém).

- [ ] **Step 5: Commit** → `feat(setlists): modos leitura e organizar na tela do repertório`

---

### Task 11: E2E (Playwright, roda no CI)

**Files:**
- Modify: `e2e/setlists.spec.ts`
- Modify: `e2e/pad.spec.ts`

**Interfaces:** consome os rótulos da T10. Os helpers `rowFor`, `rowTitles`, `moveItem` continuam; `moveItem` passa a achar a alça por "Mover <título>" (alterar a string no helper).

Mudanças e casos novos:
- `e2e/setlists.spec.ts`: onde o teste clica "Remover", "Tom X, alterar" fora de leitura ou "Arrastar", entrar antes em Organizar (`page.getByRole('button', { name: 'Organizar' }).click()`). "Tom C, alterar" para quem edita continua valendo em leitura.
- `e2e/pad.spec.ts` (linha ~143): `getByRole('button', { name: 'Parar', exact: true })` → `getByRole('button', { name: 'Parar pad' })`.
- Casos novos (em `setlists.spec.ts`):
  - `membro abre em leitura, sem Organizar, sem ＋ Adicionar, e vê a contagem`.
  - `admin: Organizar → Remover → aviso "<título> removida" → Desfazer devolve o louvor na mesma posição`.
  - `admin: Mover ↓ com o teclado muda a ordem e anuncia "Posição 2 de N"`.
  - `admin: Concluir volta à leitura e a remoção continua depois de recarregar`.
- Caso novo (em `pad.spec.ts`): `pad tocando abre o bloco no repertório; "Parar pad" para o pad e o bloco some`.
- Em todo caso novo: o teste de 360 px (já existente) continua; acrescentar `expect` de rolagem horizontal ausente para a tela em organizar.

- [ ] **Step 1: Escrever os casos novos** (falham antes da T10; por isso a ordem de execução da T11 é depois da T10).

- [ ] **Step 2: Rodar localmente quando possível** — `docker compose run --rm --no-deps emulators npm run test:rules` não cobre E2E. O E2E roda no CI; a checagem local é `npx playwright test e2e/setlists.spec.ts --list` (lista os casos sem subir o emulador) e o CI no head do PR.

- [ ] **Step 3: Commit** → `test(e2e): repertório com modos, Desfazer e blocos de reprodução`

---

## Verificação (fim da entrega)

Rodar na worktree, nesta ordem:

```bash
npm test -w apps/web
npm run lint
npm run typecheck
npm run build
npm run test:harness
git grep -n "Arrastar \|PadMini\|pad-mini\|Somente leitura" -- apps e2e
```

Esperado: todos verdes; o `git grep` sem resultados nos arquivos da entrega. `npm run test:rules` não é necessário (Rules e Functions não mudam). E2E: verde no CI no head do PR.

Checklist de PR (não é tarefa de código):
- `docs/sistema.md` ≤ 301 linhas (ou menos).
- Paper: 12g a 12k já existem; 12l (estados), 12m (membro) e L20 (claro) pendentes com o designer. Se faltar, o PR escreve "Paper pendente: <o que>".
- Teste no celular obrigatório: arraste com toque, faixa de volume, áudio, aviso com Desfazer (etiqueta `teste-celular-ok` pela pessoa).

## Pontos a confirmar (product-owner e designer)

1. **Dica do modo Organizar:** a issue (critério 6) manda esconder a "dica"; o Paper 12h mostra "Segure e arraste pelos pontinhos…". Este plano segue o Paper e esconde só a dica de leitura. Confirmar.
2. **Bloco em erro:** o critério 16 pede o estado de erro; o critério 15 diz "nada tocando → a área some". Este plano mostra o bloco em erro (com "tentar de novo"). Confirmar.
3. **Texto do aviso sem título de catálogo:** "Louvor removido" (quando a música não existe mais). A regra geral é `<título> removida`.
4. **Texto do vazio** ("Toque em ＋ Adicionar para montar o repertório.") é provisório até o Paper 12l.
5. **Posição do aviso de Desfazer** (`bottom: 88px`, acima do FAB) precisa de conferência no aparelho.
6. **Parar o metrônomo:** `metronome.toggle()` deve parar quando `status` é `playing` ou `loading`. Conferir em `apps/web/src/metronome/useMetronome.ts` (estado `statusRef`); se não couber, usar o que o provider expõe e registrar no PR.
7. **Remoção de `PadMini`:** a issue cita "PadMini/bloco"; este plano substitui o componente por `PlaybackBlocks` (um só). Registrar no PR.
