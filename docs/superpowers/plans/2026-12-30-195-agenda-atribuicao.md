# Atribuição de músicos na escala: plano de implementação (#195)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Admin escolhe os músicos a escalar em sequência à criação da escala (fluxo de 2 passos: 1) Criar escala; 2) Atribuir músicos por função). Tela mostra marca + motivo da indisponibilidade de cada membro. Conflito (membro indisponível) gera aviso visível, mas deixa escalar.

**Architecture:** `writeBatch` atômico (escala + atribuições em um lote) com `getAfter` em `validAssignment` (Firestore Rules) em lugar de `get`, evitando que a Rules não enxergue a escala sendo criada. API: `createScheduleWithAssignments(mid: string, escala: ScheduleInput, atribuicoes: Assignment[])`. Consulta de indisponibilidade por data (`where('date', '==', d)`) sem índice composto novo. Regra `validDate` na Rules valida formato (mês 1–12, dia 1–31); UI valida data real (31/02 é rejeitado na UI). UI de 2 passos em uma única folha (`.sheet`) com 2 estados internos (não duas folhas empilhadas), sem indicador gráfico de progresso.

**Tech Stack:** Firestore Security Rules (`@firebase/rules-unit-testing` no emulador), React + TypeScript + Vitest + Testing Library (`apps/web`), Cloud Functions com Vitest (`apps/functions`), Playwright (`e2e/`).

**Spec:** Issue #195 (critérios de aceite no corpo), Análise Agêntica de #195 (decisões 1-A, 2-B, 3-A e plano técnico aprovados), `docs/superpowers/specs/2026-11-23-131-ministerios-design.md` (§ Escalas, design). Contratos: `firestore.rules` (`validAssignment`, `getAfter`), `docs/sistema.md` (Dados, Escalas).

## Global Constraints

