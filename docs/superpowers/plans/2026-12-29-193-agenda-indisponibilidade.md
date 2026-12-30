# Minha indisponibilidade (#193) · Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Goal:** tela "Minha indisponibilidade" em `/agenda/indisponibilidade`, para qualquer membro autenticado, para registrar e remover as próprias datas em que não pode se apresentar. Sem teste no celular.

**Architecture:** rota dentro do grupo `<RequireAccess>` (como `/busca`, `/pad`, `/mais`), **sem** `RequireRole`, fora do `activeNavTab` (sem BottomNav). Leitura com `query(... where('memberId', '==', uid))`; escrita direta no Firestore pela `agendaApi` já existente, estendida com três métodos (D2). Sem Cloud Function. As Rules de `unavailability` já estão mergeadas na #191; nenhuma Rule nova. Sem entrada de navegação (nasce na #194, como na #192).

**Tech Stack:** React e TypeScript strict em `apps/web`, react-router, SDK modular do Firestore, Vitest + React Testing Library (jsdom), Playwright (E2E com emuladores, roda no CI).

**Spec:** issue #193 (Parte de #183), Análise Agêntica da #183, especificação de design aprovada (product-owner + designer, sem Paper: MCP indisponível), plano base `docs/superpowers/plans/2026-12-29-191-agenda-dados-rules.md` e plano da entrega anterior `docs/superpowers/plans/2026-12-29-192-agenda-funcoes.md` (já na develop, como #206).

---

## Estado do código (lido em 29/12/2026, HEAD `fc572ae`)

| O que a especificação assume | O que o código tem | Consequência |
| --- | --- | --- |
| Tipo `Unavailability` | Já existe em `apps/web/src/agenda/types.ts` (`id`, `memberId`, `date`, `reason?`, `createdAt`, `createdBy`) | Reusar; nenhuma mudança no tipo |
| `AgendaApi` recebe os novos métodos | Interface com 5 métodos da #192 (`listRoles`, `listMembers`, `createRole`, `deleteRole`, `setMemberRoles`). Os fakes dos testes usam `as unknown as AgendaApi`, então acrescentar métodos não quebra o typecheck | **Decisão D2**: estender a mesma interface |
| Rules de `unavailability` | `read`: qualquer membro do ministério. `create`: só a própria pessoa (`memberId == uid`, `createdBy == memberId`, id `memberId_date`, `reason` até 120, `createdAt == request.time`). `update`: `false`. `delete`: só o dono (`resource.data.memberId == uid`) | Sem Rule nova. Ver achado sobre leitura em "Review Focus" |
| Rota aberta a qualquer membro | `/busca`, `/pad`, `/mais` ficam dentro de `<RequireAccess>` sem `RequireRole`. `/pessoas` e `/agenda/funcoes` estão em `<RequireRole when="ministryAdmin" />` | **Decisão D9**: nova rota no grupo `RequireAccess`, depois de `/mais` |
| Helper de data "sáb" / dia abreviado | `setlists/dates.ts` tem `WEEKDAYS` por extenso; `setlists/format.ts` tem `weekdayOf` por extenso e `shortDate` sem ano. **Nenhum helper abreviado** | **Decisão D3**: helper novo em `agenda/unavailability.ts` |
| Exemplo da especificação "sáb · 21/12/2026" | 21/12/2026 cai numa **segunda-feira** (verificado: `seg 21/12/2026`) | **Decisão D3**: o helper calcula o dia; o exemplo da spec fica para o product-owner corrigir |
| Ícone de lixeira em `menuIcons.tsx` | `menuIcons.tsx` tem `CHEVRON`, `MenuIcon` e `GearIcon`. A lixeira está **inline** em `FuncoesPage.tsx` | **Decisão D5**: extrair `TrashIcon` |
| Classes CSS | Existem: `.funcao-add`, `.funcao-list`, `.funcao-row`, `.funcao-row-name`, `.funcao-trash` (em `ui/redesign-agenda.css`); `.input[readonly]` (em `ui/redesign-forms.css`); `.sheet*`, `.sheet-actions-primary`, `.skeleton-title`, `.skeleton-avatar`, `.skeleton-line`, `.empty-card`, `.error-box`, `.field-error`, `.section-eyebrow`, `.back` | Reusar. Novas só `.indisp-row-text` e `.indisp-reason` (T3) |
| Índice para a consulta do membro | Consulta com um único `where ==` | Índice automático de campo único; `firestore.indexes.json` **não muda** |
| `docs/sistema.md` | 300 linhas, no alvo de até cerca de 300 (AGENTS) | T10 precisa enxugar para acomodar a tela nova |
| Helpers de teste | `apps/web/src/test/authState.ts`, `viewer/useFocusTrap.ts`, `viewer/ConfirmDialog.tsx` (não usado aqui), `ui/initials.ts` | Reusar |

---

## Decisões do tech-lead

Defaults escolhidos para não parar a entrega. Quem decide pode trocar antes do PR sair de rascunho.

- **D1: ponto de entrada.** Sem entrada visível, como na #192 (D1). A tela abre pela URL `/agenda/indisponibilidade`, e o E2E também. A engrenagem/entrada da raiz Agenda nasce na #194.
- **D2: interface.** Três métodos novos na mesma `AgendaApi` (`listUnavailability`, `createUnavailability`, `deleteUnavailability`), em vez de uma API separada. O `createUnavailability` recebe o `id` pronto, igual ao `createRole` da #192, para que a API não dependa do helper de id (isso deixa T1 e T2 em paralelo). O mock de `firebase/firestore` em `agendaApi.test.ts` ganha `query` e `where`.
- **D3: rótulo da data.** Helper novo `formatUnavailabilityDate` em `agenda/unavailability.ts`: dia abreviado calculado a partir da data (`dom, seg, ter, qua, qui, sex, sáb`), sem `Intl`, para não depender de variação de ICU entre navegadores (algumas engines põem ponto em "sáb."). Formato `seg · 21/12/2026`. **Achado:** o exemplo da especificação ("sáb · 21/12/2026") tem o dia da semana errado; 21/12/2026 é segunda. O código segue o calendário.
- **D4: leitura só da própria pessoa.** A query filtra `memberId == uid`, então a tela não baixa as indisponibilidades dos outros, embora a Rule permitisse. A API ordena por data com `a.date.localeCompare(b.date)`; `YYYY-MM-DD` ordena corretamente como texto.
- **D5: ícone de lixeira.** Extrair o SVG de `FuncoesPage.tsx` para `TrashIcon` em `ui/menuIcons.tsx`, sem mudar atributos, e trocar o uso em `FuncoesPage`. Assim há um único ícone de lixeira. Custo: T4 toca um arquivo da #192, coberto pelos testes dela.
- **D6: motivo.** Gravado aparado (`trim()`). Motivo vazio **não** grava a chave `reason` (a Rule aceita string vazia, mas o documento fica sem o campo que a especificação chama de opcional). O limite de 120 conta code points, como o `size()` da Rule, e não unidades UTF-16 do JavaScript.
- **D7: datas passadas.** Permitidas. A especificação não proíbe e a lista mostra passadas e futuras. Se o product-owner quiser bloquear, é uma linha em `checkUnavailabilityDate`.
- **D8: duplicata.** Igual à #192 (D4). Primeiro checagem local contra as datas já carregadas (`takenDates`). Se o servidor negar com `permission-denied` (o doc já existe e `update` é negado), a mesma mensagem vai para o campo Data. **Risco residual:** qualquer outra negação (por exemplo, a pessoa perder vínculo com o ministério) também aparece como duplicata. Aceito, porque a validação local já cobre data, motivo e `memberId == uid`, e o caso de perda de vínculo é raro.
- **D9: rota.** Dentro de `<RequireAccess>`, depois de `/mais`, sem `RequireRole`. Não entra em `activeNavTab`; a guarda é o teste T5.
- **D10: classes.** Reusa `.funcao-add`, `.funcao-list`, `.funcao-row`, `.funcao-row-name` e `.funcao-trash`, como a especificação pede. Acrescenta `.indisp-row-text` (coluna de duas linhas) e `.indisp-reason` (segunda linha em `--color-muted`). O prefixo `funcao-` fica numa tela que não é de Funções; é o que a especificação pede. Se o designer quiser renomear, é um passo separado.
- **D11: Paper.** MCP indisponível. O PR registra "Paper pendente: Minha indisponibilidade (lista, Nova indisponibilidade, remoção, erros)".
- **D12: nome de quem registra.** `memberName = user.displayName ?? user.email ?? 'Você'`. O tipo de `user` em `useAuth` é conferido no T8, Step 3.

