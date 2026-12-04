# Repertório: modos leitura/organizar, pad e metrônomo com volume · Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a tela do repertório abre sempre em leitura; quem edita entra em "Organizando" para remover (com Desfazer), reordenar e trocar o tom; pad e metrônomo tocando aparecem em blocos com parar e faixa de volume.

**Architecture:** uma op nova `insert` (Desfazer) no mesmo caminho de `applyOp`, sem mudar formato de dados nem Rules; um componente genérico `UndoToast` em `ui/`; `PlaybackBlocks` lê `usePad()` e `useMetronomeContext()` e substitui o `PadMini`; `SetlistItemRow` ganha modo leitura/organizar; `SetlistPage` orquestra modo, foco, toast, vazio, contador, dica, FAB e aviso de posição.

**Tech Stack:** React 18 + TypeScript strict, react-router, dnd-kit (`@dnd-kit/core`, `@dnd-kit/sortable`), Vitest + @testing-library/react, Playwright (e2e, roda no CI).

**Spec:** `docs/superpowers/specs/2026-11-16-repertorios-design.md` (§3 ganha ressalva; §6.4 vale como está). Issue #171 (critérios na Análise Agêntica). Telas: `docs/design/171-repertorio/*.png` (12g, 12h, 12i, 12j, 12k; 12l, 12m e L20 pendentes no Paper).

## Global Constraints

- Só tokens de cor de `apps/web/src/ui/styles.css` (nos dois temas); nenhum `#hex` novo em CSS ou TSX. Token novo não entra nesta entrega.
- Alvos de toque ≥ 44 px; exceção: pílula de tom na lista, 28 px. Texto de UI em pt-BR; identificadores em inglês.
- 360 px sem rolagem horizontal. Sem transição no aviso quando `prefers-reduced-motion: reduce`.
- Nenhuma mudança em Security Rules, índices, variáveis de ambiente, `firestore.rules` ou dependências.
- Remover e Desfazer gravam na hora (uma operação por `applyOp`); não há "salvar" separado.
- Commits em `feat/171-repertorio-modos` (nunca em `main` ou `develop`), Conventional Commits em inglês, terminados com `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Todo teste novo é escrito e visto falhando antes do código.
- Renomeação global nesta entrega: rótulo da alça "Arrastar <título>" vira "Mover <título>". Antes de encerrar, `git grep -n "Arrastar " -- apps e2e` deve voltar vazio.

## Review Focus

1. **Remover sem querer no meio do culto:** remover grava na hora, sem confirmação; Desfazer volta com o mesmo `id` e o mesmo tom logo após o vizinho anterior (ou no início, se ele sumiu). Coberto em T1 (op), T5 (toast) e T10 (`afterItemId` certo).
2. **Remoção com falha ou repertório cheio (40):** a falha mostra "Não foi possível remover." com "Tentar de novo" (`role="alert"`) e o item volta; `full` não apaga nada. Coberto em T10.
3. **Alça com teclado durante arraste por teclado:** ↑/↓ não movem duas vezes quando o dnd-kit já está arrastando (`isDragging`). Coberto em T9.
4. **Som tocando por outra origem (cifra) e parar um som parar o outro:** o bloco aparece para qualquer dono; "Parar pad" não para o metrônomo e vice-versa. Coberto em T8.
5. **Membro vê controle de edição, link em "Organizando" ou modo preso após perda de permissão:** `organizing` exige `canEdit`; sem permissão o modo volta a leitura; em organizar a linha não tem link. Coberto em T9 e T10.

## Decisões do tech-lead e do orquestrador (não reabrir)

- **`insert` sem vizinho válido vai para o início** (diferente do `move`, que vai ao fim). Mesmo `id` já na lista é no-op, como em `add`.
- **`setlistApi.ts` não muda:** `applyOp` já chama `applySetlistOp`.
- **`PadMini.tsx` é removido**, substituído por `PlaybackBlocks.tsx`. Não há filtro de dono.
- **Alça:** `button` com `aria-label="Mover <título>"`. Pointer e toque arrastam pelo dnd-kit; com foco, ↑/↓ movem um passo via `move`. Space continua ativando o arraste por teclado do dnd-kit.
- **Dica do modo Organizar:** segue o Paper 12h ("Segure e arraste pelos pontinhos para mudar a ordem"); a dica de leitura some em Organizar.
- **Textos do Paper 12l (decisão do orquestrador):**
  - vazio, quem edita: "Nenhum louvor ainda" / "Toque em Adicionar para montar o repertório" (sem ＋ e sem ponto);
  - vazio, membro: "O repertório ainda não foi montado";
  - erro ao remover: "Não foi possível remover." + botão "Tentar de novo" (`role="alert"`, estado próprio que reexecuta a remoção);
  - bloco com erro: "Falhou", `aria-label` "Pad falhou. Tentar de novo" / "Metrônomo falhou. Tentar de novo";
  - `pad.notice` continua visível como `p role="status"` abaixo dos blocos (não perder a mensagem).
- **Blocos em erro:** aparecem (critério 16). Blocos somem quando o status é `off` ou quando o provider não existe.

## Grupos de execução

| Grupo | Tarefas | Arquivos | Paralelo na leitura? |
| --- | --- | --- | --- |
| 1 | T1, T2, T3, T4, T5, T6, T7 | disjuntos (ver cada tarefa) | sim |
| 2 | T8, T9 | disjuntos entre si; dependem só de interfaces do Grupo 1 | sim |
| 3 | T10 | `SetlistPage*`, `pad/PadMini*` (remoção) | não (depende de T4, T5, T8, T9) |
| 4 | T11 | `e2e/setlists.spec.ts`, `e2e/pad.spec.ts` | não (depende de T10) |

**Commits em série:** um índice git por worktree. Os grupos podem ser lidos e implementados em paralelo, mas os commits entram um de cada vez, na ordem T1, T2, …, T11. Cada tarefa faz `git add` só dos próprios arquivos.

---

### Task 1: Operação `insert` (Desfazer)

**Files:**
- Modify: `apps/web/src/setlists/types.ts` (união `SetlistOp`)
- Modify: `apps/web/src/setlists/ops.ts` (novo `case 'insert'`)
- Test: `apps/web/src/setlists/ops.test.ts`

**Interfaces:**
- Consumes: `SetlistItem`, `MAX_ITEMS`, `SetlistFullError` (existentes).
- Produces: `SetlistOp` ganha `{ type: 'insert'; item: SetlistItem; afterItemId: string | null }`. `applySetlistOp` trata `insert`. `setlistApi.applyOp` e `fakeSetlistApi` delegam a `applySetlistOp`; sem mudança neles.

- [ ] **Step 1: Escrever os testes que falham** (acrescentar em `ops.test.ts`; `list`, `ids` e `mk` já existem no arquivo)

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

Em `types.ts`, acrescentar à união: `| { type: 'insert'; item: SetlistItem; afterItemId: string | null }`.

Em `ops.ts`, novo `case 'insert'` no `switch`:
- `items` já tem `op.item.id` → `return unchanged`;
- `items.length >= MAX_ITEMS` → `throw new SetlistFullError()`;
- `at = 0`; se `op.afterItemId !== null`: `idx = items.findIndex(i => i.id === op.afterItemId)`; `at = idx === -1 ? 0 : idx + 1`;
- `return { items: [...items.slice(0, at), op.item, ...items.slice(at)], changed: true }`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -w apps/web -- src/setlists/ops.test.ts` → PASS. Depois `npm run typecheck` (o `switch` cobre o tipo novo).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/setlists/types.ts apps/web/src/setlists/ops.ts apps/web/src/setlists/ops.test.ts
git commit -m "feat(setlists): op insert para desfazer remoção"
```

---

### Task 2: Passo de reordenação (`afterIdForStep`)

**Files:**
- Modify: `apps/web/src/setlists/dnd.ts`
- Test: `apps/web/src/setlists/dnd.test.ts`

**Interfaces:**
- Consumes: `SetlistItem`; `applySetlistOp` (só nos testes).
- Produces: `afterIdForStep(items: SetlistItem[], itemId: string, delta: -1 | 1): string | null | undefined`. `undefined` = não mexe (primeiro sobe, último desce, id ausente); `null` = vai para o início; senão, o `afterItemId` da op `move`.

- [ ] **Step 1: Testes que falham** (acrescentar em `dnd.test.ts`)

```ts
import { applySetlistOp } from './ops';
import { afterIdForStep } from './dnd';
import type { SetlistItem } from './types';

const abc: SetlistItem[] = ['a', 'b', 'c'].map((id) => ({ id, songId: `s-${id}`, key: 'C' }));
const movedIds = (id: string, delta: -1 | 1) => {
  const after = afterIdForStep(abc, id, delta);
  return applySetlistOp(abc, { type: 'move', itemId: id, afterItemId: after! }).items.map((i) => i.id);
};

