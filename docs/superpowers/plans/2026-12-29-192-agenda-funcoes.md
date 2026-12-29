# Funções (#192) · Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Goal:** tela própria `/agenda/funcoes`, só para admin do ministério, para cadastrar e excluir funções e para editar as funções de cada membro numa folha de alternâncias. Sem teste no celular.

**Architecture:** tela no padrão de `/pessoas` (rota dentro de `RequireRole when="ministryAdmin"`, fora do `activeNavTab`, portanto sem BottomNav). Leitura e escrita direto no Firestore por uma `agendaApi` nova, sem Cloud Function, com as Rules já mergeadas na #191: `roles` (criar e apagar, só admin; sem update) e `members/{uid}.roles` (update só desse campo, só admin, até 30 itens). O id da função é o nome normalizado.

**Tech Stack:** React e TypeScript strict em `apps/web`, react-router, SDK modular do Firestore, Vitest + React Testing Library (jsdom), Playwright (E2E com emuladores, roda no CI).

**Spec:** issue #192 (entrega 2/11), Análise Agêntica da #183 (navegação e governança já decididas), especificação de design do designer (estados, folhas, tokens) e plano base `docs/superpowers/plans/2026-12-29-191-agenda-dados-rules.md`.

---

## Estado do código (lido em 29/12/2026)

| O que a especificação assume | O que o código tem | Consequência |
| --- | --- | --- |
| Engrenagem no `ScreenHeader.actions` da tela raiz Agenda | `ScreenHeader` já aceita `actions`, mas nenhum uso passa essa prop. **A tela raiz Agenda não existe**: `apps/web/src/agenda/` tem só `types.ts`, e a barra inferior ainda tem "Busca" | **Decisão D1** |
| Admin do ministério | `isMinistryAdmin(auth)` em `apps/web/src/auth/permissions.ts` (`ministry.role === 'admin'`). A rota `/pessoas` usa `<RequireRole when="ministryAdmin" />` | Reusar os dois |
| Tela sem BottomNav | `activeNavTab` (`apps/web/src/ui/navTabs.ts`) devolve `null` fora das 5 raízes | Nada a mudar; só uma guarda de teste (T5) |
| Cabeçalho de tela de detalhe | `PeoplePage` fora de embutida: `Link.back` com "‹ Voltar" dentro de `section.people-screen`, sem `ScreenHeader` | Seguir `PeoplePage`, não `ScreenHeader` |
| Rules de `roles` e `members.roles` | Estão em `firestore.rules` (linhas ~272–286) e foram mergeadas na develop pela #191 | Nenhuma Rule nova (ver Interfaces) |
| Lista de membros | `createMinistriesApi.listMembers` devolve `PersonRow`, sem `roles` | Nova `agendaApi.listMembers`; não mexer em `ministriesApi` |
| Classes CSS da especificação | Existem: `people-section-head`, `section-count`, `mn-section-title`, `person-list`, `person-row`, `person-row-avatar`, `skeleton-*`, `empty-card`, `error-box`, `field-error`, `sheet-scrim`, `sheet`, `sheet-*`, `btn-danger`, `section-eyebrow`, `back`, `people-screen`. **Não existem**: `apps/web/src/ui/redesign-agenda.css` e ícone de engrenagem | T3 e T4 |
| Prefixo `role-*` para o CSS novo | Já existem `.role-select` (`styles.css`, `redesign-forms.css`) e `.role-badge` (`redesign-ministries.css`), que são o papel de acesso (membro/admin). Colidiria | **Decisão D3** |
| `.met-switch` do metrônomo | Existe, mas é do metrônomo | Não reusar (a especificação já proíbe) |
| `docs/sistema.md` | 309 linhas, acima do alvo de cerca de 300 (AGENTS) | T11 enxuga ao atualizar |
| `initialsOf` e `Dialog`/`ConfirmDialog` | `ui/initials.ts`, `viewer/Dialog.tsx`, `viewer/ConfirmDialog.tsx` | Reusar |
| Helper de auth nos testes | `apps/web/src/test/authState.ts` (`authStateFor`, `signInAs`) | Reusar |

---

## Decisões do tech-lead

Defaults escolhidos para não parar a entrega. Quem decide pode trocar antes do PR sair de rascunho.

- **D1: ponto de entrada.** A engrenagem fica no `ScreenHeader` da raiz Agenda, que só nasce na #194. Esta entrega traz a rota, a tela, as folhas e o componente `FuncoesGearLink` testado, mas **não o põe em tela**. Até a #194 a tela se abre pela URL, e o E2E também. A alternativa, pôr a engrenagem na Início (`/`) agora e mover na #194, foi descartada: a Início não é a raiz Agenda. **Antes do merge na develop, a pessoa confirma que a #192 pode ir sem entrada visível.**
- **D2: função excluída que ainda está marcada.** A especificação diz que quem tem a função marcada "continua com ela até você desmarcar". Para o admin poder desmarcar, a folha do membro mostra essas ids como linhas "Função excluída" com a alternância ligada. Salvar mantém as que não foram desmarcadas. O resumo da lista nunca mostra o nome de função excluída; se a pessoa só tiver excluídas, o resumo é "Função excluída".
- **D3: prefixo CSS `funcao-`**, não `role-*` (ver tabela). Desvio da especificação; o designer confirma.
- **D4: duplicata.** O cliente checa primeiro contra as ids já carregadas (`checkRoleName`). Se o servidor recusar a criação (`permission-denied`, porque o doc já existe e `update` é negado), a tela mostra a mesma mensagem de duplicata no campo. Erro de outro tipo vira alerta de formulário genérico.
- **D5: normalização do id.** O contrato é a Rule `[a-z0-9-]{1,60}`. A regra: NFD, tira marcas de acento, minúsculas, qualquer sequência fora de `[a-z0-9]` vira `-`, e os `-` das pontas saem. Nome que não sobra letra ou número é erro de campo. Letras sem decomposição (ß, ø) viram `-`: limitação registrada em `docs/sistema.md` (T11).
- **D6: limite de 30 funções por pessoa** (Rule `roles.size() <= 30`). A 31ª alternância fica bloqueada com mensagem.
- **D7: excluir função não apaga atribuições.** Não há cascata aqui: escalas e atribuições chegam nas entregas 5a em diante. A Rule de `assignments` já confere `roleId` na criação.
- **D8: Paper.** O MCP do Paper não está disponível. O PR registra "Paper pendente: Funções (lista, Nova função, Funções de {nome}, confirmação de exclusão)".

---

## Interfaces (contratos)