---

## Interfaces (contratos)

**Firestore** (Rules da #191, sem mudança):

- `ministries/{mid}/unavailability/{memberId}_{date}`: criar com exatamente `{ memberId, date, createdBy: memberId, createdAt: serverTimestamp() }`, mais `reason` (1 a 120 caracteres) só quando houver texto. `date` em `YYYY-MM-DD`. Sem update. Apagar só o dono.
- Leitura: `where('memberId', '==', uid)`; a Rule de leitura é `isMemberOf(mid)`.

**`apps/web/src/agenda/unavailability.ts`** (funções puras, T1):

```ts
export const UNAVAILABILITY_REASON_MAX = 120;
export function unavailabilityId(memberId: string, date: string): string;
export type UnavailabilityDateError = 'empty' | 'invalid';
export function checkUnavailabilityDate(date: string): UnavailabilityDateError | null;
export function checkReason(reason: string): 'too-long' | null;
export function formatUnavailabilityDate(date: string): string;
```

**`apps/web/src/agenda/agendaApi.ts`** (T2, mesma interface):

```ts
export interface AgendaApi {
  // ... métodos da #192 ...
  listUnavailability(ministryId: string, memberId: string): Promise<Unavailability[]>;
  createUnavailability(
    ministryId: string,
    input: { id: string; memberId: string; date: string; reason?: string },
  ): Promise<void>;
  deleteUnavailability(ministryId: string, id: string): Promise<void>;
}
```

**Componentes** (em `apps/web/src/agenda/`):

- `NovaIndisponibilidadeSheet({ api, ministryId, memberId, memberName, takenDates, returnTo, onClose, onCreated(item) })` (T6).
- `IndisponibilidadePage({ api, ministryId, memberId, memberName, backTo = '/' })` (T7).
- `IndisponibilidadeRoute({ services })`: lê `useAuth()`, cria a API com `useMemo`, renderiza a página com `key={ministry.id}` (T8).

**`apps/web/src/ui/menuIcons.tsx`** (T4): `TrashIcon()`, lixeira de 18 px, `strokeWidth="2"` (copiado do SVG de `FuncoesPage.tsx`, sem mudança visual), `aria-hidden`.

**Rota** (`apps/web/src/App.tsx`, T8): dentro de `<Route element={<RequireAccess ... />}>`, grupo com `/busca`, `/pad`, `/mais`:
`<Route path="/agenda/indisponibilidade" element={<IndisponibilidadeRoute services={services} />} />`.

**Erros do SDK** sobem como vêm. A tela traduz; nenhuma mensagem crua chega à pessoa.

---

## Grupos e ordem

| Grupo | Tarefas | Dono sugerido | Arquivos (sem sobreposição dentro do grupo) |
| --- | --- | --- | --- |
| 1 (paralelo) | T1, T2, T3, T4, T5 | frontend-dev (Haiku, low) | `agenda/unavailability*`; `agenda/agendaApi*`; `ui/redesign-agenda*`; `ui/menuIcons*`, `agenda/FuncoesPage.tsx`; `ui/navTabs.test.ts` |
| 2 (depende de T1 e T2) | T6 | frontend-dev | `agenda/NovaIndisponibilidadeSheet*` |
| 3 (depende de T1, T2, T3, T4 e T6) | T7 | frontend-dev | `agenda/IndisponibilidadePage*` |
| 4 (depende de T7) | T8 | frontend-dev | `agenda/IndisponibilidadeRoute.tsx`, `App.tsx`, `App.indisponibilidade.test.tsx` |
| 5 (paralelo; depende de T8) | T9, T10 | qa (E2E); frontend-dev (docs) | `e2e/indisponibilidade.spec.ts`; `docs/sistema.md`, `docs/design-system.md` |
| 6 (série) | T11 | orquestrador | nenhum arquivo: verificação, PR |

- Arquivos compartilhados: `FuncoesPage.tsx` só em T4; `menuIcons.tsx` só em T4; `navTabs.test.ts` só em T5; `App.tsx` só em T8. Nenhum outro grupo mexe neles.
- Um commit por tarefa, com `git add` só dos arquivos da tarefa. Mensagens em inglês, Conventional Commits, com `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Cada tarefa passa pelo `code-reviewer` (Haiku, high) antes da próxima da mesma série.

## Review Focus

1. **Contrato das Rules de `unavailability`.** A criação grava exatamente `memberId`, `date`, `createdBy` (igual a `memberId`) e `createdAt: serverTimestamp()`, mais `reason` só quando houver texto. O `id` é `memberId_date`. Outra chave, `createdBy` de outra pessoa ou `createdAt` do cliente leva `permission-denied`. Teste: T2.
2. **Duplicata nos dois lados.** Cliente antes (`takenDates`), servidor depois (`permission-denied` no `setDoc`). Ambos viram o mesmo texto no campo Data, nunca alerta de página. Testes: T6.
3. **Leitura e remoção só da própria pessoa.** A query tem `where('memberId', '==', uid)`; a remoção usa o id do próprio item. Testes: T2 (`where`) e T7 (remoção).
4. **Rota fora de `RequireRole`.** Membro comum chega à tela; a barra inferior não aparece. Testes: T5 e T8.
5. **Datas sem deslocamento de fuso.** `YYYY-MM-DD` é tratado como texto e como `Date.UTC`, sem `new Date('YYYY-MM-DD')` com fuso local. Teste: T1.
6. **Nada de Rule nova, índice novo ou Cloud Function.** Se algum teste pedir uma, parar e voltar ao orquestrador.
7. **Achado para a Rules (não bloqueia):** `allow read: if isMemberOf(mid)` em `unavailability` deixa qualquer membro ler, pelo SDK, as indisponibilidades dos outros. A tela só mostra a própria. Correção na issue #207 (follow-up já aberto; decisão da pessoa: resolver à parte, não nesta entrega).

---

### T1: funções puras de data, motivo e id (`agenda/unavailability.ts`)

**Files:**
- Create: `apps/web/src/agenda/unavailability.ts`
- Create: `apps/web/src/agenda/unavailability.test.ts`

**Interfaces:**
- Consumes: nada (sem dependência de outras tarefas).
- Produces: `unavailabilityId`, `checkUnavailabilityDate`, `checkReason`, `formatUnavailabilityDate`, `UNAVAILABILITY_REASON_MAX`. Usados por T6 e T7. T2 não usa: a API recebe o id pronto (D2).

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/unavailability.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  checkReason,
  checkUnavailabilityDate,
  formatUnavailabilityDate,
  unavailabilityId,
} from './unavailability';

describe('unavailabilityId', () => {
  it('monta o id que a Rule confere: memberId_date', () => {
    expect(unavailabilityId('ana', '2026-12-21')).toBe('ana_2026-12-21');
  });
});

describe('checkUnavailabilityDate', () => {
  it('acusa data vazia e formato fora de YYYY-MM-DD', () => {
    expect(checkUnavailabilityDate('')).toBe('empty');
    expect(checkUnavailabilityDate('21/12/2026')).toBe('invalid');
  });

  it('aceita YYYY-MM-DD', () => {
    expect(checkUnavailabilityDate('2026-12-21')).toBeNull();
  });
});

describe('checkReason', () => {
  it('aceita até 120 caracteres depois de aparar espaços', () => {
    expect(checkReason(`  ${'a'.repeat(120)}  `)).toBeNull();
  });

  it('acusa mais de 120 caracteres', () => {
    expect(checkReason('a'.repeat(121))).toBe('too-long');
  });

  it('conta code points como a Rule (size()), não unidades UTF-16', () => {
    expect(checkReason('😀'.repeat(120))).toBeNull();
    expect(checkReason('😀'.repeat(121))).toBe('too-long');
  });
});

describe('formatUnavailabilityDate', () => {
  it('mostra o dia da semana abreviado calculado, depois dd/mm/aaaa', () => {
    expect(formatUnavailabilityDate('2026-12-21')).toBe('seg · 21/12/2026');
    expect(formatUnavailabilityDate('2026-12-26')).toBe('sáb · 26/12/2026');
    expect(formatUnavailabilityDate('2026-01-01')).toBe('qui · 01/01/2026');
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- agenda/unavailability`
Expected: falha de importação (`./unavailability` ainda não existe).

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/unavailability.ts`:

```ts
/** Mesmo limite da Rule `data.reason.size() <= 120`. */
export const UNAVAILABILITY_REASON_MAX = 120;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Abreviações fixas (não `Intl`), para o rótulo não variar entre navegadores. */
const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const;

/** Id do documento: `memberId_date`, o mesmo que a Rule confere. */
export function unavailabilityId(memberId: string, date: string): string {
  return `${memberId}_${date}`;
}

export type UnavailabilityDateError = 'empty' | 'invalid';

export function checkUnavailabilityDate(date: string): UnavailabilityDateError | null {
  if (date === '') return 'empty';
  return DATE_RE.test(date) ? null : 'invalid';
}

/** Conta code points (como `size()` na Rule), depois de aparar espaços. */
export function checkReason(reason: string): 'too-long' | null {
  return Array.from(reason.trim()).length > UNAVAILABILITY_REASON_MAX ? 'too-long' : null;
}

/** `YYYY-MM-DD` → `seg · 21/12/2026`. Dia da semana por `Date.UTC`, sem fuso local. */
export function formatUnavailabilityDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  const dd = String(d).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  return `${WEEKDAYS_SHORT[weekday]} · ${dd}/${mm}/${y}`;
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- agenda/unavailability`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/unavailability.ts apps/web/src/agenda/unavailability.test.ts
git commit -m "feat(agenda): id, validação e rótulo de indisponibilidade" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T2: API de indisponibilidade (`agenda/agendaApi.ts`)

**Files:**
- Modify: `apps/web/src/agenda/agendaApi.ts` (três métodos novos na interface e na implementação)
- Modify: `apps/web/src/agenda/agendaApi.test.ts` (mock de `query` e `where`; casos novos)

**Interfaces:**
- Consumes: `Unavailability` de `types.ts`.
- Produces: `listUnavailability`, `createUnavailability`, `deleteUnavailability` em `AgendaApi`. Usados por T6 e T7.

- [ ] **Step 1: Escrever o teste que falha**

Em `apps/web/src/agenda/agendaApi.test.ts`, trocar o `vi.mock('firebase/firestore', ...)` por este (acrescenta `query` e `where`, mantém o resto):

```ts
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  query: vi.fn((ref: unknown, ...constraints: unknown[]) => ({ ref, constraints })),
  where: vi.fn((field: string, op: string, value: unknown) => ({ field, op, value })),
  getDocs: vi.fn(),
  setDoc: vi.fn(async () => undefined),
  deleteDoc: vi.fn(async () => undefined),
  updateDoc: vi.fn(async () => undefined),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
}));
```

Acrescentar, dentro de `describe('createAgendaApi', ...)`:

```ts
  it('createUnavailability grava memberId, date, createdBy = memberId e createdAt do servidor', async () => {
    await api().createUnavailability('hajaluz', {
      id: 'ana_2026-12-21',
      memberId: 'ana',
      date: '2026-12-21',
      reason: 'Viagem',
    });
    expect(setDoc).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/unavailability/ana_2026-12-21' },
      {
        memberId: 'ana',
        date: '2026-12-21',
        createdBy: 'ana',
        createdAt: 'SERVER_TS',
        reason: 'Viagem',
      },
    );
  });

  it('createUnavailability sem motivo não grava a chave reason', async () => {
    await api().createUnavailability('hajaluz', {
      id: 'ana_2026-12-21',
      memberId: 'ana',
      date: '2026-12-21',
    });
    const payload = vi.mocked(setDoc).mock.calls[0]?.[1] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('reason');
  });

  it('deleteUnavailability apaga o documento pelo id', async () => {
    await api().deleteUnavailability('hajaluz', 'ana_2026-12-21');
    expect(deleteDoc).toHaveBeenCalledWith({
      path: 'ministries/hajaluz/unavailability/ana_2026-12-21',
    });
  });

  it('listUnavailability filtra por memberId e ordena por data crescente', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce(
      snap([
        { id: 'ana_2027-01-10', data: { memberId: 'ana', date: '2027-01-10', createdBy: 'ana' } },
        {
          id: 'ana_2026-12-21',
          data: { memberId: 'ana', date: '2026-12-21', reason: 'Viagem', createdBy: 'ana' },
        },
      ]),
    );
    const items = await api().listUnavailability('hajaluz', 'ana');
    expect(where).toHaveBeenCalledWith('memberId', '==', 'ana');
    expect(items.map((i) => i.date)).toEqual(['2026-12-21', '2027-01-10']);
    expect(items[0]).toMatchObject({ id: 'ana_2026-12-21', reason: 'Viagem', memberId: 'ana' });
    expect(items[1]).not.toHaveProperty('reason');
  });
