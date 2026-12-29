# Agenda e Escala: dados e Security Rules (#191) · Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** criar a base de dados do módulo Agenda/Escala (funções, indisponibilidade, escalas e atribuições) com Security Rules, índices compostos e tipos TypeScript, sem nenhuma tela.

**Architecture:** quatro coleções novas sob `ministries/{mid}` e um campo novo em `members` (`roles`). Cada atribuição é um documento próprio (`schedules/{sid}/assignments/{memberId}_{roleId}`), com cópias de `ministryId`, `scheduleId` e `date` para permitir a consulta "Minha Escala" por `memberId` (consulta de grupo). Ids determinísticos garantem unicidade sem transação: `roles` pelo nome normalizado, `unavailability` por `{memberId}_{date}`, `assignments` por `{memberId}_{roleId}`. Regras de escrita: admin do ministério administra escalas, funções e `members.roles`; a própria pessoa registra e remove a própria indisponibilidade e responde a própria presença (`pending` → `confirmed` | `absent`).

**Tech Stack:** Firestore Security Rules testadas com `@firebase/rules-unit-testing` no emulador (`tests/rules`), Vitest para índices (`tests/config`) e tipos (`apps/web`), TypeScript strict em `apps/web`.

**Spec:** issue #191 (entrega 1/11) e Análise Agêntica da issue-mãe #183 (critérios, decisões técnicas e riscos). Modelo de dados de referência: `docs/superpowers/specs/2026-11-13-church-cifras-design.md` §6.5 e §6.8. Regras de membro e admin: `docs/superpowers/plans/2026-12-05-174-membro-edita-repertorio.md` (padrão `isMemberOf` / `isMinistryAdmin`).

## Global Constraints

- **Sem tela, sem função de API:** esta entrega só traz Rules, índices, tipos e documentação. `apps/web/src/agenda/` tem só `types.ts`. Funções de normalização de nome e montagem de ids ficam para #192/#193.
- **Ids determinísticos (contrato):**
  - `roles/{roleId}`: `roleId` = nome normalizado (minúsculas, sem acento, sequências de espaço e pontuação viram `-`), regex `[a-z0-9-]{1,60}`.
  - `unavailability/{id}`: `id` = `${memberId}_${date}`.
  - `assignments/{id}`: `id` = `${memberId}_${roleId}`.
  - `_` separa as partes. Nem `roleId` nem `date` contêm `_`, então o split é inequívoco.
- **Limite de funções por pessoa:** `members.roles` tem no máximo 30 itens.
- **Commits:** branch `feat/191-agenda-dados-rules` (nunca `main` nem `develop`). Conventional Commits em inglês, terminados com `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`. Cada tarefa faz `git add` só dos próprios arquivos.
- **Travas do AGENTS.md:** nenhum arquivo de `.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md` ou `CLAUDE.md` é alterado. `firestore.rules` e `firestore.indexes.json` não são trava.
- **Teste no celular:** não se aplica. Nada em `apps/web/src/viewer/`, `setlists/` ou `pad/`.
- **Regra "teste antes do código":** cada tarefa de Rules tem casos de **permitir** e de **negar**. Os de negar já passam com a regra atual (default deny), então o vermelho vem dos casos de permitir.
- **Verificação de Rules:** esta máquina Windows não tem Java nem Docker. O vermelho e o verde das Rules são vistos no CI (`npm run test:rules`), ou em `docker compose run --rm --no-deps emulators npm run test:rules` se o Docker estiver disponível. Quem executar deve colar a saída do vermelho antes de implementar e reportar se não conseguiu rodar.
- **Comandos:** `npm test -w @cifras/tests -- firestore-indexes` (índices), `npm test -w apps/web -- agenda` (tipos), `npm run typecheck`, `npm run lint`, `npm run test:rules` (ao fim).

## Review Focus

Cinco pontos que o spec implica e que mais podem morder quem implementa. Cada um tem teste na tarefa dona.

1. **Consulta de grupo precisa de regra de grupo.** `collectionGroup('assignments')` não é avaliada pela regra de `ministries/{mid}/schedules/{sid}/assignments/{id}`. Sem `match /{path=**}/assignments/{assignmentId}`, "Minha Escala" falha com `permission-denied`. Teste: Tarefa 5.
2. **RSVP só muda o status, e só de `pending`.** A pessoa não troca `confirmed` por `absent` nem volta a `pending`, e não altera outros campos. Teste: Tarefa 5.
3. **Admin não muda status de terceiros.** O admin cria a atribuição com `pending` e não consegue setar `status` nem `statusAt`. Teste: Tarefa 5.
4. **Cópias denormalizadas são validadas.** `ministryId`, `scheduleId` e `date` da atribuição têm de bater com o caminho e com a escala (`get()`). Por isso `date` da escala é imutável. Teste: Tarefa 5.
5. **Duplicata sem transação.** Como não há regra de `update` para `roles` nem para `unavailability`, um segundo `setDoc` no mesmo id é negado. Para `assignments`, o `createdAt` novo nega a sobrescrita. Testes: Tarefas 3, 4 e 5.

## Decisões do tech-lead (não reabrir sem a pessoa)

- **`roles`: sem update.** Renomear é excluir e criar de novo. Motivo: o id é o nome normalizado, e um update de nome mudaria o id. `isDefault` (citado na Análise) **fica de fora**: nenhuma entrega usa, e entra quando houver função padrão.
- **`unavailability`: só criar e remover, pela própria pessoa.** Sem update e sem poder do admin sobre indisponibilidade de terceiros (decisão da Análise: "Só admin administra indisponibilidade de terceiros não existe").
- **`schedules`: `date` é imutável depois de criada.** As atribuições guardam a cópia de `date` para o índice; permitir mudar a data exigiria reescrever todas as atribuições, e as Rules não garantem isso. Título e horário podem mudar. Para trocar a data, exclui e cria.
- **`assignments`: RSVP só `pending` → `confirmed` | `absent`.** Não há volta nem troca entre os dois. A UI da Análise já esconde os botões depois da resposta, então a Rules fecham o mesmo caminho.
- **`assignments`: admin cria com `pending`** e não altera `status`/`statusAt`. A regra de update do admin existe (decisão do spec), mas hoje só deixa passar a atualização que não toca status nem campos fixos. Trocar a função é apagar e criar, porque o id depende de `roleId`.
- **Cascata de exclusão** (escala com atribuições, função com atribuições) é feita pelo cliente em batch, como na Análise. As Rules não impedem apagar uma escala com atribuições; isso é responsabilidade do cliente em #195/#198.
- **Rules não validam acento na normalização de `roleId`, nem cada item de `members.roles`** (o Firestore não itera listas). O cliente grava só ids de `roles` existentes. Limite registrado em `docs/sistema.md` (Tarefa 6).