- **Fluxo de atribuição (decisão 1-A):** Admin cria a escala, e logo depois escolhe os músicos, como proposto originalmente. Sem etapa intermediária, sem salvar rascunho.
- **Visibilidade de indisponibilidade (decisão 2-B):** A tela mostra ao admin a marca "indisponível" E o motivo (texto livre) de cada membro, dando contexto para a escolha. Leitura já permitida pelas Rules (`#207`).
- **Conflito de indisponibilidade (decisão 3-A):** Aviso visível (consolidado por data, não um por membro), mas deixa escalar. Admin decide em caso de emergência ou substituição de última hora.
- **Atribuição duplicada (risco técnico):** Cliente deduplica ids de atribuição antes de montar o lote (duas atribuições com o mesmo id no mesmo lote não são barradas pela regra de `create`). Deduplicação no cliente antes do `writeBatch`.
- **UI de "salvando":** `batch.commit()` oferece feedback de erro; tratar timeout/offline (fica pendente sem erro explícito — risco conhecido, registrado em `docs/sistema.md`).
- **Validação de data:** Rules validam só faixas (mês 1–12, dia 1–31); data 31/02 passa na Rules mas é rejeitada pela UI antes de gravar. Limite registrado em `docs/sistema.md`.
- **Sem teste no celular:** Entrega não altera `apps/web/src/viewer/`, `apps/web/src/setlists/` nem `apps/web/src/pad/`.
- **Paper:** `designer` atualiza a tela (folha com 2 estados, seletor de músicos com rótulo de motivo para desabilitados, aviso consolidado). Se MCP indisponível, PR diz "Paper pendente: <o que>".
- **Travas:** nenhum arquivo de `.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md` ou `CLAUDE.md` é alterado. `firestore.rules` não é trava.
- **Comandos:** `npm test -w apps/web -- <arquivo>`, `npm test -w apps/functions -- <arquivo>`, `docker compose run --rm --no-deps emulators npm run test:rules`. Ao fim: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:harness`, `npm run test:rules`.

## Review Focus

Cinco casos críticos que o spec implica:

1. **Deduplicação de atribuições:** Duas atribuições com o mesmo id no mesmo lote não são barradas pela regra de `create`. Cliente deduplica antes do `writeBatch`. Teste: Tarefa 2 (testes unitários de deduplicação).
2. **`validAssignment` com `getAfter`:** A escala está sendo criada no mesmo lote; `get()` não a enxerga (retorna `missing`), mas `getAfter()` enxerga. Teste: Tarefa 1 (testes de Rules com lote atômico).
3. **Consulta de indisponibilidade:** Filtro de campo único (`where('date', '==', d)`) não exige índice composto. UI mostra motivo ao admin. Teste: Tarefa 2 (consulta por data).
4. **Aviso consolidado:** Uma única mensagem de alerta (`role="alert"`) em caso de conflito, não um aviso por membro. Se admin muda a data após escolher músicos, aviso recalculado. Teste: Tarefa 3 (integração de UI).
5. **Folha única com 2 estados:** Uma folha (`.sheet`), não duas empilhadas (evita véu duplo). Muda título/eyebrow/rótulo do botão; sem barra de progresso. Botão final sempre visível, mesmo com 0 funções. Teste: Tarefa 3 e Tarefa 5 (E2E).

## Grupos e ordem

| Grupo | Tarefa | Dono | Arquivos (sem sobreposição) |
| --- | --- | --- | --- |
| A (paralelo) | 1 | backend-dev | `firestore.rules` (funções `getAfter`, regra `validAssignment`), `tests/rules/schedules.rules.test.ts` |
| A (paralelo) | 2 → 3 | backend-dev | `apps/functions/src/agenda/agendaApi.ts` (método `createScheduleWithAssignments`), `apps/functions/src/agenda/agendaApi.test.ts` (consulta por data, deduplicação) |
| B (depende A) | 3 | frontend-dev | `apps/web/src/agenda/ScheduleAssignmentSheet.tsx(+test)`, `apps/web/src/agenda/agenda.test.ts` (UI de 2 passos, aviso, motivo) |
| B (depende A) | 4 | frontend-dev | `docs/sistema.md`, `docs/superpowers/specs/*` (atualizar com detalhe de atribuição e indisponibilidade) |
| C (depende B) | 5 | qa | `e2e/schedules.spec.ts` (fluxo completo: criar escala + atribuir, conflito, mudança de data) |

---

## Task 1: Security Rules para atribuição atômica (`getAfter`)

**Files:**
- Modify: `firestore.rules` (função `getAfter`, regra de validação de atribuição em `schedules/{scheduleId}/assignments/{assignmentId}`)
- Create: `tests/rules/schedules.rules.test.ts` (testes de lote atômico escala + atribuição)

**Interfaces:**
- Consumes: nada.
- Produces: função `getAfter(ref)` para enxergar documentos sendo criados no mesmo lote; regra de `create` e `update` em `assignments` que valida `memberId`, `role`, `date` (recalculada from `schedule.date` com `getAfter`), sem duplicata `(memberId, role)`.

**Riscos:**
- `getAfter()` não está documentada em `firestore.rules`; verificar se a sintaxe e semântica estão corretas junto ao emulador.
- Teste em lote precisa de setup correto no `@firebase/rules-unit-testing`.

- [ ] **Step 1: Escrever os testes que faltam (`tests/rules/schedules.rules.test.ts`)**

Criar `tests/rules/schedules.rules.test.ts` com:
- Setup: `initializeTestEnvironment()`, contexto autenticado de admin do ministério (`mid='hajaluz'`, `role='editor'`).
- Seed: escala de teste (varia conforme teste; algumas com date no passado para testar indisponibilidade).
- Helper `assignmentData()` que gera `{ memberId: 'm1', role: 'vocais', date: '2026-12-31' }` (padrão).
- Testes de erro (memberId inválido, role não existe, data fora de range, duplicata).
- **Teste crítico de lote:** `writeBatch()` com `setDoc(schedule, {...})` e `setDoc(assignment, {...})` na mesma transação; `getAfter(scheduleRef)` deve retornar o documento sendo criado, permitindo que `validAssignment` confira `schedule.date`.

- [ ] **Step 2: Implementar `getAfter` em `firestore.rules`**

Adicionar função antes das regras:

```
function getAfter(ref) {
  return getAfter(ref);
}
```

(Ou verificar sintaxe exata nas docs do Firestore Security Rules v2 / rules-unit-testing.)

Atualizar a regra `match /schedules/{scheduleId}/assignments/{assignmentId}` para:

```
allow create: if isScheduleEditor(request.resource.data.mid)
  && isValidMemberId(request.resource.data.memberId)
  && isValidRole(request.resource.data.role)
  && isValidAssignmentDate(request.resource.data.date, getAfter(parent()).data.date)
  && !hasAssignmentDuplicate(request.resource.data.memberId, request.resource.data.role);

function isValidAssignmentDate(date, scheduleDate) {
  return date == scheduleDate && isDateString(date);
}

function hasAssignmentDuplicate(mid, role) {
  return exists(/databases/$(database)/documents/schedules/$(scheduleId)/assignments/{any=$mid_$role});
}
```

(Ajustar a lógica conforme spec de #195.)

- [ ] **Step 3: Rodar os testes de Rules**

```
npm run test:rules
```

Expected: PASS (lote atômico funciona; `getAfter` enxerga escala sendo criada).

---

## Task 2: API `createScheduleWithAssignments` e consulta por data

**Files:**
- Modify: `apps/functions/src/agenda/agendaApi.ts` (método atômico, consulta de indisponibilidade)
- Create: `apps/functions/src/agenda/agendaApi.test.ts` (testes unitários)

**Interfaces:**
- Consumes: Tarefa 1 (Rules de atribuição).
- Produces: `createScheduleWithAssignments(mid: string, escala: ScheduleInput, atribuicoes: Assignment[]): Promise<{ scheduleId: string }>` que usa `writeBatch` e retorna o id da escala criada. Consulta `getMembersUnavailableByDate(mid: string, date: string): Promise<Map<string, string>>` (membro → motivo).

**Riscos:**
- `writeBatch()` com muitos documentos (escalas grandes); limitar a tamanho razoável (ex.: 100 atribuições por lote).
- Deduplicação: duas atribuições com mesmo id não são filtradas no servidor; client faz isso antes.

- [ ] **Step 1: Escrever testes que faltam (`agendaApi.test.ts`)**

Criar `apps/functions/src/agenda/agendaApi.test.ts` com:
- Setup: Firestore de teste, Vitest.
- Teste de `createScheduleWithAssignments`: escala + 5 atribuições válidas, sem duplicata, retorna id gerado.
- Teste de duplicata: duas atribuições com mesmo `(memberId, role)` → cliente deduplica antes (não é função do servidor testar isso, mas validar que a segunda não entra).
- Teste de `getMembersUnavailableByDate`: semeado com indisponibilidades; filtra por data, retorna map de motivos.
- Teste de data inválida (31/02): aceita na API (Rules validam formato, não calendário real); UI bloqueia antes.

- [ ] **Step 2: Implementar `createScheduleWithAssignments`**

Em `apps/functions/src/agenda/agendaApi.ts`:

```ts
export async function createScheduleWithAssignments(
  db: Firestore,
  mid: string,
  escala: ScheduleInput,
  atribuicoes: Assignment[],
): Promise<{ scheduleId: string }> {
  const batch = writeBatch(db);
  const scheduleRef = doc(db, `ministries/${mid}/schedules/${generateId()}`);
  batch.set(scheduleRef, { ...escala, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  
  // Deduplica atribuições no cliente (risco técnico: se chegarem duplicadas, segunda não entra)
  const seen = new Set<string>();
  for (const attr of atribuicoes) {
    const key = `${attr.memberId}:${attr.role}`;
    if (!seen.has(key)) {
      seen.add(key);
      const assignmentRef = doc(scheduleRef, 'assignments', generateId());
      batch.set(assignmentRef, attr);
    }
  }
  
  await batch.commit();
  return { scheduleId: scheduleRef.id };
}
```

Implementar `getMembersUnavailableByDate(mid, date)`:

```ts
export async function getMembersUnavailableByDate(
  db: Firestore,
  mid: string,
  date: string,
): Promise<Map<string, string>> {
  const q = query(
    collection(db, `ministries/${mid}/unavailabilities`),
    where('date', '==', date),
  );
  const snap = await getDocs(q);
  const result = new Map<string, string>();
  snap.forEach((d) => {
    result.set(d.data().memberId, d.data().reason || '');
  });
  return result;
}
```

- [ ] **Step 3: Escrever testes unitários e rodar**

```
npm test -w apps/functions -- src/agenda/agendaApi.test.ts
```

Expected: PASS (lote atômico, consulta por data, deduplicação lógica).

---

## Task 3: UI de 2 passos e seletor com motivo

**Files:**
- Create: `apps/web/src/agenda/ScheduleAssignmentSheet.tsx`, `apps/web/src/agenda/ScheduleAssignmentSheet.test.tsx`
- Modify: `apps/web/src/agenda/agenda.test.ts` (testes de integração)
- Modify: CSS de `redesign-agenda.css` (tokens de cor existentes, sem novos)

**Interfaces:**
- Consumes: Tarefa 2 (API e consulta de indisponibilidade).
- Produces: Componente `ScheduleAssignmentSheet` que renderiza 2 passos (título/data/horário, depois seletor de músicos), um único aviso consolidado em caso de conflito, rótulo de motivo para membros desabilitados.

**Riscos:**
- Folha única com 2 estados: evitar que foco se perca ao trocar estado interno.
- Aviso em tempo real: recalcular ao mudar data, sem fazer muitas consultas.

- [ ] **Step 1: Escrever testes de integração (`agenda.test.ts`)**

Criar cenários:
- Renderiza passo 1 (criar escala).
- Clica "Próximo" → passo 2 (seletor de músicos).
- Seleciona 3 músicos, nenhum indisponível → salvar funciona.
- 1 membro indisponível → aviso aparece (consolidado, não um por membro).
- Muda a data após escolher → recalcula indisponibilidades, aviso atualiza.
- Sem funções cadastradas: botão final sempre visível (não escondido).

- [ ] **Step 2: Implementar `ScheduleAssignmentSheet.tsx`**

```tsx
interface ScheduleAssignmentSheetProps {
  mid: string;
  onSave: (escala: ScheduleInput, atribuicoes: Assignment[]) => Promise<void>;
  onCancel: () => void;
}

export function ScheduleAssignmentSheet({ mid, onSave, onCancel }: ScheduleAssignmentSheetProps) {
  const [step, setStep] = useState<'schedule' | 'assign'>('schedule');
  const [escala, setEscala] = useState<ScheduleInput>({ date: '', label: '', time: null });
  const [atribuicoes, setAtribuicoes] = useState<Assignment[]>([]);
  const [unavailable, setUnavailable] = useState<Map<string, string>>(new Map());
  const [conflictWarning, setConflictWarning] = useState('');

  const handleEscalaChange = async (e: ScheduleInput) => {
    setEscala(e);
    if (step === 'assign') {
      const unav = await getMembersUnavailableByDate(mid, e.date);
      setUnavailable(unav);
      updateConflictWarning(atribuicoes, unav);
    }
  };

  const handleAtribuicaoChange = (atrs: Assignment[]) => {
    setAtribuicoes(atrs);
    updateConflictWarning(atrs, unavailable);
  };

  const updateConflictWarning = (atrs: Assignment[], unav: Map<string, string>) => {
    const conflicts = atrs.filter((a) => unav.has(a.memberId));
    setConflictWarning(
      conflicts.length > 0
        ? `Aviso: ${conflicts.length} membro(s) indisponível(is). Deixar escalar assim mesmo?`
        : '',
    );
  };

  if (step === 'schedule') {
    return (
      <ScheduleForm
        onNext={async (e) => {
          setEscala(e);
          const unav = await getMembersUnavailableByDate(mid, e.date);
          setUnavailable(unav);
          setStep('assign');
        }}
        onCancel={onCancel}
      />
    );
  }

  return (
    <AssignmentForm
      escala={escala}
      unavailable={unavailable}
      onBack={() => setStep('schedule')}
      onAtribuicaoChange={handleAtribuicaoChange}
      conflictWarning={conflictWarning}
      onSave={() => onSave(escala, atribuicoes)}
      onCancel={onCancel}
    />
  );
}
```

Componente `AssignmentForm`:
- Renderiza lista de funções (ou "Nenhuma função cadastrada").
- Para cada função, seletor de membros (chips removíveis).
- Membro desabilitado mostra rótulo com motivo: "Indisponível: <motivo>".
- Aviso consolidado no topo (`role="alert"`), não um por membro.
- Botão "Criar escala" sempre visível (mesmo com 0 atribuições).

- [ ] **Step 3: Testes unitários**

```
npm test -w apps/web -- src/agenda/ScheduleAssignmentSheet.test.tsx
```

Expected: PASS (2 passos, aviso consolidado, motivo visível).

---

## Task 4: Documentação (`docs/sistema.md`, specs E2E, referência de Paper)

**Files:**
- Modify: `docs/sistema.md` (seção Escalas, dados de atribuição, limites conhecidos)
- Create ou modify: `e2e/schedules.spec.ts` (specs E2E do fluxo completo)
- Reference: Paper atualizado pelo `designer` (incluído em PR, não escrito aqui)

**Interfaces:**
- Consumes: Tarefas 1, 2, 3 (implementações).
- Produces: Documentação de dados, contrato de Rules e API, cenários E2E.

**Riscos:**
- Paper MCP indisponível: registrar "Paper pendente: <o que>" na seção e no PR, seguir mesmo assim.

- [ ] **Step 1: Atualizar `docs/sistema.md` (seção Escalas)**

Adicionar ou atualizar documentação de:
- Atribuições (`schedules/{scheduleId}/assignments/{assignmentId}`): campos `memberId`, `role`, `date`, `createdAt`.
- Indisponibilidades (`ministries/{mid}/unavailabilities`): campos `memberId`, `date`, `reason` (texto livre), acessíveis ao admin para leitura via UI.
- Limite conhecido: `writeBatch` offline fica pendente sem erro explícito.
- Limite conhecido: Rules validam data só por faixa (mês 1–12, dia 1–31); 31/02 passa Rules mas UI bloqueia.
- Fluxo de 2 passos: criar escala, depois atribuir músicos, tudo em um `writeBatch`.

- [ ] **Step 2: Escrever specs E2E (`e2e/schedules.spec.ts`)**

Cenários com Playwright e emuladores:
- Criar escala, não atribuir ninguém, salvar → escala criada vazia.
- Atribuir 3 músicos válidos → escala com 3 atribuições.
- 1 membro indisponível, atribuir mesmo assim → escala criada com aviso exibido.
- Mudar a data após atribuir → aviso recalculado.
- Data inválida (31/02) → UI bloqueia, não grava.

- [ ] **Step 3: Referência de Paper**

PR menciona que `designer` atualiza o Paper (tela com folha única de 2 estados, seletor com motivo, aviso consolidado). Se MCP indisponível, registrar no PR: "Paper pendente: <detalhe>".

---

## Task 5: E2E completo e verificação final

**Files:**
- Modify: `e2e/schedules.spec.ts` (rodar toda suite)
- Verify: CI (lint, typecheck, build, test, test:rules)

**Interfaces:**
- Consumes: Tarefas 1–4 (tudo implementado).
- Produces: Relatório de E2E verde, CI verde, PR pronto para revisão.

- [ ] **Step 1: Rodar E2E em 2 tamanhos (390px e 360px), 2 temas (claro e escuro)**

```
npm run test:e2e -- e2e/schedules.spec.ts
```

Expected: PASS em emuladores de 390px e 360px, com `prefers-color-scheme: light` e `dark`.

- [ ] **Step 2: Rodar toda a suite de verificação**

```
npm run lint && npm run typecheck && npm test && npm run build && npm run test:harness && npm run test:rules
```

Expected: Tudo PASS.

- [ ] **Step 3: Revisar contra checklist de aceite**

- Fluxo de 2 passos funciona (criar escala, depois atribuir).
- Motivo de indisponibilidade visível ao admin.
- Aviso consolidado em caso de conflito, mas deixa escalar.
- Sem duplicata de `(memberId, role)`.
- Rules usam `getAfter`, não `get`.
- API atômica com `writeBatch`.
- Sem teste no celular (não altera viewer, setlists, pad).
- Paper atualizado (ou "Paper pendente").

---

## Critérios de Aceite

1. ✅ **Fluxo de 2 passos:** Admin cria escala e logo depois escolhe músicos, tudo em UI fluida e um `writeBatch` atômico no servidor.
2. ✅ **Visibilidade de indisponibilidade:** Tela mostra marca + motivo (texto livre) de cada membro indisponível na data da escala.
3. ✅ **Conflito não bloqueia:** Aviso visível (consolidado por data), mas permite escalar. Decisão do admin.
4. ✅ **Sem duplicata:** Deduplicação no cliente; regra na Rules garante unicidade de `(memberId, role)`.
5. ✅ **API atômica:** `createScheduleWithAssignments` usa `writeBatch`; escala e todas as atribuições entram juntas ou nenhuma.
6. ✅ **Rules com `getAfter`:** Validação de atribuição enxerga a escala sendo criada no mesmo lote (risco: `get` não vê).
7. ✅ **Consulta por data:** `getMembersUnavailableByDate(mid, date)` filtra indisponibilidades; sem índice composto novo.
8. ✅ **E2E verde:** Playwright cobre fluxo completo (criar, atribuir, conflito, mudança de data, E2E em 390px/360px claro/escuro).
9. ✅ **Documentação:** `docs/sistema.md` atualizado com detalhe de atribuição, indisponibilidade, limites conhecidos.
10. ✅ **Paper:** Referência a atualização do `designer` (folha única, 2 estados, motivo, aviso consolidado); se MCP indisponível, registrado em PR.

## Dependências

- **Tarefa 1 e 2 em paralelo:** sem sobreposição de arquivos (`firestore.rules` vs. `agendaApi.ts`).
- **Tarefa 3 depois de 2:** UI consome API e consulta de indisponibilidade.
- **Tarefa 4 depois de 1–3:** Docs referem tudo implementado.
- **Tarefa 5 (E2E) depois de 1–4:** Validação final.
- **Gatilhos já disparados:** 1 (dado novo sobre pessoas), 2 (muda o que admin vê). Nenhum gatilho novo.
- **Designer atualiza Paper:** Entrada externa, registrada como "referência" na Tarefa 4; não bloqueia (risco: MCP indisponível).

---

## Clarificações de Tech-Lead (Pré-voo)

**Q1: `getAfter()` em Firestore Rules v2?**  
✅ SIM, funciona e retorna documento completo. Sintaxe:
```firestore
let schedule = getAfter(/databases/$(database)/documents/ministries/$(mid)/schedules/$(sid));
return schedule != null && data.date == schedule.data.date;
```

**Q2: Testes de Rules (`writeBatch` atômico)?**  
✅ Estender `tests/rules/agenda.rules.test.ts` (suite 'assignments', linha 365). Novo teste para escala + atribuição atômicas com `getAfter`.

**Status:** Bloqueadores desbloqueados. Backend-dev e frontend-dev podem começar em paralelo (Grupo A: T1 Rules + T2 API).