```

Ajustar o import do topo do arquivo para incluir `where`:

```ts
import { deleteDoc, getDocs, setDoc, updateDoc, where } from 'firebase/firestore';
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- agenda/agendaApi`
Expected: falha nos quatro casos novos (`createUnavailability is not a function` e afins). Os casos da #192 seguem verdes.

- [ ] **Step 3: Implementar**

Em `apps/web/src/agenda/agendaApi.ts`:

Imports: acrescentar `query` e `where` ao import do `firebase/firestore`, e `Unavailability` ao import de `./types`:

```ts
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore';
import type { FirebaseServices } from '../lib/firebase';
import type { Role, Unavailability } from './types';
```

Interface `AgendaApi`: acrescentar, depois de `setMemberRoles`:

```ts
  listUnavailability(ministryId: string, memberId: string): Promise<Unavailability[]>;
  createUnavailability(
    ministryId: string,
    input: { id: string; memberId: string; date: string; reason?: string },
  ): Promise<void>;
  deleteUnavailability(ministryId: string, id: string): Promise<void>;
```

Função auxiliar, depois de `toRole`:

```ts
function toUnavailability(id: string, data: DocumentData): Unavailability {
  const reason = text(data.reason);
  return {
    id,
    memberId: text(data.memberId) ?? '',
    date: text(data.date) ?? '',
    ...(reason !== null ? { reason } : {}),
    createdAt: dateOf(data.createdAt),
    createdBy: text(data.createdBy) ?? '',
  };
}
```

Dentro de `createAgendaApi`, depois de `setMemberRoles`, acrescentar (e uma linha `const unavailabilityDoc` ao lado de `roleDoc`, se preferido; aqui fica inline):

```ts
    async listUnavailability(ministryId, memberId) {
      const q = query(
        collection(db, 'ministries', ministryId, 'unavailability'),
        where('memberId', '==', memberId),
      );
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => toUnavailability(d.id, d.data()))
        .sort((a, b) => a.date.localeCompare(b.date));
    },

    async createUnavailability(ministryId, input) {
      await setDoc(doc(db, 'ministries', ministryId, 'unavailability', input.id), {
        memberId: input.memberId,
        date: input.date,
        createdBy: input.memberId,
        createdAt: serverTimestamp(),
        ...(input.reason ? { reason: input.reason } : {}),
      });
    },

    async deleteUnavailability(ministryId, id) {
      await deleteDoc(doc(db, 'ministries', ministryId, 'unavailability', id));
    },
