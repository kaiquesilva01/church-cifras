# Membro do ministério cria e edita repertórios: plano de implementação (#174)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** membro do ministério cria, edita, duplica e apaga repertórios (apagar e mudar a data só em repertório não realizado); admin da app sem vínculo fica de fora.

**Architecture:** as Rules de `ministries/{mid}/setlists` passam a aceitar membro com as mesmas validações do admin e com a trava "realizado" (data anterior a hoje em Brasília). No cliente, `permissions.ts` ganha a mesma regra, a tela esconde Apagar e trava o campo Data para membro em repertório realizado, e o aviso de push não muda (já não filtra por papel).

**Tech Stack:** Firestore Security Rules (`@firebase/rules-unit-testing` no emulador), React + TypeScript + Vitest (`apps/web`), Cloud Functions com Vitest (`apps/functions`), Playwright (`e2e/`).

**Spec:** `docs/superpowers/specs/2026-11-16-repertorios-design.md` (§2, §6.3), `docs/superpowers/specs/2026-11-23-131-ministerios-design.md` (§3), `docs/superpowers/specs/2026-11-13-church-cifras-design.md` (§ Repertórios). Issue #174, Análise Agêntica (critérios 1 a 9, decisões e plano técnico já aprovados).

## Global Constraints

- **Realizado** (regra de negócio): repertório cuja data é anterior a hoje em America/Sao_Paulo. No cliente: `isSetlistRealizado(date, today) = date < today`. Na Rules: `request.time >= timestamp.date(Y, M, D) + duration.value(27, 'h')` (00:00 de Brasília do dia seguinte; 03:00 UTC = +27 h). As duas formas são equivalentes.
- **Quem pode:** membro e admin do ministério criam e editam; admin da app sem vínculo não (`canListSetlists`: acesso liberado e ministério carregado).
- **Criar com data passada (decisão do orquestrador, 05/12):** membro pode criar repertório já realizado. A Rules não confere realizado no `create`: o cliente já limita a 29 dias (`isTooOld`) e o admin apaga. Não acrescentar `!isRealizado` no `create`. Já coberto por `allows member creating as himself` (data 2026-11-22, passada).
- **Membro em realizado:** não apaga e não muda a data. Admin do ministério faz tudo.
- **Não muda:** `isTooOld` (29 dias, `TTL_DAYS - 1`), `validRehearsal`, `expiresAt`, índices, dados. Nenhum campo novo.
- **UI:** só tokens de cor de `styles.css`, nunca `#hex`. Texto de UI em pt-BR, identificadores em inglês, Conventional Commits em inglês.
- **Travas:** nenhum arquivo de `.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md` ou `CLAUDE.md` é alterado por este plano. `firestore.rules` não é trava.
- **Teste no celular:** a entrega mexe em `apps/web/src/setlists/`, então o PR exige `teste-celular-ok` (orquestrador).
- **Paper:** o `designer` atualiza o Paper (tela 12m em leitura de membro agora com controles; ⋯ de repertório realizado sem Apagar; formulário com Data desabilitada). Se o Paper MCP estiver indisponível, o PR diz "Paper pendente: <o que>". Não é tarefa deste plano.
- **Comandos:** unitários `npm test -w apps/web -- <arquivo>` e `npm test -w apps/functions -- <arquivo>`. Rules no Windows sem Java: `docker compose run --rm --no-deps emulators npm run test:rules`. Ao fim: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:harness`, e `test:rules` (esta entrega mexe em Rules).

## Review Focus

Cinco casos que o spec implica e que mais podem morder quem usa. Cada um tem teste na tarefa dona do código.

1. **Tela aberta depois da meia-noite:** o cliente mostra Apagar porque `now` é fixo na montagem, mas a Rules já recusam. O erro tem de aparecer no diálogo, sem sair da página. Teste: Tarefa 5.
2. **Membro troca a data de realizado** (ou data antiga para apagar) por chamada direta ao Firestore: a Rules negam. Teste: Tarefa 1.
3. **Virada do dia:** `date < today` (cliente) e `request.time >= date + 27 h` (Rules) têm de bater. A borda exata não é testável no emulador, que usa o relógio real; o cliente é coberto por `isSetlistRealizado` nos dois lados da borda. Testes: Tarefas 1 e 2.
4. **Data impossível (31/02) passa nas Rules**, que conferem só faixas (mês 1–12, dia 1–31), como pedido. Limite registrado em `docs/sistema.md`. Teste: Tarefa 1 (pina o comportamento).
5. **Membro troca a data de agendado para uma data antiga** (mais de 28 dias): o formulário bloqueia (`tooOld`), a Rules aceitam. Testes: Tarefa 4.

---

## Grupos e ordem

| Grupo | Tarefas | Dono | Arquivos (sem sobreposição) |
| --- | --- | --- | --- |
| A (paralelo) | 1 | backend-dev | `firestore.rules`, `tests/rules/setlists.rules.test.ts`, `tests/rules/ministerios.rules.test.ts` |
| A (paralelo) | 2 → 3 | frontend-dev | `apps/web/src/setlists/dates.ts(+test)`, `apps/web/src/auth/permissions.ts(+test)` |
| A (paralelo) | 4 | frontend-dev | `apps/web/src/setlists/SetlistFormDialog.tsx(+test)` |
| A (paralelo) | 6 | backend-dev | `apps/functions/src/push/newSetlist.test.ts` |
| A (paralelo) | 7 | frontend-dev | `docs/sistema.md`, `docs/design-system.md`, `docs/superpowers/specs/*` |
| B | 5 (depende de 3 e 4) | frontend-dev | `apps/web/src/setlists/SetlistPage.tsx(+test)`, `apps/web/src/search/HomePage.test.tsx` |
| C | 8 (depende de 1 e 5) | qa | `e2e/setlists.spec.ts` |

---

### Task 1: Security Rules de `ministries/{mid}/setlists`

**Files:**
- Modify: `firestore.rules` (funções `validSetlist` e nova `validDate`, `isRealizado`; bloco `match /setlists/{setlistId}`)
- Modify: `tests/rules/setlists.rules.test.ts`
- Modify: `tests/rules/ministerios.rules.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: regras de `ministries/{mid}/setlists` (`create` para membro; `update` para admin, ou membro se não realizado ou data inalterada; `delete` para admin, ou membro se não realizado). Ninguém consome código; a Tarefa 8 consome o comportamento.

- [ ] **Step 1: Escrever os testes que mudam (`tests/rules/setlists.rules.test.ts`)**

Mudanças no seed e nos helpers:

- `seed.date` passa de `'2026-11-22'` para `'2099-12-31'` (agendado pelo relógio real). Os casos de rehearsal (admin) continuam válidos.
- Member writes precisam de `updatedBy: 'm2'` (e `createdBy: 'm2'` na criação), porque `validSetlist` exige `updatedBy == auth.uid`. `setlistData()` e `updateData()` têm `m1` por padrão.

Trocar os casos de membro:

```ts
// create
it('allows member creating as himself', async () => {
  await assertSucceeds(
    setDoc(doc(memberDb(), SL('n1')), setlistData({ createdBy: 'm2', updatedBy: 'm2' })),
  );
});
it('denies member creating as another uid', async () => {
  await assertFails(setDoc(doc(memberDb(), SL('n1')), setlistData({ createdBy: 'm1', updatedBy: 'm2' })));
});
// update
it('allows member changing agendado (label and date)', async () => {
  await assertSucceeds(updateDoc(existing(memberDb()), updateData({ updatedBy: 'm2' })));
});
it('denies member changing createdBy', async () => {
  await assertFails(updateDoc(existing(memberDb()), updateData({ updatedBy: 'm2', createdBy: 'other' })));
});
// delete
it('allows member deleting agendado (seed 2099)', async () => {
  await assertSucceeds(deleteDoc(existing(memberDb())));
});
```

Validação de mês e dia (create por admin, `editorDb()`):

```ts
it.each([
  ['mês 13', '2026-13-01'],
  ['mês 00', '2026-00-10'],
  ['dia 00', '2026-11-00'],
  ['dia 32', '2026-11-32'],
])('denies %s', async (_name, date) => {
  await assertFails(setDoc(doc(editorDb(), SL('n1')), setlistData({ date })));
});
it('allows 2026-02-31 (limite conhecido: a regra confere só faixas, não o calendário)', async () => {
  await assertSucceeds(setDoc(doc(editorDb(), SL('n1')), setlistData({ date: '2026-02-31' })));
});
```

Novo bloco (ao fim de `describe('setlists rules')`, ou em `describe` próprio):

```ts
describe('setlists rules: repertório realizado', () => {
  const PASSADO = SL('passado'); // date 2000-01-01: sempre realizado
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), PASSADO), { ...seed, date: '2000-01-01' });
      await setDoc(doc(ctx.firestore(), 'ministries/outro/members/o1'), { uid: 'o1', role: 'member' });
    });
  });
  it('denies member deleting realizado', async () => {
    await assertFails(deleteDoc(doc(memberDb(), PASSADO)));
  });
  it('allows admin deleting realizado', async () => {
    await assertSucceeds(deleteDoc(doc(editorDb(), PASSADO)));
  });
  it('denies member changing the date of realizado', async () => {
    await assertFails(updateDoc(doc(memberDb(), PASSADO), updateData({ updatedBy: 'm2', date: '2026-11-29' })));
  });
  it('allows member changing only the label of realizado (date unchanged)', async () => {
    await assertSucceeds(
      updateDoc(doc(memberDb(), PASSADO), updateData({ updatedBy: 'm2', date: '2000-01-01', label: 'Noite' })),
    );
  });
  it('allows admin changing the date of realizado', async () => {
    await assertSucceeds(updateDoc(doc(editorDb(), PASSADO), updateData({ date: '2026-11-29' })));
  });
  it('denies member of another ministry: create, update and delete in hajaluz', async () => {
    const o1 = env.authenticatedContext('o1', {}).firestore();
    await assertFails(setDoc(doc(o1, SL('n1')), setlistData({ createdBy: 'o1', updatedBy: 'o1' })));
    await assertFails(updateDoc(doc(o1, PASSADO), updateData({ updatedBy: 'o1' })));
    await assertFails(deleteDoc(doc(o1, PASSADO)));
  });
  it('falha fechada: membro não muda a data nem apaga repertório gravado com 31/02', async () => {
    // 31/02 passa o formato, mas timestamp.date(2026, 2, 31) não é data válida: a avaliação falha ou normaliza, e nos dois casos a regra nega.
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), SL('dataInvalida')), { ...seed, date: '2026-02-31' });
    });
    await assertFails(
      updateDoc(doc(memberDb(), SL('dataInvalida')), updateData({ updatedBy: 'm2', date: '2099-12-31' })),
    );
    await assertFails(deleteDoc(doc(memberDb(), SL('dataInvalida'))));
  });
});
```

Remover o `it('denies member', ...)` de `create`, `update` e `delete`, substituídos pelos casos acima.

- [ ] **Step 2: Escrever os testes que mudam (`tests/rules/ministerios.rules.test.ts`)**

- Seed de `ministries/hajaluz/setlists/s1` (linha ~75) passa a `setlistData({ date: '2099-12-31' })`.
- Helper `s1Atual` vira `atual(path = S1)`: definição em ~l.217 e as quatro chamadas (l.228, 244, 260, 270). A variável local não pode se chamar `atual` (senão `const atual = await atual()` dá erro de TDZ). Nos quatro sítios: `const atual = await s1Atual();` vira `const a = await atual();`, e `atual.createdBy` / `atual.createdAt` viram `a.createdBy` / `a.createdAt`. Bloco final, no `describe('ministerios: edição e exclusão do setlist')`:

```ts
  const S1 = 'ministries/hajaluz/setlists/s1';
  const S2 = 'ministries/hajaluz/setlists/s2';
  // withSecurityRulesDisabled não devolve o resultado do callback: guarda numa variável.
  const atual = async (path = S1) => {
    let dados = undefined as { createdBy: string; createdAt: Timestamp } | undefined;
    await env.withSecurityRulesDisabled(async (ctx) => {
      const snap = await getDoc(doc(ctx.firestore(), path));
      dados = snap.data() as { createdBy: string; createdAt: Timestamp };
    });
    if (!dados) throw new Error(`${path} não semeado`);
    return dados;
  };
```
- Matriz `ministerios: escrita` (linha ~160): membro do ministério cria. Trocar para:
  `if (nome === 'adminHaja' || nome === 'membroHaja') await assertSucceeds(op); else await assertFails(op);`, com `nome === 'adminHaja' || nome === 'membroHaja' ? 'permite' : 'nega'` no título.
- Matriz `não edita setlist do ministério` (linha ~242): o filtro passa a excluir `adminHaja` **e** `membroHaja`. Novos casos:

```ts
it('membro edita setlist agendado do ministério (membroHaja): permite', async () => {
  const a = await atual();
  await assertSucceeds(
    setDoc(doc(CTX.membroHaja(), S1), setlistData({ label: 'Noite', date: '2099-12-31', createdBy: a.createdBy, createdAt: a.createdAt, updatedBy: 'm2' })),
  );
});
it('membro não muda a data de setlist realizado do ministério: negado', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), S2), setlistData({ date: '2000-01-01' }));
  });
  const a = await atual(S2);
  await assertFails(
    setDoc(doc(CTX.membroHaja(), S2), setlistData({ date: '2026-11-29', createdBy: a.createdBy, createdAt: a.createdAt, updatedBy: 'm2' })),
  );
});
```
Declarar `const S2 = 'ministries/hajaluz/setlists/s2';` junto de `S1`.

- Matriz `não exclui setlist do ministério` (linha ~283): excluir também `membroHaja`. Novos casos:

```ts
it('membro exclui setlist agendado do ministério: permite', async () => {
  await assertSucceeds(deleteDoc(doc(CTX.membroHaja(), S1)));
});
it('membro não exclui setlist realizado do ministério: negado', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), S2), setlistData({ date: '2000-01-01' }));
  });
  await assertFails(deleteDoc(doc(CTX.membroHaja(), S2)));
});
```

- Ajuste: o `it` de "não atualiza ministries/hajaluz pelo cliente" e os de `members` continuam válidos.

- [ ] **Step 3: Rodar e confirmar que falham**

Run: `docker compose run --rm --no-deps emulators npm run test:rules`
Expected: FAIL (vermelho) só nos positivos de membro (criar, editar rótulo de agendado, apagar agendado; em `ministerios`, criar, editar e apagar agendado com `membroHaja`) e nos quatro casos de mês/dia (`denies mês 13`, `mês 00`, `dia 00`, `dia 32`). Hoje a regra confere só o formato, então o admin grava mês 13 e o `assertFails` falha. Já passam hoje e são guardas de regressão, não vermelho: `allows 2026-02-31`, `denies member deleting realizado`, `denies member changing the date of realizado`, `denies member creating as another uid`, `denies member changing createdBy`, `denies member of another ministry`, o caso de falha fechada de 31/02, e em `ministerios` os de realizado ('membro não muda a data…', 'membro não exclui realizado'). Os casos de admin passam.

- [ ] **Step 4: Implementar em `firestore.rules`**

Em `validSetlist`, trocar as duas linhas `data.date is string` / `data.date.matches(...)` por:

```
        && data.date is string
        && validDate(data.date)
```

Adicionar, logo antes de `function validSetlist(data, setlistId)`:

```
    // Data do culto (YYYY-MM-DD): formato, mês 1–12 e dia 1–31. Não confere se o dia existe no mês (31/02 passa).
    function validDate(date) {
      let parts = date.split('-');
      return date.matches('[0-9]{4}-[0-9]{2}-[0-9]{2}')
        && int(parts[1]) >= 1 && int(parts[1]) <= 12
        && int(parts[2]) >= 1 && int(parts[2]) <= 31;
    }

    // Repertório realizado: a data já passou em Brasília (00:00 do dia seguinte = 27 h em UTC após a data).
    function isRealizado(data) {
      let day = data.date.split('-');
      return request.time >= timestamp.date(int(day[0]), int(day[1]), int(day[2])) + duration.value(27, 'h');
    }
```

Substituir o bloco `match /setlists/{setlistId}` por:

```
      match /setlists/{setlistId} {
        allow read: if isMemberOf(mid);
        // Membro cria e edita; criar com data passada é permitido (decisão 05/12: sem !isRealizado no create).
        // Apagar, ou mudar a data, de repertório realizado é só do admin.
        allow create: if isMemberOf(mid)
          && validSetlist(request.resource.data, setlistId)
          && request.resource.data.createdBy == request.auth.uid
          && request.resource.data.createdAt == request.time;
        allow update: if (isMinistryAdmin(mid)
            || (isMemberOf(mid) && (!isRealizado(resource.data) || request.resource.data.date == resource.data.date)))
          && validSetlist(request.resource.data, setlistId)
          && request.resource.data.createdBy == resource.data.createdBy
          && request.resource.data.createdAt == resource.data.createdAt;
        allow delete: if isMinistryAdmin(mid) || (isMemberOf(mid) && !isRealizado(resource.data));
      }
```

- [ ] **Step 5: Rodar e confirmar que passam**

Run: `docker compose run --rm --no-deps emulators npm run test:rules`
Expected: PASS em tudo, inclusive `allows 2026-02-31`. Se algum caso de Realizado falhar por erro de avaliação (`timestamp.date` com data inválida), o `resource` deve ser tratado como negado; não relaxar a regra para passar.

- [ ] **Step 6: Commit**

```bash
git add firestore.rules tests/rules/setlists.rules.test.ts tests/rules/ministerios.rules.test.ts
git commit -m "feat(rules): membro cria e edita repertório; apagar e mudar data de realizado só admin

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `isSetlistRealizado` em `dates.ts`

**Files:**
- Modify: `apps/web/src/setlists/dates.ts`
- Test: `apps/web/src/setlists/dates.test.ts`

**Interfaces:**
- Consumes: nada.
- Produces: `export function isSetlistRealizado(date: string, today: string): boolean` (`date < today`, strings `YYYY-MM-DD`). Usado pela Tarefa 3.

- [ ] **Step 1: Escrever o teste (`dates.test.ts`)**

```ts
import { isSetlistRealizado } from './dates';

describe('isSetlistRealizado', () => {
  it('ontem é realizado; hoje e amanhã não', () => {
    expect(isSetlistRealizado('2026-12-04', '2026-12-05')).toBe(true);
    expect(isSetlistRealizado('2026-12-05', '2026-12-05')).toBe(false);
    expect(isSetlistRealizado('2026-12-06', '2026-12-05')).toBe(false);
  });
  it('compara a data inteira: virada de mês e de ano', () => {
    expect(isSetlistRealizado('2026-12-31', '2027-01-01')).toBe(true);
    expect(isSetlistRealizado('2027-01-01', '2026-12-31')).toBe(false);
  });
});
```

(Se `dates.test.ts` já importa de `./dates` com outro formato, juntar ao import existente.)

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npm test -w apps/web -- src/setlists/dates.test.ts`
Expected: FAIL, `isSetlistRealizado` não exportada.

- [ ] **Step 3: Implementar**

Acrescentar em `dates.ts`, após `isTooOld`:

```ts
/** Repertório realizado: a data já passou em Brasília (`date` anterior a `today`, ambos YYYY-MM-DD). */
export function isSetlistRealizado(date: string, today: string): boolean {
  return date < today;
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npm test -w apps/web -- src/setlists/dates.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/setlists/dates.ts apps/web/src/setlists/dates.test.ts
git commit -m "feat(setlists): isSetlistRealizado para a regra de repertório realizado

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Permissões de repertório em `permissions.ts`

**Files:**
- Modify: `apps/web/src/auth/permissions.ts`
- Test: `apps/web/src/auth/permissions.test.ts`

**Interfaces:**
- Consumes: `isSetlistRealizado(date, today)` (Tarefa 2) de `../setlists/dates`.
- Produces:
  - `canEditSetlist(s: AuthState): boolean` (muda: membro ou admin do ministério)
  - `canDeleteSetlist(s: AuthState, date: string, today: string): boolean`
  - `canEditSetlistDate(s: AuthState, date: string, today: string): boolean`

  Usadas pela Tarefa 5 (`SetlistPage`) e pela Home (`canEditSetlist`).

- [ ] **Step 1: Escrever os testes (acrescentar em `permissions.test.ts`)**

```ts
import { canDeleteSetlist, canEditSetlist, canEditSetlistDate } from './permissions';

describe('repertório: quem edita, apaga e muda a data', () => {
  const HOJE = '2026-12-05';
  const AGENDADO = '2099-12-31';
  const REALIZADO = '2000-01-01';
  const appAdminSemVinculo = { ...authStateFor(null), appAdmin: true };

  it('membro e admin do ministério editam; admin da app sem vínculo não', () => {
    expect(canEditSetlist(authStateFor('member'))).toBe(true);
    expect(canEditSetlist(authStateFor('admin'))).toBe(true);
    expect(canEditSetlist(appAdminSemVinculo)).toBe(false);
    expect(canEditSetlist(authStateFor(null))).toBe(false);
  });

  it('membro apaga agendado, não apaga realizado; admin apaga os dois', () => {
    expect(canDeleteSetlist(authStateFor('member'), AGENDADO, HOJE)).toBe(true);
    expect(canDeleteSetlist(authStateFor('member'), REALIZADO, HOJE)).toBe(false);
    expect(canDeleteSetlist(authStateFor('admin'), REALIZADO, HOJE)).toBe(true);
    expect(canDeleteSetlist(appAdminSemVinculo, AGENDADO, HOJE)).toBe(false);
  });

  it('membro muda a data de agendado, não de realizado; admin muda as duas', () => {
    expect(canEditSetlistDate(authStateFor('member'), AGENDADO, HOJE)).toBe(true);
    expect(canEditSetlistDate(authStateFor('member'), REALIZADO, HOJE)).toBe(false);
    expect(canEditSetlistDate(authStateFor('admin'), REALIZADO, HOJE)).toBe(true);
  });

  it('o próprio dia do culto ainda é agendado (realizado começa no dia seguinte)', () => {
    expect(canDeleteSetlist(authStateFor('member'), HOJE, HOJE)).toBe(true);
    expect(canDeleteSetlist(authStateFor('member'), '2026-12-04', HOJE)).toBe(false);
  });
});
```

Ajustar o import existente de `./permissions` (acrescentar os três nomes, sem duplicar a linha).

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npm test -w apps/web -- src/auth/permissions.test.ts`
Expected: FAIL (funções novas não exportadas; `canEditSetlist(member)` é `false` hoje).

- [ ] **Step 3: Implementar**

Em `permissions.ts`:

- Adicionar no topo: `import { isSetlistRealizado } from '../setlists/dates';`
- Trocar a linha de `canEditSetlist`, atualizando o comentário:

```ts
/** Repertório: membro ou admin do ministério (admin da app sem vínculo fica fora). */
export const canEditSetlist = (s: AuthState) => canListSetlists(s);
```

- Acrescentar no **fim** do arquivo (depois de `isMinistryAdmin`):

```ts
/** Admin do ministério: sempre. Membro: só enquanto o repertório não está realizado. */
const canChangeSetlistOf = (s: AuthState, date: string, today: string): boolean =>
  isMinistryAdmin(s) || (canEditSetlist(s) && !isSetlistRealizado(date, today));
/** Apagar repertório (membro não apaga realizado). */
export const canDeleteSetlist = (s: AuthState, date: string, today: string): boolean =>
  canChangeSetlistOf(s, date, today);
/** Mudar a data (membro não muda a data de realizado, senão re-datava para apagar). */
export const canEditSetlistDate = (s: AuthState, date: string, today: string): boolean =>
  canChangeSetlistOf(s, date, today);
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npm test -w apps/web -- src/auth/permissions.test.ts`
Expected: PASS. Rodar também `npm test -w apps/web -- src/search/HomePage.test.tsx` só para ver quais casos mudaram (o esperado é o de membro sem botão, que a Tarefa 5 corrige).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/auth/permissions.ts apps/web/src/auth/permissions.test.ts
git commit -m "feat(auth): membro edita repertório; apagar e data só em não realizado

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Campo Data desabilitado e trava de datas antigas em `SetlistFormDialog`

**Files:**
- Modify: `apps/web/src/setlists/SetlistFormDialog.tsx`
- Test: `apps/web/src/setlists/SetlistFormDialog.test.tsx`

**Interfaces:**
- Consumes: nada.
- Produces: prop opcional `dateLocked?: boolean` em `SetlistFormDialogProps` (default `false`). Usada pela Tarefa 5.

- [ ] **Step 1: Escrever os testes (acrescentar em `SetlistFormDialog.test.tsx`)**

Usar datas fixas para não depender do relógio: agendado `'2099-12-31'`, realizado `'2000-01-01'`.

```ts
it('com dateLocked, o campo Data fica desabilitado com o apoio da regra', () => {
  render(
    <SetlistFormDialog mode="edit" initial={{ date: '2000-01-01', label: 'Domingo' }} dateLocked
      busy={false} error={null} onSave={vi.fn()} onCancel={vi.fn()} />,
  );
  expect(screen.getByLabelText('Data')).toBeDisabled();
  expect(screen.getByText('Repertório realizado: só o admin muda a data')).toBeInTheDocument();
  expect(screen.getByLabelText('Data')).toHaveAttribute('aria-describedby', 'setlist-date-help');
});

it('sem dateLocked, o campo Data é editável e não há apoio', () => {
  render(
    <SetlistFormDialog mode="edit" initial={{ date: '2099-12-31', label: 'Domingo' }}
      busy={false} error={null} onSave={vi.fn()} onCancel={vi.fn()} />,
  );
  expect(screen.getByLabelText('Data')).toBeEnabled();
  expect(screen.queryByText('Repertório realizado: só o admin muda a data')).not.toBeInTheDocument();
});

it('edição sem mudar a data: Salvar não trava pela regra dos 29 dias', async () => {
  const onSave = vi.fn();
  render(
    <SetlistFormDialog mode="edit" initial={{ date: '2000-01-01', label: 'Domingo' }} dateLocked
      busy={false} error={null} onSave={onSave} onCancel={vi.fn()} />,
  );
  fireEvent.change(screen.getByLabelText('Rótulo'), { target: { value: 'Noite' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ date: '2000-01-01', label: 'Noite' }));
});

it('edição que muda a data para uma antiga continua barrada', () => {
  render(
    <SetlistFormDialog mode="edit" initial={{ date: '2099-12-31', label: 'Domingo' }}
      busy={false} error={null} onSave={vi.fn()} onCancel={vi.fn()} />,
  );
  fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2000-01-01' } });
  expect(screen.getByText('Essa data é antiga demais: o repertório já expiraria.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
});

it('edição não muda o rótulo quando a data muda (rótulo é do usuário)', () => {
  render(
    <SetlistFormDialog mode="edit" initial={{ date: '2099-12-31', label: 'Culto da noite' }}
      busy={false} error={null} onSave={vi.fn()} onCancel={vi.fn()} />,
  );
  fireEvent.change(screen.getByLabelText('Data'), { target: { value: '2099-12-30' } });
  expect(screen.getByLabelText('Rótulo')).toHaveValue('Culto da noite');
});
```

Se o arquivo não tiver `render`, `screen`, `fireEvent`, `vi` ou `SetlistFormDialog` importados, usar os mesmos imports do arquivo.

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npm test -w apps/web -- src/setlists/SetlistFormDialog.test.tsx`
Expected: FAIL só em `com dateLocked` e em `edição sem mudar a data: Salvar não trava…` (hoje o Salvar fica travado por `tooOld`, a regra dos 29 dias). Os outros três são guardas que já passam: `sem dateLocked` (sem apoio nem trava), `edição que muda a data para uma antiga continua barrada` e `edição não muda o rótulo`, porque `labelEdited` já é `true` em edição.

- [ ] **Step 3: Implementar em `SetlistFormDialog.tsx`**

- Em `SetlistFormDialogProps`, acrescentar: `dateLocked?: boolean;` com comentário "Membro em repertório realizado: a data aparece, mas não muda (só o admin muda)."
- Na desestruturação do componente: `dateLocked = false`.
- Trocar a linha de `tooOld`:

```ts
const dateUnchanged = mode === 'edit' && initial?.date === date;
const tooOld = dateValid && !dateUnchanged && isTooOld(date, today);
```

- No `<input id="setlist-date">`:
  - `disabled={busy || dateLocked}`
  - `aria-describedby` com os dois ids possíveis, ou `undefined`: `[dateLocked && 'setlist-date-help', tooOld && 'setlist-date-err'].filter(Boolean).join(' ') || undefined`
- Logo abaixo do `<input>` e antes do bloco `tooOld`, acrescentar:

```tsx
{dateLocked && (
  <p id="setlist-date-help" className="field-help">
    Repertório realizado: só o admin muda a data
  </p>
)}
```

O `.field-help` já é 13 px em `--color-muted` (`docs/design-system.md`, linha "Dia + Hora do ensaio"). Não criar classe nova.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npm test -w apps/web -- src/setlists/SetlistFormDialog.test.tsx`
Expected: PASS, inclusive os testes antigos do formulário.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/setlists/SetlistFormDialog.tsx apps/web/src/setlists/SetlistFormDialog.test.tsx
git commit -m "feat(setlists): Data desabilitada para membro em realizado; Salvar sem trava de data

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Menu ⋯ e formulário em `SetlistPage`; Home

**Files:**
- Modify: `apps/web/src/setlists/SetlistPage.tsx`
- Modify: `apps/web/src/setlists/SetlistPage.test.tsx`
- Modify: `apps/web/src/search/HomePage.test.tsx`

**Interfaces:**
- Consumes: `canDeleteSetlist`, `canEditSetlist`, `canEditSetlistDate` (Tarefa 3); `todayLocal` de `./dates` (existe); `dateLocked` de `SetlistFormDialog` (Tarefa 4).
- Produces: nada novo para outras tarefas.

- [ ] **Step 1: Escrever/ajustar os testes**

Regra para os testes de membro: `makeSetlist` tem data padrão `'2026-11-20'`, e o efeito dela depende do relógio do bloco. No `describe('SetlistPage menu')` o relógio fake é `2026-11-16T15:00Z` (l.298, Brasília 16/11), então 20/11 ainda é agendado ali. Para qualquer teste de membro que depende de agendado ou realizado, passar a data explicitamente, independente do relógio: `withItems([...], { date: '2099-12-31' })` para agendado, `{ date: '2000-01-01' }` para realizado.

Em `SetlistPage.test.tsx`, bloco `describe('SetlistPage member')` e vizinhos:

- Trocar `'editable only for the ministry admin: member sees no Editar nor Excluir'` por `'membro vê o ⋯ com Editar data e Duplicar; Apagar só em agendado'`:

```ts
it('membro vê Editar data e Duplicar; Apagar aparece só em repertório agendado', () => {
  mount(withItems([a, b], { date: '2099-12-31' }), { ministryRole: 'member' });
  fireEvent.click(screen.getByRole('button', { name: 'Menu do repertório' }));
  expect(screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' })).toBeInTheDocument();
  expect(screen.getByRole('menuitem', { name: 'Duplicar' })).toBeInTheDocument();
  expect(screen.getByRole('menuitem', { name: 'Apagar' })).toBeInTheDocument();
});

it('membro não vê Apagar em repertório realizado', () => {
  mount(withItems([a, b], { date: '2000-01-01' }), { ministryRole: 'member' });
  fireEvent.click(screen.getByRole('button', { name: 'Menu do repertório' }));
  expect(screen.getByRole('menuitem', { name: 'Duplicar' })).toBeInTheDocument();
  expect(screen.queryByRole('menuitem', { name: 'Apagar' })).not.toBeInTheDocument();
});

it('membro em realizado: Data desabilitada com o apoio; Salvar muda só o rótulo', async () => {
  const api = withItems([a], { date: '2000-01-01' });
  mount(api, { ministryRole: 'member' });
  fireEvent.click(screen.getByRole('button', { name: 'Menu do repertório' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }));
  expect(screen.getByLabelText('Data')).toBeDisabled();
  expect(screen.getByText('Repertório realizado: só o admin muda a data')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Rótulo'), { target: { value: 'Noite' } });
  fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
  await waitFor(() => expect(api.updateSetlistMeta).toHaveBeenCalledWith('r1', expect.objectContaining({ date: '2000-01-01', label: 'Noite' })));
});
```

- Remover `'member has no editing controls and the key is not a button'` (l.202): afirmava um único botão e tom sem botão, e ambos ficam falsos para membro. A cobertura passa aos testes de `'membro edita como o admin'` (l.751) e `'membro vê o tom como botão'` (l.731), abaixo.
- Trocar `'is hidden for visitors'` (l.387, dentro de `describe('SetlistPage menu')`, membro com `withItems([a])`) por `'membro vê o ⋯ com Duplicar'`:

```ts
it('membro vê o ⋯ com Duplicar', () => {
  mount(withItems([a]), { ministryRole: 'member' });
  openMenu();
  expect(screen.getByRole('menuitem', { name: 'Duplicar' })).toBeInTheDocument();
});
```

- Trocar `'shows the key as a read-only pill, not a button'` (l.731, membro) por `'membro vê o tom como botão'`. A asserção do botão segue a do admin (`SetlistItemRow.tsx:52`, `aria-label` = `Tom G, alterar`):

```ts
it('membro vê o tom como botão', () => {
  mount(withItems([a]), { ministryRole: 'member' });
  const row = screen.getByRole('listitem');
  expect(within(row).getByRole('button', { name: 'Tom G, alterar' })).toBeInTheDocument();
  expect(row.querySelector('.setlist-item-key')).toHaveTextContent('G');
});
```

- Trocar `'announces an unavailable key to screen readers'` (l.332-341): a parte de membro (l.339-340), que procurava o texto `(tom indisponível)`, vira o botão com o nome completo. Com `editable`, a linha de membro renderiza o mesmo botão do admin:

```ts
    mount(withItems([{ id: 'a', songId: 's1', key: 'D' }]), { ministryRole: 'member' });
    expect(screen.getByRole('button', { name: 'Tom D (indisponível), alterar' })).toBeInTheDocument();
```

- Quem perde a permissão (l.996-1004, `'quem perde a permissão sai do modo organizar'`): trocar `{ ministryRole: 'member' }` do `view.rerender(...)` por `{ ministryRole: null }`. Membro agora edita, então só sem vínculo ele perde a edição; com `member`, o modo Organizar continuaria aberto e o teste ficaria vermelho pelo motivo certo. `authStateFor(null)` tira o `ministry`, e `canEdit` vira `false`.
- Trocar `'keeps members read-only too: only admins edit'` (l.751, `describe('SetlistPage read-only view (Paper 13)')`) por:

```ts
it('membro edita como o admin: Organizar, Adicionar e ⋯ visíveis', () => {
  mount(withItems([a]), { ministryRole: 'member' });
  expect(screen.getByRole('button', { name: 'Organizar' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Adicionar' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Menu do repertório' })).toBeInTheDocument();
});
```

  `NOTE` continua em uso (l.748 e l.761, asserções de que não há a nota): não remover.
- Trocar `'membro abre em leitura: sem Organizar, sem FAB, com link'` por `'membro abre em leitura, com Organizar e Adicionar, e o link'`: `Organizar` visível, `Adicionar` (FAB) visível, link presente.
- Trocar `'vazio: editor vê "Nenhum louvor ainda"; membro vê "O repertório ainda não foi montado"'`: membro agora vê `'Nenhum louvor ainda'` (o copy depende de `canEdit`). Asserção: `getByText('Nenhum louvor ainda')` para membro e admin.
- Novo teste de erro (Review Focus 1), dentro de `describe('SetlistPage menu')`, logo depois de `'deletes after confirming and goes home with a notice'` (usa `openMenu`, que só existe nesse describe). O erro entra por `overrides`, como em `'shows API errors inside the dialog'`, porque `FakeSetlistApi` tipa `deleteSetlist` como função e `mockRejectedValueOnce` não compila:

```ts
it('falha ao apagar mostra o erro no diálogo e fica na página', async () => {
  const api = fakeSetlistApi([makeSetlist({ id: 'r1', items: [a], date: '2099-12-31' })], {
    deleteSetlist: vi.fn(() => Promise.reject(new Error('permission-denied'))),
  });
  mount(api, { ministryRole: 'member' });
  openMenu();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Apagar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Apagar repertório' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível apagar o repertório.');
  expect(screen.getByTestId('path')).toHaveTextContent('/repertorios/r1');
});
```

`deleteSetlist` é `vi.fn` em `apps/web/src/test/fakeSetlistApi.ts`; o texto do erro vem de `SetlistPage.tsx:274` e aparece no `ConfirmDialog` (`role="alert"`).

Em `search/HomePage.test.tsx`, bloco "shows the right FAB per tab and role" (linhas 442-446; o caso `ministry: null`, em 447-449, fica como está):

```ts
// Membro vê os repertórios e cria: canEditSetlist vale para membro e admin do ministério.
const third = renderHome({ ministry: 'member', path: '/?aba=repertorios' });
expect(screen.getByRole('button', { name: '＋ Novo repertório' })).toBeInTheDocument();
expect(screen.queryByRole('link', { name: /Nova cifra/ })).not.toBeInTheDocument();
third.unmount();
```

Manter o caso `ministry: null` (admin da app sem vínculo) sem o botão.

- [ ] **Step 2: Rodar e confirmar que falha**

Run: `npm test -w apps/web -- src/setlists/SetlistPage.test.tsx src/search/HomePage.test.tsx`
Expected: FAIL nos casos de membro novos e nos ajustados.

- [ ] **Step 3: Implementar em `SetlistPage.tsx`**

- Imports: `import { canDeleteSetlist, canEditSetlist, canEditSetlistDate } from '../auth/permissions';` e `import { todayLocal } from './dates';`.
- Depois de `const newest = active.latest ?? shown;` (linha ~177), acrescentar:

```ts
const today = todayLocal(now);
const canDelete = canDeleteSetlist(auth, newest.date, today);
const dateLocked = !canEditSetlistDate(auth, newest.date, today);
```

- No menu ⋯ (linhas ~349-355), montar a lista e incluir `delete` só se `canDelete`:

```ts
const menuItems = [
  ['edit', 'Editar data, rótulo e ensaio'],
  ['duplicate', 'Duplicar'],
  ...(canDelete ? [['delete', 'Apagar'] as const] : []),
] as const;
```

e usar `menuItems.map(...)` no lugar do array literal atual. Manter o `onClick` e o `role="menuitem"`.

- No `<SetlistFormDialog>` (linha ~523): acrescentar `dateLocked={dialog === 'edit' && dateLocked}`.
- Não mexer em `canEdit`, `organizing`, `HINT_*` nem no FAB: já dependem de `canEdit`, que agora inclui membro.

`apps/web/src/search/HomePage.tsx` não muda: usa `canEditSetlist(auth)`, que a Tarefa 3 alargou.

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npm test -w apps/web -- src/setlists src/search`
Expected: PASS na pasta toda (inclui `SetlistPage.pad.test.tsx` e `SetlistFormDialog.test.tsx`).

- [ ] **Step 5: Verificação de texto alterado**

Run: `git grep -n "Somente leitura\|só admin\|Só admin\|só o admin\|Membro não vê Organizar" -- apps e2e`
Expected: só os testes ajustados ou o texto novo `Repertório realizado: só o admin muda a data`.

- [ ] **Step 6: Commit**

```bash
git add apps/web/src/setlists/SetlistPage.tsx apps/web/src/setlists/SetlistPage.test.tsx apps/web/src/search/HomePage.test.tsx
git commit -m "feat(setlists): membro vê ⋯ e Apagar só em agendado; Novo repertório na Início

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Aviso "Novo repertório" com autor membro

**Files:**
- Test: `apps/functions/src/push/newSetlist.test.ts`
- (sem mudança de código: a confirmação está abaixo)

**Interfaces:**
- Consumes: `shouldAnnounce`, `buildNewSetlistMessage` (existentes em `newSetlist.ts`).
- Produces: nada.

Confirmação (conferida contra o código; reconferir no passo 1): `newSetlist.ts` não olha papel. `sendToDevices` (`send.ts`, linhas 67-75) filtra por vínculo via `getUserMinistries`, não por `role`. O único `role` em `apps/functions/src/push` fora de testes é `fakeDeps.ts:40` (`role: 'member'` fixo num dado fake de vínculo, não é filtro). `adminDeps.ts` não tem `role`.

- [ ] **Step 1: Confirmar a leitura**

Run: `git grep -n "role" -- apps/functions/src/push ':!*.test.ts'`
Expected: a única linha é `apps/functions/src/push/fakeDeps.ts:40`, sem filtro por papel. Se aparecer filtro, parar e avisar o orquestrador (muda o escopo).

- [ ] **Step 2: Escrever os testes (acrescentar em `newSetlist.test.ts`)**

Em `describe('shouldAnnounce: a hora de avisar')`:

```ts
it('repertório criado por membro com 4 louvores avisa: o papel do autor não entra na regra', () => {
  const criadoPorMembro = {
    date: '2026-12-13',
    label: 'Domingo',
    itemCount: 4,
    origin: 'producao' as const,
    createdBy: 'm2',
    updatedBy: 'm2',
    createdAt: new Date('2026-12-05T12:00:00Z'),
  };
  expect(shouldAnnounce(undefined, criadoPorMembro)).toBe(true);
});
```

Em `describe('buildNewSetlistMessage')`:

```ts
it('criação por membro: não manda o aviso ao próprio membro (excludeUid é o autor)', () => {
  const criadoPorMembro = {
    date: '2026-12-13',
    label: 'Domingo',
    itemCount: 4,
    origin: 'producao' as const,
    createdBy: 'm2',
    updatedBy: 'm2',
    createdAt: new Date('2026-12-05T12:00:00Z'),
  };
  const msg = buildNewSetlistMessage('r1', 'hajaluz', criadoPorMembro, undefined);
  expect(msg?.excludeUid).toBe('m2');
});
```

Usar os imports já existentes no arquivo; se `buildNewSetlistMessage` ou `shouldAnnounce` não estiverem importados, acrescentar à lista de imports.

- [ ] **Step 3: Rodar**

Run: `npm test -w apps/functions -- src/push/newSetlist.test.ts`
Expected: PASS direto. Os dois testes são de comportamento existente (pinam o que `newSetlist.ts` já faz): passam sem código novo e não há vermelho esperado. Se um falhar, não mexer em `newSetlist.ts` sem avisar o orquestrador (muda o escopo, ver Step 1).

- [ ] **Step 4: Commit**

```bash
git add apps/functions/src/push/newSetlist.test.ts
git commit -m "test(push): aviso Novo repertório com autor membro

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Documentação (`sistema.md`, `design-system.md`, specs)

**Files:**
- Modify: `docs/sistema.md`
- Modify: `docs/design-system.md`
- Modify: `docs/superpowers/specs/2026-11-16-repertorios-design.md`
- Modify: `docs/superpowers/specs/2026-11-13-church-cifras-design.md`
- Modify: `docs/superpowers/specs/2026-11-23-131-ministerios-design.md`

**Interfaces:**
- Consumes: decisões das Tarefas 1 a 5 (textos abaixo).
- Produces: nada.

Regra: `docs/sistema.md` tem 301 linhas (alvo ~300). A atualização **não pode aumentar** o número de linhas; trocar frases, não acrescentar.

- [ ] **Step 1: Ler os trechos atuais**

Run: `git grep -n "Novo repertório\|edita só\|só admin\|Membro não vê\|só admin do ministério\|escrita \`admin\`\|Só lê repertórios\|Editar repertório só\|Quem não edita\|troca tom e vê\|aceita datas impossíveis\|create, update e delete só" -- docs`
Expected: lista dos trechos abaixo. Conferir o número da linha antes de editar.

- [ ] **Step 2: Editar `docs/sistema.md`** (sem crescer)

- Linha ~18 (Início): `"＋ Novo repertório" só admin do ministério` → `"＋ Novo repertório" para membro e admin do ministério`.
- Linha ~23 (`/repertorios/:id`): `membro (edita só admin do ministério)` → `membro e admin do ministério`; em "editar data, rótulo e ensaio" acrescentar "(membro não muda a data de realizado)" trocando frase, sem linha nova.
- Linha ~58 (Modos #171): `Pelo menu ⋯ (só admin), "Editar data, rótulo e ensaio"` → `Pelo menu ⋯ (membro e admin), "Editar data, rótulo e ensaio"`; `Membro não vê Organizar nem ⋯.` → `Membro vê Organizar e ⋯ como o admin; Apagar só em repertório que não está realizado (data de hoje em diante).`
- Linha ~90 (Admin da app): `e edita só onde é admin` → `e edita onde é membro ou admin`.
- Linha ~113 (tabela `ministries/{mid}/setlists/{id}`): `create, update e delete só admin do ministério; membro lê` → `create por membro ou admin; update por admin, ou membro se o repertório não está realizado ou a data não muda; delete por admin, ou membro se não realizado; membro lê.`
- Linha ~268 (Limites aceitos): `(risco aceito, só admin escreve). O padrão de \`date\` aceita datas impossíveis; o cliente valida.` → `(risco aceito: membro e admin escrevem). O padrão de \`date\` confere formato, mês 1–12 e dia 1–31; aceita 31/02; o cliente valida.`

- [ ] **Step 3: Editar `docs/design-system.md`**

- Linha ~120 (Repertório, leitura e organizar): `Quem não edita vê o tom em texto muted numa caixa de 36 px.` → `Sem edição (repertório removido), o tom aparece em texto muted numa caixa de 36 px.`
- Linha ~154 (Papéis): `membro troca tom e vê repertórios; admin do ministério cria e edita repertórios` → `membro troca tom, cria e edita repertórios (não apaga nem muda a data de realizado); admin do ministério faz tudo nos repertórios`.

- [ ] **Step 4: Editar os specs**

- `2026-11-16-repertorios-design.md`:
  - §2, linha ~36: `| **Membro** | Só lê repertórios (decisão de 23/11/2026, PR #127: a escrita passou a ser só do admin) |` → `| **Membro** | Lê, cria e edita repertórios; apaga e muda a data só do que não está realizado (decisão de 05/12/2026, #174; a regra da #127 de 23/11/2026 fica para trás) |`
  - Mesma frase desatualizada em §6.3, linha ~162 (`Como só admin escreve, o risco é aceito`) → `Como membro e admin escrevem, o risco é aceito`.
  - §6.6, linha ~228 (`"＋ Novo repertório" só para admin`) → `"＋ Novo repertório" para membro e admin do ministério`.
- `2026-11-13-church-cifras-design.md`, linha ~237: `escrita \`admin\` desde 23/11/2026, PR #127` → `escrita por membro e admin desde 05/12/2026 (#174; antes só admin, PR #127)`.
- `2026-11-23-131-ministerios-design.md`, linha ~61: `- Editar repertório só admin do ministério segue a regra da #127, agora por ministério.` → `- Criar e editar repertório: membro e admin do ministério (#174). Apagar ou mudar a data de repertório realizado: só admin do ministério.`

- [ ] **Step 5: Verificar**

Run: `wc -l docs/sistema.md`
Expected: `≤ 301`.
Run: `npm run test:harness`
Expected: PASS (o teste confere tokens documentados; nenhum token novo foi criado).

- [ ] **Step 6: Commit**

```bash
git add docs/sistema.md docs/design-system.md docs/superpowers/specs/2026-11-16-repertorios-design.md docs/superpowers/specs/2026-11-13-church-cifras-design.md docs/superpowers/specs/2026-11-23-131-ministerios-design.md
git commit -m "docs: membro cria e edita repertórios (sistema, design system e specs)

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### Task 8: E2E (`e2e/setlists.spec.ts`)

**Files:**
- Modify: `e2e/setlists.spec.ts`

**Interfaces:**
- Consumes: Rules (Tarefa 1) e UI (Tarefa 5). Helpers existentes: `seedSetlist(date, label, items, opts?)`, `todayInSaoPaulo()`, `seedThree`, `registerVisitor`, `promoteToMember`, `signInWithPopup`, `expectRole`, `LABEL.member`, `lettersTag`.
- Produces: nada.

- [ ] **Step 1: Escrever os testes novos e ajustar os dois existentes**

Helper local no arquivo (perto dos helpers da linha ~93):

```ts
/** Data YYYY-MM-DD em Brasília, `n` dias a partir de hoje (negativo = passado). */
const daysFromToday = (n: number): string =>
  new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
```

Ajustes nos dois testes existentes:

- Linha ~775: renomear para `'membro vê a hora em muted depois do horário, com Organizar e Adicionar'`. Trocar as duas asserções `toHaveCount(0)` por:

```ts
await expect(page.getByRole('button', { name: 'Organizar' })).toBeVisible();
await expect(page.locator('.setlist-fab')).toBeVisible();
```

- Linha ~1076: renomear para `'membro abre em leitura, com Organizar e Adicionar, a contagem e o link'`. Trocar as duas asserções `toHaveCount(0)` pelas mesmas `toBeVisible()`.

Novos testes (ao fim da seção de repertório, antes do `test.describe` de 360 px):

```ts
test('membro cria repertório pela Início', async ({ page, browser }, testInfo) => {
  const tag = lettersTag();
  const member = await registerVisitor(`membro-cria-${tag}`);
  await promoteToMember(browser, testInfo, member);
  await signInWithPopup(page, member);
  await expectRole(page, LABEL.member);
  await page.goto('/?aba=repertorios');
  await page.getByRole('button', { name: '＋ Novo repertório' }).click();
  await page.getByLabel('Rótulo').fill(`Membro ${tag}`);
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`Membro ${tag}`);
});

test('membro não vê Apagar em repertório realizado; vê em agendado; não muda a data do realizado', async ({ page, browser }, testInfo) => {
  const tag = lettersTag();
  const songs = await seedThree(tag);
  const item = [{ songId: songs[0]!.id, key: 'C' }];
  const passado = await seedSetlist(daysFromToday(-3), `Passado ${tag}`, item);
  const futuro = await seedSetlist(daysFromToday(3), `Futuro ${tag}`, item);
  const member = await registerVisitor(`membro-apagar-${tag}`);
  await promoteToMember(browser, testInfo, member);
  await signInWithPopup(page, member);
  await expectRole(page, LABEL.member);

  await page.goto(`/repertorios/${passado}`);
  await page.getByRole('button', { name: 'Menu do repertório' }).click();
  await expect(page.getByRole('menuitem', { name: 'Duplicar' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Apagar' })).toHaveCount(0);
  await page.getByRole('menuitem', { name: 'Editar data, rótulo e ensaio' }).click();
  await expect(page.getByLabel('Data', { exact: true })).toBeDisabled();
  await expect(page.getByText('Repertório realizado: só o admin muda a data')).toBeVisible();

  await page.goto(`/repertorios/${futuro}`);
  await page.getByRole('button', { name: 'Menu do repertório' }).click();
  await expect(page.getByRole('menuitem', { name: 'Apagar' })).toBeVisible();
});
```

Os testes usam `seedSetlist` com `date` relativa; a data padrão do `seedSetlist` (expiresAt = fim do dia + 30 dias) segue valendo.

- [ ] **Step 2: Rodar o que o ambiente permite**

Run: `docker compose run --rm --no-deps emulators npm run test:rules` (já verde na Tarefa 1; rodar de novo se houver mudança).
Run: `npm run test:e2e` no host (Node 22 + Java 21) ou pelo CI (`gh pr checks <n> --watch`).
Expected: os três casos novos e os dois ajustados passam. Se o ambiente não rodar o E2E, registrar isso no PR e não marcar `qa-ok` sem o resultado.

- [ ] **Step 3: Conferir texto antigo**

Run: `git grep -n "O repertório ainda não foi montado\|Membro não vê\|sem Organizar nem Adicionar" -- apps e2e`
Expected: nenhuma ocorrência fora de comentário histórico. Se aparecer, atualizar no mesmo commit.

- [ ] **Step 4: Commit**

```bash
git add e2e/setlists.spec.ts
git commit -m "test(e2e): membro cria repertório, vê Organizar e não apaga realizado

Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

## Verificação final (antes do PR)

- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm test` (apps/web e apps/functions)
- [ ] `docker compose run --rm --no-deps emulators npm run test:rules`
- [ ] `npm run build`
- [ ] `npm run test:harness`
- [ ] `git grep -n "it('denies member'" -- tests/rules` vazio (o aspas final casa só o nome exato; os casos de membro que sobram têm outro nome, como `denies member deleting realizado` e `denies member of another ministry`).
- [ ] Paper: "Paper pendente: <o que>" no PR se o MCP não responder (ver Global Constraints).
- [ ] Corpo do PR: `Resolve #174`, "teste no celular" (`teste-celular-ok` pela pessoa), o que muda para membro, o que conferir em produção (membro cria; membro não apaga realizado), mudança em Rules (sim: `firestore.rules`, sem índice nem variável nova), limites da Review Focus 4 e 3.