**Firestore** (Rules da #191, sem mudança):

- `ministries/{mid}/roles/{roleId}`: criar com exatamente `{ name: string (1–40), createdBy: uid, createdAt: serverTimestamp() }`; `roleId` casa `[a-z0-9-]{1,60}`; sem update; apagar só admin.
- `ministries/{mid}/members/{uid}`: update só do campo `roles` (lista de até 30 itens), só admin. Leitura: admin lê todos os membros.

**`apps/web/src/agenda/roles.ts`** (funções puras):

```ts
export const ROLE_NAME_MAX = 40;
export const ROLES_PER_MEMBER_MAX = 30;
export function normalizeRoleId(name: string): string | null;
export type RoleNameError = 'empty' | 'too-long' | 'no-letters' | 'duplicate';
export function checkRoleName(name: string, existingIds: ReadonlySet<string>): RoleNameError | null;
export function roleSummary(memberRoles: readonly string[], roles: readonly Role[]): string;
```

**`apps/web/src/agenda/agendaApi.ts`**:

```ts
export interface MemberEntry {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  roles: string[];
}
export interface AgendaApi {
  listRoles(ministryId: string): Promise<Role[]>;
  listMembers(ministryId: string): Promise<MemberEntry[]>;
  createRole(ministryId: string, input: { id: string; name: string; createdBy: string }): Promise<void>;
  deleteRole(ministryId: string, roleId: string): Promise<void>;
  setMemberRoles(ministryId: string, uid: string, roles: string[]): Promise<void>;
}
export function createAgendaApi(services: Pick<FirebaseServices, 'db'>): AgendaApi;
```

Erros do SDK sobem como vêm (`FirebaseError` com `code`). A tela traduz; nenhuma mensagem crua chega à pessoa.

**Rota** (`apps/web/src/App.tsx`), dentro de `<Route element={<RequireRole when="ministryAdmin" />}>`, junto de `/pessoas`:
`<Route path="/agenda/funcoes" element={<FuncoesRoute services={services} />} />`. Não entra em `activeNavTab`.

**Componentes** (todos em `apps/web/src/agenda/`):

- `FuncoesRoute({ services })`: lê `useAuth()`, cria a API com `useMemo(() => createAgendaApi(services), [services])` e renderiza `FuncoesPage` com `key={ministry.id}`.
- `FuncoesPage({ api, ministryId, createdBy, backTo = '/' })`. Em #194 o `backTo` passa a ser `/agenda`.
- `NovaFuncaoSheet({ api, ministryId, createdBy, existingIds, returnTo, onClose, onCreated(role) })`.
- `MemberRolesSheet({ api, ministryId, member, roles, returnTo, onClose, onSaved(roles) })`.
- `FuncoesGearLink()`: `Link` para `/agenda/funcoes` com `aria-label="Funções da escala"`, visível só se `isMinistryAdmin(useAuth())`. Classe própria `funcao-gear` (44 px).

---

## Grupos e ordem

| Grupo | Tarefas | Dono sugerido | Arquivos (sem sobreposição dentro do grupo) |
| --- | --- | --- | --- |
| 1 (paralelo) | T1, T2, T3, T4, T5 | frontend-dev (Haiku, low) | `agenda/roles*`, `agenda/agendaApi*`, `ui/redesign-agenda*`, `main.tsx`, `ui/menuIcons.tsx`, `agenda/FuncoesGearLink*`, `ui/navTabs.test.ts` |
| 2 (paralelo; depende de T1 e T2) | T6, T7 | frontend-dev | `agenda/NovaFuncaoSheet*`, `agenda/MemberRolesSheet*` |
| 3 (série; depende de T6 e T7) | T8 | frontend-dev | `agenda/FuncoesPage*` |
| 4 (série; depende de T8) | T9 | frontend-dev | `agenda/FuncoesRoute.tsx`, `App.tsx`, `App.funcoes.test.tsx` |
| 5 (paralelo; depende de T9) | T10, T11 | qa (E2E); frontend-dev (docs) | `e2e/funcoes.spec.ts`; `docs/sistema.md`, `docs/design-system.md` |
| 6 (série) | T12 | orquestrador | nenhum arquivo: verificação, PR |

- Arquivos compartilhados: `main.tsx` só em T3, `menuIcons.tsx` só em T4, `navTabs.test.ts` só em T5, `App.tsx` só em T9. Nenhum outro grupo mexe neles.
- Um commit por tarefa, com `git add` só dos arquivos da tarefa. Mensagens em inglês, Conventional Commits, com `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Cada tarefa passa pelo `code-reviewer` (Haiku, high) antes da próxima da mesma série.

## Review Focus

1. **Contrato das Rules de `roles`.** A criação grava exatamente `name`, `createdBy` e `createdAt: serverTimestamp()`. Outra chave, ou `createdAt` do cliente, leva `permission-denied`. Teste: T2.
2. **Duplicata nos dois lados.** Cliente antes (`checkRoleName`), servidor depois (`permission-denied` no `setDoc`). Ambos viram o mesmo texto no campo, nunca alerta de página. Testes: T1, T6.
3. **Funções excluídas não somem sem querer.** Salvar a folha do membro preserva as ids órfãs que não foram desmarcadas. Teste: T7.
4. **`members.roles` só muda o campo `roles`,** com no máximo 30. Teste: T2 (payload) e T7 (limite).
5. **Nada de Rule nova nem de Cloud Function.** Se algum teste pedir uma, parar e voltar ao orquestrador.

---

### T1: funções puras de nome e resumo (`agenda/roles.ts`)

**Files:**
- Create: `apps/web/src/agenda/roles.ts`
- Create: `apps/web/src/agenda/roles.test.ts`

**Interfaces:**
- Consumes: `Role` de `apps/web/src/agenda/types.ts`.
- Produces: `normalizeRoleId`, `checkRoleName`, `roleSummary`, `ROLE_NAME_MAX`, `ROLES_PER_MEMBER_MAX`. Usados por T6, T7 e T8.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/roles.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { checkRoleName, normalizeRoleId, roleSummary } from './roles';
import type { Role } from './types';

const role = (id: string, name: string): Role => ({
  id,
  name,
  createdAt: null,
  createdBy: 'uid-admin',
});
const ROLES = [
  role('guitarra', 'Guitarra'),
  role('backing-vocal', 'Backing Vocal'),
  role('sonoplastia', 'Sonoplastia'),
];

describe('normalizeRoleId', () => {
  it.each([
    ['Guitarra', 'guitarra'],
    ['Backing Vocal', 'backing-vocal'],
    ['  Violão/Guitarra  ', 'violao-guitarra'],
    ['Sonoplastia!!', 'sonoplastia'],
    ['Saxofone   Tenor', 'saxofone-tenor'],
    ['--coral--', 'coral'],
  ])('%s vira %s', (name, id) => {
    expect(normalizeRoleId(name)).toBe(id);
  });

  it('devolve null quando não sobra letra ou número', () => {
    expect(normalizeRoleId('!!!')).toBeNull();
    expect(normalizeRoleId('   ')).toBeNull();
  });

  it('nome com ou sem acento e em outra caixa dá o mesmo id', () => {
    expect(normalizeRoleId('Sonoplástia')).toBe(normalizeRoleId('SONOPLASTIA'));
  });
});

describe('checkRoleName', () => {
  const existing = new Set(['guitarra']);

  it('acusa vazio, longo demais, sem letras e duplicado', () => {
    expect(checkRoleName('   ', existing)).toBe('empty');
    expect(checkRoleName('a'.repeat(41), existing)).toBe('too-long');
    expect(checkRoleName('!!!', existing)).toBe('no-letters');
    expect(checkRoleName(' GUITÁRRA ', existing)).toBe('duplicate');
  });

  it('aceita 40 caracteres e nome novo', () => {
    expect(checkRoleName('a'.repeat(40), existing)).toBeNull();
    expect(checkRoleName('Violino', existing)).toBeNull();
  });
});

describe('roleSummary', () => {
  it('lista os nomes na ordem das funções, não na do membro', () => {
    expect(roleSummary(['sonoplastia', 'guitarra'], ROLES)).toBe('Guitarra, Sonoplastia');
  });

  it('sem função vira "Sem função"', () => {
    expect(roleSummary([], ROLES)).toBe('Sem função');
  });

  it('só função excluída vira "Função excluída"; as excluídas não entram nos nomes', () => {
    expect(roleSummary(['apagada'], ROLES)).toBe('Função excluída');
    expect(roleSummary(['guitarra', 'apagada'], ROLES)).toBe('Guitarra');
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- agenda/roles`
Expected: falha de importação (`./roles` ainda não existe).

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/roles.ts`:

```ts
import type { Role } from './types';

export const ROLE_NAME_MAX = 40;
/** Mesmo limite da Rule `members.roles` (`size() <= 30`). */
export const ROLES_PER_MEMBER_MAX = 30;

/**
 * Id da função: sem acento, minúsculas, qualquer sequência fora de [a-z0-9] vira "-", sem "-" nas pontas.
 * Null quando não sobra letra ou número. Casa a Rule `[a-z0-9-]{1,60}`.
 */
export function normalizeRoleId(name: string): string | null {
  const id = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return id === '' ? null : id;
}

export type RoleNameError = 'empty' | 'too-long' | 'no-letters' | 'duplicate';

/** Valida o nome digitado antes de gravar. `existingIds` são os ids já carregados. */
export function checkRoleName(
  name: string,
  existingIds: ReadonlySet<string>,
): RoleNameError | null {
  const trimmed = name.trim();
  if (trimmed === '') return 'empty';
  if (trimmed.length > ROLE_NAME_MAX) return 'too-long';
  const id = normalizeRoleId(trimmed);
  if (id === null) return 'no-letters';
  if (existingIds.has(id)) return 'duplicate';
  return null;
}

/**
 * Resumo da linha do membro. Nomes das funções existentes, na ordem da lista de funções.
 * Só ids órfãs (função excluída) viram "Função excluída"; nenhuma órfã e nenhuma função vira "Sem função".
 */
export function roleSummary(memberRoles: readonly string[], roles: readonly Role[]): string {
  const names = roles.filter((r) => memberRoles.includes(r.id)).map((r) => r.name);
  if (names.length > 0) return names.join(', ');
  const hasOrphan = memberRoles.some((id) => !roles.some((r) => r.id === id));
  return hasOrphan ? 'Função excluída' : 'Sem função';
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- agenda/roles`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/roles.ts apps/web/src/agenda/roles.test.ts
git commit -m "feat(agenda): normalização e validação de nomes de função" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T2: API do Firestore da Agenda (`agenda/agendaApi.ts`)

**Files:**
- Create: `apps/web/src/agenda/agendaApi.ts`
- Create: `apps/web/src/agenda/agendaApi.test.ts`

**Interfaces:**
- Consumes: `FirebaseServices` de `apps/web/src/lib/firebase.ts`; `Role` de `types.ts`.
- Produces: `AgendaApi`, `MemberEntry`, `createAgendaApi`. Usados por T6–T9.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/agendaApi.test.ts`:

```ts
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteDoc, getDocs, setDoc, updateDoc } from 'firebase/firestore';
import { createAgendaApi } from './agendaApi';

// Caminhos como objetos `{ path }`, para afirmar o caminho exato sem o SDK real.
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  getDocs: vi.fn(),
  setDoc: vi.fn(async () => undefined),
  deleteDoc: vi.fn(async () => undefined),
  updateDoc: vi.fn(async () => undefined),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
}));

const db = {} as never;
const api = () => createAgendaApi({ db });
const snap = (docs: Array<{ id: string; data: Record<string, unknown> }>) =>
  ({ docs: docs.map((d) => ({ id: d.id, data: () => d.data })) }) as never;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createAgendaApi', () => {
  it('createRole grava só as três chaves que as Rules aceitam, com createdAt do servidor', async () => {
    await api().createRole('hajaluz', {
      id: 'backing-vocal',
      name: 'Backing Vocal',
      createdBy: 'uid-admin',
    });
    expect(setDoc).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/roles/backing-vocal' },
      { name: 'Backing Vocal', createdBy: 'uid-admin', createdAt: 'SERVER_TS' },
    );
  });

  it('deleteRole apaga o documento da função', async () => {
    await api().deleteRole('hajaluz', 'guitarra');
    expect(deleteDoc).toHaveBeenCalledWith({ path: 'ministries/hajaluz/roles/guitarra' });
  });

  it('setMemberRoles atualiza só o campo roles do membro', async () => {
    await api().setMemberRoles('hajaluz', 'ana', ['guitarra', 'backing-vocal']);
    expect(updateDoc).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/members/ana' },
      { roles: ['guitarra', 'backing-vocal'] },
    );
  });

  it('listRoles ordena por nome em pt-BR e aceita createdAt ausente', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce(
      snap([
        { id: 'sonoplastia', data: { name: 'Sonoplastia', createdBy: 'u' } },
        { id: 'backing-vocal', data: { name: 'Backing Vocal', createdBy: 'u' } },
      ]),
    );
    const roles = await api().listRoles('hajaluz');
    expect(roles.map((r) => r.id)).toEqual(['backing-vocal', 'sonoplastia']);
    expect(roles[0]?.createdAt).toBeNull();
  });

  it('listMembers devolve roles como lista de texto; campo ausente vira []', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce(
      snap([
        { id: 'ana', data: { displayName: 'Ana', roles: ['guitarra', 7] } },
        { id: 'bruno', data: { displayName: 'Bruno' } },
      ]),
    );
    const members = await api().listMembers('hajaluz');
    expect(members.find((m) => m.uid === 'ana')?.roles).toEqual(['guitarra']);
    expect(members.find((m) => m.uid === 'bruno')?.roles).toEqual([]);
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- agenda/agendaApi`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/agendaApi.ts`:

```ts
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
  type DocumentData,
} from 'firebase/firestore';
import type { FirebaseServices } from '../lib/firebase';
import type { Role } from './types';

export interface MemberEntry {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  /** Ids de `roles` que a pessoa exerce (pode haver ids de funções já excluídas). */
  roles: string[];
}

export interface AgendaApi {
  listRoles(ministryId: string): Promise<Role[]>;
  listMembers(ministryId: string): Promise<MemberEntry[]>;
  createRole(
    ministryId: string,
    input: { id: string; name: string; createdBy: string },
  ): Promise<void>;
  deleteRole(ministryId: string, roleId: string): Promise<void>;
  setMemberRoles(ministryId: string, uid: string, roles: string[]): Promise<void>;
}

const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);