```

Nota: `createdBy` é o `memberId` porque a Rule exige `createdBy == memberId == request.auth.uid`. O chamador passa o uid da própria pessoa.

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- agenda/agendaApi`
Expected: todos verdes (os da #192 e os quatro novos).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/agendaApi.ts apps/web/src/agenda/agendaApi.test.ts
git commit -m "feat(agenda): API de indisponibilidade do membro (listar, registrar, remover)" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T3: CSS das linhas de indisponibilidade (`ui/redesign-agenda.css`)

**Files:**
- Modify: `apps/web/src/ui/redesign-agenda.css` (acrescentar duas classes no fim, antes do `@media` de movimento reduzido ou logo depois dele)
- Modify: `apps/web/src/ui/redesign-agenda.test.ts` (acrescentar casos)

**Interfaces:**
- Consumes: tokens existentes `--color-muted`, `--color-text`. Nenhum token novo.
- Produces: `.indisp-row-text` e `.indisp-reason`, usados por T7.

- [ ] **Step 1: Escrever o teste que falha**

Em `apps/web/src/ui/redesign-agenda.test.ts`, acrescentar dentro do `describe`:

```ts
  it('a linha de indisponibilidade empilha data e motivo em coluna, com o motivo em --color-muted', () => {
    expect(body('.indisp-row-text')).toMatch(/display:\s*flex/);
    expect(body('.indisp-row-text')).toMatch(/flex-direction:\s*column/);
    expect(body('.indisp-reason')).toMatch(/var\(--color-muted\)/);
  });
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- redesign-agenda`
Expected: o caso novo falha (`.indisp-row-text` não existe); os da #192 seguem verdes.

- [ ] **Step 3: Implementar**

Acrescentar ao fim de `apps/web/src/ui/redesign-agenda.css`, antes do bloco `@media (prefers-reduced-motion: reduce)` se ele estiver no fim (ou depois dele, indiferente):

```css
/* Indisponibilidade do membro (issue 193): linha de duas linhas, data e motivo. */
.indisp-row-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 8px 0;
}

.indisp-reason {
  color: var(--color-muted);
  font-size: 0.875rem;
  overflow-wrap: anywhere;
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- redesign-agenda`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/ui/redesign-agenda.css apps/web/src/ui/redesign-agenda.test.ts
git commit -m "style(agenda): linha de duas linhas para indisponibilidade" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T4: ícone de lixeira compartilhado (`ui/menuIcons.tsx`, `agenda/FuncoesPage.tsx`)

**Files:**
- Modify: `apps/web/src/ui/menuIcons.tsx` (acrescentar `TrashIcon`)
- Create: `apps/web/src/ui/menuIcons.test.tsx`
- Modify: `apps/web/src/agenda/FuncoesPage.tsx` (trocar o SVG inline pelo `<TrashIcon />`)

**Interfaces:**
- Consumes: nada.
- Produces: `TrashIcon`. Usado por T7.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/ui/menuIcons.test.tsx`:

```tsx
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrashIcon } from './menuIcons';