it.each([
  ['a', 1, ['b', 'a', 'c']],
  ['b', -1, ['b', 'a', 'c']],
  ['c', -1, ['a', 'c', 'b']],
  ['b', 1, ['a', 'c', 'b']],
] as const)('moving %s by %i gives %j', (id, delta, expected) => {
  expect(movedIds(id, delta)).toEqual(expected);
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
- Produces: `PadVolume({ volume: number; onChange(v: number): void; label?: string })`. `label` default `'Volume do pad'`. Chamadores atuais (`PadControl`, `PadPage`) não mudam. O bloco do metrônomo passa `label="Volume do metrônomo"`.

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
    fireEvent.change(screen.getByRole('slider', { name: 'Volume do metrônomo' }), {
      target: { value: '30' },
    });
    expect(onChange).toHaveBeenCalledWith(0.3);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/pad/PadVolume.test.tsx` (FAIL: nome fixo, sem `label`).

- [ ] **Step 3: Implementar**: prop `label = 'Volume do pad'` (tipo `label?: string`); `aria-label={label}`; comentário do arquivo passa a dizer "usado pelo pad e pelo metrônomo".

- [ ] **Step 4: Rodar e ver passar** → PASS; e `npm test -w apps/web -- src/pad` verde (`PadControl` e `PadPage` seguem).

- [ ] **Step 5: Commit** → `git add apps/web/src/pad/PadVolume.tsx apps/web/src/pad/PadVolume.test.tsx && git commit -m "feat(pad): PadVolume aceita rótulo"`

---

### Task 4: Contagem "N louvores" junto do ensaio (`RehearsalLine`)

**Files:**
- Modify: `apps/web/src/setlists/RehearsalLine.tsx`
- Test: `apps/web/src/setlists/RehearsalLine.test.tsx`

**Interfaces:**
- Consumes: `describeRehearsal` (existente), `ClockIcon`.
- Produces: `RehearsalLine({ rehearsalAt?: Date; now: Date; clock?: boolean; muted?: boolean; count?: string })`. Sem `rehearsalAt` e sem `count`, não renderiza (como hoje). O cartão do Próximo culto não passa `count`, então não muda.

- [ ] **Step 1: Testes que falham** (acrescentar em `RehearsalLine.test.tsx`; `rehearsal` e `now` seguem as constantes do arquivo)

```tsx
it('shows the song count without a rehearsal time, with no clock icon', () => {
  const { container } = render(<RehearsalLine now={now} count="3 louvores" />);
  expect(screen.getByText('3 louvores')).toBeInTheDocument();
  expect(container.querySelector('svg')).toBeNull();
});

it('puts the count in its own span after the rehearsal text, on the same line', () => {
  render(<RehearsalLine rehearsalAt={rehearsal} now={now} clock count="3 louvores" />);
  const count = screen.getByText('3 louvores');
  expect(count).toHaveClass('rehearsal-count');
  expect(count).toHaveTextContent(/^3 louvores$/);
  expect(count.closest('p')).toHaveTextContent(/às 18h30\s*·\s*3 louvores/);
});
```

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/setlists/RehearsalLine.test.tsx`.

- [ ] **Step 3: Implementar** em `RehearsalLine.tsx`:

```tsx
if (!rehearsalAt && !count) return null;
const { text, past } = rehearsalAt
  ? describeRehearsal(rehearsalAt, now)
  : { text: '', past: false };
return (
  <p className={muted || past ? 'rehearsal-line is-muted' : 'rehearsal-line'}>
    {clock && rehearsalAt && <ClockIcon />}
    {rehearsalAt && <span>{text}</span>}
    {rehearsalAt && count && <span className="rehearsal-sep" aria-hidden="true"> · </span>}
    {count && <span className="rehearsal-count">{count}</span>}
  </p>
);
```

- [ ] **Step 4: Rodar e ver passar** → PASS, incluindo os testes antigos e o `NextCultoCard`.

- [ ] **Step 5: Commit** → `feat(setlists): contagem de louvores na linha do ensaio`

---

### Task 5: Aviso com Desfazer (`UndoToast`, genérico)

**Files:**
- Create: `apps/web/src/ui/UndoToast.tsx`
- Create: `apps/web/src/ui/UndoToast.test.tsx`

**Interfaces:**
- Consumes: nada.
- Produces: `UndoToast({ message: string; actionLabel: string; onAction(): void; onExpire(): void; durationMs?: number })`. Default `durationMs = 5000`. Container `role="status"`. O pai dá `key` novo a cada aviso (reinicia o tempo e substitui o anterior).

**Comportamento:** o tempo corre enquanto não há hover no container e não há foco dentro dele. Ao pausar, guarda o tempo restante; ao voltar, continua. Expira chamando `onExpire` uma vez. O botão de ação tem `className="undo-toast-action"` e altura mínima de 44 px (CSS, T6).

- [ ] **Step 1: Testes que falham** (`UndoToast.test.tsx`)

```tsx
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UndoToast } from './UndoToast';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const base = { actionLabel: 'Desfazer', onAction: vi.fn() } as const;

it('is a status region with the message and the action', () => {
  render(<UndoToast {...base} message="Brisa removida" onExpire={vi.fn()} />);
  expect(screen.getByRole('status')).toHaveTextContent('Brisa removida');
  expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
});

it('expires after 5 seconds, once', () => {
  const onExpire = vi.fn();
  render(<UndoToast {...base} message="m" onExpire={onExpire} />);
  act(() => vi.advanceTimersByTime(4999));
  expect(onExpire).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(onExpire).toHaveBeenCalledTimes(1);
});

it('pauses on hover and resumes with the time left', () => {
  const onExpire = vi.fn();
  render(<UndoToast {...base} message="m" onExpire={onExpire} />);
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

it('pauses while focus is inside', () => {
  const onExpire = vi.fn();
  render(<UndoToast {...base} message="m" onExpire={onExpire} />);
  fireEvent.focus(screen.getByRole('button', { name: 'Desfazer' }));
  act(() => vi.advanceTimersByTime(10_000));
  expect(onExpire).not.toHaveBeenCalled();
});

it('a new key restarts the timer', () => {
  const onExpire = vi.fn();
  const view = (id: number) => (
    <UndoToast key={id} {...base} message={`m${id}`} onExpire={onExpire} />
  );
  const { rerender } = render(view(1));
  act(() => vi.advanceTimersByTime(4000));
  rerender(view(2));
  act(() => vi.advanceTimersByTime(4000));
  expect(onExpire).not.toHaveBeenCalled();
});
```

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/ui/UndoToast.test.tsx` (FAIL: módulo inexistente).

- [ ] **Step 3: Implementar** `UndoToast.tsx`. Imports:

```tsx
import { useEffect, useRef, useState, type FocusEvent } from 'react';

export interface UndoToastProps {
  message: string;
  actionLabel: string;
  onAction(): void;
  onExpire(): void;
  durationMs?: number;
}
```

Corpo (a parte que importa):

```tsx
export function UndoToast({ message, actionLabel, onAction, onExpire, durationMs = 5000 }: UndoToastProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hovered || focused;
  const remaining = useRef(durationMs);
  const onExpireRef = useRef(onExpire);
  useEffect(() => { onExpireRef.current = onExpire; });
  useEffect(() => {
    if (paused) return;
    const startedAt = Date.now();
    const timer = window.setTimeout(() => onExpireRef.current(), remaining.current);
    return () => {
      window.clearTimeout(timer);
      remaining.current -= Date.now() - startedAt;
    };
  }, [paused]);
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
  };
  return (
    <div
      role="status"
      className="undo-toast"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={onBlur}
    >
      <span>{message}</span>
      <button type="button" className="undo-toast-action" onClick={onAction}>{actionLabel}</button>
    </div>
  );
}
```

- [ ] **Step 4: Rodar e ver passar** → PASS.

- [ ] **Step 5: Commit** → `feat(ui): aviso com Desfazer genérico`

---

### Task 6: CSS dos modos, blocos, faixa de volume e aviso

**Files:**
- Modify: `apps/web/src/ui/redesign-setlists.css`
- Modify: `apps/web/src/ui/styles.css` (remover o bloco `.pad-mini` e seus filhos, por volta das linhas 1407 a 1435)
- Modify: `apps/web/src/ui/redesign-setlists.test.ts`

**Interfaces:**
- Consumes: os nomes de classe definidos aqui (T8, T9, T10 os usam).
- Produces: as classes abaixo. Sem `#hex`; só tokens que existem em `styles.css`.

Classes e regras:

- `.setlist-header-actions`: `display: flex; align-items: center; gap: 8px;`
- `.setlist-organize`: `min-height: 44px; padding: 0 14px; border: 1px solid var(--color-border-strong); border-radius: 999px; background: var(--color-elevated); font-weight: 700;`
- `.setlist-organizing-title`: `margin: 0; font-size: 1.125rem; font-weight: 800;`
- `.setlist-done`: `min-height: 44px; border-radius: 999px;`
- `.setlist-item-remove`: `width: 44px; height: 44px; flex: none; padding: 0; border: 0; border-radius: 999px; background: var(--color-error-soft); color: var(--color-error);`
- `.setlist-item.is-readonly .setlist-item-key`: troca o seletor antigo `span.setlist-item-key` por `.setlist-item-key` para cobrir o `button` do editor; no `button`: `min-height: 28px; font: inherit; cursor: pointer;`.
- `.setlist-hint`: `margin: 12px 0 0; color: var(--color-muted); font-size: 0.8125rem; text-align: center;`
- `.setlist-add-card`: `display: flex; align-items: center; justify-content: center; width: 100%; min-height: 44px; margin-top: 12px; border: 1px dashed var(--color-accent-border); border-radius: 18px; background: transparent; color: var(--color-accent-text); font-weight: 700;`
- `.setlist-empty-title`: `margin: 0 0 4px; font-weight: 700;`
- `.rehearsal-count`, `.rehearsal-sep`: `color: var(--color-muted);`
- `.playback-blocks`: `display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px;`
- `.playback-block`: `display: flex; flex: 1 1 calc(50% - 4px); align-items: center; min-width: 0; border: 1px solid var(--color-border); border-radius: 18px; background: var(--color-surface);`
- `.playback-block.is-full`: `flex-basis: 100%;`
- `.playback-block.is-open`: `border-color: var(--color-accent);`
- `.playback-block.is-error`: `border-color: var(--color-error); background: var(--color-error-soft);`
- `.playback-block-body`: `flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 6px 10px 6px 14px; border: 0; background: transparent; color: var(--color-text); text-align: left;`
- `.playback-block-label`: `font-size: 0.6875rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--color-muted);`
- `.playback-block-value`: `font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-weight: 700;`
- `.playback-block-stop`: `width: 44px; height: 44px; margin-right: 6px; flex: none; border: 0; border-radius: 999px; background: var(--color-error-soft); color: var(--color-error);`
- `.playback-volume`: `display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 12px; padding: 8px 14px; border: 1px solid var(--color-accent-border); border-radius: 18px; background: var(--color-surface);`; `.playback-volume input[type='range']`: `flex: 1; min-width: 120px;`.
- `.playback-volume-name`: `font-weight: 700;`; `.playback-volume-value`: mono, `font-weight: 700; color: var(--color-muted);`.
- `.playback-notice`: `margin: 0 0 12px; color: var(--color-muted); font-size: 0.8125rem;`
- `.undo-toast`: `position: fixed; left: 12px; right: 12px; bottom: 88px; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 6px 4px 18px; border: 1px solid var(--color-border-strong); border-radius: 999px; background: var(--color-surface); box-shadow: var(--shadow-pop); font-size: 0.9375rem;`
- `.undo-toast-action`: `min-height: 44px; padding: 0 14px; border: 0; background: transparent; color: var(--color-accent-text); font-weight: 800;`
- Lista: `.list:has(> .setlist-item)`: `padding-bottom: 80px;` (substitui a regra `.list:has(> .setlist-item.is-readonly)` que zerava o padding; o espaço do botão flutuante passa a ser da lista).
- Remover: `.setlist-count`, `.setlist-readonly-note`, `.pad-mini`, `.pad-mini-stop` de `redesign-setlists.css`; e o bloco `.pad-mini` de `styles.css`. Antes, confirmar com `git grep -n "pad-mini\|setlist-count\|setlist-readonly-note" -- apps e2e` que nenhum outro uso sobrou (só os de `PadMini` e `SetlistPage`, que T10 remove).
- `@media (prefers-reduced-motion: reduce) { .undo-toast { transition: none; } }`

- [ ] **Step 1: Testes que falham** (acrescentar em `redesign-setlists.test.ts`; o arquivo já tem `css`, `uiDir` e `ruleFor`)

```ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
// (já importados no arquivo: readFileSync, resolve)
const stylesCss = readFileSync(resolve(uiDir, 'styles.css'), 'utf8');

it('os seletores novos só usam tokens definidos em styles.css', () => {
  const defined = new Set([...stylesCss.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
  for (const [, token] of css.matchAll(/var\((--[\w-]+)/g)) {
    expect(defined.has(token), token).toBe(true);
  }
});

it('o CSS novo não tem cor fixa', () => {
  const newRules = css.replace(/\/\*[\s\S]*?\*\//g, '');
  expect(newRules).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
});

it('alvos de 44 px no botão de ação do aviso e no ■ do bloco', () => {
  expect(ruleFor('undo-toast-action')).toMatch(/min-height:\s*44px/);
  expect(ruleFor('playback-block-stop')).toMatch(/width:\s*44px/);
});

it('o aviso é fixo acima da área do botão flutuante', () => {
  expect(ruleFor('undo-toast')).toMatch(/position:\s*fixed/);
});

it('a lista guarda o espaço do botão flutuante', () => {
  expect(css).toMatch(/\.list:has\(>\s*\.setlist-item\)\s*{\s*padding-bottom:\s*80px/);
});
```

Antes de rodar, `git grep -n "#[0-9a-fA-F]\{3,8\}" -- apps/web/src/ui/redesign-setlists.css`. Se já houver `#hex` antigo, o teste de cor fixa cobre só os seletores novos (lista dos prefixos `playback-`, `undo-`, `setlist-organize`, `setlist-item-remove`, `setlist-add-card`, `setlist-hint`, `rehearsal-`).

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/ui/redesign-setlists.test.ts`.

- [ ] **Step 3: Implementar** as regras nos lugares indicados.

- [ ] **Step 4: Rodar e ver passar** → `npm test -w apps/web -- src/ui` (inclui `themeTokens.test.ts`, que confere os dois temas).

- [ ] **Step 5: Commit** → `style(setlists): modos e blocos de reprodução`

---

### Task 7: Documentação (spec, sistema e design system)

**Files:**
- Modify: `docs/superpowers/specs/2026-11-16-repertorios-design.md` (§3, Não-objetivos)
- Modify: `docs/sistema.md` (linhas 23, 58 e 198)
- Modify: `docs/design-system.md` (§5 e §8)

**Interfaces:** nenhuma (só texto).

- [ ] **Step 1: Linha de base.** `wc -l docs/sistema.md` (hoje 301; o alvo é "até cerca de 300"). A entrega não pode crescer o arquivo: cada linha reescrita substitui texto, sem acrescentar linha.

- [ ] **Step 2: Spec §3.** Na linha "Histórico de versões ou 'desfazer' de edições [decisão nossa]", acrescentar:

> **Ressalva (#171):** "desfazer" vale só para a remoção de um louvor, por 5 s, na tela do repertório (op `insert`, §6.4). O resto das edições continua sem histórico.

- [ ] **Step 3: `docs/sistema.md`.**
  - Linha 23 (`/repertorios/:id`): leitura é o modo padrão para todos; "Organizar" (só quem edita) traz remover com Desfazer por 5 s, tom e alça; blocos Pad e Tempo aparecem enquanto algum som toca.
  - Linha 58 (Repertórios, edição): trocar "arrastar pela alça `≡` ou botões ▲ ▼" por "arrastar pela alça ou ↑/↓ com foco na alça" (sem a menção a ▲ ▼).
  - Linha 198 (Pad ambiente): "controle compacto do repertório" → "blocos do repertório".
  - Conferir `wc -l docs/sistema.md` ≤ 301.

- [ ] **Step 4: `docs/design-system.md`.** §5, duas linhas novas:
  - "Blocos de reprodução (repertório)": Pad e Tempo; um som ocupa a largura toda, dois lado a lado; ■ de 44 px; toque no bloco abre a faixa de volume (`aria-expanded`/`aria-controls`); erro com borda `--color-error` e "Falhou".
  - "Aviso com Desfazer": `UndoToast`, pílula, 5 s, `role="status"`, pausa com foco e hover.
  
  §8: incluir as telas 12g a 12k; "12l, 12m e L20 pendentes" se o Paper ainda não estiver atualizado.

- [ ] **Step 5: Verificar** → `npm run test:harness`.

- [ ] **Step 6: Commit** → `docs(repertorio): modos, blocos de reprodução e ressalva do desfazer`

---

### Task 8: `PlaybackBlocks` (blocos Pad e Tempo com faixa de volume)

**Files:**
- Create: `apps/web/src/setlists/PlaybackBlocks.tsx`
- Create: `apps/web/src/setlists/PlaybackBlocks.test.tsx`

**Interfaces:**
- Consumes: `usePad()` e `PadContextValue` (`apps/web/src/pad/usePad.ts`); `useMetronomeContext()` e `MetronomeContextValue` (`apps/web/src/metronome/MetronomeContext.ts`); `PadVolume({ volume, onChange, label })` (T3). `metronome.pattern` = `{ bpm, numerator, denominator, … }`. `pad.note` é `PadNote` (C, C#, …, B), que `toggle` aceita como `KeyName`.
- Produces: `export function PlaybackBlocks(): JSX.Element | null`. Sem props. Usa `usePad()` e `useMetronomeContext()`: `null` (fora do provider) conta como inativo. Renderiza `null` quando nenhum som está ativo.

**Imports do arquivo:**

```tsx
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { PadVolume } from '../pad/PadVolume';
import { usePad } from '../pad/usePad';
import { useMetronomeContext } from '../metronome/MetronomeContext';
import { MetronomeIcon } from '../viewer/barIcons';

type Sound = 'pad' | 'metronome';
const PANEL_ID = 'playback-volume';
```

**Estado e efeitos (todos antes do `return null`):**

```tsx
export function PlaybackBlocks() {
  const pad = usePad();
  const metronome = useMetronomeContext();
  const [open, setOpen] = useState<Sound | null>(null);
  const padBody = useRef<HTMLButtonElement>(null);
  const metBody = useRef<HTMLButtonElement>(null);
  const padStatus = pad?.status ?? 'off';
  const metStatus = metronome?.status ?? 'off';
  useEffect(() => {
    if (open === 'pad' && padStatus !== 'playing') setOpen(null);
    if (open === 'metronome' && metStatus !== 'playing') setOpen(null);
  }, [open, padStatus, metStatus]);
  if (!pad && !metronome) return null;   // fora dos providers: nada
  if (padStatus === 'off' && metStatus === 'off') return null;
  // ... render
}
```

**Regras de render:**
- Pad ativo: `status !== 'off'`. Metrônomo ativo: `status !== 'off'`.
- Um só ativo → bloco com `is-full`. Dois → lado a lado, sem `is-full`.
- Corpo do bloco, conteúdo (label, `{' '}`, valor). O espaço literal `{' '}` entre os dois `span` faz o nome acessível sair "Pad G" e "Tempo 72 BPM":

| Estado | Label | Valor | Nome acessível |
| --- | --- | --- | --- |
| pad tocando | Pad | `pad.note` (ex.: `G`) | "Pad G" |
| pad carregando | Pad | `…` | "Pad …" |
| pad erro | Pad | `Falhou` | `aria-label` "Pad falhou. Tentar de novo" |
| metrônomo tocando, dividido | Tempo | `${bpm} BPM` | "Tempo 72 BPM" |
| metrônomo tocando, sozinho (`is-full`) | Metrônomo | `· ${numerator}/${denominator} · ${bpm} BPM` | "Metrônomo · 4/4 · 72 BPM" |
| metrônomo carregando | Tempo (ou Metrônomo, se sozinho) | `…` | "Tempo …" |
| metrônomo erro | Tempo (ou Metrônomo, se sozinho) | `Falhou` | `aria-label` "Metrônomo falhou. Tentar de novo" |

- ■ (`button.playback-block-stop`, 44 px): aparece em `playing` e `loading`, nunca em `error`. Pad: `aria-label="Parar pad"`, `onClick` → `pad.toggle(pad.note ?? 'C', pad.owner ?? { kind: 'free' })`. Metrônomo: `aria-label="Parar metrônomo"`, `onClick` → `metronome.toggle()`. Em loading, o ■ cancela pelo mesmo caminho (o provider para quando está carregando).
- Toque no corpo:
  - `error` → tenta de novo: pad → mesmo `toggle` do ■ (com `status === 'error'` o provider inicia); metrônomo → `metronome.toggle()`.
  - `playing` → abre a faixa do próprio bloco; se já aberta, fecha; se a outra estiver aberta, troca.
  - `loading` → nada.
- `aria-expanded={open === sound}` no corpo; `aria-controls={open === sound ? PANEL_ID : undefined}`.
- Faixa (só quando `open !== null`): `<div id={PANEL_ID} className="playback-volume">` com ícone (pad: a nota de `PadPage`, ver `apps/web/src/pad/PadPage.tsx`; metrônomo: `MetronomeIcon`, `aria-hidden`), `<span className="playback-volume-name">` ("Pad" ou "Metrônomo"), `<PadVolume label="Volume do pad" | "Volume do metrônomo" volume={…} onChange={…} />` e `<span className="playback-volume-value" aria-hidden="true">{Math.round(volume * 100)}%</span>`. Volume de pad: `pad.volume`/`pad.setVolume`; metrônomo: `metronome.volume`/`metronome.setVolume`.
- Esc: `onKeyDown` no contêiner `div.playback-blocks`: fecha a faixa e devolve o foco ao corpo do bloco correspondente (`padBody`/`metBody`).
- Aviso do pad: `{pad?.notice && <p role="status" className="playback-notice">{pad.notice}</p>}` abaixo dos blocos, dentro do contêiner.
- Classes: `playback-block` + `is-full` (um som), `is-open` (faixa aberta deste bloco), `is-error`.

- [ ] **Step 1: Testes que falham** (`PlaybackBlocks.test.tsx`)

Helpers do arquivo (modelo: `PadMini.test.tsx`):

```tsx
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { PadContext, type PadContextValue } from '../pad/usePad';
import { MetronomeContext, type MetronomeContextValue } from '../metronome/MetronomeContext';
import { PlaybackBlocks } from './PlaybackBlocks';

function fakePad(over: Partial<PadContextValue> = {}): PadContextValue {
  return {
    status: 'playing', note: 'G', owner: { kind: 'song', songId: 's1' }, volume: 0.6,
    notice: null, toggle: vi.fn(), follow: vi.fn(), setVolume: vi.fn(),
    cachedNotes: new Set(), prefetch: vi.fn(), ...over,
  };
}
function fakeMetronome(over: Partial<MetronomeContextValue> = {}): MetronomeContextValue {
  return {
    status: 'off', volume: 0.6, toggle: vi.fn(), setVolume: vi.fn(),
    pattern: { bpm: 72, numerator: 4, denominator: 4, accents: [], subdivision: 'quarter' },
    track: null, ...over,
  } as unknown as MetronomeContextValue;
}
function Providers({ pad, metronome, children }: { pad: PadContextValue | null; metronome: MetronomeContextValue | null; children: ReactNode }) {
  return (
    <PadContext.Provider value={pad}>
      <MetronomeContext.Provider value={metronome}>{children}</MetronomeContext.Provider>
    </PadContext.Provider>
  );
}
const ui = (pad: PadContextValue | null, metronome: MetronomeContextValue | null) => (
  <Providers pad={pad} metronome={metronome}><PlaybackBlocks /></Providers>
);
```

Casos:

```tsx
it('renders nothing without providers (inactive)', () => {
  const { container } = render(ui(null, null));
  expect(container).toBeEmptyDOMElement();
});

it('renders nothing when neither sound is on', () => {
  const { container } = render(ui(fakePad({ status: 'off' }), fakeMetronome({ status: 'off' })));
  expect(container).toBeEmptyDOMElement();
});

it('shows only the pad block, full width, for a pad started by a song (any owner)', () => {
  render(ui(fakePad(), fakeMetronome()));
  expect(screen.getByRole('button', { name: 'Parar pad' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Pad G' })).toBeInTheDocument();
  expect(document.querySelector('.playback-block')).toHaveClass('is-full');
});

it('shows both blocks side by side when both play', () => {
  render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
  expect(document.querySelectorAll('.playback-block')).toHaveLength(2);
  expect(document.querySelector('.playback-block')).not.toHaveClass('is-full');
  expect(screen.getByRole('button', { name: 'Tempo 72 BPM' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Parar metrônomo' })).toBeInTheDocument();
});

it('metronome alone is full width and reads "Metrônomo · 4/4 · 72 BPM"', () => {
  render(ui(null, fakeMetronome({ status: 'playing' })));
  expect(document.querySelector('.playback-block')).toHaveClass('is-full');
  expect(screen.getByRole('button', { name: 'Metrônomo · 4/4 · 72 BPM' })).toBeInTheDocument();
});

it('"Parar pad" stops only the pad', () => {
  const toggle = vi.fn();
  const metToggle = vi.fn();
  render(ui(fakePad({ toggle }), fakeMetronome({ status: 'playing', toggle: metToggle })));
  fireEvent.click(screen.getByRole('button', { name: 'Parar pad' }));
  expect(toggle).toHaveBeenCalledWith('G', { kind: 'song', songId: 's1' });
  expect(metToggle).not.toHaveBeenCalled();
});

it('tapping a block opens its volume, the other switches it, the same one closes it', () => {
  render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
  const padBody = screen.getByRole('button', { name: 'Pad G' });
  const metBody = screen.getByRole('button', { name: 'Tempo 72 BPM' });
  fireEvent.click(padBody);
  expect(padBody).toHaveAttribute('aria-expanded', 'true');
  expect(padBody).toHaveAttribute('aria-controls', 'playback-volume');
  expect(screen.getByRole('slider', { name: 'Volume do pad' })).toBeInTheDocument();
  fireEvent.click(metBody);
  expect(screen.getByRole('slider', { name: 'Volume do metrônomo' })).toBeInTheDocument();
  expect(screen.queryByRole('slider', { name: 'Volume do pad' })).toBeNull();
  fireEvent.click(metBody);
  expect(screen.queryByRole('slider')).toBeNull();
  expect(metBody).not.toHaveAttribute('aria-controls');
});

it('tapping a loading block does nothing', () => {
  render(ui(fakePad({ status: 'loading', note: null }), fakeMetronome()));
  fireEvent.click(screen.getByRole('button', { name: 'Pad …' }));
  expect(screen.queryByRole('slider')).toBeNull();
});

it('the slider changes that sound only', () => {
  const setVolume = vi.fn();
  const metSet = vi.fn();
  render(ui(fakePad({ setVolume }), fakeMetronome({ status: 'playing', setVolume: metSet })));
  fireEvent.click(screen.getByRole('button', { name: 'Pad G' }));
  fireEvent.change(screen.getByRole('slider', { name: 'Volume do pad' }), { target: { value: '30' } });
  expect(setVolume).toHaveBeenCalledWith(0.3);
  expect(metSet).not.toHaveBeenCalled();
});

it('the volume panel closes when its sound stops or starts loading', () => {
  const { rerender } = render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
  fireEvent.click(screen.getByRole('button', { name: 'Pad G' }));
  rerender(ui(fakePad({ status: 'loading' }), fakeMetronome({ status: 'playing' })));
  expect(screen.queryByRole('slider', { name: 'Volume do pad' })).toBeNull();
});

it('Esc closes the panel and returns focus to its block', () => {
  render(ui(fakePad(), fakeMetronome({ status: 'playing' })));
  const padBody = screen.getByRole('button', { name: 'Pad G' });
  fireEvent.click(padBody);
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Volume do pad' }), { key: 'Escape' });
  expect(screen.queryByRole('slider')).toBeNull();
  expect(padBody).toHaveFocus();
});

it('loading shows … and ■ still cancels', () => {
  const toggle = vi.fn();
  render(ui(fakePad({ status: 'loading', note: null, toggle }), fakeMetronome()));
  fireEvent.click(screen.getByRole('button', { name: 'Parar pad' }));
  expect(toggle).toHaveBeenCalledTimes(1);
});

it('error shows "Falhou" with the retry label; a tap retries, no ■, no volume', () => {
  const toggle = vi.fn();
  render(ui(fakePad({ status: 'error', toggle }), fakeMetronome()));
  const body = screen.getByRole('button', { name: 'Pad falhou. Tentar de novo' });
  expect(within(body).getByText('Falhou')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Parar pad' })).toBeNull();
  fireEvent.click(body);
  expect(toggle).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('slider')).toBeNull();
});

it('shows pad.notice as a status line below the blocks', () => {
  render(ui(fakePad({ notice: 'Sem conexão' }), fakeMetronome()));
  expect(screen.getByRole('status')).toHaveTextContent('Sem conexão');
});
```

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/setlists/PlaybackBlocks.test.tsx` (FAIL: módulo inexistente).

- [ ] **Step 3: Implementar** conforme "Imports", "Estado e efeitos" e "Regras de render". Os hooks ficam acima do `return null`.

- [ ] **Step 4: Rodar e ver passar** → PASS. `npm run typecheck`.

- [ ] **Step 5: Commit** → `feat(setlists): blocos de pad e tempo com faixa de volume`

---

### Task 9: Linha em modo leitura/organizar (`SetlistItemRow`), alça com setas (`SortableItems`), rename para "Mover"

**Files:**
- Modify: `apps/web/src/setlists/SetlistItemRow.tsx`
- Modify: `apps/web/src/setlists/SetlistItemRow.test.tsx` (linhas 26 e 65 usam "Arrastar"; viram "Mover")
- Modify: `apps/web/src/setlists/SortableItems.tsx`
- Modify: `apps/web/src/setlists/SortableItems.test.tsx` (linha 34 usa "Arrastar"; vira "Mover")
- Modify: `apps/web/src/setlists/icons.tsx` (novo `MinusIcon`: `<path d="M7 12h10" />` com o mesmo `SVG_PROPS` dos outros ícones)

**Interfaces:**
- Consumes: `afterIdForStep` (T2); `RowDrag` (existente); `OpenChevronIcon`, `CloseIcon`, `MinusIcon`.
- Produces:
  - `SetlistItemRow({ setlistId: string; item: SetlistItem; song: SongSummary | undefined; position: number; editable: boolean; organizing?: boolean; onRemove(): void; onPickKey(): void; drag?: RowDrag })`. `editable` = pode editar (tom é botão). `organizing` opcional, default `false`; quem chama garante `organizing` só com `editable`.
  - `SortableItems({ items, editable, titles?, onMove, renderRow })`: `editable` significa "arrastável"; o pai passa `organizing` nele (T10).
  - `RowDrag.handle(title)` devolve o botão da alça: `aria-label="Mover <título>"`, classe `btn btn-icon setlist-item-handle`, `aria-roledescription="item reordenável"`.

**Comportamento da linha:**
- **Leitura** (`!organizing`): `li.list-card.setlist-item.is-readonly`. Número (`span.setlist-item-number`), título e cantor num único `Link` com `className="song-title setlist-item-link stretched-link"` para a cifra. Sem chevron dentro do link.
  - Tom, se `editable`: `button.btn.setlist-item-key`, `aria-label` "Tom G, alterar" (com " (indisponível)" quando o tom sumiu), `onClick={onPickKey}`. Se não: `span.setlist-item-key` com o texto.
  - Chevron `span.setlist-item-chevron` (aria-hidden) à direita quando há música.
  - Música removida: título "Música removida" sem link; `✕` em `aria-hidden` no lugar do tom; sem chevron.
- **Organizar** (`organizing`): `li.list-card.setlist-item.is-organizing`, sem `is-readonly`. Ordem: `button.btn.setlist-item-remove` com `aria-label="Remover <título>"` e `<MinusIcon />` (`onClick={onRemove}`); título e cantor como `span` (sem link), com "Tom X removido" se for o caso; tom `button` (`onPickKey`); `drag.handle(title)` à direita. Sem número, sem chevron.
- `title` = `song?.title ?? 'Música removida'`.

**Comportamento da alça** (em `SortableRow` de `SortableItems.tsx`). Imports novos:

```tsx
import type { KeyboardEvent } from 'react';
import { afterIdForStep } from './dnd';
```

```tsx
function SortableRow({ item, index, items, onMove, renderRow }: {
  item: SetlistItem; index: number; items: SetlistItem[];
  onMove: SortableItemsProps['onMove']; renderRow: SortableItemsProps['renderRow'];
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });
  // listeners é Record<string, Function>: tipar a chamada explicitamente para o lint.
  const dndKeyDown = listeners?.onKeyDown as ((event: KeyboardEvent<HTMLButtonElement>) => void) | undefined;
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    dndKeyDown?.(event);
    if (event.defaultPrevented || isDragging) return;   // arraste por teclado do dnd-kit em curso: não mexe
    const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : null;
    if (delta === null) return;
    event.preventDefault();
    const after = afterIdForStep(items, item.id, delta);
    if (after !== undefined) onMove(item.id, after);
  };
  // handle(title): botão com {...attributes} {...listeners} e onKeyDown={onKeyDown};
  // aria-label `Mover ${title}`; aria-roledescription "item reordenável".
  // ...
}
```

`SortableItems` passa `items` e `onMove` para cada `SortableRow`.

- [ ] **Step 1: Testes que falham**

`SetlistItemRow.test.tsx` (reescrever os casos; o `drag` stub troca "Arrastar" por "Mover"):

```tsx
it('read mode: one stretched link to the cifra, no remove button, no handle', () => {
  renderRow();
  expect(screen.getByRole('link', { name: 'Sonda-me' })).toHaveClass('stretched-link');
  expect(screen.queryByRole('button', { name: 'Remover Sonda-me' })).toBeNull();
});

it('read mode for an editor: the key is a button; still no remove and no handle', () => {
  renderRow({ editable: true, drag });
  expect(screen.getByRole('button', { name: 'Tom G, alterar' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Remover Sonda-me' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Mover Sonda-me' })).toBeNull();
});

it('organizing: no link; remove on the left; key and handle', () => {
  renderRow({ editable: true, organizing: true, drag });
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getByRole('button', { name: 'Remover Sonda-me' })).toHaveClass('setlist-item-remove');
  expect(screen.getByRole('button', { name: 'Tom G, alterar' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Mover Sonda-me' })).toBeInTheDocument();
});

it('a tap on the key calls onPickKey and a tap on − calls onRemove (organizing)', () => {
  const onPickKey = vi.fn();
  const onRemove = vi.fn();
  renderRow({ editable: true, organizing: true, drag, onPickKey, onRemove });
  fireEvent.click(screen.getByRole('button', { name: 'Tom G, alterar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
  expect(onPickKey).toHaveBeenCalledOnce();
  expect(onRemove).toHaveBeenCalledOnce();
});

it('a removed song has no link and no stretched link', () => { /* como antes, sem organizing */ });
```

`SortableItems.test.tsx`: o mock de `useSortable` precisa de estado mutável içado. Acrescentar no topo, antes dos imports de teste:

```tsx
import { vi } from 'vitest';
const sortable = vi.hoisted(() => ({ dragging: false }));
vi.mock('@dnd-kit/sortable', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@dnd-kit/sortable')>();
  return {
    ...actual,
    useSortable: (args: Parameters<typeof actual.useSortable>[0]) => {
      const result = actual.useSortable(args);
      return sortable.dragging ? { ...result, isDragging: true } : result;
    },
  };
});
```

Casos (o `renderRow` usa o `title` certo, do mapa `titles`):

```tsx
const titles = new Map([['a', 'Aurora'], ['b', 'Brisa'], ['c', 'Cais']]);
const items = ['a', 'b', 'c'].map((id) => ({ id, songId: `s-${id}`, key: 'C' as const }));
const renderRow = (item: SetlistItem, _index: number, drag: RowDrag | undefined) => (
  <li key={item.id}>{drag?.handle(titles.get(item.id)!)}</li>
);
const view = (onMove = vi.fn()) => (
  <SortableItems items={items} editable titles={titles} onMove={onMove} renderRow={renderRow} />
);

it('an arrow key on "Mover Brisa" moves it one place, outside a drag', () => {
  sortable.dragging = false;
  const onMove = vi.fn();
  render(view(onMove));
  fireEvent.keyDown(screen.getByRole('button', { name: 'Mover Brisa' }), { key: 'ArrowUp' });
  expect(onMove).toHaveBeenCalledWith('b', null);
});

it('an arrow key does nothing while a keyboard drag is running', () => {
  sortable.dragging = true;
  const onMove = vi.fn();
  render(view(onMove));
  fireEvent.keyDown(screen.getByRole('button', { name: 'Mover Brisa' }), { key: 'ArrowUp' });
  expect(onMove).not.toHaveBeenCalled();
  sortable.dragging = false;
});
```

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/setlists/SetlistItemRow.test.tsx src/setlists/SortableItems.test.tsx`.

- [ ] **Step 3: Implementar** conforme "Comportamento". `organizing` opcional com default `false`; a classe `is-readonly` vale só quando `!organizing`. Em `SetlistItemRow` o `✕` de música removida fica no lugar do tom, como hoje.

- [ ] **Step 4: Rodar e ver passar** → PASS. `npm run typecheck` e `npm run lint` (o `listeners?.onKeyDown` tipado; se o lint reclamar, manter o cast como no snippet).

- [ ] **Step 5: Commit** → `feat(setlists): linha em leitura e organizar, alça com setas`

---

### Task 10: `SetlistPage` (modos, foco, Desfazer, erro de remoção, vazio, contador, dica, FAB, aviso de posição) e remoção de `PadMini`

**Files:**
- Modify: `apps/web/src/setlists/SetlistPage.tsx`
- Modify: `apps/web/src/setlists/SetlistPage.test.tsx`
- Modify: `apps/web/src/setlists/SetlistPage.pad.test.tsx`
- Delete: `apps/web/src/pad/PadMini.tsx`, `apps/web/src/pad/PadMini.test.tsx` (só depois de `git grep -n "PadMini" -- apps` mostrar apenas esses arquivos e `SetlistPage*`)

**Interfaces:**
- Consumes: `UndoToast` (T5), `PlaybackBlocks` (T8), `SetlistItemRow` e `SortableItems` (T9), `RehearsalLine` com `count` (T4), `applySetlistOp` e op `insert` (T1), `songCount` (`format.ts`), `ActiveSetlist` (`useActiveSetlist`).
- Produces: a tela. Sem API nova.

**Ordem dos hooks.** Todos os hooks novos entram logo depois de `const [now] = …` e do `useEffect` de `shareNote`, **antes** da primeira linha `if (!active || …) return …`. O arquivo já segue essa regra; os hooks novos não podem depender de `shown`, `items` ou `editable` (ainda não calculados nesse ponto). Por isso `canEdit` é calculado antes dos returns, só com `active`.

```ts
type Mode = 'read' | 'organize';
type EditResult = Awaited<ReturnType<ActiveSetlist['edit']>>;   // import type { ActiveSetlist } de './useActiveSetlist'

const [mode, setMode] = useState<Mode>('read');
const [undo, setUndo] = useState<{ id: number; item: SetlistItem; afterItemId: string | null; message: string } | null>(null);
const undoSeq = useRef(0);
const [removeFailure, setRemoveFailure] = useState<{ itemId: string; afterItemId: string | null } | null>(null);
const [announce, setAnnounce] = useState('');
const titleRef = useRef<HTMLHeadingElement>(null);
const organizeRef = useRef<HTMLButtonElement>(null);
const modeRef = useRef<Mode>(mode);
const canEdit = canEditSetlist(auth) && active !== null && !active.removed;
const organizing = mode === 'organize' && canEdit;
useEffect(() => { if (!canEdit) setMode('read'); }, [canEdit]);
useEffect(() => {                       // foco ao trocar de modo; não no primeiro render
  if (modeRef.current === mode) return;
  modeRef.current = mode;
  if (mode === 'organize') titleRef.current?.focus();
  else organizeRef.current?.focus();
}, [mode]);
```

`organizing` é a variável usada no JSX depois dos returns (o `const` é calculado antes dos returns; só `items`/`shown` vêm depois).

**`run` devolve o resultado e tem opção de não reportar:**

```ts
const run = async (op: SetlistOp, report = true): Promise<EditResult> => {
  setMessage(null);
  const result = await active.edit(op);
  if (report && result !== 'ok') setMessage(RESULT_MESSAGES[result]);
  return result;
};
```

**Remover (com falha e retry):**

```ts
const removeItem = async (itemId: string, afterItemId: string | null): Promise<void> => {
  const item = items.find((i) => i.id === itemId);
  if (!item) return;
  setRemoveFailure(null);
  const result = await run({ type: 'remove', itemId }, false);
  if (result === 'ok') {
    const song = songsById.get(item.songId);
    setUndo({
      id: ++undoSeq.current,
      item,
      afterItemId,
      message: song ? `${song.title} removida` : 'Louvor removido',
    });
  } else if (result === 'error') {
    setRemoveFailure({ itemId, afterItemId });
  } else {
    setMessage(RESULT_MESSAGES[result]);
  }
};
```

- Chamada da linha: `onRemove={() => void removeItem(item.id, index > 0 ? items[index - 1]!.id : null)}`.
- Bloco de erro (acima da lista, `role="alert"`):

```tsx
{removeFailure && (
  <div role="alert" className="error-box">
    <p>Não foi possível remover.</p>
    <button type="button" className="btn" onClick={() => void removeItem(removeFailure.itemId, removeFailure.afterItemId)}>
      Tentar de novo
    </button>
  </div>
)}
```

**Desfazer:**

```ts
const undoRemove = async (): Promise<void> => {
  if (!undo) return;
  setUndo(null);
  await run({ type: 'insert', item: undo.item, afterItemId: undo.afterItemId });
};
```

**Mover e aviso de posição:**

```ts
const moveItem = async (itemId: string, afterItemId: string | null): Promise<void> => {
  const next = applySetlistOp(items, { type: 'move', itemId, afterItemId }).items;
  const result = await run({ type: 'move', itemId, afterItemId });
  if (result === 'ok') setAnnounce(`Posição ${next.findIndex((i) => i.id === itemId) + 1} de ${next.length}`);
};
```

- Região: `<p role="status" aria-live="polite" className="sr-only">{announce}</p>`.

**Cabeçalho:**
- Leitura: `Link` "Voltar" à esquerda; à direita `div.setlist-header-actions` com `button.btn.setlist-organize` "Organizar" (`ref={organizeRef}`, só `canEdit`) e o menu ⋯ (só `canEdit`, como hoje).
- Organizar: `h2.setlist-organizing-title` "Organizando" (`ref={titleRef}`, `tabIndex={-1}`) à esquerda; `button.btn.btn-primary.setlist-done` "Concluir" (`onClick={() => setMode('read')}`) à direita. Sem Voltar, sem ⋯.

**Corpo, nesta ordem:** cabeçalho; sobretítulo; `h1`; `<RehearsalLine rehearsalAt={shown.rehearsalAt} now={now} clock count={songCount(shown)} />` (contagem nos dois modos); `{!organizing && <PlaybackBlocks />}`; aviso de removido; `UpdateBanner` (nos dois modos); erro de remoção; erro de `message` como `<div role="alert" className="error-box">`; lista; vazio; dica; botão de adicionar; compartilhar (só leitura e não removido); aviso de posição; `UndoToast`.

**Lista:**

```tsx
{items.length === 0 ? (
  <div className="empty-card">
    {canEdit ? (
      <>
        <p className="setlist-empty-title">Nenhum louvor ainda</p>
        <p>Toque em Adicionar para montar o repertório</p>
      </>
    ) : (
      <p className="setlist-empty-title">O repertório ainda não foi montado</p>
    )}
  </div>
) : (
  <SortableItems
    items={items}
    editable={organizing}
    titles={new Map(items.map((i) => [i.id, songsById.get(i.songId)?.title ?? 'Música removida']))}
    onMove={(itemId, afterItemId) => void moveItem(itemId, afterItemId)}
    renderRow={(item, index, drag) => (
      <SetlistItemRow
        key={item.id}
        setlistId={active.id}
        item={item}
        song={songsById.get(item.songId)}
        position={index + 1}
        editable={canEdit}
        organizing={organizing}
        onRemove={() => void removeItem(item.id, index > 0 ? items[index - 1]!.id : null)}
        onPickKey={() => setPickingKeyOf(item.id)}
        drag={drag}
      />
    )}
  />
)}
```

- Dica (`p.setlist-hint`): leitura e `canEdit` → "Toque na música para abrir · no tom para mudar"; leitura e membro → "Toque na música para abrir"; organizar → "Segure e arraste pelos pontinhos para mudar a ordem".
- Adicionar: organizar e `canEdit` → `button.setlist-add-card` "＋ Adicionar louvor" (`setDialog('add')`). Leitura e `canEdit` → o FAB `.fab.setlist-fab` "＋ Adicionar", como hoje. Membro: nada.
- Toast: `{undo && canEdit && <UndoToast key={undo.id} message={undo.message} actionLabel="Desfazer" onAction={() => void undoRemove()} onExpire={() => setUndo(null)} />}`.
- A nota "Somente leitura · só admins editam o repertório" e o `p.setlist-count` saem.

**Testes** (`SetlistPage.test.tsx`). Helper no topo do arquivo: `const organize = () => fireEvent.click(screen.getByRole('button', { name: 'Organizar' }));`.

Casos novos:

```tsx
it('membro abre em leitura: sem Organizar, sem FAB, com link', () => { /* authStateFor('member'): queryByRole Organizar e ＋ Adicionar null; link 'Sonda-me' */ });
it('admin abre em leitura: Organizar visível, sem Remover', () => { /* ... */ });
it('Organizar põe o foco no título; Concluir devolve o foco a "Organizar"', () => {
  organize();
  expect(screen.getByRole('heading', { name: 'Organizando' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Concluir' }));
  expect(screen.getByRole('button', { name: 'Organizar' })).toHaveFocus();
});
it('Remover grava na hora e mostra "<título> removida" com Desfazer', async () => {
  organize();
  fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
  const toast = (await screen.findByText('Sonda-me removida')).closest('[role="status"]') as HTMLElement;
  expect(within(toast).getByRole('button', { name: 'Desfazer' })).toBeInTheDocument();
  expect(api.applyOp).toHaveBeenCalledWith('r1', { type: 'remove', itemId: 'b' });
});
it('Desfazer chama insert com o mesmo item e o vizinho anterior', async () => {
  organize();
  fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
  expect(api.applyOp).toHaveBeenLastCalledWith('r1', { type: 'insert', item: b, afterItemId: 'a' });
});
it('Desfazer de um item que estava no início usa afterItemId null', async () => { /* remove 'a'; insert afterItemId null */ });
it('falha ao remover: "Não foi possível remover." com "Tentar de novo"; tentar de novo reexecuta a remoção', async () => {
  // applyOp rejeita uma vez com erro genérico (não SetlistGoneError)
  organize();
  fireEvent.click(screen.getByRole('button', { name: 'Remover Sonda-me' }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent('Não foi possível remover.');
  fireEvent.click(within(alert).getByRole('button', { name: 'Tentar de novo' }));
  await waitFor(() => expect(api.applyOp).toHaveBeenCalledTimes(2));
});
it('Mover com ↓ anuncia a nova posição', async () => {
  organize();
  fireEvent.keyDown(screen.getByRole('button', { name: 'Mover Sonda-me' }), { key: 'ArrowDown' });
  expect(await screen.findByText('Posição 2 de 3')).toBeInTheDocument();
});
it('quem perde a permissão sai do modo organizar', () => { /* rerender com authStateFor('member'): sem Concluir */ });
it('vazio: editor vê "Nenhum louvor ainda"; membro vê "O repertório ainda não foi montado"', () => { /* items: [] */ });
it('contador "2 louvores" aparece para todos, sem nota "Somente leitura"', () => {
  expect(screen.getByText('2 louvores')).toBeInTheDocument();
  expect(screen.queryByText(/Somente leitura/)).toBeNull();
});
```

`findByRole('status')` não é usado: há vários `status` na tela (aviso de posição, toast, compartilhar). Usar `findByText` e `closest`.

Casos antigos a atualizar:
- Chamar `organize()` antes de "Remover X", "Mover X" (era "Arrastar X") e "Adicionar louvor" (agora na organização). Trecho dos testes de remoção e de reordenação, ~linhas 200–208; o caso de ~214 (`Remover Sonda-me`) e o de ~247 e ~328 que usam o modo de edição.
- Os testes da contagem e da nota: ~685–720 e ~737 são reescritos: `.setlist-count` e "Somente leitura" saem; a contagem vira `getByText('2 louvores')` para todos (membro e admin), e o texto vazio muda para o novo.
- "Nenhum louvor neste repertório ainda." → "Nenhum louvor ainda".
- `git grep -n "Arrastar \|Somente leitura\|setlist-count\|neste repertório ainda" -- apps e2e` deve voltar vazio.

`SetlistPage.pad.test.tsx` (linhas ~54–63) reescritos:

```tsx
it('shows the pad block right under the title and the rehearsal line', () => {
  mount(pad);
  const blocks = document.querySelector('.playback-blocks') as HTMLElement;
  expect(blocks).not.toBeNull();
  expect(blocks.previousElementSibling).toHaveClass('rehearsal-line');
  expect(within(blocks).getByRole('button', { name: 'Pad G' })).toBeInTheDocument();
  expect(within(blocks).getByRole('button', { name: 'Parar pad' })).toBeInTheDocument();
});

it('does not show it without a provider', () => {
  mount(null);
  expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Parar pad' })).not.toBeInTheDocument();
});
```

Deletar `PadMini.tsx` e `PadMini.test.tsx`.

- [ ] **Step 1: Escrever os testes que falham** (casos acima; `SetlistPage.test.tsx` e `SetlistPage.pad.test.tsx`).

- [ ] **Step 2: Rodar e ver falhar** → `npm test -w apps/web -- src/setlists/SetlistPage`.

- [ ] **Step 3: Implementar** conforme as seções acima e remover `PadMini`.

- [ ] **Step 4: Rodar e ver passar** → `npm test -w apps/web -- src/setlists src/pad src/ui` PASS; `npm run typecheck`; `git grep -n "PadMini\|pad-mini\|Arrastar \|Somente leitura\|setlist-count" -- apps e2e` vazio.

- [ ] **Step 5: Commit** → `feat(setlists): modos leitura e organizar na tela do repertório`

---

### Task 11: E2E (Playwright, roda no CI)

**Files:**
- Modify: `e2e/setlists.spec.ts`
- Modify: `e2e/pad.spec.ts`

**Interfaces:** consome os rótulos da T10. `seedThree(tag)` devolve três `SeededSong`; `seedSetlist(date, label, items, opts?)`; `registerVisitor`, `promoteToMember`, `signInWithPopup`, `expectRole`, `LABEL`, `rowFor`, `rowTitles`, `rows`, `REHEARSAL_TEXT`, `rehearsal` já existem no arquivo.

**Helper `moveItem` (linha ~71 de `setlists.spec.ts`)** passa a usar as setas da alça (não mais Space). Quem chama precisa estar em Organizar:

```ts
const organize = (page: Page) => page.getByRole('button', { name: 'Organizar' }).click();

async function moveItem(page: Page, title: string, direction: 'up' | 'down', steps = 1) {
  const handle = rowFor(page, title).getByRole('button', { name: `Mover ${title}` });
  await handle.focus();
  for (let i = 0; i < steps; i++) {
    await handle.press(direction === 'up' ? 'ArrowUp' : 'ArrowDown');
  }
}
```

**Ajustes nos casos antigos de `setlists.spec.ts`:**
- "admin builds a setlist" (linha ~243): `expect(page.getByText('Nenhum louvor neste repertório ainda.'))` → `getByText('Nenhum louvor ainda')` e `getByText('Toque em Adicionar para montar o repertório')`. O "＋ Adicionar" de leitura continua. Antes de `moveItem(...)` (~linha 275) chamar `await organize(page)`; depois do reordenar, `Concluir` antes de trocar o tom. O tom ("Tom C, alterar") funciona em leitura para quem edita, sem mudança.
- Membro (linhas ~757–769): o teste vira "membro vê a hora em muted e a contagem, sem Organizar nem ＋ Adicionar". `expect(page.getByText(/Somente leitura/))` sai. `expect(rehearsal(page)).toHaveText(REHEARSAL_TEXT)` vira `toContainText(REHEARSAL_TEXT)`, porque a contagem agora está na mesma linha.
- Todos os `rehearsal(page)).toHaveText(/^Ensaio .* às 18h30$/)` (linhas ~692–713 e ~757) passam a `toContainText(/Ensaio .* às 18h30/)`. A linha agora termina com a contagem.
- "quem edita: tom e ✕ fazem a função" (linha ~1008): `Remover` só existe em Organizar; adicionar `await organize(page)` antes do clique em `Remover ${songs[1].title}`.
- "reordenar com o mouse na alça" (linha ~1041): `Arrastar` → `Mover`; `await organize(page)` antes.
- "reordenar pelo teclado na alça" (linha ~1029): troca de `moveItem` (novo helper) sem mais ajustes além de `organize(page)`.

**`e2e/pad.spec.ts`:**
- Linha 142: `await expect(page.getByText('Pad D tocando')).toBeVisible();` → `await expect(page.getByRole('button', { name: 'Pad D', exact: true })).toBeVisible();`
- Linhas 143–144: `page.getByRole('button', { name: 'Parar', exact: true })` → `page.getByRole('button', { name: 'Parar pad' })`; e `expect(page.getByText('Pad D tocando')).toHaveCount(0)` → `expect(page.getByRole('button', { name: 'Pad D', exact: true })).toHaveCount(0)`.
- Linha 160: `expect(page.locator('.pad-mini')).toHaveCount(1)` → `expect(page.locator('.playback-blocks')).toHaveCount(1)`.
- Linha 161: `expect(page.getByText(/Pad .* tocando/)).toHaveCount(1)` → `expect(page.getByRole('button', { name: /^Pad / })).toHaveCount(1)`.
- O nome do teste "...shows the compact control" → "...shows the blocks".

**Casos novos** (`setlists.spec.ts`; `lettersTag` e `todayInSaoPaulo` já importados):

```ts
test('membro abre em leitura: sem Organizar nem ＋ Adicionar, com a contagem e o link', async ({ page, browser }, testInfo) => {
  const tag = lettersTag();
  const songs = await seedThree(tag);
  const id = await seedSetlist(todayInSaoPaulo(), `Culto ${tag}`, [
    { songId: songs[0]!.id, key: 'C' },
    { songId: songs[1]!.id, key: 'C' },
  ]);
  const member = await registerVisitor(`membro-modos-${tag}`);
  await promoteToMember(browser, testInfo, member);
  await signInWithPopup(page, member);
  await expectRole(page, LABEL.member);
  await page.goto(`/repertorios/${id}`);
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByText('2 louvores')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Organizar' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '＋ Adicionar' })).toHaveCount(0);
  await expect(rowFor(page, songs[0]!.title).getByRole('link')).toBeVisible();
});

test('admin organiza: remove, desfaz, reordena pelo teclado e conclui; a ordem sobrevive a recarregar', async ({ page }) => {
  const tag = lettersTag();
  const songs = await seedThree(tag);
  const [s0, s1, s2] = songs as [SeededSong, SeededSong, SeededSong];
  const id = await seedSetlist(
    todayInSaoPaulo(),
    `Culto ${tag}`,
    songs.map((s) => ({ songId: s.id, key: 'C' as const })),
  );
  await signInAs(page, 'admin');
  await page.goto(`/repertorios/${id}`);
  await expect(rows(page)).toHaveCount(3);

  await organize(page);
  await expect(page.getByRole('heading', { name: 'Organizando' })).toBeFocused();
  await page.getByRole('button', { name: `Remover ${s1.title}` }).click();
  await expect(rowTitles(page)).toHaveText([s0.title, s2.title]);
  const toast = page.getByText(`${s1.title} removida`).locator('xpath=ancestor::*[@role="status"][1]');
  await toast.getByRole('button', { name: 'Desfazer' }).click();
  await expect(rowTitles(page)).toHaveText([s0.title, s1.title, s2.title]);

  await moveItem(page, s2.title, 'up');
  await expect(rowTitles(page)).toHaveText([s0.title, s2.title, s1.title]);

  await page.getByRole('button', { name: 'Concluir' }).click();
  await expect(page.getByRole('button', { name: 'Organizar' })).toBeFocused();
  await expect(page.getByRole('button', { name: /^Remover / })).toHaveCount(0);

  await page.reload();
  await expect(rowTitles(page)).toHaveText([s0.title, s2.title, s1.title]);
});
```

Observação: `seedThree` devolve `SeededSong[]` (o arquivo já tipa `SeededSong`). `page.getByRole('status')` tem vários elementos; por isso o `toast` é achado pelo texto e pelo ancestral com `role="status"`.

`e2e/pad.spec.ts` (caso novo):

```ts
test('pad tocando vira bloco no repertório; "Parar pad" encerra só o pad', async ({ page }) => {
  const tag = lettersTag();
  const aurora = await seedSong(`Aurora ${tag}`, `Cantor Teste ${tag}`, [{ key: 'C' }]);
  const id = await seedSetlist(todayInSaoPaulo(), 'Culto', [{ songId: aurora.id, key: 'C' }]);
  await signInAs(page, 'admin');
  await page.goto(`/repertorios/${id}`);
  await page.locator('li.setlist-item', { hasText: aurora.title }).getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(aurora.title);
  await expectPdfRendered(page);
  await padButton(page).click();
  await expect(padButton(page)).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Voltar' }).click();
  await expect(page).toHaveURL(new RegExp(`/repertorios/${id}$`));
  await expect(page.getByRole('button', { name: 'Pad C', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Parar pad' }).click();
  await expect(page.getByRole('button', { name: 'Parar pad' })).toHaveCount(0);
  await expect(page.locator('.playback-blocks')).toHaveCount(0);
});
```

Em todo caso novo: o teste de 360 px existente continua; acrescentar, quando couber, `expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)` com a tela em Organizar.

- [ ] **Step 1: Escrever os casos novos e os ajustes** (falham antes da T10; por isso T11 roda depois dela).

- [ ] **Step 2: Verificação local**: `npx playwright test e2e/setlists.spec.ts e2e/pad.spec.ts --list` (lista os casos sem subir o emulador). O E2E completo roda no CI no head do PR.

- [ ] **Step 3: Commit** → `test(e2e): repertório com modos, Desfazer e blocos de reprodução`

---

## Verificação (fim da entrega)

```bash
npm test -w apps/web
npm run lint
npm run typecheck
npm run build
npm run test:harness
git grep -n "Arrastar \|PadMini\|pad-mini\|Somente leitura\|setlist-count\|neste repertório ainda" -- apps e2e
```

Esperado: tudo verde; o `git grep` sem resultados. `npm run test:rules` não é necessário (Rules e Functions não mudam). E2E verde no CI no head do PR.

Checklist do PR (não é tarefa de código):
- `docs/sistema.md` ≤ 301 linhas.
- Paper: 12g a 12k existem; 12l (estados), 12m (membro) e L20 (claro) pendentes com o designer. Se faltar, o PR escreve "Paper pendente: <o que>".
- Teste no celular obrigatório: arraste com toque, faixa de volume, áudio, aviso com Desfazer (etiqueta `teste-celular-ok` pela pessoa).

## Pontos a confirmar

1. **Metrônomo:** `metronome.toggle()` para em `loading` e em `playing`. Conferir em `apps/web/src/metronome/useMetronome.ts`; se não couber, registrar no PR.
2. **Ícone do pad na faixa de volume:** reaproveitar o que `PadPage.tsx` já usa; se não houver ícone exportado, usar o mesmo SVG dali.
3. **Remoção de `PadMini`:** a issue cita "PadMini/bloco"; este plano substitui o componente por `PlaybackBlocks`. Registrar no PR.
4. **Desfazer quando o vizinho sumiu:** volta ao início (limite aceito da issue).