## Grupos e ordem

| Grupo | Tarefas | Dono | Arquivos (sem sobreposição) |
| --- | --- | --- | --- |
| 1 (paralelo) | 1 | backend-dev | `firestore.indexes.json`, `tests/config/firestore-indexes.test.ts` |
| 1 (paralelo) | 2 | frontend-dev | `apps/web/src/agenda/types.ts`, `apps/web/src/agenda/types.test.ts` |
| 1 (paralelo) | 6 | backend-dev | `docs/sistema.md` |
| 2 (série) | 3 → 4 → 5 | backend-dev | `firestore.rules`, `tests/rules/agenda.rules.test.ts` (criado na 3) |
| 3 | 7 | orquestrador | nenhum arquivo: verificação final |

- O grupo 2 é série porque as três tarefas editam o mesmo `firestore.rules` e o mesmo arquivo de teste. Não dividir entre agentes.
- O grupo 1 pode rodar em paralelo entre agentes diferentes porque não há arquivo compartilhado. Commits em série, um por vez, na ordem 1, 2, 6, 3, 4, 5.
- A Tarefa 6 (docs) é escrita a partir deste plano; revisar contra o `firestore.rules` final antes do PR.

---

### Task 1: Índices compostos (`firestore.indexes.json`)

**Files:**
- Modify: `tests/config/firestore-indexes.test.ts`
- Modify: `firestore.indexes.json`

**Interfaces:**
- Consumes: nada.
- Produces: índices que a Tarefa 5 (Minha Escala) e a #193 (Indisponibilidade) usam. A ativação em produção acontece no deploy normal (`firebase deploy --only firestore` já está na lista de `deploy.yml`). Requisito da Análise: "Ativado" antes da #197 entrar em produção.

- [ ] **Step 1: Escrever o teste que falha**

Acrescentar ao fim de `tests/config/firestore-indexes.test.ts`, dentro do `describe('firestore.indexes.json')`:

```ts
  describe('agenda: índices compostos', () => {
    const indexes: unknown[] = config.indexes ?? [];

    it('consulta de grupo de assignments por memberId + ministryId, ordenada por date', () => {
      expect(indexes).toContainEqual({
        collectionGroup: 'assignments',
        queryScope: 'COLLECTION_GROUP',
        fields: [
          { fieldPath: 'memberId', order: 'ASCENDING' },
          { fieldPath: 'ministryId', order: 'ASCENDING' },
          { fieldPath: 'date', order: 'ASCENDING' },
        ],
      });
    });

    it('consulta de unavailability por memberId, ordenada por date', () => {
      expect(indexes).toContainEqual({
        collectionGroup: 'unavailability',
        queryScope: 'COLLECTION',
        fields: [
          { fieldPath: 'memberId', order: 'ASCENDING' },
          { fieldPath: 'date', order: 'ASCENDING' },
        ],
      });
    });
  });
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w @cifras/tests -- firestore-indexes`
Expected: 2 falhas em `agenda: índices compostos` (`indexes` está vazio).

- [ ] **Step 3: Implementar**

Em `firestore.indexes.json`, trocar `"indexes": [],` (linha 2) por:

```json
  "indexes": [
    {
      "collectionGroup": "assignments",
      "queryScope": "COLLECTION_GROUP",
      "fields": [
        { "fieldPath": "memberId", "order": "ASCENDING" },
        { "fieldPath": "ministryId", "order": "ASCENDING" },
        { "fieldPath": "date", "order": "ASCENDING" }
      ]
    },
    {
      "collectionGroup": "unavailability",
      "queryScope": "COLLECTION",
      "fields": [
        { "fieldPath": "memberId", "order": "ASCENDING" },
        { "fieldPath": "date", "order": "ASCENDING" }
      ]
    }
  ],
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w @cifras/tests -- firestore-indexes`
Expected: todos os testes do arquivo passam (os de TTL e de `setlists` continuam verdes).

- [ ] **Step 5: Commit**

```bash
git add firestore.indexes.json tests/config/firestore-indexes.test.ts
git commit -m "feat(agenda): composite indexes for assignments and unavailability" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Tipos TypeScript da Agenda (`apps/web/src/agenda/types.ts`)

**Files:**
- Create: `apps/web/src/agenda/types.test.ts`
- Create: `apps/web/src/agenda/types.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `AssignmentStatus`, `Role`, `Unavailability`, `Schedule`, `Assignment`, `MemberRoles`. Consumidos pelas #192 a #198 (sem import agora).

Padrão: `apps/web/src/setlists/types.ts` (datas como `Date`, `createdAt: Date | null` enquanto o timestamp do servidor está pendente, `id` como string). Só tipos, sem funções.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/types.test.ts`:

```ts
import { describe, expectTypeOf, it } from 'vitest';
import type { Assignment, AssignmentStatus, MemberRoles, Role, Schedule, Unavailability } from './types';