describe('TrashIcon', () => {
  it('é um SVG de 18 px escondido de leitores de tela, com traço na cor do texto', () => {
    const { container } = render(<TrashIcon />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('width')).toBe('18');
    expect(svg?.getAttribute('height')).toBe('18');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('stroke')).toBe('currentColor');
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- menuIcons`
Expected: falha (`TrashIcon` não é exportado).

- [ ] **Step 3: Implementar**

1. Em `apps/web/src/ui/menuIcons.tsx`, acrescentar ao fim um componente `TrashIcon` (lixeira de 18 px, traço 1,9, `aria-hidden="true"`, `stroke="currentColor"`) cujo corpo é o `<svg>` que hoje está inline dentro de `<button className="funcao-trash">` em `FuncoesPage.tsx` (linhas ~134–148). Copiar os atributos e os `<path>`/`<polyline>` exatos, sem mudar nada; só a envoltória `export function TrashIcon() { return (...); }` e um comentário JSDoc em pt-BR são novos.

2. Em `apps/web/src/agenda/FuncoesPage.tsx`: importar `import { TrashIcon } from '../ui/menuIcons';` e trocar o `<svg>` inline dentro do botão `.funcao-trash` por `<TrashIcon />`. Não mudar mais nada da tela.

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- menuIcons FuncoesPage`
Expected: `menuIcons` verde; `FuncoesPage` verde (regressão da #192, sem mudança de comportamento).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/ui/menuIcons.tsx apps/web/src/ui/menuIcons.test.tsx apps/web/src/agenda/FuncoesPage.tsx
git commit -m "refactor(ui): ícone de lixeira compartilhado entre Funções e Indisponibilidade" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T5: guarda de navegação (`ui/navTabs.test.ts`)

**Files:**
- Modify: `apps/web/src/ui/navTabs.test.ts`

**Interfaces:**
- Consumes: `activeNavTab` (sem mudança).

- [ ] **Step 1: Acrescentar o teste**

Dentro de `describe('activeNavTab', ...)`, acrescentar:

```ts
it('a tela Minha indisponibilidade fica sem barra inferior', () => {
  expect(activeNavTab('/agenda/indisponibilidade', '', true)).toBeNull();
});
```

- [ ] **Step 2: Rodar**

Run: `npm test -w apps/web -- navTabs`
Expected: verde na primeira execução, porque `activeNavTab` já devolve `null` fora das 5 raízes. É teste de guarda para a #194 não pôr a barra nessa rota por engano. Registrar isso no commit.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/ui/navTabs.test.ts
git commit -m "test(agenda): guarda de que Minha indisponibilidade não mostra a barra inferior" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T6: folha "Nova indisponibilidade" (`agenda/NovaIndisponibilidadeSheet.tsx`)

**Files:**
- Create: `apps/web/src/agenda/NovaIndisponibilidadeSheet.tsx`
- Create: `apps/web/src/agenda/NovaIndisponibilidadeSheet.test.tsx`

**Interfaces:**
- Consumes: `checkUnavailabilityDate`, `checkReason`, `unavailabilityId`, `UNAVAILABILITY_REASON_MAX` (T1); `AgendaApi.createUnavailability` (T2); `useFocusTrap` de `viewer/useFocusTrap.ts`; `Unavailability` de `types.ts`.
- Produces: `NovaIndisponibilidadeSheet`. Usada por T7.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/NovaIndisponibilidadeSheet.test.tsx`. Api falsa: `const api = { createUnavailability: vi.fn(async () => undefined) } as unknown as AgendaApi;`. Props de base: `ministryId: 'hajaluz'`, `memberId: 'ana'`, `memberName: 'Ana'`, `takenDates: new Set<string>()`, `onClose`/`onCreated` como `vi.fn()`. Preencher o campo com `fireEvent.change` ou `userEvent` no `input[type=date]` (`getByLabelText('Data')`). Casos (nomes exatos):

1. `'foca o campo Data ao abrir'`.
2. `'mostra Músico travado com o nome da pessoa'`: `getByLabelText('Músico')` tem `readOnly` e valor "Ana".
3. `'data vazia: erro no campo e nenhuma chamada à API'`: mensagem "Escolha a data.".
4. `'data que já tem registro: erro no campo, sem alerta de página'`: `takenDates = new Set(['2026-12-21'])`, data 2026-12-21 → "Você já registrou indisponibilidade nessa data."; `queryByRole('alert')` nulo; `createUnavailability` não chamado.
5. `'motivo com mais de 120 caracteres: erro no campo'`: `'a'.repeat(121)` → "Use até 120 caracteres.".
6. `'registra com id memberId_date e motivo aparado'`: data 2026-12-21, motivo "  Viagem  " → `createUnavailability('hajaluz', { id: 'ana_2026-12-21', memberId: 'ana', date: '2026-12-21', reason: 'Viagem' })` e `onCreated` com `{ id: 'ana_2026-12-21', memberId: 'ana', date: '2026-12-21', reason: 'Viagem', createdAt: null, createdBy: 'ana' }`.
7. `'motivo vazio: a chamada não leva a chave reason'`: `createUnavailability` recebe `{ id, memberId, date }` sem `reason`.
8. `'recusa do servidor por permission-denied vira a mesma mensagem de duplicata no campo'`: rejeita com `{ code: 'permission-denied' }` → mensagem no campo; `queryByRole('alert')` nulo.
9. `'erro que não é de permissão: alerta do sheet e a folha continua aberta'`: rejeita com `new Error('rede')` → `getByRole('alert')` com "Não foi possível registrar. Tente de novo."; diálogo presente.
10. `'Esc fecha sem registrar'`.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- NovaIndisponibilidadeSheet`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/NovaIndisponibilidadeSheet.tsx`. Casca idêntica à de `NovaFuncaoSheet.tsx` (`.sheet-scrim`, `.sheet`, `.sheet-handle`, `.sheet-title`, `.field`, `.input`, `.field-error`, `.error-box`, `.sheet-actions`, `useFocusTrap`, `busy`). Pontos que não podem faltar:

```tsx
import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi } from './agendaApi';
import {
  checkReason,
  checkUnavailabilityDate,
  unavailabilityId,
} from './unavailability';
import type { Unavailability } from './types';

export interface NovaIndisponibilidadeSheetProps {
  api: AgendaApi;
  ministryId: string;
  memberId: string;
  memberName: string;
  /** Datas que a pessoa já registrou (checagem local, antes da ida ao servidor). */
  takenDates: ReadonlySet<string>;
  returnTo?: HTMLElement | null;
  onClose: () => void;
  onCreated: (item: Unavailability) => void;
}

const MESSAGES = {
  dateEmpty: 'Escolha a data.',
  dateTaken: 'Você já registrou indisponibilidade nessa data.',
  reasonTooLong: 'Use até 120 caracteres.',
} as const;
export const CREATE_FALLBACK = 'Não foi possível registrar. Tente de novo.';

const isPermissionDenied = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === 'permission-denied';
```

Dentro do componente, o `submit`:

```tsx
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const dateProblem = checkUnavailabilityDate(date);
    if (dateProblem) {
      setDateError(MESSAGES.dateEmpty); // 'invalid' não ocorre com input type=date; a mesma mensagem serve.
      dateRef.current?.focus();
      return;
    }
    if (takenDates.has(date)) {
      setDateError(MESSAGES.dateTaken);
      dateRef.current?.focus();
      return;
    }
    if (checkReason(reason) === 'too-long') {
      setReasonError(MESSAGES.reasonTooLong);
      reasonRef.current?.focus();
      return;
    }
    setDateError(null);
    setReasonError(null);
    const id = unavailabilityId(memberId, date);
    const trimmed = reason.trim();
    const reasonPart = trimmed ? { reason: trimmed } : {};
    setBusy(true);
    setServerError(null);
    try {
      await api.createUnavailability(ministryId, { id, memberId, date, ...reasonPart });
      onCreated({ id, memberId, date, ...reasonPart, createdAt: null, createdBy: memberId });
    } catch (error) {
      setBusy(false);
      if (isPermissionDenied(error)) {
        // D8: o doc já existe e update é negado; vira duplicata no campo, não alerta de página.
        setDateError(MESSAGES.dateTaken);
      } else {
        setServerError(CREATE_FALLBACK);
      }
    }
  }
```

Campos: `Músico` é `<input id={memberNameId} className="input" value={memberName} readOnly />` com `<label htmlFor>` "Músico". `Data` é `<input id={dateId} ref={dateRef} type="date" className="input" value={date} onChange=... aria-invalid/aria-describedby disabled={busy} />` com `<label>` "Data". `Motivo (opcional)` é `<input id={reasonId} ref={reasonRef} className="input" value={reason} maxLength={...}>`: **não** usar `maxLength`, para o erro aparecer no campo, em vez de cortar a digitação. `reason` usa `aria-describedby` quando houver erro. Botões: "Cancelar" (`btn`) e "Registrar" (`btn btn-primary sheet-actions-primary`, `aria-busy`). Título: "Nova indisponibilidade".

Foco inicial: `dateRef.current?.focus()` no `useEffect` de montagem (o `Músico` é readonly e não recebe foco).

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- NovaIndisponibilidadeSheet`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/NovaIndisponibilidadeSheet.tsx apps/web/src/agenda/NovaIndisponibilidadeSheet.test.tsx
git commit -m "feat(agenda): folha Nova indisponibilidade com duplicata no campo Data" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T7: tela `IndisponibilidadePage` (`agenda/IndisponibilidadePage.tsx`)

**Files:**
- Create: `apps/web/src/agenda/IndisponibilidadePage.tsx`
- Create: `apps/web/src/agenda/IndisponibilidadePage.test.tsx`

**Interfaces:**
- Consumes: `AgendaApi` (T2); `formatUnavailabilityDate` (T1); `NovaIndisponibilidadeSheet` (T6); `TrashIcon` (T4); classes de T3.
- Produces: `IndisponibilidadePage`. Usada por T8.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/IndisponibilidadePage.test.tsx`. Renderizar dentro de `MemoryRouter` (há `Link`). Api falsa com `listUnavailability`, `createUnavailability`, `deleteUnavailability` como `vi.fn`, cast `as unknown as AgendaApi`. Props: `ministryId: 'hajaluz'`, `memberId: 'ana'`, `memberName: 'Ana'`. Casos (nomes exatos):

1. `'mostra esqueleto enquanto carrega'`: `listUnavailability` pendente; `aria-busy="true"`.
2. `'sem registros: vazio com o texto da especificação'`: "Nenhuma indisponibilidade registrada" e "Registre as datas em que você não pode se apresentar.".
3. `'lista em ordem crescente, passadas e futuras, com data e motivo'`: a API devolve itens já ordenados pela API (`2026-12-21` com motivo "Viagem", `2027-01-10` sem motivo); a página mostra "seg · 21/12/2026" antes de "dom · 10/01/2027" (ordem no DOM) e "Viagem" dentro da mesma linha.
4. `'item sem motivo não mostra segunda linha'`: o segundo item não tem `.indisp-reason`.
5. `'erro ao carregar: alerta e Tentar de novo recarrega'`: `listUnavailability` rejeita na 1ª chamada; "Tentar de novo" chama de novo e mostra a lista.
6. `'remover apaga direto, sem caixa de confirmação'`: botão "Remover indisponibilidade de seg · 21/12/2026" → `deleteUnavailability('hajaluz', 'ana_2026-12-21')`, sem `role="dialog"` na tela; a linha some.
7. `'erro ao remover: alerta inline abaixo da lista e o item continua'`: `deleteUnavailability` rejeita → `getByRole('alert')` com "Não foi possível remover. Tente de novo."; a linha continua.
8. `'+ Nova indisponibilidade abre a folha com Músico travado'`: botão "+ Nova indisponibilidade" → diálogo "Nova indisponibilidade" com `getByLabelText('Músico')` valor "Ana".
9. `'depois de registrar, a lista é recarregada'`: `createUnavailability` resolve pela folha → `listUnavailability` chamada de novo.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- IndisponibilidadePage`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/IndisponibilidadePage.tsx`. Estrutura, espelhando `FuncoesPage.tsx` (mesmas convenções: `attempt` para recarga, `active` no cleanup do efeito, `reload()` que não zera a lista):

- Props: `api`, `ministryId`, `memberId`, `memberName`, `backTo = '/'`.
- Estados: `items: Unavailability[] | null`, `loadError: boolean`, `attempt: number`, `sheetOpen: boolean`, `opener: HTMLElement | null`, `removingId: string | null`, `removeError: string | null`.
- Carga: `useEffect` com `api.listUnavailability(ministryId, memberId)`, flag `active`. Erro → `loadError`. "Tentar de novo" zera `loadError` e `items` e sobe `attempt`.
- Casca: `<section className="people-screen">`, `<Link to={backTo} className="back">‹ Voltar</Link>`, `<p className="section-eyebrow">Agenda</p>`, `<h1 className="mn-section-title">Minha indisponibilidade</h1>`.
- Botão `+ Nova indisponibilidade`: `className="funcao-add"`, `onClick` guarda `event.currentTarget` em `opener` e abre a folha.
- Lista vazia: `<div className="empty-card">` com título "Nenhuma indisponibilidade registrada" e texto "Registre as datas em que você não pode se apresentar.".
- Lista: `<ul className="funcao-list">`, uma `<li className="funcao-row">` por item:

```tsx
<li key={item.id} className="funcao-row">
  <div className="indisp-row-text">
    <span className="funcao-row-name">{formatUnavailabilityDate(item.date)}</span>
    {item.reason && <span className="indisp-reason">{item.reason}</span>}
  </div>
  <button
    type="button"
    className="funcao-trash"
    aria-label={`Remover indisponibilidade de ${formatUnavailabilityDate(item.date)}`}
    disabled={removingId === item.id}
    onClick={() => void remove(item)}
  >
    <TrashIcon />
  </button>
</li>
```

- Remoção (sem `ConfirmDialog`):

```tsx
async function remove(item: Unavailability) {
  setRemovingId(item.id);
  setRemoveError(null);
  try {
    await api.deleteUnavailability(ministryId, item.id);
    setItems((prev) => (prev ?? []).filter((i) => i.id !== item.id));
  } catch {
    setRemoveError(REMOVE_FALLBACK);
  } finally {
    setRemovingId(null);
  }
}
```

`REMOVE_FALLBACK = 'Não foi possível remover. Tente de novo.'`. O erro aparece como `<p role="alert" className="error-box">` **abaixo da lista**.

- Esqueleto: três linhas com `.skeleton-avatar`, `.skeleton-title`, `.skeleton-line` (como `Skeleton` de `PeoplePage.tsx`), `aria-busy="true"`, e `<li className="sr-only">Carregando…</li>`.
- Erro de carga: `<div role="alert" className="error-box">` com "Não foi possível carregar. Tente de novo." e botão "Tentar de novo" (`btn btn-primary`).
- Folha: `{sheetOpen && <NovaIndisponibilidadeSheet api={api} ministryId={ministryId} memberId={memberId} memberName={memberName} takenDates={new Set((items ?? []).map((i) => i.date))} returnTo={opener} onClose={() => setSheetOpen(false)} onCreated={() => { setSheetOpen(false); reload(); }} />}`. `reload()` sobe `attempt` sem zerar `items`.

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- IndisponibilidadePage`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/IndisponibilidadePage.tsx apps/web/src/agenda/IndisponibilidadePage.test.tsx
git commit -m "feat(agenda): tela Minha indisponibilidade com carga, vazio, erro e remoção" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T8: rota `/agenda/indisponibilidade` (`agenda/IndisponibilidadeRoute.tsx`, `App.tsx`)

**Files:**
- Create: `apps/web/src/agenda/IndisponibilidadeRoute.tsx`
- Modify: `apps/web/src/App.tsx` (import e uma linha de rota, dentro do grupo `RequireAccess`, depois de `/mais`)
- Create: `apps/web/src/App.indisponibilidade.test.tsx`

**Interfaces:**
- Consumes: `createAgendaApi` (T2), `IndisponibilidadePage` (T7), `useAuth`.
- Produces: a rota. Não altera props de `App`.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/App.indisponibilidade.test.tsx` copiando o `setup(scenario)` de `App.funcoes.test.tsx` (que copia o de `App.upload.test.tsx`), com o mesmo `vi.mock` de agenda, trocando o nome da API falsa:

```ts
vi.mock('./agenda/agendaApi', () => ({
  createAgendaApi: vi.fn(() => fakeAgendaApi()),
}));
```

`fakeAgendaApi()` devolve `listUnavailability` (`[]`), `createUnavailability` e `deleteUnavailability` (`vi.fn`). Passar `initialPath="/agenda/indisponibilidade"`. Casos:

1. `'membro comum vê Minha indisponibilidade'`: heading "Minha indisponibilidade" visível. (Cenário de membro, **não** admin.)
2. `'admin também vê a tela'`: mesmo heading, cenário de admin.
3. `'a tela não mostra a barra inferior'`: `queryByRole('navigation', { name: 'Principal' })` é nulo.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- App.indisponibilidade`
Expected: falha (a rota não existe; o membro cai em `*` → `/`).

- [ ] **Step 3: Implementar**

Conferir antes: o tipo de `user` que `useAuth()` devolve (`apps/web/src/auth/useAuth.ts`). Se `user.displayName` existir (Firebase `User`), usar `user.displayName ?? user.email ?? 'Você'` (D12). Se não existir, usar o nome do membro do contexto que a tela já usa e registrar a troca no commit.

Criar `apps/web/src/agenda/IndisponibilidadeRoute.tsx`:

```tsx
import { useMemo } from 'react';
import { useAuth } from '../auth/useAuth';
import type { FirebaseServices } from '../lib/firebase';
import { createAgendaApi } from './agendaApi';
import { IndisponibilidadePage } from './IndisponibilidadePage';

/** Rota /agenda/indisponibilidade: qualquer membro (o RequireAccess já garante o acesso ao ministério). */
export function IndisponibilidadeRoute({ services }: { services: FirebaseServices }) {
  const { user, ministry } = useAuth();
  const api = useMemo(() => createAgendaApi(services), [services]);
  if (!ministry || !user) return null;
  return (
    <IndisponibilidadePage
      key={ministry.id}
      api={api}
      ministryId={ministry.id}
      memberId={user.uid}
      memberName={user.displayName ?? user.email ?? 'Você'}
    />
  );
}
```

Em `apps/web/src/App.tsx`:
- importar: `import { IndisponibilidadeRoute } from './agenda/IndisponibilidadeRoute';`
- dentro do grupo `<Route element={<RequireAccess ... />}>` (o que tem `/busca`, `/pad`, `/mais`), **não** dentro de `RequireRole`, depois da linha de `/mais`, acrescentar:
  `<Route path="/agenda/indisponibilidade" element={<IndisponibilidadeRoute services={services} />} />`

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- App.indisponibilidade`
Expected: todos verdes. Depois `npm test -w apps/web -- App.` para confirmar que os outros testes de `App` seguem verdes (inclusive `App.funcoes`).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/IndisponibilidadeRoute.tsx apps/web/src/App.tsx apps/web/src/App.indisponibilidade.test.tsx
git commit -m "feat(agenda): rota /agenda/indisponibilidade para qualquer membro" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T9: E2E do fluxo principal (`e2e/indisponibilidade.spec.ts`)

**Files:**
- Create: `e2e/indisponibilidade.spec.ts`

**Interfaces:**
- Consumes: fixtures de `e2e/fixtures/app.ts` (`signInWithPopup`, `registerVisitor`, `promoteToMember`, `shot`). Conferir as assinaturas antes de usar. Modelo: `e2e/funcoes.spec.ts` (#192).
- Produces: 1 teste E2E. Roda no CI (`npm run test:e2e`), não localmente neste Windows (sem Java/Docker).

- [ ] **Step 1: Escrever o teste**

Um único teste, em ordem (o E2E compartilha o emulador, `workers: 1`). Logar a pessoa que é membro comum (não admin), porque é o caso que a especificação quer provar. Esboço:

```ts
test('membro registra, vê a lista ordenada, repete a data e remove', async ({ page, browser }, testInfo) => {
  const musico = await registerVisitor('musico');
  await promoteToMember(browser, testInfo, musico);

  // Login do visitante recém-promovido: a conta é a criada acima, não uma conta fixa (signInAs não serve aqui).
  await signInWithPopup(page, musico);
  // Entrada pela URL: sem entrada visível até a #194 (D1).
  await page.goto('/agenda/indisponibilidade');
  await expect(page.getByRole('heading', { name: 'Minha indisponibilidade', exact: true })).toBeVisible();
  await expect(page.getByText('Nenhuma indisponibilidade registrada')).toBeVisible();

  // Registrar uma data (segunda-feira: o rótulo é calculado)
  await page.getByRole('button', { name: '+ Nova indisponibilidade' }).click();
  await expect(page.getByLabel('Músico')).toHaveValue(musico.name);
  await page.getByLabel('Data').fill('2026-12-21');
  await page.getByLabel('Motivo (opcional)').fill('Viagem');
  await page.getByRole('button', { name: 'Registrar' }).click();
  await expect(page.getByText('seg · 21/12/2026')).toBeVisible();
  await expect(page.getByText('Viagem', { exact: true })).toBeVisible();
  await shot(page, testInfo, 'indisponibilidade-1-registrada');

  // Mesma data de novo: erro no campo, a folha continua aberta
  await page.getByRole('button', { name: '+ Nova indisponibilidade' }).click();
  await page.getByLabel('Data').fill('2026-12-21');
  await page.getByRole('button', { name: 'Registrar' }).click();
  await expect(page.getByText('Você já registrou indisponibilidade nessa data.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // Remover direto, sem confirmação
  await page.getByRole('button', { name: 'Remover indisponibilidade de seg · 21/12/2026' }).click();
  await expect(page.getByText('seg · 21/12/2026')).toHaveCount(0);
  await shot(page, testInfo, 'indisponibilidade-2-removida');
});
```

Conferir antes de fechar: `registerVisitor` devolve `Account` com `name`; se `promoteToMember` exigir aprovação do admin, seguir o fluxo de `e2e/people.spec.ts`. Se o rótulo do campo de motivo for diferente, usar o texto exato de T6. Ajustar `shot` se a assinatura for outra.

- [ ] **Step 2: Rodar**

Local: não roda neste Windows (sem Java 21 para o emulador). Rodar no CI (`npm run test:e2e`) ou, com Docker, `docker compose run --rm --no-deps emulators npm run test:e2e`. Se não rodar, dizer isso no relatório, sem marcar como verde.

- [ ] **Step 3: Commit**

```bash
git add e2e/indisponibilidade.spec.ts
git commit -m "test(e2e): fluxo de Minha indisponibilidade (registrar, duplicata, remover)" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T10: documentação (`docs/sistema.md`, `docs/design-system.md`)

**Files:**
- Modify: `docs/sistema.md` (300 linhas hoje; acrescentar a tela e enxugar para não passar de 300)
- Modify: `docs/design-system.md` só se houver tabela ou lista de componentes que cite as linhas de duas linhas

**Interfaces:**
- Consumes: D1, D4, D6, D7 e os limites deste plano.

- [ ] **Step 1: `docs/sistema.md`**

- Em "Telas": acrescentar "Minha indisponibilidade (`/agenda/indisponibilidade`, qualquer membro): registra e remove as datas em que a pessoa não pode se apresentar. Sem entrada visível até a tela Agenda (#194)."
- Em "Limites conhecidos e pendências":
  (a) hoje a Rule de leitura de `unavailability` (`isMemberOf`) permite que qualquer membro do ministério leia, pelo SDK direto, a indisponibilidade dos outros; a tela só mostra a própria. Será corrigido pela issue #207 (follow-up já aberto; decisão da pessoa: resolver à parte, não nesta entrega);
  (b) datas passadas podem ser registradas (D7);
  (c) a duplicata também cobre outras negações do servidor (D8).
- Enxugar para ≤ 300 linhas: como o arquivo já está em 300, cada linha acrescentada exige tirar outra. Achar seção redundante ou repetida e condensar, sem perder informação. Registrar no commit quantas linhas foram tiradas e de onde.

- [ ] **Step 2: `docs/design-system.md`**

Sem token nem componente novo. Se o documento listar a linha de lista (`.funcao-row`) ou a alternância, acrescentar a variante de duas linhas (`.indisp-row-text` e `.indisp-reason`, `--color-muted` para o motivo). Se não listar, não mexer.

- [ ] **Step 3: Verificar**

Run: `npm run test:harness` (confere que todo token citado está documentado).
Expected: verde.

- [ ] **Step 4: Commit**

```bash
git add docs/sistema.md docs/design-system.md
git commit -m "docs(agenda): Minha indisponibilidade em sistema.md; enxugado para 300 linhas" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T11: verificação final e PR rascunho (orquestrador)

**Files:** nenhum arquivo novo.

- [ ] **Step 1: Verificação local**

Run, nesta ordem:
- `npm test -w apps/web` → todos verdes.
- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `npm run test:harness`
- `npx prettier --check apps/web/src/agenda apps/web/src/ui apps/web/src/App.tsx apps/web/src/App.indisponibilidade.test.tsx e2e/indisponibilidade.spec.ts docs/sistema.md`

- [ ] **Step 2: Conferências de escopo**

- `git diff --name-only origin/develop...HEAD` → nenhum arquivo em `apps/web/src/viewer/`, `setlists/`, `pad/` (não há teste no celular); nenhum arquivo de `.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md` ou `CLAUDE.md`.
- `firestore.rules` e `firestore.indexes.json` não mudaram.
- `git grep -n "\.role-" -- apps/web/src/agenda apps/web/src/ui/redesign-agenda.css` → vazio (herança da #192).
- Nenhum `#hex` novo em `redesign-agenda.css`.

- [ ] **Step 3: Revisão**

`code-reviewer` (Sonnet, high) no diff inteiro. Pendência crítica ou importante aberta bloqueia o PR de sair de rascunho.

- [ ] **Step 4: Push e PR rascunho**

- `git push -u origin feat/193-agenda-indisponibilidade`
- Corpo do PR em arquivo temporário fora do repositório, seguindo `.github/pull_request_template.md`, com:
  - `Resolve #193` e `Parte de #183`.
  - "Paper pendente: Minha indisponibilidade (lista, Nova indisponibilidade, remoção, erros)" (D11).
  - Teste no celular: não se aplica (nada em `viewer/`, `setlists/` ou `pad/`).
  - D1: sem entrada visível até a #194; o acesso é pela URL.
  - D2 a D10: os defaults deste plano, com destaque para o exemplo de data da especificação (D3) e para o achado de leitura das Rules (Review Focus, item 7).
  - O que testar na produção: entrar como membro comum pela URL; registrar uma data; tentar a mesma data de novo; remover.
  - Fim do corpo: `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- `gh pr create --base develop --draft --title "feat(agenda): minha indisponibilidade" --body-file <arquivo>` (`--base` é obrigatório).

- [ ] **Step 5: Conferir**

`gh pr view --json isDraft,baseRefName,title` → rascunho, base `develop`.