function dateOf(value: unknown): Date | null {
  const stamp = value as { toDate?: () => Date } | undefined;
  return typeof stamp?.toDate === 'function' ? stamp.toDate() : null;
}

function toRole(id: string, data: DocumentData): Role {
  return {
    id,
    name: text(data.name) ?? '',
    createdAt: dateOf(data.createdAt),
    createdBy: text(data.createdBy) ?? '',
  };
}

/** Leituras e escritas pelo SDK; as Rules fazem a checagem (sem Cloud Function). */
export function createAgendaApi({ db }: Pick<FirebaseServices, 'db'>): AgendaApi {
  const roleDoc = (ministryId: string, roleId: string) =>
    doc(db, 'ministries', ministryId, 'roles', roleId);

  return {
    async listRoles(ministryId) {
      const snap = await getDocs(collection(db, 'ministries', ministryId, 'roles'));
      return snap.docs
        .map((d) => toRole(d.id, d.data()))
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    },

    async listMembers(ministryId) {
      const snap = await getDocs(collection(db, 'ministries', ministryId, 'members'));
      return snap.docs
        .map((d) => {
          const data = d.data();
          return {
            uid: d.id,
            displayName: text(data.displayName),
            email: text(data.email),
            photoURL: text(data.photoURL),
            roles: Array.isArray(data.roles)
              ? data.roles.filter((r: unknown): r is string => typeof r === 'string')
              : [],
          };
        })
        .sort((a, b) => (a.displayName ?? '').localeCompare(b.displayName ?? '', 'pt-BR'));
    },

    async createRole(ministryId, input) {
      await setDoc(roleDoc(ministryId, input.id), {
        name: input.name,
        createdBy: input.createdBy,
        createdAt: serverTimestamp(),
      });
    },

    async deleteRole(ministryId, roleId) {
      await deleteDoc(roleDoc(ministryId, roleId));
    },

    async setMemberRoles(ministryId, uid, roles) {
      await updateDoc(doc(db, 'ministries', ministryId, 'members', uid), { roles });
    },
  };
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- agenda/agendaApi`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/agendaApi.ts apps/web/src/agenda/agendaApi.test.ts
git commit -m "feat(agenda): API de funções e de funções dos membros" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T3: CSS da tela Funções (`ui/redesign-agenda.css`)

**Files:**
- Create: `apps/web/src/ui/redesign-agenda.css`
- Create: `apps/web/src/ui/redesign-agenda.test.ts`
- Modify: `apps/web/src/main.tsx` (uma linha de import, depois de `redesign-metronome.css`)

**Interfaces:**
- Consumes: tokens que já existem em `ui/styles.css` (`--color-accent`, `--color-on-accent`, `--color-border`, `--color-border-strong`, `--color-text`, `--color-muted`, `--color-error`). Nenhum token novo.
- Produces: classes `funcao-*`, usadas por T6–T8.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/ui/redesign-agenda.test.ts`. Copiar a função `body()` de `redesign-metronome.test.ts` (o mesmo helper que lê um seletor do CSS sem comentários) e afirmar:

```ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const uiDir = import.meta.dirname;
const css = readFileSync(resolve(uiDir, 'redesign-agenda.css'), 'utf8');
const main = readFileSync(resolve(uiDir, '../main.tsx'), 'utf8');
const code = css.replace(/\/\*[\s\S]*?\*\//g, '');

// body() igual ao de redesign-metronome.test.ts (copiar o helper daquele arquivo).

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

  it('o main.tsx importa a folha', () => {
    expect(main).toContain("'./ui/redesign-agenda.css'");
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- redesign-agenda`
Expected: falha ao ler o CSS (arquivo não existe).

- [ ] **Step 3: Implementar**

Criar `apps/web/src/ui/redesign-agenda.css` com estas regras (comentário de cabeçalho em pt-BR, no estilo dos outros `redesign-*.css`):

```css
/* Funções da Agenda (issue 192): lista de funções, linha de membro e folha de alternâncias.
 * Prefixo funcao-*. Cores só de tokens; sem token novo. */

.funcao-add {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 0 4px;
  border: 0;
  background: none;
  color: var(--color-accent);
  font-weight: 700;
  cursor: pointer;
}

.funcao-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.funcao-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
  padding: 0 4px;
  border-bottom: 1px solid var(--color-border);
}

.funcao-row-name {
  color: var(--color-text);
}

.funcao-trash {
  display: grid;
  place-items: center;
  min-width: 44px;
  min-height: 44px;
  border: 0;
  background: none;
  color: var(--color-error);
  cursor: pointer;
}

.funcao-trash svg {
  width: 18px;
  height: 18px;
}

.funcao-summary {
  min-height: 44px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: var(--color-elevated);
  color: var(--color-muted);
  font-size: 0.875rem;
  cursor: pointer;
}

.funcao-switch {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--color-text);
  cursor: pointer;
}

.funcao-switch-track {
  position: relative;
  width: 52px;
  height: 30px;
  border-radius: 999px;
  background: var(--color-border-strong);
}

.funcao-switch[aria-checked='true'] .funcao-switch-track {
  background: var(--color-accent);
}

.funcao-switch-knob {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--color-text);
  transform: translateX(0);
  transition: transform 160ms ease;
}

.funcao-switch[aria-checked='true'] .funcao-switch-knob {
  background: var(--color-on-accent);
  transform: translateX(22px);
}

.funcao-gear {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 999px;
  background: none;
  color: var(--color-text);
  cursor: pointer;
}

@media (prefers-reduced-motion: reduce) {
  .funcao-switch-knob {
    transition: none;
  }
}
```

Conferir antes de gravar: `--color-elevated` existe em `ui/styles.css`. Se não existir, usar outro token que já exista (ex.: `--color-surface`), sem criar token.

Em `apps/web/src/main.tsx`, depois de `import './ui/redesign-metronome.css';`, adicionar `import './ui/redesign-agenda.css';`.

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- redesign-agenda`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/ui/redesign-agenda.css apps/web/src/ui/redesign-agenda.test.ts apps/web/src/main.tsx
git commit -m "style(agenda): folha de estilo da tela Funções" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T4: ícone de engrenagem e link da Agenda (`ui/menuIcons.tsx`, `agenda/FuncoesGearLink.tsx`)

**Files:**
- Modify: `apps/web/src/ui/menuIcons.tsx` (acrescentar `GearIcon`)
- Create: `apps/web/src/agenda/FuncoesGearLink.tsx`
- Create: `apps/web/src/agenda/FuncoesGearLink.test.tsx`

**Interfaces:**
- Consumes: `useAuth`, `isMinistryAdmin`, `authStateFor` (`apps/web/src/test/authState.ts`), `AuthContext` (ver `routes/RequireRole.test.tsx` para o jeito de prover o contexto nos testes).
- Produces: `GearIcon` e `FuncoesGearLink`. O link **não** entra em nenhuma tela nesta entrega (D1).

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/FuncoesGearLink.test.tsx`. Montar com `MemoryRouter` e `AuthContext.Provider` como faz `routes/RequireRole.test.tsx`:

- admin do ministério (`authStateFor('admin')`): `getByRole('link', { name: 'Funções da escala' })` com `href="/agenda/funcoes"`.
- membro comum (`authStateFor('member')`): nada renderizado (`queryByRole('link', ...)` é nulo).
- sem ministério (`authStateFor(null)`): nada renderizado.
- o SVG do ícone tem `width="20"`, `height="20"` e `stroke-width="1.9"`.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- FuncoesGearLink`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Em `apps/web/src/ui/menuIcons.tsx`, acrescentar (depois de `MenuIcon`):

```tsx
/** Engrenagem de 20 px, traço 1,9: ícone do botão de cabeçalho (ScreenHeader.actions). */
export function GearIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      {/* Path da engrenagem do Lucide "settings" (ISC): copiar o `d` do pacote já usado no projeto, se houver. */}
      <path d={GEAR_PATH} />
    </svg>
  );
}
```

Trocar `GEAR_PATH` por uma constante com o `d` do ícone `settings` do Lucide (ISC), copiado do `node_modules` se o projeto já o tiver, ou de uma fonte MIT/ISC. Não inventar o path à mão.

Criar `apps/web/src/agenda/FuncoesGearLink.tsx`:

```tsx
import { Link } from 'react-router';
import { isMinistryAdmin } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import { GearIcon } from '../ui/menuIcons';