describe('tipos da agenda', () => {
  it('status de presença são exatamente pending, confirmed e absent', () => {
    expectTypeOf<AssignmentStatus>().toEqualTypeOf<'pending' | 'confirmed' | 'absent'>();
  });

  it('Role, Schedule e Unavailability têm id string e createdAt Date | null', () => {
    expectTypeOf<Role['id']>().toEqualTypeOf<string>();
    expectTypeOf<Role['createdAt']>().toEqualTypeOf<Date | null>();
    expectTypeOf<Schedule['id']>().toEqualTypeOf<string>();
    expectTypeOf<Schedule['date']>().toEqualTypeOf<string>();
    expectTypeOf<Schedule['time']>().toEqualTypeOf<string>();
    expectTypeOf<Unavailability['memberId']>().toEqualTypeOf<string>();
    expectTypeOf<Unavailability['reason']>().toEqualTypeOf<string | undefined>();
  });

  it('Assignment traz as cópias de ministryId, scheduleId e date; statusAt é opcional', () => {
    expectTypeOf<Assignment['ministryId']>().toEqualTypeOf<string>();
    expectTypeOf<Assignment['scheduleId']>().toEqualTypeOf<string>();
    expectTypeOf<Assignment['date']>().toEqualTypeOf<string>();
    expectTypeOf<Assignment['status']>().toEqualTypeOf<AssignmentStatus>();
    expectTypeOf<Assignment['statusAt']>().toEqualTypeOf<Date | undefined>();
  });

  it('MemberRoles guarda a lista de ids de função', () => {
    expectTypeOf<MemberRoles['roles']>().toEqualTypeOf<string[]>();
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm run typecheck`
Expected: erro de módulo não encontrado (`./types`), porque o arquivo ainda não existe.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/types.ts`:

```ts
/** Presença por atribuição (RSVP). Toda atribuição nasce `pending`. */
export type AssignmentStatus = 'pending' | 'confirmed' | 'absent';

/** `ministries/{mid}/roles/{roleId}`. */
export interface Role {
  /** Nome normalizado (minúsculas, sem acento, `-` no lugar de espaço e pontuação). É o id do documento. */
  id: string;
  /** Nome como o admin digitou (1 a 40 caracteres). */
  name: string;
  /** `null` enquanto o timestamp do servidor está pendente. */
  createdAt: Date | null;
}

/** `ministries/{mid}/unavailability/{memberId}_{date}`. */
export interface Unavailability {
  /** `${memberId}_${date}` */
  id: string;
  memberId: string;
  /** YYYY-MM-DD */
  date: string;
  /** Motivo opcional (até 120 caracteres). */
  reason?: string;
  createdAt: Date | null;
}

/** `ministries/{mid}/schedules/{sid}`. A data é imutável depois de criada. */
export interface Schedule {
  id: string;
  title: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:mm */
  time: string;
  createdAt: Date | null;
}

/** `ministries/{mid}/schedules/{sid}/assignments/{memberId}_{roleId}`. */
export interface Assignment {
  /** `${memberId}_${roleId}` */
  id: string;
  memberId: string;
  roleId: string;
  /** Cópias da escala, para a consulta de grupo de "Minha Escala" (ver índices). */
  ministryId: string;
  scheduleId: string;
  date: string;
  status: AssignmentStatus;
  /** Quando a presença foi respondida. Ausente enquanto `pending`. */
  statusAt?: Date;
  createdAt: Date | null;
}

/** Campo `roles` de `ministries/{mid}/members/{uid}`: ids de `roles` que a pessoa exerce. */
export interface MemberRoles {
  roles: string[];
}
```

- [ ] **Step 4: Ver passar**

Run: `npm run typecheck` e depois `npm test -w apps/web -- agenda`
Expected: typecheck sem erro; `types.test.ts` passa (o arquivo de teste roda; as asserções são de tipo, verificadas pelo typecheck).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/types.ts apps/web/src/agenda/types.test.ts
git commit -m "feat(agenda): types for roles, unavailability, schedules and assignments" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Rules de `members.roles` e `roles`

**Files:**
- Create: `tests/rules/agenda.rules.test.ts`
- Modify: `firestore.rules` (funções novas perto de `isMinistryAdmin`; blocos novos dentro de `match /ministries/{mid}`)

**Interfaces:**
- Consumes: `isMemberOf`, `isMinistryAdmin`, `validDate` (já existem em `firestore.rules`).
- Produces: `validRoleId(id)` e `validRole(data)`, reaproveitados pelas tarefas 5 (que checa `exists(roles/...)`).

- [ ] **Step 1: Escrever os testes que falham**

Criar `tests/rules/agenda.rules.test.ts` com o cabeçalho e o seed abaixo. As tarefas 4 e 5 acrescentam blocos `describe` neste mesmo arquivo.

```ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, doc, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-church-cifras',
    firestore: {
      rules: readFileSync(resolve(import.meta.dirname, '../../firestore.rules'), 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

afterAll(async () => {
  await env.cleanup();
});

const H = 'ministries/hajaluz';
const db = (uid: string) => env.authenticatedContext(uid).firestore();
const ADMIN = 'm1';
const MEMBER = 'm2';
const OUTSIDER = 'o1'; // membro de outro ministério

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    await setDoc(doc(d, `${H}/members/${ADMIN}`), { uid: ADMIN, role: 'admin' });
    await setDoc(doc(d, `${H}/members/${MEMBER}`), { uid: MEMBER, role: 'member', roles: [] });
    await setDoc(doc(d, 'ministries/outro/members/o1'), { uid: 'o1', role: 'member' });
    await setDoc(doc(d, `${H}/roles/guitarra`), { name: 'Guitarra', createdBy: ADMIN, createdAt: Timestamp.now() });
    await setDoc(doc(d, `${H}/schedules/s1`), {
      title: 'Culto', date: '2099-12-31', time: '19:00', createdBy: ADMIN, createdAt: Timestamp.now(),
    });
    await setDoc(doc(d, `${H}/schedules/s1/assignments/${MEMBER}_guitarra`), {
      memberId: MEMBER, roleId: 'guitarra', ministryId: 'hajaluz', scheduleId: 's1', date: '2099-12-31',
      status: 'pending', createdBy: ADMIN, createdAt: Timestamp.now(),
    });
  });
});

describe('members.roles', () => {
  it('admin do ministério atualiza só roles', async () => {
    await assertSucceeds(updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles: ['guitarra'] }));
  });
  it('admin aceita lista vazia', async () => {
    await assertSucceeds(updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles: [] }));
  });
  it('nega roles com mais de 30 itens', async () => {
    const roles = Array.from({ length: 31 }, (_, i) => `f${i}`);
    await assertFails(updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles }));
  });
  it('nega roles que não é lista', async () => {
    await assertFails(updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles: 'guitarra' }));
  });
  it('nega admin alterando outro campo junto de roles (ex.: role)', async () => {
    await assertFails(
      updateDoc(doc(db(ADMIN), `${H}/members/${MEMBER}`), { roles: ['guitarra'], role: 'admin' }),
    );
  });
  it('nega membro editando o próprio roles', async () => {
    await assertFails(updateDoc(doc(db(MEMBER), `${H}/members/${MEMBER}`), { roles: ['guitarra'] }));
  });
  it('nega admin de outro ministério', async () => {
    await assertFails(updateDoc(doc(db(OUTSIDER), `${H}/members/${MEMBER}`), { roles: ['guitarra'] }));
  });
  it('nega criar member pelo cliente (continua fechado)', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/members/novo`), { uid: 'novo', role: 'member', roles: [] }));
  });
});