/** Engrenagem da Agenda para o admin do ministério. Ainda sem tela raiz (D1): a #194 o põe no ScreenHeader. */
export function FuncoesGearLink() {
  const auth = useAuth();
  if (!isMinistryAdmin(auth)) return null;
  return (
    <Link to="/agenda/funcoes" className="funcao-gear" aria-label="Funções da escala">
      <GearIcon />
    </Link>
  );
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- FuncoesGearLink`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/ui/menuIcons.tsx apps/web/src/agenda/FuncoesGearLink.tsx apps/web/src/agenda/FuncoesGearLink.test.tsx
git commit -m "feat(agenda): ícone de engrenagem para a tela Funções (só admin)" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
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
it('a tela Funções fica sem barra inferior', () => {
  expect(activeNavTab('/agenda/funcoes', '', true)).toBeNull();
});
```

- [ ] **Step 2: Rodar**

Run: `npm test -w apps/web -- navTabs`
Expected: verde já na primeira execução, porque `activeNavTab` já devolve `null` para rotas fora das 5 raízes. É um teste de guarda para a #194 não colocar a barra nessa rota por engano. Registrar isso no commit.

- [ ] **Step 3: Commit**

```bash
git add apps/web/src/ui/navTabs.test.ts
git commit -m "test(agenda): guarda de que Funções não mostra a barra inferior" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T6: folha "Nova função" (`agenda/NovaFuncaoSheet.tsx`)

**Files:**
- Create: `apps/web/src/agenda/NovaFuncaoSheet.tsx`
- Create: `apps/web/src/agenda/NovaFuncaoSheet.test.tsx`

**Interfaces:**
- Consumes: `checkRoleName`, `normalizeRoleId`, `RoleNameError` (T1); `AgendaApi` (T2); `useFocusTrap` de `viewer/useFocusTrap.ts`.
- Produces: `NovaFuncaoSheet`. Usada por T8.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/NovaFuncaoSheet.test.tsx`. Api falsa com `vi.fn`: `const api = { createRole: vi.fn(async () => undefined) } as unknown as AgendaApi;`. Casos (nomes exatos):

1. `'foca o campo Nome ao abrir'`.
2. `'nome vazio: erro no campo e nenhuma chamada à API'`. Mensagem: "Digite o nome da função.".
3. `'nome sem letras ou números: mensagem no campo'`. Digitar "!!!"; mensagem: "Use pelo menos uma letra ou número.".
4. `'nome repetido (sem acento e caixa): erro no campo, sem alerta de página'`. Com `existingIds = new Set(['guitarra'])`, digitar "GUITÁRRA"; mensagem "Já existe uma função com esse nome."; `queryByRole('alert')` é nulo; `createRole` não chamado.
5. `'cria a função com id normalizado e avisa quem chamou'`. Digitar "Backing Vocal" → `createRole('hajaluz', { id: 'backing-vocal', name: 'Backing Vocal', createdBy: 'uid-admin' })` e `onCreated` com `{ id: 'backing-vocal', name: 'Backing Vocal', createdAt: null, createdBy: 'uid-admin' }`.
6. `'recusa do servidor por permission-denied vira a mesma mensagem de duplicata'`. `createRole` rejeita com `{ code: 'permission-denied' }`; mensagem inline "Já existe uma função com esse nome."; alerta de página ausente.
7. `'erro que não é de permissão: alerta de página e a folha continua aberta'`. Rejeita com `new Error('rede')`; `getByRole('alert')` com "Não foi possível criar a função. Tente de novo."; diálogo ainda presente.
8. `'Esc fecha sem salvar'`.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- NovaFuncaoSheet`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/NovaFuncaoSheet.tsx`. Estrutura copiada de `gestao/NewMinistrySheet.tsx` (mesmos `.sheet-scrim`, `.sheet`, `.sheet-handle`, `.sheet-title`, `.field`, `.input`, `.field-error`, `.error-box`, `.sheet-actions`, `useFocusTrap`):

```tsx
import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi } from './agendaApi';
import { checkRoleName, normalizeRoleId, type RoleNameError } from './roles';
import type { Role } from './types';

export interface NovaFuncaoSheetProps {
  api: AgendaApi;
  ministryId: string;
  createdBy: string;
  existingIds: ReadonlySet<string>;
  returnTo?: HTMLElement | null;
  onClose: () => void;
  onCreated: (role: Role) => void;
}

const MESSAGES: Record<RoleNameError, string> = {
  empty: 'Digite o nome da função.',
  'too-long': 'Use até 40 caracteres.',
  'no-letters': 'Use pelo menos uma letra ou número.',
  duplicate: 'Já existe uma função com esse nome.',
};
export const CREATE_FALLBACK = 'Não foi possível criar a função. Tente de novo.';

const isPermissionDenied = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === 'permission-denied';

export function NovaFuncaoSheet({
  api,
  ministryId,
  createdBy,
  existingIds,
  returnTo,
  onClose,
  onCreated,
}: NovaFuncaoSheetProps) {
  const titleId = useId();
  const nameId = useId();
  const errorId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusTrap(rootRef, { onEscape: onClose, busy, opener: returnTo });
  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !busy) onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const problem = checkRoleName(name, existingIds);
    setFieldError(problem ? MESSAGES[problem] : null);
    if (problem) {
      nameRef.current?.focus();
      return;
    }
    const trimmed = name.trim();
    const id = normalizeRoleId(trimmed);
    if (id === null) return; // checkRoleName já cobriu; só para o tipo.
    setBusy(true);
    setServerError(null);
    try {
      await api.createRole(ministryId, { id, name: trimmed, createdBy });
      onCreated({ id, name: trimmed, createdAt: null, createdBy });
    } catch (error) {
      setBusy(false);
      if (isPermissionDenied(error)) {
        // D4: o doc já existe e update é negado, então é duplicata, não permissão.
        setFieldError(MESSAGES.duplicate);
      } else {
        setServerError(CREATE_FALLBACK);
      }
    }
  }

  return (
    <div className="sheet-scrim" onClick={onScrimClick}>
      <div ref={rootRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className="sheet">
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">Nova função</h2>
        <form className="gestao-sheet-form" onSubmit={(e) => void submit(e)} noValidate>
          <div className="field">
            <label htmlFor={nameId}>Nome</label>
            <input
              id={nameId}
              ref={nameRef}
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={fieldError ? errorId : undefined}
              disabled={busy}
            />
            {fieldError && (
              <p id={errorId} className="field-error">{fieldError}</p>
            )}
          </div>
          {serverError && (
            <p role="alert" className="error-box">{serverError}</p>
          )}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancelar</button>
            <button type="submit" className="btn btn-primary sheet-actions-primary" disabled={busy} aria-busy={busy}>
              Criar função
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
```

Nota: `gestao-sheet-form` é nome da Gestão, mas a classe só dá layout de formulário de folha. Reusar; renomear seria tarefa separada.

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- NovaFuncaoSheet`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/NovaFuncaoSheet.tsx apps/web/src/agenda/NovaFuncaoSheet.test.tsx
git commit -m "feat(agenda): folha Nova função com duplicata no campo" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T7: folha "Funções de {nome}" (`agenda/MemberRolesSheet.tsx`)

**Files:**
- Create: `apps/web/src/agenda/MemberRolesSheet.tsx`
- Create: `apps/web/src/agenda/MemberRolesSheet.test.tsx`

**Interfaces:**
- Consumes: `ROLES_PER_MEMBER_MAX` (T1); `AgendaApi`, `MemberEntry` (T2); `useFocusTrap`.
- Produces: `MemberRolesSheet`. Usada por T8.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/MemberRolesSheet.test.tsx`. Api falsa: `{ setMemberRoles: vi.fn(async () => undefined) }`. Membro de exemplo: `{ uid: 'ana', displayName: 'Ana', email: null, photoURL: null, roles: ['guitarra'] }`. Funções: `Guitarra` (guitarra), `Backing Vocal` (backing-vocal), nesta ordem. Casos (nomes exatos):

1. `'uma alternância por função, ligada se a pessoa a exerce'`: `getAllByRole('switch')` tem 2 itens; o da Guitarra com `aria-checked="true"`, o outro `"false"`. Título "Funções de Ana".
2. `'desligar e salvar grava as funções restantes, na ordem da lista'`: ligar "Backing Vocal" e desligar "Guitarra" → Salvar → `setMemberRoles('hajaluz', 'ana', ['backing-vocal'])`, `onSaved(['backing-vocal'])`.
3. `'função excluída aparece como linha, pode ser desmarcada e some ao salvar'`: membro com `roles: ['guitarra', 'apagada']`; aparece um switch "Função excluída" ligado; desligá-lo e salvar grava `['guitarra']`.
4. `'sem funções cadastradas: vazio dentro da folha, sem alternâncias'`: `roles=[]`, membro sem funções → texto "Nenhuma função cadastrada" e "Crie funções como Guitarra, Backing Vocal ou Sonoplastia para escalar a equipe."; `queryAllByRole('switch')` vazio.
5. `'a 31ª função não liga e mostra o limite'`: 31 funções cadastradas, membro com 30 marcadas; ligar a 31ª → `aria-checked` continua "false" e aparece "Limite de 30 funções por pessoa. Desmarque uma para marcar outra.".
6. `'erro ao salvar mantém a folha aberta com alerta'`: rejeita → `getByRole('alert')` com "Não foi possível salvar. Tente de novo."; `onSaved` não chamado.
7. `'Esc fecha'`.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- MemberRolesSheet`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/MemberRolesSheet.tsx`. Mesma casca de `NovaFuncaoSheet` (`.sheet-scrim`, `.sheet`, `useFocusTrap`). Pontos que não podem faltar:

- Estado inicial: `useState(() => new Set(member.roles))`.
- `known = roles.map((r) => r.id)`; `orphans = member.roles.filter((id) => !known.includes(id))` calculado a partir do membro recebido.
- Ao alternar uma função: se já estava marcada, desmarca; se não, e `selected.size >= ROLES_PER_MEMBER_MAX`, não liga e mostra o aviso de limite (`role="alert"`, classe `field-error`); senão liga.
- Linhas: para cada função de `roles` e cada órfã, um `<li className="funcao-row">` com `<button type="button" role="switch" aria-checked={on} className="funcao-switch" onClick={...}>`. Dentro do botão: `<span className="funcao-row-name">{nome}</span>` e `<span className="funcao-switch-track" aria-hidden="true"><span className="funcao-switch-knob" /></span>`. Nome da órfã: "Função excluída".
- Vazio (sem funções nem órfãs): `<div className="empty-card">` com "Nenhuma função cadastrada" (título) e a frase da especificação. Sem Salvar; só Cancelar.
- Salvar: `ordered = [...known.filter((id) => selected.has(id)), ...orphans.filter((id) => selected.has(id))]`; `api.setMemberRoles(ministryId, member.uid, ordered)`; `onSaved(ordered)`. Erro: `role="alert"` com `className="error-box"` e "Não foi possível salvar. Tente de novo.", folha aberta.
- Título: `Funções de ${displayName ?? email ?? 'Pessoa'}`.

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- MemberRolesSheet`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/MemberRolesSheet.tsx apps/web/src/agenda/MemberRolesSheet.test.tsx
git commit -m "feat(agenda): folha Funções de {nome} com alternâncias e limite de 30" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T8: tela `FuncoesPage` (`agenda/FuncoesPage.tsx`)

**Files:**
- Create: `apps/web/src/agenda/FuncoesPage.tsx`
- Create: `apps/web/src/agenda/FuncoesPage.test.tsx`

**Interfaces:**
- Consumes: `AgendaApi`, `MemberEntry` (T2); `roleSummary` (T1); `NovaFuncaoSheet` (T6); `MemberRolesSheet` (T7); `ConfirmDialog` (`viewer/ConfirmDialog.tsx`); `initialsOf` (`ui/initials.ts`).
- Produces: `FuncoesPage`. Usada por T9.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/FuncoesPage.test.tsx`. Renderizar dentro de `MemoryRouter` (há `Link`). Api falsa com `listRoles`, `listMembers`, `createRole`, `deleteRole`, `setMemberRoles` como `vi.fn`. Casos (nomes exatos):

1. `'mostra esqueletos enquanto carrega'`: `listRoles` pendente; `aria-busy="true"` e "Carregando…" presente.
2. `'sem funções: vazio com a frase da especificação; membros com "Sem função"'`: título "Nenhuma função cadastrada"; texto "Crie funções como Guitarra, Backing Vocal ou Sonoplastia para escalar a equipe."; linha de membro com "Sem função".
3. `'lista as funções e o resumo de cada membro'`: funções Guitarra e Backing Vocal; membro com ['backing-vocal','guitarra'] → botão "Funções de Ana: Guitarra, Backing Vocal".
4. `'o nome da função não é botão'`: `queryByRole('button', { name: 'Guitarra' })` é nulo.
5. `'erro ao carregar: alerta e Tentar de novo recarrega'`: `listRoles` rejeita na 1ª chamada; "Tentar de novo" chama `listRoles` de novo e mostra a lista.
6. `'excluir abre a confirmação com o texto exato e apaga'`: botão "Excluir função Guitarra" → diálogo com título `Excluir função "Guitarra"?`; corpo "Quem já tem essa função marcada continua com ela até você desmarcar. Escalas futuras que a usarem vão precisar de ajuste manual."; "Excluir" → `deleteRole('hajaluz','guitarra')`.
7. `'erro ao excluir mantém a confirmação com a mensagem'`: `deleteRole` rejeita → "Não foi possível excluir. Tente de novo." no diálogo, que continua aberto.
8. `'Nova função abre a folha'`: "+ Nova função" → diálogo "Nova função".

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- FuncoesPage`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/FuncoesPage.tsx`. Estrutura:

- Estados: `data: { roles: Role[]; members: MemberEntry[] } | null`, `loadError: boolean`, `attempt: number` (sobe para reler), `sheet: 'nova' | { member: MemberEntry } | null`, `confirm: { role: Role; opener: HTMLElement | null } | null`, `deleting: boolean`, `deleteError: string | null`.
- Carga: `useEffect` com `Promise.all([api.listRoles(ministryId), api.listMembers(ministryId)])`, com flag `active` no cleanup (padrão de `PeoplePage`). Erro → `loadError`. "Tentar de novo" zera o erro e sobe `attempt`.
- Casca: `<section className="people-screen">`, `<Link to={backTo} className="back">‹ Voltar</Link>`, `<p className="section-eyebrow">Agenda</p>`, `<h1 className="mn-section-title">Funções</h1>`.
- Seção 1: `<div className="people-section-head"><h2 className="mn-section-title">Funções cadastradas</h2><span className="section-count">{roles.length}</span></div>`. Botão `+ Nova função` com classe `funcao-add`. Sem funções: `<div className="empty-card">` com "Nenhuma função cadastrada" e a frase. Com funções: `<ul className="funcao-list">`, uma `<li className="funcao-row">` por função com `<span className="funcao-row-name">{name}</span>` (texto, não botão) e `<button type="button" className="funcao-trash" aria-label={`Excluir função ${name}`}>` com lixeira SVG de 18 px (`stroke="currentColor"`, `aria-hidden`).
- Seção 2: `<div className="people-section-head"><h2 className="mn-section-title">Equipe</h2><span className="section-count">{members.length}</span></div>`. `<ul className="person-list">` com `.person-row`: avatar `.person-row-avatar` (`initialsOf(name)`, `aria-hidden`), `.person-row-text` com `.person-row-name`, e `<button type="button" className="funcao-summary" aria-label={`Funções de ${name}: ${summary}`}>{summary}</button>` com `summary = roleSummary(member.roles, roles)`.
- Skeleton: três linhas como `Skeleton()` de `PeoplePage.tsx` (`.skeleton-avatar`, `.skeleton-title`, `.skeleton-line`), `aria-busy`, com `<li className="sr-only">Carregando…</li>`.
- Erro: `<div role="alert" className="error-box">` com "Não foi possível carregar. Tente de novo." e botão "Tentar de novo" (`btn btn-primary`).
- Folhas: `sheet === 'nova'` → `NovaFuncaoSheet` com `existingIds = new Set(roles.map((r) => r.id))`, `returnTo` = o botão que abriu; `onCreated` fecha e sobe `attempt`. `sheet.member` → `MemberRolesSheet`; `onSaved` fecha e sobe `attempt`.
- Exclusão: `ConfirmDialog` de `viewer/ConfirmDialog.tsx`, `title={`Excluir função "${role.name}"?`}`, `confirmLabel="Excluir"`, `busy={deleting}`, `error={deleteError}`, `opener`. Corpo, exatamente: "Quem já tem essa função marcada continua com ela até você desmarcar. Escalas futuras que a usarem vão precisar de ajuste manual." Confirmar: `deleteRole`, depois fecha e sobe `attempt`; erro → `deleteError = "Não foi possível excluir. Tente de novo."` e o diálogo continua aberto.

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- FuncoesPage`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/FuncoesPage.tsx apps/web/src/agenda/FuncoesPage.test.tsx
git commit -m "feat(agenda): tela Funções com estados de carga, vazio, erro e exclusão" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T9: rota `/agenda/funcoes` (`agenda/FuncoesRoute.tsx`, `App.tsx`)

**Files:**
- Create: `apps/web/src/agenda/FuncoesRoute.tsx`
- Modify: `apps/web/src/App.tsx` (import e uma linha de rota)
- Create: `apps/web/src/App.funcoes.test.tsx`

**Interfaces:**
- Consumes: `createAgendaApi` (T2), `FuncoesPage` (T8), `RequireRole` (já existente).
- Produces: a rota. Não altera `App` props.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/App.funcoes.test.tsx` copiando o `setup(scenario)` de `App.upload.test.tsx` (`createFakeGateway`, `signInAs`, `fakeStatsApi`, `fakeCatalogApi`, `createFakeMinistriesApi`, `services = {} as FirebaseServices`) e acrescentando, no topo:

```ts
vi.mock('./agenda/agendaApi', () => ({
  createAgendaApi: vi.fn(() => fakeAgendaApi()),
}));
```

`fakeAgendaApi()` é uma api falsa local com `listRoles` (`[]`), `listMembers` (`[]`). Passar `initialPath="/agenda/funcoes"` ao `App`. Casos:

1. `'admin do ministério vê a tela Funções'`: heading "Funções" visível.
2. `'a tela não mostra a barra inferior'`: `queryByRole('navigation', { name: 'Principal' })` é nulo.
3. `'membro comum é levado de volta, sem ver a tela'`: `queryByRole('heading', { name: 'Funções' })` é nulo.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- App.funcoes`
Expected: falha (a rota não existe; o admin cai em `*` → `/`).

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/FuncoesRoute.tsx`:

```tsx
import { useMemo } from 'react';
import { useAuth } from '../auth/useAuth';
import type { FirebaseServices } from '../lib/firebase';
import { createAgendaApi } from './agendaApi';
import { FuncoesPage } from './FuncoesPage';

/** Rota /agenda/funcoes: o RequireRole já exige admin do ministério. */
export function FuncoesRoute({ services }: { services: FirebaseServices }) {
  const { user, ministry } = useAuth();
  const api = useMemo(() => createAgendaApi(services), [services]);
  if (!ministry) return null;
  return (
    <FuncoesPage
      key={ministry.id}
      api={api}
      ministryId={ministry.id}
      createdBy={user?.uid ?? ''}
    />
  );
}
```

Em `apps/web/src/App.tsx`:
- importar: `import { FuncoesRoute } from './agenda/FuncoesRoute';`
- dentro do bloco `<Route element={<RequireRole when="ministryAdmin" />}>`, depois da linha de `/pessoas`, acrescentar:
  `<Route path="/agenda/funcoes" element={<FuncoesRoute services={services} />} />`

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- App.funcoes`
Expected: todos verdes. Depois rodar `npm test -w apps/web -- App.` para confirmar que os outros testes de `App` seguem verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/FuncoesRoute.tsx apps/web/src/App.tsx apps/web/src/App.funcoes.test.tsx
git commit -m "feat(agenda): rota /agenda/funcoes para admin do ministério" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T10: E2E do fluxo principal (`e2e/funcoes.spec.ts`)

**Files:**
- Create: `e2e/funcoes.spec.ts`

**Interfaces:**
- Consumes: fixtures de `e2e/fixtures/app.ts`: `signInAs`, `registerVisitor`, `promoteToMember` (linha ~103), `shot`, `expect`, `test`. Ver `e2e/people.spec.ts` para o fluxo de aprovação do membro.
- Produces: 1 teste E2E. Roda no CI (`npm run test:e2e`), não localmente neste Windows (sem Java/Docker).

- [ ] **Step 1: Escrever o teste**

Um único teste, em ordem, porque o E2E compartilha o emulador (`workers: 1`):

```ts
test('admin cria, escala e exclui uma função; nome repetido mostra erro no campo', async ({
  page,
  browser,
}, testInfo) => {
  // Membro de teste no ministério antes de abrir Funções (ver people.spec.ts e promoteToMember).
  const musico = await registerVisitor('musico');
  await promoteToMember(browser, testInfo, musico);

  await signInAs(page, 'admin');
  // Entrada pela URL: a engrenagem só aparece na raiz Agenda (#194, decisão D1).
  await page.goto('/agenda/funcoes');
  await expect(page.getByRole('heading', { name: 'Funções', exact: true })).toBeVisible();

  // Criar
  await page.getByRole('button', { name: '+ Nova função' }).click();
  await page.getByLabel('Nome').fill('Guitarra');
  await page.getByRole('button', { name: 'Criar função' }).click();
  await expect(page.getByText('Guitarra', { exact: true })).toBeVisible();
  await shot(page, testInfo, 'funcoes-1-criada');

  // Duplicata (sem acento e caixa): erro no campo, a folha continua aberta
  await page.getByRole('button', { name: '+ Nova função' }).click();
  await page.getByLabel('Nome').fill('GUITARRA');
  await page.getByRole('button', { name: 'Criar função' }).click();
  await expect(page.getByText('Já existe uma função com esse nome.')).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar' }).click();

  // Escalar: marcar a função para o membro
  await page.getByRole('button', { name: new RegExp(`Funções de ${musico.name}`) }).click();
  await page.getByRole('switch', { name: 'Guitarra' }).click();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('button', { name: new RegExp(`Funções de ${musico.name}: Guitarra`) })).toBeVisible();
  await shot(page, testInfo, 'funcoes-2-atribuida');

  // Excluir: a confirmação cita o nome
  await page.getByRole('button', { name: 'Excluir função Guitarra' }).click();
  await expect(page.getByRole('heading', { name: 'Excluir função "Guitarra"?' })).toBeVisible();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(page.getByText('Guitarra', { exact: true })).toHaveCount(0);
  await shot(page, testInfo, 'funcoes-3-excluida');
});
```

Conferir antes de fechar: `registerVisitor` devolve `Account` com `name` (ver `e2e/fixtures/app.ts`, linha ~81); `promoteToMember` pode exigir a aprovação do admin — se exigir, seguir o fluxo de `people.spec.ts`. Se `shot` tiver outra assinatura, ajustar.

- [ ] **Step 2: Rodar**

Local: não roda neste Windows (sem Java 21 para o emulador). Rodar no CI (`npm run test:e2e`) ou, com Docker, `docker compose run --rm --no-deps emulators npm run test:e2e`. Se não rodar, dizer isso no relatório, sem marcar como verde.

- [ ] **Step 3: Commit**

```bash
git add e2e/funcoes.spec.ts
git commit -m "test(e2e): fluxo de Funções (criar, escalar, duplicata, excluir)" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T11: documentação (`docs/sistema.md`, `docs/design-system.md`)