describe('roles', () => {
  const novo = () => ({ name: 'Saxofonista', createdBy: ADMIN, createdAt: serverTimestamp() });

  it('membro lê as funções do ministério', async () => {
    const { getDoc } = await import('firebase/firestore');
    await assertSucceeds(getDoc(doc(db(MEMBER), `${H}/roles/guitarra`)));
  });
  it('nega membro de outro ministério lendo as funções', async () => {
    const { getDoc } = await import('firebase/firestore');
    await assertFails(getDoc(doc(db(OUTSIDER), `${H}/roles/guitarra`)));
  });
  it('admin cria função com id = nome normalizado', async () => {
    await assertSucceeds(setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), novo()));
  });
  it('admin cria função com id composto (hífen)', async () => {
    await assertSucceeds(
      setDoc(doc(db(ADMIN), `${H}/roles/backing-vocal`), { ...novo(), name: 'Backing Vocal' }),
    );
  });
  it.each([
    ['maiúscula no id', 'Saxofonista'],
    ['acento no id', 'saxofonísta'],
    ['espaço no id', 'backing vocal'],
    ['underscore no id', 'backing_vocal'],
  ])('nega id com %s', async (_nome, id) => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/${id}`), novo()));
  });
  it('nega membro criando função', async () => {
    await assertFails(setDoc(doc(db(MEMBER), `${H}/roles/saxofonista`), novo()));
  });
  it('nega nome vazio ou maior que 40 caracteres', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/a`), { ...novo(), name: '' }));
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/b`), { ...novo(), name: 'x'.repeat(41) }));
  });
  it('nega campo extra (ex.: isDefault nesta entrega)', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), { ...novo(), isDefault: true }));
  });
  it('nega createdBy de outra pessoa', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/saxofonista`), { ...novo(), createdBy: MEMBER }));
  });
  it('nega recriar função já existente (sem update)', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/roles/guitarra`), { ...novo(), name: 'Guitarra 2' }));
  });
  it('nega update de função mesmo para admin (renomear = excluir e criar)', async () => {
    await assertFails(updateDoc(doc(db(ADMIN), `${H}/roles/guitarra`), { name: 'Violão' }));
  });
  it('admin apaga função', async () => {
    await assertSucceeds(deleteDoc(doc(db(ADMIN), `${H}/roles/guitarra`)));
  });
  it('nega membro apagando função', async () => {
    await assertFails(deleteDoc(doc(db(MEMBER), `${H}/roles/guitarra`)));
  });
});
```

Observação para quem implementa: os testes de `getDoc` usam `import()` dinâmico só para não repetir a linha de import; podem ser movidos para o topo com `getDoc` no import do `firebase/firestore`. Os testes de "nega" já passam hoje (default deny); os de "permite" são o vermelho.

- [ ] **Step 2: Ver falhar**

Run: `npm run test:rules` (CI ou Docker, ver Global Constraints).
Expected: vermelho em "admin do ministério atualiza só roles", "admin aceita lista vazia", "admin cria função...", "admin apaga função", "membro lê as funções" (permission-denied). Os de "nega" passam.

- [ ] **Step 3: Implementar**

Em `firestore.rules`, logo depois de `isMinistryAdmin`, acrescentar:

```
    // Id de função: nome normalizado (ver Global Constraints). Acento não é conferido aqui.
    function validRoleId(roleId) {
      return roleId.matches('[a-z0-9-]{1,60}');
    }

    function validRole(data) {
      return data.keys().hasOnly(['name', 'createdBy', 'createdAt'])
        && data.keys().hasAll(['name', 'createdBy', 'createdAt'])
        && data.name is string
        && data.name.size() >= 1 && data.name.size() <= 40
        && data.createdBy == request.auth.uid
        && data.createdAt == request.time;
    }
```

Dentro de `match /ministries/{mid} { ... }`, trocar `match /members/{uid}` para:

```
      match /members/{uid} {
        allow read: if signedIn() && (request.auth.uid == uid || isMinistryAdmin(mid) || isAppAdminClaim());
        allow create, delete: if false;
        // Admin do ministério grava só `roles` (funções exercidas). Create e delete seguem fechados.
        allow update: if isMinistryAdmin(mid)
          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['roles'])
          && request.resource.data.roles is list
          && request.resource.data.roles.size() <= 30;
      }
```

E acrescentar, junto aos outros `match` de `ministries/{mid}`:

```
      match /roles/{roleId} {
        allow read: if isMemberOf(mid);
        // Criar e apagar só do admin. Sem update: renomear é apagar e criar, e duplicata falha.
        allow create: if isMinistryAdmin(mid) && validRoleId(roleId) && validRole(request.resource.data);
        allow update: if false;
        allow delete: if isMinistryAdmin(mid);
      }
```

- [ ] **Step 4: Ver passar**

Run: `npm run test:rules`
Expected: todos os casos de `members.roles` e `roles` verdes; os testes existentes de `ministerios.rules.test.ts` (em especial "não cria members pelo cliente") continuam verdes, porque só `update` foi aberto.

- [ ] **Step 5: Commit**

```bash
git add firestore.rules tests/rules/agenda.rules.test.ts
git commit -m "feat(agenda): security rules for roles and members.roles" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Rules de `unavailability`

**Files:**
- Modify: `tests/rules/agenda.rules.test.ts` (acrescentar `describe('unavailability', ...)`)
- Modify: `firestore.rules` (função `validUnavailability` e bloco `match /unavailability/{unavailabilityId}`)

**Interfaces:**
- Consumes: `isMemberOf`, `validDate` (existente).
- Produces: a regra que a #193 (Indisponibilidade) e a #195 (seletor com conflito de data) usam: a própria pessoa grava, todo membro lê.

- [ ] **Step 1: Escrever os testes que falham**

Acrescentar ao fim de `tests/rules/agenda.rules.test.ts`:

```ts
describe('unavailability', () => {
  const path = (id: string) => `${H}/unavailability/${id}`;
  const body = (over: Record<string, unknown> = {}) => ({
    memberId: MEMBER, date: '2099-12-31', createdAt: serverTimestamp(), ...over,
  });

  it('membro registra a própria indisponibilidade (id = memberId_date)', async () => {
    await assertSucceeds(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body()));
  });
  it('aceita motivo opcional de até 120 caracteres', async () => {
    await assertSucceeds(
      setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body({ reason: 'x'.repeat(120) })),
    );
  });
  it('nega motivo com mais de 120 caracteres', async () => {
    await assertFails(
      setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body({ reason: 'x'.repeat(121) })),
    );
  });
  it('nega registrar indisponibilidade em nome de outra pessoa', async () => {
    await assertFails(setDoc(doc(db(MEMBER), path(`${ADMIN}_2099-12-31`)), body({ memberId: ADMIN })));
  });
  it('nega admin registrando indisponibilidade de terceiro', async () => {
    await assertFails(setDoc(doc(db(ADMIN), path(`${MEMBER}_2099-12-31`)), body()));
  });
  it('nega id que não é memberId_date (ex.: id livre)', async () => {
    await assertFails(setDoc(doc(db(MEMBER), path('livre')), body()));
  });
  it.each([['mês 13', '2099-13-01'], ['formato errado', '31/12/2099']])('nega data (%s)', async (_n, date) => {
    await assertFails(setDoc(doc(db(MEMBER), path(`${MEMBER}_${date}`)), body({ date })));
  });
  it('nega membro de outro ministério', async () => {
    await assertFails(setDoc(doc(db(OUTSIDER), path(`${OUTSIDER}_2099-12-31`)), body({ memberId: OUTSIDER })));
  });
  it('nega duplicata do mesmo par (memberId, date): sem update', async () => {
    await assertSucceeds(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body()));
    await assertFails(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body({ reason: 'de novo' })));
  });
  it('nega update da própria indisponibilidade', async () => {
    await assertSucceeds(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body()));
    await assertFails(updateDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), { reason: 'x' }));
  });
  it('membro remove a própria indisponibilidade', async () => {
    await assertSucceeds(setDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`)), body()));
    await assertSucceeds(deleteDoc(doc(db(MEMBER), path(`${MEMBER}_2099-12-31`))));
  });
  it('admin não remove indisponibilidade de terceiro', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path(`${MEMBER}_2099-12-31`)), { memberId: MEMBER, date: '2099-12-31', createdAt: Timestamp.now() });
    });
    await assertFails(deleteDoc(doc(db(ADMIN), path(`${MEMBER}_2099-12-31`))));
  });
  it('membro do ministério lê as indisponibilidades', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), path(`${ADMIN}_2099-12-30`)), { memberId: ADMIN, date: '2099-12-30', createdAt: Timestamp.now() });
    });
    const { getDoc } = await import('firebase/firestore');
    await assertSucceeds(getDoc(doc(db(MEMBER), path(`${ADMIN}_2099-12-30`))));
  });
  it('nega leitura de outro ministério', async () => {
    const { getDoc } = await import('firebase/firestore');
    await assertFails(getDoc(doc(db(OUTSIDER), path(`${MEMBER}_2099-12-31`))));
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm run test:rules`
Expected: vermelho em "membro registra a própria indisponibilidade", "aceita motivo...", "membro remove...", "membro do ministério lê...". Os de "nega" passam.

- [ ] **Step 3: Implementar**

Em `firestore.rules`, junto às outras funções de validação (depois de `validRole`):

```
    function validUnavailability(data, unavailabilityId) {
      return data.keys().hasOnly(['memberId', 'date', 'reason', 'createdAt'])
        && data.keys().hasAll(['memberId', 'date', 'createdAt'])
        && data.memberId is string
        && data.date is string && validDate(data.date)
        && unavailabilityId == data.memberId + '_' + data.date
        && (!data.keys().hasAny(['reason']) || (data.reason is string && data.reason.size() <= 120))
        && data.createdAt == request.time;
    }
```

Dentro de `match /ministries/{mid}`:

```
      match /unavailability/{unavailabilityId} {
        allow read: if isMemberOf(mid);
        // Só a própria pessoa registra e remove a própria indisponibilidade. Sem update.
        allow create: if isMemberOf(mid)
          && request.resource.data.memberId == request.auth.uid
          && validUnavailability(request.resource.data, unavailabilityId);
        allow update: if false;
        allow delete: if isMemberOf(mid) && resource.data.memberId == request.auth.uid;
      }
```

- [ ] **Step 4: Ver passar**

Run: `npm run test:rules`
Expected: verde em `unavailability`, e os blocos das tarefas 3 seguem verdes.

- [ ] **Step 5: Commit**

```bash
git add firestore.rules tests/rules/agenda.rules.test.ts
git commit -m "feat(agenda): security rules for unavailability" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Rules de `schedules` e `assignments`

**Files:**
- Modify: `tests/rules/agenda.rules.test.ts` (acrescentar `describe('schedules e assignments', ...)`)
- Modify: `firestore.rules` (funções `validSchedule`, `validAssignment`; blocos `schedules` com `assignments` aninhado e o `match /{path=**}/assignments/{assignmentId}`)

**Interfaces:**
- Consumes: `isMemberOf`, `isMinistryAdmin`, `validDate`, `validRoleId` (tarefa 3).
- Produces: escrita de escala e atribuição (admin) e RSVP (própria pessoa). Consumidos pela #195 (atribuição), #197 (Minha Escala e RSVP) e #198 (aba Equipe).

- [ ] **Step 1: Escrever os testes que falham**

Acrescentar ao fim de `tests/rules/agenda.rules.test.ts`:

```ts
describe('schedules', () => {
  const sPath = (sid: string) => `${H}/schedules/${sid}`;
  const sBody = (over: Record<string, unknown> = {}) => ({
    title: 'Culto de domingo', date: '2099-12-31', time: '19:00',
    createdBy: ADMIN, createdAt: serverTimestamp(), ...over,
  });

  it('membro lê escalas do ministério', async () => {
    const { getDoc } = await import('firebase/firestore');
    await assertSucceeds(getDoc(doc(db(MEMBER), sPath('s1'))));
  });
  it('nega leitura de escala de outro ministério', async () => {
    const { getDoc } = await import('firebase/firestore');
    await assertFails(getDoc(doc(db(OUTSIDER), sPath('s1'))));
  });
  it('admin cria escala', async () => {
    await assertSucceeds(setDoc(doc(db(ADMIN), sPath('s2')), sBody()));
  });
  it('nega membro criando escala', async () => {
    await assertFails(setDoc(doc(db(MEMBER), sPath('s2')), sBody({ createdBy: MEMBER })));
  });
  it.each([
    ['título vazio', { title: '' }],
    ['título acima de 80', { title: 'x'.repeat(81) }],
    ['horário 25:00', { time: '25:00' }],
    ['horário sem zero à esquerda', { time: '9:00' }],
    ['data inválida', { date: '2099-13-01' }],
    ['campo extra', { foo: 1 }],
  ])('nega criar escala com %s', async (_n, over) => {
    await assertFails(setDoc(doc(db(ADMIN), sPath('s2')), sBody(over)));
  });
  it('admin muda título e horário', async () => {
    await assertSucceeds(updateDoc(doc(db(ADMIN), sPath('s1')), { title: 'Culto da noite', time: '20:00' }));
  });
  it('nega admin mudando a data (imutável: atribuições guardam a cópia)', async () => {
    await assertFails(updateDoc(doc(db(ADMIN), sPath('s1')), { date: '2099-12-30' }));
  });
  it('nega membro editando escala', async () => {
    await assertFails(updateDoc(doc(db(MEMBER), sPath('s1')), { title: 'x' }));
  });
  it('admin apaga escala; membro não', async () => {
    await assertFails(deleteDoc(doc(db(MEMBER), sPath('s1'))));
    await assertSucceeds(deleteDoc(doc(db(ADMIN), sPath('s1'))));
  });
});

describe('assignments', () => {
  const aPath = (memberId: string, roleId: string, sid = 's1') =>
    `${H}/schedules/${sid}/assignments/${memberId}_${roleId}`;
  const aBody = (over: Record<string, unknown> = {}) => ({
    memberId: MEMBER, roleId: 'guitarra', ministryId: 'hajaluz', scheduleId: 's1',
    date: '2099-12-31', status: 'pending', createdBy: ADMIN, createdAt: serverTimestamp(), ...over,
  });

  it('admin cria atribuição pending com id = memberId_roleId', async () => {
    await assertSucceeds(setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody()));
  });
  it('admin cria atribuição de outro membro numa função nova (duas funções da mesma pessoa)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), `${H}/roles/baixo`), { name: 'Baixo', createdBy: ADMIN, createdAt: Timestamp.now() });
    });
    await assertSucceeds(setDoc(doc(db(ADMIN), aPath(MEMBER, 'baixo')), aBody({ roleId: 'baixo' })));
  });
  it('nega id que não é memberId_roleId', async () => {
    await assertFails(setDoc(doc(db(ADMIN), `${H}/schedules/s1/assignments/livre`), aBody()));
  });
  it('nega atribuição já nascendo confirmed', async () => {
    await assertFails(setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody({ status: 'confirmed' })));
  });
  it('nega atribuição com date diferente da escala', async () => {
    await assertFails(setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody({ date: '2099-12-30' })));
  });
  it('nega atribuição com ministryId de outro ministério', async () => {
    await assertFails(setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody({ ministryId: 'outro' })));
  });
  it('nega atribuição com scheduleId diferente do caminho', async () => {
    await assertFails(setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody({ scheduleId: 's9' })));
  });
  it('nega função inexistente em roles/', async () => {
    await assertFails(setDoc(doc(db(ADMIN), aPath(MEMBER, 'violao')), aBody({ roleId: 'violao' })));
  });
  it('nega pessoa que não é membro do ministério', async () => {
    await assertFails(setDoc(doc(db(ADMIN), aPath('fantasma', 'guitarra')), aBody({ memberId: 'fantasma' })));
  });
  it('nega membro criando atribuição', async () => {
    await assertFails(setDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), aBody({ createdBy: MEMBER })));
  });
  it('nega admin recriando atribuição existente (createdAt novo na sobrescrita)', async () => {
    await assertFails(setDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), aBody()));
  });
  it('nega admin mudando status de terceiro', async () => {
    await assertFails(updateDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra')), { status: 'confirmed', statusAt: serverTimestamp() }));
  });

  it('membro responde a própria atribuição: pending → confirmed com statusAt = request.time', async () => {
    await assertSucceeds(updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), { status: 'confirmed', statusAt: serverTimestamp() }));
  });
  it('membro responde pending → absent', async () => {
    await assertSucceeds(updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), { status: 'absent', statusAt: serverTimestamp() }));
  });
  it('nega membro voltando para pending', async () => {
    await assertFails(updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), { status: 'pending', statusAt: serverTimestamp() }));
  });
  it('nega membro trocando confirmed por absent (já respondeu)', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), aPath(MEMBER, 'guitarra')), { status: 'confirmed', statusAt: Timestamp.now() });
    });
    await assertFails(updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), { status: 'absent', statusAt: serverTimestamp() }));
  });
  it('nega membro alterando outro campo junto do RSVP (ex.: roleId)', async () => {
    await assertFails(updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), { status: 'confirmed', statusAt: serverTimestamp(), roleId: 'baixo' }));
  });
  it('nega membro respondendo atribuição de outra pessoa', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), aPath(ADMIN, 'baixo')), { memberId: ADMIN, roleId: 'baixo', ministryId: 'hajaluz', scheduleId: 's1', date: '2099-12-31', status: 'pending', createdBy: ADMIN, createdAt: Timestamp.now() });
    });
    await assertFails(updateDoc(doc(db(MEMBER), aPath(ADMIN, 'baixo')), { status: 'confirmed', statusAt: serverTimestamp() }));
  });
  it('nega membro com statusAt que não é o tempo do servidor', async () => {
    await assertFails(updateDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra')), { status: 'confirmed', statusAt: Timestamp.fromDate(new Date('2000-01-01')) }));
  });
  it('membro não apaga atribuição; admin apaga', async () => {
    await assertFails(deleteDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra'))));
    await assertSucceeds(deleteDoc(doc(db(ADMIN), aPath(MEMBER, 'guitarra'))));
  });

  it('membro lê as atribuições da escala (contadores da Agenda)', async () => {
    const { getDoc } = await import('firebase/firestore');
    await assertSucceeds(getDoc(doc(db(MEMBER), aPath(MEMBER, 'guitarra'))));
  });
  it('consulta de grupo "Minha Escala": membro lista só as próprias atribuições', async () => {
    const { collectionGroup, getDocs, query, where } = await import('firebase/firestore');
    await assertSucceeds(
      getDocs(query(collectionGroup(db(MEMBER), 'assignments'), where('memberId', '==', MEMBER), where('ministryId', '==', 'hajaluz'))),
    );
  });
  it('nega consulta de grupo sem filtrar pelo próprio memberId', async () => {
    const { collectionGroup, getDocs } = await import('firebase/firestore');
    await assertFails(getDocs(collectionGroup(db(MEMBER), 'assignments')));
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm run test:rules`
Expected: vermelho em "admin cria escala", "admin muda título e horário", "admin cria atribuição pending...", "membro responde a própria atribuição...", "membro responde pending → absent", "consulta de grupo...", "membro lê as atribuições" e "admin apaga escala". Os de "nega" passam.

- [ ] **Step 3: Implementar**

Em `firestore.rules`, junto às funções de validação:

```
    function validSchedule(data) {
      return data.keys().hasOnly(['title', 'date', 'time', 'createdBy', 'createdAt'])
        && data.keys().hasAll(['title', 'date', 'time', 'createdBy', 'createdAt'])
        && data.title is string && data.title.size() >= 1 && data.title.size() <= 80
        && data.date is string && validDate(data.date)
        && data.time is string && data.time.matches('([01][0-9]|2[0-3]):[0-5][0-9]');
    }

    // Atribuição: id = memberId_roleId; cópias (ministryId, scheduleId, date) batem com o caminho e com a escala.
    function validAssignment(data, assignmentId, mid, sid) {
      let schedule = get(/databases/$(database)/documents/ministries/$(mid)/schedules/$(sid));
      return data.keys().hasOnly(['memberId', 'roleId', 'ministryId', 'scheduleId', 'date', 'status', 'statusAt', 'createdBy', 'createdAt'])
        && data.keys().hasAll(['memberId', 'roleId', 'ministryId', 'scheduleId', 'date', 'status', 'createdBy', 'createdAt'])
        && data.memberId is string
        && data.roleId is string && validRoleId(data.roleId)
        && assignmentId == data.memberId + '_' + data.roleId
        && data.ministryId == mid
        && data.scheduleId == sid
        && data.date == schedule.data.date
        && data.status in ['pending', 'confirmed', 'absent']
        && (!data.keys().hasAny(['statusAt']) || data.statusAt is timestamp)
        && exists(/databases/$(database)/documents/ministries/$(mid)/members/$(data.memberId))
        && exists(/databases/$(database)/documents/ministries/$(mid)/roles/$(data.roleId));
    }
```

Dentro de `match /ministries/{mid}`, adicionar `match /schedules/{sid}` com `assignments` aninhado:

```
      match /schedules/{sid} {
        allow read: if isMemberOf(mid);
        allow create: if isMinistryAdmin(mid)
          && validSchedule(request.resource.data)
          && request.resource.data.createdBy == request.auth.uid
          && request.resource.data.createdAt == request.time;
        // Data é imutável: as atribuições guardam a cópia. Título e horário podem mudar.
        allow update: if isMinistryAdmin(mid)
          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['title', 'time'])
          && validSchedule(request.resource.data)
          && request.resource.data.createdBy == resource.data.createdBy
          && request.resource.data.createdAt == resource.data.createdAt;
        allow delete: if isMinistryAdmin(mid);

        match /assignments/{assignmentId} {
          allow read: if isMemberOf(mid);
          // Admin cria com status pending e não altera status/statusAt.
          allow create: if isMinistryAdmin(mid)
            && validAssignment(request.resource.data, assignmentId, mid, sid)
            && request.resource.data.status == 'pending'
            && !request.resource.data.keys().hasAny(['statusAt'])
            && request.resource.data.createdBy == request.auth.uid
            && request.resource.data.createdAt == request.time;
          allow update: if isMinistryAdmin(mid)
            && !request.resource.data.diff(resource.data).affectedKeys().hasAny(['status', 'statusAt'])
            && request.resource.data.createdBy == resource.data.createdBy
            && request.resource.data.createdAt == resource.data.createdAt
            && validAssignment(request.resource.data, assignmentId, mid, sid);
          // RSVP: só a própria pessoa, só de pending para confirmed ou absent, só status e statusAt.
          allow update: if isMemberOf(mid)
            && resource.data.memberId == request.auth.uid
            && resource.data.status == 'pending'
            && request.resource.data.status in ['confirmed', 'absent']
            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'statusAt'])
            && request.resource.data.statusAt == request.time;
          allow delete: if isMinistryAdmin(mid);
        }
      }
```

No nível do `match /databases/{database}/documents`, acrescentar (antes do `match /{document=**}` final), para a consulta de grupo "Minha Escala":

```
    // Consulta de grupo de assignments: a pessoa lê só as próprias atribuições (memberId == uid).
    // Sem esta regra, collectionGroup('assignments') é negada: a regra acima vale só para o caminho direto.
    match /{path=**}/assignments/{assignmentId} {
      allow read: if signedIn() && resource.data.memberId == request.auth.uid;
    }
```

- [ ] **Step 4: Ver passar**

Run: `npm run test:rules`
Expected: verde em `schedules` e `assignments`; blocos das tarefas 3 e 4 seguem verdes.

- [ ] **Step 5: Commit**

```bash
git add firestore.rules tests/rules/agenda.rules.test.ts
git commit -m "feat(agenda): security rules for schedules, assignments and RSVP" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Documentação do mapa do sistema (`docs/sistema.md`)

**Files:**
- Modify: `docs/sistema.md`

**Interfaces:**
- Consumes: o contrato final das Tarefas 3 a 5 (revisar contra `firestore.rules` antes do PR).
- Produces: texto que o `code-reviewer` confere. Sem teste automatizado; a conferência é por leitura.

Não há teste aqui. A verificação é: cada linha nova bate com uma regra do `firestore.rules`, e a frase de reabertura está idêntica à da Análise.

- [ ] **Step 1: Atualizar a tabela da seção Dados (`### Firestore (`firestore.rules`)`)**

Trocar a linha de `ministries/{mid}/members/{uid}`, na coluna "Escrita pelo cliente", de `nenhuma; ...` para:

`só o campo `roles`, pelo admin do ministério (lista de até 30 ids de função); create e delete seguem fechados; ...` (manter o restante do texto da célula).

Acrescentar, logo depois dessa linha, quatro linhas:

```
| `ministries/{mid}/roles/{roleId}` | `name` (1 a 40), `createdBy`, `createdAt`; `roleId` = nome normalizado (minúsculo, sem acento, `-` no lugar de espaço e pontuação) | create e delete só admin do ministério; sem update (renomear é apagar e criar); membro lê |
| `ministries/{mid}/unavailability/{memberId}_{date}` | `memberId`, `date`, `reason` (opcional, até 120), `createdAt` | create e delete só pela própria pessoa (`memberId` = uid); sem update; membro do ministério lê |
| `ministries/{mid}/schedules/{sid}` | `title` (1 a 80), `date` (imutável), `time` (HH:mm), `createdBy`, `createdAt` | create, update (só título e horário) e delete só admin; membro lê |
| `ministries/{mid}/schedules/{sid}/assignments/{memberId}_{roleId}` | `memberId`, `roleId`, `ministryId`, `scheduleId`, `date` (cópias da escala, para índice), `status` (`pending`/`confirmed`/`absent`), `statusAt`, `createdBy`, `createdAt` | admin cria (com `pending`) e apaga; `status`/`statusAt` só a própria pessoa, de `pending` para `confirmed` ou `absent`; membro lê a escala; consulta de grupo por `memberId` só devolve as próprias |
```

- [ ] **Step 2: Atualizar "Índices de grupo" (bullet em Dados)**

Acrescentar ao bullet que começa com "Índices de grupo:" a frase: "Índices compostos novos: `assignments` (`memberId`, `ministryId`, `date`; grupo) para Minha Escala e `unavailability` (`memberId`, `date`) para a lista da pessoa."

- [ ] **Step 3: Limites (seção "Limites conhecidos e pendências", subseção "Limites aceitos")**

Acrescentar dois bullets:

- "Escala (#191): as Rules não conferem a normalização de acento do `roleId` nem cada item de `members.roles` (o Firestore não itera lista). O cliente grava só ids de função existentes; a lista tem no máximo 30 itens."
- "Excluir uma função não a tira de `members.roles` nem das atribuições que a usam: a decisão de bloquear ou limpar é da #192."

- [ ] **Step 4: Reabertura (seção "Não-objetivos decididos")**

Na tabela de não-objetivos, a linha `| Escala de músicos/líder, comentários | [repertórios](...) §3 |` vira `| Comentários | [repertórios](...) §3 |`.

No parágrafo que começa com "Notificação push estava nesta lista...", substituir a frase final "Escala de músicos/líder e comentários continuam fora." por:

"Escala de músicos/líder foi reaberta pela [#183](https://github.com/kaiquesilva01/church-cifras/issues/183), em 29/12/2026: módulo de Agenda e Escala (indisponibilidade, funções, vínculo com Repertório). Comentários continuam fora."

Motivo: manter a frase antiga ao lado da nova deixaria o mapa contraditório. A pessoa vê isso no PR.

- [ ] **Step 5: Verificar**

Conferir por leitura: cada linha nova bate com `firestore.rules`; o texto da reabertura é idêntico ao da Análise da #183; `docs/sistema.md` não passa de ~320 linhas (hoje são 302; a tabela cresce ~6 linhas e a meta é "cerca de 300", então registrar no PR).

- [ ] **Step 6: Commit**

```bash
git add docs/sistema.md
git commit -m "docs(agenda): data model and reopened non-goal for the schedule module" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Verificação final (orquestrador)

**Files:** nenhum.

- [ ] **Step 1: Estático**

Run: `npm run lint`, `npm run typecheck`, `npm test`
Expected: todos verdes. `npm test` roda `tests/config` (inclui os índices novos).

- [ ] **Step 2: Rules**

Run: `npm run test:rules` (CI, ou `docker compose run --rm --no-deps emulators npm run test:rules`).
Expected: tudo verde, inclusive `ministerios.rules.test.ts` ("não cria members pelo cliente") e `setlists.rules.test.ts`.

- [ ] **Step 3: Revisão**

`code-reviewer` no PR (Sonnet, high). Pendência crítica ou importante bloqueia. Pontos de atenção: RSVP sem volta, `date` imutável, `get()` no `validAssignment`.

- [ ] **Step 4: Ativação dos índices**

Depois do deploy de `firestore`, conferir no console do Firebase que os dois índices novos estão "Ativado". Requisito da Análise: antes da #197 entrar em produção.

- [ ] **Step 5: Abrir o PR**

Rascunho para `develop` com `gh pr create --base develop --draft --body-file <arquivo>`, corpo do template com `Parte de #183` e `Resolve #191`. Sem teste no celular.

---

## Resumo de dependências

- Tarefas 1, 2 e 6 são independentes entre si e podem andar em paralelo.
- Tarefas 3 → 4 → 5 são série (mesmo `firestore.rules`).
- Tarefa 7 depende de todas.
- A Tarefa 5 depende das funções `validRoleId` da Tarefa 3; a Tarefa 4 não depende de nada das outras.