**Files:**
- Modify: `docs/sistema.md` (309 linhas; alvo de ~300)
- Modify: `docs/design-system.md`

**Interfaces:**
- Consumes: decisões D1–D5 e limites deste plano.

- [ ] **Step 1: `docs/sistema.md`**

- Em "Telas": acrescentar "Funções da Agenda (`/agenda/funcoes`, admin do ministério): cadastra e exclui funções e marca as funções de cada membro. Sem entrada visível até a tela Agenda (#194)."
- Em "Limites conhecidos e pendências": (a) id de função só em ASCII: letras sem decomposição (ß, ø) viram `-`; (b) excluir função não apaga atribuições (cascata na entrega 5a+); (c) função excluída continua marcada nos membros até ser desmarcada (D2).
- Enxugar para ≤ 300 linhas: achar uma seção redundante ou repetida e condensar, sem perder informação. Registrar no commit quantas linhas foram tiradas e de onde.

- [ ] **Step 2: `docs/design-system.md`**

Na seção de componentes, acrescentar a "alternância de lista" (`.funcao-switch`, `role="switch"`, trilho 52×30 em `--color-border-strong`, ligada em `--color-accent`, bolinha `--color-on-accent`, alvo mínimo 44 px). Sem token novo. Se o documento tiver tabela de componentes, acrescentar uma linha.

- [ ] **Step 3: Verificar**

Run: `npm run test:harness` (confere que todo token citado está documentado).
Expected: verde.

- [ ] **Step 4: Commit**

```bash
git add docs/sistema.md docs/design-system.md
git commit -m "docs(agenda): tela Funções em sistema.md e alternância em design-system" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T12: verificação final e PR rascunho (orquestrador)

**Files:** nenhum arquivo novo.

- [ ] **Step 1: Verificação local**

Run, nesta ordem:
- `npm test -w apps/web` → todos verdes.
- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `npm run test:harness`
- `npx prettier --check apps/web/src/agenda apps/web/src/ui apps/web/src/App.tsx apps/web/src/App.funcoes.test.tsx e2e/funcoes.spec.ts docs/sistema.md docs/design-system.md`

- [ ] **Step 2: Conferências de escopo**

- `git grep -n "\.role-" -- apps/web/src/agenda apps/web/src/ui/redesign-agenda.css` → vazio (D3).
- `git diff --name-only origin/develop...HEAD` → nenhum arquivo em `apps/web/src/viewer/`, `setlists/`, `pad/` (não há teste no celular); nenhum arquivo de `.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md` ou `CLAUDE.md`.
- `firestore.rules` não mudou (a Rule já está na #191).

- [ ] **Step 3: Revisão**

`code-reviewer` (Sonnet, high) no diff inteiro. Pendência crítica ou importante aberta bloqueia o PR de sair de rascunho.

- [ ] **Step 4: Push e PR rascunho**

- `git push -u origin feat/192-agenda-funcoes`
- Corpo do PR em arquivo temporário fora do repositório, seguindo `.github/pull_request_template.md`, com:
  - `Resolve #192` e `Parte de #183`.
  - "Paper pendente: Funções (lista, Nova função, Funções de {nome}, confirmação de exclusão)" (D8).
  - Teste no celular: não se aplica (nada em `viewer/`, `setlists/` ou `pad/`).
  - D1: a tela não tem entrada visível até a #194; o acesso é pela URL.
  - D2 a D5: os desvios e defaults deste plano.
  - O que testar na produção: ver a tela só com admin; criar, escalar, excluir; duplicata.
  - Fim do corpo: `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- `gh pr create --base develop --draft --title "feat(agenda): sub-aba Funções" --body-file <arquivo>` (`--base` é obrigatório).

- [ ] **Step 5: Conferir**

`gh pr view --json isDraft,baseRefName,title` → rascunho, base `develop`.
