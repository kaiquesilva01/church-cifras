# Agenda e navegação (#194) · Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans, tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Goal:** tela raiz `/agenda` (qualquer membro), com a lista de escalas, criação de escala só para admin, a aba "Minha Escala" em estado vazio fixo, os dois atalhos do cabeçalho (Funções para admin, Minha indisponibilidade para todos) e a troca da aba "Busca" pela aba "Agenda" na barra inferior. A rota `/busca` sai. Teste no celular: ver D12 (a entrega toca `apps/web/src/viewer/`).

**Architecture:** `/agenda` entra no grupo `<RequireAccess>` (mesmo de `/busca`, `/pad`, `/mais`), sem `RequireRole`, com a barra inferior ativa pelo `activeNavTab` (igualdade exata, D1). Leitura e escrita de `schedules` direto no Firestore pela `agendaApi`, sem Cloud Function e sem índice novo (ordenação no cliente). A Rule de `schedules` já está na #191. Nenhuma Rule nova.

**Tech Stack:** React e TypeScript strict em `apps/web`, react-router, SDK modular do Firestore, Vitest + React Testing Library (jsdom), Playwright (E2E com emuladores, roda no CI).

**Spec:** issue #194 (Parte de #183), Análise Agêntica da #183, especificação de navegação e de tela aprovada (product-owner + designer), planos `docs/superpowers/plans/2026-12-29-192-agenda-funcoes.md` e `docs/superpowers/plans/2026-12-29-193-agenda-indisponibilidade.md` (ambas já na develop).

---

## Estado do código (lido em 29/12/2026, HEAD `543182e`)

| O que a especificação assume | O que o código tem | Consequência |
| --- | --- | --- |
| Tela raiz `/agenda` | Não existe. `apps/web/src/agenda/` tem `FuncoesGearLink`, `FuncoesPage`, `IndisponibilidadePage` etc., mas nenhuma tela raiz | Criar `AgendaPage` e `AgendaRoute` |
| Aba "Busca" na barra | `navTabs.ts` tem `{ id: 'busca', label: 'Busca', to: '/busca' }`; `BottomNav.tsx` tem o ícone de lupa em `ICONS.busca` | Trocar por `agenda` (T4) |
| `activeNavTab` com `pathname.startsWith('/agenda')` | Os testes de guarda da #192 (T5) e da #193 (T5) exigem `null` para `/agenda/funcoes` e `/agenda/indisponibilidade`. Com `startsWith`, a barra apareceria nessas telas de detalhe | **Decisão D1**: igualdade exata `pathname === '/agenda'` |
| "Reaproveitar `WEEKDAYS`/`MONTHS` de `ui/screenDate.ts`" | Os dois são `const` privados. `screenDate.ts` tem só `dayEyebrow`. `setlists/format.ts` tem `weekdayOf`, que devolve `segunda-feira` em minúsculas (outro estilo) | **Decisão D2**: exportar helpers novos em `screenDate.ts` |
| Tipo `Schedule` | Já existe em `agenda/types.ts` (`id`, `title`, `date`, `time`, `createdAt`, `createdBy`) | Reusar; sem mudança no tipo |
| Rules de `schedules` | `create`: admin, com exatamente `title`, `date`, `time`, `createdBy`, `createdAt == request.time`; `title` 1 a 80 (`size()`, code points); `time` `HH:mm`; `date` `YYYY-MM-DD`. `update`: admin, só `title` e `time`. `delete`: admin. `read`: `isMemberOf`. O id do documento não é restringido | **Decisão D3**: `addDoc` (id automático) |
| Índice para listar escalas | Consulta sem `where` nem `orderBy` | Ordenar no cliente (`compareSchedules`); `firestore.indexes.json` não muda |
| Classes de cabeçalho e de lista | `.screen-actions` (`redesign.css`), `.tabs`/`.tab` (`redesign.css`), `.fab` (`styles.css`, `redesign.css`), `.empty-card`, `.empty-card-title`, `.empty-card-text` (`redesign-ministries.css`), `.field`, `.input`, `.field-error`, `.error-box`, `.sheet*` | Reusar. Novas só `agenda-*` (T6) |
| Atalho de cabeçalho | `.funcao-gear` (44 px) existe, mas o nome diz "gear" | **Decisão D8**: classe `.agenda-icon-link` com o mesmo tamanho |
| Ícone de calendário | Não existe em `menuIcons.tsx`. A barra tem ícones inline em `BottomNav.tsx` | `UnavailableIcon` em `menuIcons.tsx` (T5); calendário da barra inline em `BottomNav.tsx` (T4) |
| `backTo` de Funções e Minha indisponibilidade | As duas páginas têm `backTo = '/'` (padrão). A #192 já previa `/agenda` "em #194" | **Decisão D9**: passar `backTo="/agenda"` nas duas rotas (T11) |
| `/busca` no código | `App.tsx` linha 105 e o import de `BuscaPage`; `search/BuscaPage.tsx` e `BuscaPage.test.tsx`; `search/HarpaSection.test.tsx` (4 casos com `/busca`); `viewer/ViewerBack.test.tsx` (rota e 1 caso); `routes/routes.test.tsx` (linhas 398 a 407 e 545); `routes/returnPath.test.ts` (strings); `ui/navTabs.test.ts`; `ui/BottomNav.test.tsx` (linha 48); `e2e/lyrics.spec.ts` (linha 31: fluxo de letra inteiro passa por `/busca`); `e2e/visitor.spec.ts` (linha 22); `pad/PadProvider.test.tsx` (linhas 361 e 378, só strings de destino); `docs/sistema.md` (linha 17); `docs/design-system.md` (linhas 81, 94, 99, 173) | Ver T11, T12, T13, T14 e D10 a D12 |
| `searchSongSections` ficaria órfã sem a Busca | Também usada em `setlists/AddSongSheet.tsx` | Fica; não é código morto |
| Arquivo em `viewer/` | `viewer/ViewerBack.test.tsx` precisa mudar (importa `BuscaPage`) | **Decisão D12**: a trava de teste no celular do AGENTS vale para qualquer alteração em `viewer/` |
| `docs/sistema.md` | 300 linhas, no alvo de até cerca de 300 (AGENTS) | T14 enxuga ao acrescentar a Agenda e tirar a Busca |
| Helpers de teste | `apps/web/src/test/authState.ts` (`authStateFor`), `apps/web/src/auth/useAuth.ts` (`AuthContext`), `apps/web/src/viewer/useFocusTrap.ts` | Reusar |

---

## Decisões do tech-lead

Defaults escolhidos para não parar a entrega. Quem decide pode trocar antes do PR sair de rascunho.

- **D1: igualdade exata na barra.** `activeNavTab` marca "Agenda" só para `pathname === '/agenda'`. A especificação dizia `startsWith('/agenda')`, mas isso mostraria a barra em `/agenda/funcoes` e `/agenda/indisponibilidade`, quebrando os testes de guarda já mergeados. As duas telas de detalhe continuam sem barra. Aba "Minha Escala" é só querystring (`?aba=minha-escala`) e não muda a aba ativa da barra.
- **D2: helpers de data em `screenDate.ts`.** `WEEKDAYS` e `MONTHS` continuam privados; acrescentar `weekdayName(date)` e `dayMonthLabel(date)` ao lado de `dayEyebrow`, com o mesmo estilo (`Segunda`, `Dez`). Não reusar `weekdayOf` de `setlists/format.ts`: devolve `segunda-feira` em minúsculas, e a Início usa `Segunda, 17 Nov`. Datas são montadas com `new Date(y, m - 1, d)`, sem `new Date('YYYY-MM-DD')`.
- **D3: id automático.** `createSchedule` usa `addDoc` (id gerado). A Rule não restringe o id, e o cliente não precisa de helper de id. `listSchedules` ordena por `compareSchedules` (data, depois horário).
- **D4: lista como na especificação.** Todas as escalas, em ordem crescente (datas passadas antes). Isso segue o texto aprovado, mas mostra a escala mais antiga primeiro. **Achado para o orquestrador antes do preflight**: a alternativa é começar em hoje (`todayLocal`), como "Próximos" nos Repertórios. Não mudo sem a decisão.
- **D5: `onCreated` sem payload.** `createSchedule` devolve `void` (como `createRole`), então a folha avisa "criada" e a página recarrega a lista.
- **D6: limite do título em code points.** A Rule conta `size()` em code points. O cliente conta `Array.from(title).length`, igual à #193 (D6). Título é gravado aparado.
- **D7: textos novos.** Botão do FAB: "＋ Nova escala" (sentence case, como "Nova função" e "Novo repertório"; a especificação dizia "Nova Escala"). Vazio do admin: "Toque em ＋ Nova escala para criar a primeira." Vazio do membro: "As escalas aparecem aqui quando forem criadas." Botão da folha: "Criar escala". Copy a confirmar com o designer.
- **D8: atalho de cabeçalho.** `FuncoesGearLink` (admin, já existente) e `IndisponibilidadeLink` (todos) ficam no slot `actions` do `ScreenHeader`. A classe do link de indisponibilidade é `.agenda-icon-link` (44 px, círculo, cor de texto); não reusar `.funcao-gear` porque o nome é de engrenagem. Ícone: calendário com um X (`UnavailableIcon`, 20 px, traço 1,9), desenho nosso, a validar com o designer. O calendário da barra é o do Feather Icons (MIT), inline em `BottomNav.tsx`, com atribuição no comentário, como o `GEAR_PATH`.
- **D9: volta para `/agenda`.** `FuncoesPage` e `IndisponibilidadePage` recebem `backTo="/agenda"` pelas rotas. O padrão `'/'` das duas páginas continua valendo para os testes que já passam `backTo` explicitamente.
- **D10: remoção da Busca.** `/busca` some. Links antigos caem em `*`, que leva a `/`. A Busca com o filtro "Tudo" (músicas, cantores e Harpa juntos, e `?tipo=`) deixa de existir: a Início tem as abas Músicas, Cantores e Harpa, e "Na letra" em Músicas e Harpa. **Achado para o product-owner**: confirmar que essa perda é aceita.
- **D11: criar só para admin na interface.** `RequireRole` protege rota, não ação. O FAB e a folha só aparecem com `isMinistryAdmin(auth)`. A Rule de `create` é a barreira real.
- **D12: `viewer/` na entrega.** `ViewerBack.test.tsx` muda (importava `BuscaPage`). O AGENTS exige `teste-celular-ok` para PR que altera `apps/web/src/viewer/`. **Achado para o orquestrador**: a entrega não pode entrar na develop sem o "ok" da pessoa, registrado na Análise. Teste sugerido: "Voltar" da cifra volta à Início com a busca. `pad/PadProvider.test.tsx` NÃO é tocado: as strings `/busca` ali são só destinos de navegação, e tocar `pad/` acionaria a mesma trava. Fica para uma limpeza separada.
- **D13: Paper.** MCP indisponível. O PR registra "Paper pendente: Agenda (aba Agenda, aba Minha Escala, card de escala, Nova escala, atalhos do cabeçalho, barra com Agenda no lugar de Busca)".
- **D14: cabeçalho.** `ScreenHeader` com `eyebrow={dayEyebrow(now)}` e `title="Agenda"`, igual à Início. Sem `aba` na barra, a aba "Agenda" e a "Minha Escala" só mudam o conteúdo.

---

## Interfaces (contratos)

**Firestore** (Rules da #191, sem mudança):

- `ministries/{mid}/schedules/{sid}`: criar com exatamente `{ title (1–80 code points, aparado), date (YYYY-MM-DD), time (HH:mm), createdBy: uid, createdAt: serverTimestamp() }`. Ler: qualquer membro. Atualizar e apagar: só admin (fora desta entrega: sem UI).

**`apps/web/src/agenda/schedules.ts`** (funções puras, T1):

```ts
export const SCHEDULE_TITLE_MAX = 80;
export type ScheduleTitleError = 'empty' | 'too-long';
export function checkScheduleTitle(title: string): ScheduleTitleError | null;
export function checkScheduleDate(date: string): 'empty' | null;
export function checkScheduleTime(time: string): 'empty' | null;
export function compareSchedules(
  a: Pick<Schedule, 'date' | 'time'>,
  b: Pick<Schedule, 'date' | 'time'>,
): number;
```

**`apps/web/src/ui/screenDate.ts`** (T2, acrescenta):

```ts
export function weekdayName(date: string): string;                 // '2026-12-21' -> 'Segunda'
export function dayMonthLabel(date: string): { day: string; month: string }; // -> { day: '21', month: 'Dez' }
```

**`apps/web/src/agenda/agendaApi.ts`** (T3, acrescenta à interface da #192/#193):

```ts
listSchedules(ministryId: string): Promise<Schedule[]>;
createSchedule(
  ministryId: string,
  input: { title: string; date: string; time: string; createdBy: string },
): Promise<void>;
```

**`apps/web/src/ui/navTabs.ts`** (T4): `NavTab` passa a `'musicas' | 'repertorio' | 'agenda' | 'pad' | 'mais'`; `NAV_TABS` tem `{ id: 'agenda', label: 'Agenda', to: '/agenda' }` no lugar da Busca.

**`apps/web/src/ui/menuIcons.tsx`** (T5): `UnavailableIcon()`, calendário com X, 20 px, `strokeWidth="1.9"`, `aria-hidden`.

**Componentes** (em `apps/web/src/agenda/`):

- `NovaEscalaSheet({ api, ministryId, createdBy, returnTo, onClose, onCreated() })` (T7).
- `ScheduleCard({ schedule })` e `ScheduleList({ schedules })` (T8).
- `IndisponibilidadeLink()`: `Link` para `/agenda/indisponibilidade`, `aria-label="Minha indisponibilidade"`, `className="agenda-icon-link"`, visível a todos (T9).
- `AgendaPage({ api, ministryId, createdBy, isAdmin })` (T10).
- `AgendaRoute({ services })`: lê `useAuth()`, cria a API com `useMemo`, renderiza `AgendaPage` com `key={ministry.id}` e `isAdmin={isMinistryAdmin(auth)}`. Sem ministério (ex.: admin da app sem vínculo), faz `<Navigate to="/" replace />`, o mesmo fallback das outras rotas. Não devolve `null`, que deixaria a tela em branco (T11).

**Rotas** (`apps/web/src/App.tsx`, grupo `<RequireAccess>`):

- `<Route path="/agenda" element={<AgendaRoute services={services} />} />` (T11), antes de `/agenda/indisponibilidade`.
- `/busca` sai (T12).

---

## Grupos e ordem

| Grupo | Tarefas | Dono sugerido | Arquivos (sem sobreposição dentro do grupo) |
| --- | --- | --- | --- |
| 1 (paralelo) | T1, T2, T3, T4, T5, T6 | frontend-dev (Haiku, low) | `agenda/schedules*`; `ui/screenDate*`; `agenda/agendaApi*`; `ui/navTabs*`, `ui/BottomNav*`; `ui/menuIcons*`; `ui/redesign-agenda*` |
| 2 (paralelo; depende do grupo 1) | T7, T8, T9 | frontend-dev | `agenda/NovaEscalaSheet*`; `agenda/ScheduleList*`; `agenda/IndisponibilidadeLink*`, `agenda/FuncoesGearLink.tsx` (só comentário) |
| 3 (série; depende de T7, T8, T9) | T10 | frontend-dev | `agenda/AgendaPage*` |
| 4 (série; depende de T10) | T11, depois T12 | frontend-dev | T11: `agenda/AgendaRoute*`, `agenda/FuncoesRoute.tsx`, `agenda/IndisponibilidadeRoute.tsx`, `App.tsx`, `App.agenda.test.tsx`. T12: `search/BuscaPage*` (apagar), `App.tsx`, `search/HarpaSection.test.tsx`, `viewer/ViewerBack.test.tsx`, `routes/routes.test.tsx`, `routes/returnPath.test.ts` |
| 5 (paralelo; depende de T12) | T13, T14 | qa (E2E); frontend-dev (docs) | T13: `e2e/agenda.spec.ts` (novo), `e2e/lyrics.spec.ts`, `e2e/visitor.spec.ts`. T14: `docs/sistema.md`, `docs/design-system.md` |
| 6 (série) | T15 | orquestrador | nenhum arquivo: verificação, PR |

- Arquivos compartilhados: `App.tsx` só em T11 e T12 (em série, no mesmo grupo); `FuncoesRoute.tsx` e `IndisponibilidadeRoute.tsx` só em T11; `navTabs.test.ts` só em T4; `BottomNav.test.tsx` só em T4; `menuIcons.test.tsx` só em T5.
- Um commit por tarefa, com `git add` só dos arquivos da tarefa. Mensagens em inglês, Conventional Commits, com `Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>`.
- Cada tarefa passa pelo `code-reviewer` (Haiku, high) antes da próxima da mesma série.

## Review Focus

1. **Barra inferior só em `/agenda`.** `activeNavTab('/agenda')` é `agenda`; `/agenda/funcoes` e `/agenda/indisponibilidade` são `null` (D1). Teste: T4 e os testes de guarda já existentes.
2. **Contrato da Rule de `schedules`.** A criação grava exatamente `title`, `date`, `time`, `createdBy` e `createdAt` do servidor. Título aparado e de até 80 code points. Testes: T3 e T7.
3. **Criar só para admin na interface, e a Rule segura o resto.** O FAB e a folha só existem com `isMinistryAdmin`. Teste: T10 (membro não vê o FAB) e T11 (App com membro e admin).
4. **Remoção da Busca sem perder cobertura de letra e Harpa.** O fluxo "Na letra" migra para `/` (T13); a ordenação da Harpa por número migra para `/?aba=harpa` (T12).
5. **Nada de Rule nova, índice novo ou Cloud Function.** Se algum teste pedir uma, parar e voltar ao orquestrador.
6. **Trava de `viewer/`.** `ViewerBack.test.tsx` é alterado; o PR precisa de `teste-celular-ok` (D12). Não remover essa alteração sem decidir a trava.

---

### T1: funções puras de escala (`agenda/schedules.ts`)

**Files:**
- Create: `apps/web/src/agenda/schedules.ts`
- Create: `apps/web/src/agenda/schedules.test.ts`

**Interfaces:**
- Consumes: `Schedule` de `apps/web/src/agenda/types.ts`.
- Produces: `SCHEDULE_TITLE_MAX`, `checkScheduleTitle`, `checkScheduleDate`, `checkScheduleTime`, `compareSchedules`. Usados por T3, T7 e T10.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/schedules.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  checkScheduleDate,
  checkScheduleTime,
  checkScheduleTitle,
  compareSchedules,
} from './schedules';

describe('checkScheduleTitle', () => {
  it('acusa vazio ou só espaços', () => {
    expect(checkScheduleTitle('')).toBe('empty');
    expect(checkScheduleTitle('   ')).toBe('empty');
  });

  it('aceita até 80 caracteres e acusa 81', () => {
    expect(checkScheduleTitle('a'.repeat(80))).toBeNull();
    expect(checkScheduleTitle('a'.repeat(81))).toBe('too-long');
  });

  it('conta code points como a Rule (size()), não unidades UTF-16', () => {
    expect(checkScheduleTitle('😀'.repeat(80))).toBeNull();
    expect(checkScheduleTitle('😀'.repeat(81))).toBe('too-long');
  });

  it('confere o tamanho depois de aparar espaços', () => {
    expect(checkScheduleTitle(`  ${'a'.repeat(80)}  `)).toBeNull();
  });
});

describe('checkScheduleDate e checkScheduleTime', () => {
  it('acusam campo vazio e aceitam valor preenchido', () => {
    expect(checkScheduleDate('')).toBe('empty');
    expect(checkScheduleDate('2026-12-27')).toBeNull();
    expect(checkScheduleTime('')).toBe('empty');
    expect(checkScheduleTime('19:30')).toBeNull();
  });
});

describe('compareSchedules', () => {
  it('ordena por data e, no mesmo dia, por horário', () => {
    const list = [
      { date: '2027-01-03', time: '09:00' },
      { date: '2026-12-27', time: '19:30' },
      { date: '2026-12-27', time: '08:00' },
    ];
    expect(list.sort(compareSchedules)).toEqual([
      { date: '2026-12-27', time: '08:00' },
      { date: '2026-12-27', time: '19:30' },
      { date: '2027-01-03', time: '09:00' },
    ]);
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- agenda/schedules`
Expected: falha de importação (`./schedules` ainda não existe).

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/schedules.ts`:

```ts
import type { Schedule } from './types';

/** Mesmo limite da Rule `title.size() <= 80` (code points, não unidades UTF-16). */
export const SCHEDULE_TITLE_MAX = 80;

export type ScheduleTitleError = 'empty' | 'too-long';

export function checkScheduleTitle(title: string): ScheduleTitleError | null {
  const trimmed = title.trim();
  if (trimmed === '') return 'empty';
  return Array.from(trimmed).length > SCHEDULE_TITLE_MAX ? 'too-long' : null;
}

export function checkScheduleDate(date: string): 'empty' | null {
  return date === '' ? 'empty' : null;
}

export function checkScheduleTime(time: string): 'empty' | null {
  return time === '' ? 'empty' : null;
}

/** Ordem da Agenda: data crescente e, no mesmo dia, horário crescente (`YYYY-MM-DD HH:mm` ordena como texto). */
export function compareSchedules(
  a: Pick<Schedule, 'date' | 'time'>,
  b: Pick<Schedule, 'date' | 'time'>,
): number {
  const ka = `${a.date} ${a.time}`;
  const kb = `${b.date} ${b.time}`;
  if (ka < kb) return -1;
  if (ka > kb) return 1;
  return 0;
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- agenda/schedules`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/schedules.ts apps/web/src/agenda/schedules.test.ts
git commit -m "feat(agenda): validação de escala e ordem cronológica" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T2: rótulos de data da escala (`ui/screenDate.ts`)

**Files:**
- Modify: `apps/web/src/ui/screenDate.ts` (acrescenta dois helpers, sem mudar `dayEyebrow`)
- Modify: `apps/web/src/ui/screenDate.test.ts` (acrescenta casos)

**Interfaces:**
- Consumes: `WEEKDAYS` e `MONTHS` que já existem no próprio arquivo.
- Produces: `weekdayName`, `dayMonthLabel`. Usados por T8.

- [ ] **Step 1: Escrever o teste que falha**

Em `apps/web/src/ui/screenDate.test.ts`, trocar o import e acrescentar:

```ts
import { describe, expect, it } from 'vitest';
import { dayEyebrow, dayMonthLabel, weekdayName } from './screenDate';

// ... bloco dayEyebrow existente, sem mudança ...

describe('weekdayName', () => {
  it('devolve o dia da semana por extenso, com inicial maiúscula, sem fuso', () => {
    expect(weekdayName('2026-12-21')).toBe('Segunda');
    expect(weekdayName('2026-12-27')).toBe('Domingo');
    expect(weekdayName('2026-12-24')).toBe('Quinta');
  });
});

describe('dayMonthLabel', () => {
  it('separa dia (sem zero à esquerda) e mês abreviado', () => {
    expect(dayMonthLabel('2026-12-21')).toEqual({ day: '21', month: 'Dez' });
    expect(dayMonthLabel('2026-01-05')).toEqual({ day: '5', month: 'Jan' });
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- screenDate`
Expected: falha (`weekdayName` e `dayMonthLabel` não são exportados).

- [ ] **Step 3: Implementar**

Acrescentar ao fim de `apps/web/src/ui/screenDate.ts` (manter `WEEKDAYS`, `MONTHS` e `dayEyebrow` como estão):

```ts
/** `YYYY-MM-DD` → Date local ao meio-dia-equivalente: montado com partes, sem `new Date('YYYY-MM-DD')`. */
function localDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
}

/** `2026-12-21` → `Segunda` (como a Início: capitalizado, sem "-feira"). */
export function weekdayName(date: string): string {
  return WEEKDAYS[localDate(date).getDay()] as string;
}

/** `2026-12-21` → `{ day: '21', month: 'Dez' }`, para o bloco de data do cartão da escala. */
export function dayMonthLabel(date: string): { day: string; month: string } {
  const d = localDate(date);
  return { day: String(d.getDate()), month: MONTHS[d.getMonth()] as string };
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- screenDate`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/ui/screenDate.ts apps/web/src/ui/screenDate.test.ts
git commit -m "feat(ui): rótulos de dia da semana e de dia/mês para a Agenda" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T3: API de escalas (`agenda/agendaApi.ts`)

**Files:**
- Modify: `apps/web/src/agenda/agendaApi.ts` (dois métodos na interface e na implementação)
- Modify: `apps/web/src/agenda/agendaApi.test.ts` (mock com `addDoc`; casos novos)

**Interfaces:**
- Consumes: `Schedule` de `types.ts`; `compareSchedules` (T1).
- Produces: `listSchedules`, `createSchedule` em `AgendaApi`. Usados por T7, T10 e pelos fakes dos testes.

- [ ] **Step 1: Escrever o teste que falha**

Em `apps/web/src/agenda/agendaApi.test.ts`, trocar o `vi.mock('firebase/firestore', ...)` por este (acrescenta `addDoc` e mantém o resto da #193):

```ts
vi.mock('firebase/firestore', () => ({
  collection: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  doc: vi.fn((_db: unknown, ...segments: string[]) => ({ path: segments.join('/') })),
  query: vi.fn((ref: unknown, ...constraints: unknown[]) => ({ ref, constraints })),
  where: vi.fn((field: string, op: string, value: unknown) => ({ field, op, value })),
  addDoc: vi.fn(async () => ({ id: 'auto-id' })),
  getDocs: vi.fn(),
  setDoc: vi.fn(async () => undefined),
  deleteDoc: vi.fn(async () => undefined),
  updateDoc: vi.fn(async () => undefined),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
}));
```

Ajustar o import do topo para incluir `addDoc`:

```ts
import { addDoc, deleteDoc, getDocs, setDoc, updateDoc, where } from 'firebase/firestore';
```

Acrescentar, dentro de `describe('createAgendaApi', ...)`:

```ts
  it('createSchedule grava título, data, horário, createdBy e createdAt do servidor, em id automático', async () => {
    await api().createSchedule('hajaluz', {
      title: 'Culto de domingo',
      date: '2026-12-27',
      time: '19:30',
      createdBy: 'uid-admin',
    });
    expect(addDoc).toHaveBeenCalledWith(
      { path: 'ministries/hajaluz/schedules' },
      {
        title: 'Culto de domingo',
        date: '2026-12-27',
        time: '19:30',
        createdBy: 'uid-admin',
        createdAt: 'SERVER_TS',
      },
    );
  });

  it('listSchedules ordena por data e horário; campos ausentes viram texto vazio', async () => {
    vi.mocked(getDocs).mockResolvedValueOnce(
      snap([
        {
          id: 's2',
          data: { title: 'Ensaio', date: '2026-12-24', time: '19:00', createdBy: 'u' },
        },
        {
          id: 's1',
          data: { title: 'Culto de domingo', date: '2026-12-27', time: '19:30', createdBy: 'u' },
        },
        { id: 's3', data: { title: 'Sem hora', date: '2026-12-24', createdBy: 'u' } },
      ]),
    );
    const schedules = await api().listSchedules('hajaluz');
    expect(schedules.map((s) => s.id)).toEqual(['s3', 's2', 's1']);
    expect(schedules[0]).toMatchObject({ id: 's3', time: '' });
    expect(schedules[2]).toMatchObject({ id: 's1', title: 'Culto de domingo', createdAt: null });
  });
```

Nota: `s3` (sem hora, `''`) vem antes de `s2` (`19:00`) no mesmo dia porque `''` < `'19:00'`. Isso é esperado; a Rule exige `time`, então o caso só existe em dado corrompido.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- agenda/agendaApi`
Expected: os dois casos novos falham (`createSchedule is not a function`); os da #192 e da #193 seguem verdes.

- [ ] **Step 3: Implementar**

Em `apps/web/src/agenda/agendaApi.ts`:

Imports: acrescentar `addDoc` ao import do `firebase/firestore` (em ordem alfabética, depois de `collection`), e `Schedule` ao import de `./types`, e `compareSchedules` de `./schedules`:

```ts
import {
  addDoc,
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
import { compareSchedules } from './schedules';
import type { Role, Schedule, Unavailability } from './types';
```

Interface `AgendaApi`: acrescentar, depois de `deleteUnavailability`:

```ts
  listSchedules(ministryId: string): Promise<Schedule[]>;
  createSchedule(
    ministryId: string,
    input: { title: string; date: string; time: string; createdBy: string },
  ): Promise<void>;
```

Função auxiliar, depois de `toUnavailability`:

```ts
function toSchedule(id: string, data: DocumentData): Schedule {
  return {
    id,
    title: text(data.title) ?? '',
    date: text(data.date) ?? '',
    time: text(data.time) ?? '',
    createdAt: dateOf(data.createdAt),
    createdBy: text(data.createdBy) ?? '',
  };
}
```

Dentro de `createAgendaApi`, depois de `deleteUnavailability`:

```ts
    async listSchedules(ministryId) {
      // Sem where nem orderBy: a ordem é do cliente, então não há índice composto a criar.
      const snap = await getDocs(collection(db, 'ministries', ministryId, 'schedules'));
      return snap.docs.map((d) => toSchedule(d.id, d.data())).sort(compareSchedules);
    },

    async createSchedule(ministryId, input) {
      await addDoc(collection(db, 'ministries', ministryId, 'schedules'), {
        title: input.title,
        date: input.date,
        time: input.time,
        createdBy: input.createdBy,
        createdAt: serverTimestamp(),
      });
    },
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- agenda/agendaApi`
Expected: todos verdes (os da #192, os da #193 e os dois novos).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/agendaApi.ts apps/web/src/agenda/agendaApi.test.ts
git commit -m "feat(agenda): listar e criar escalas pela API da Agenda" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T4: aba Agenda na barra inferior (`ui/navTabs.ts`, `ui/BottomNav.tsx`)

**Files:**
- Modify: `apps/web/src/ui/navTabs.ts`
- Modify: `apps/web/src/ui/navTabs.test.ts` (reescrito abaixo)
- Modify: `apps/web/src/ui/BottomNav.tsx` (ícone `agenda` no lugar de `busca`)
- Modify: `apps/web/src/ui/BottomNav.test.tsx` (uma linha: `/busca` → `/agenda`)

**Interfaces:**
- Consumes: nada novo.
- Produces: `NavTab` com `'agenda'`. Sem mudança para os outros consumidores de `NavTab` (`AppShell` só passa o valor).

- [ ] **Step 1: Escrever o teste que falha**

Substituir o conteúdo de `apps/web/src/ui/navTabs.test.ts` por:

```ts
import { describe, expect, it } from 'vitest';
import { NAV_TABS, activeNavTab, visibleNavTabs } from './navTabs';

describe('activeNavTab', () => {
  it('maps the five root screens to their tab', () => {
    expect(activeNavTab('/', '', true)).toBe('musicas');
    expect(activeNavTab('/', '?aba=cantores', true)).toBe('musicas');
    expect(activeNavTab('/', '?q=graça', true)).toBe('musicas');
    expect(activeNavTab('/', '?aba=repertorios', true)).toBe('repertorio');
    expect(activeNavTab('/agenda', '', true)).toBe('agenda');
    expect(activeNavTab('/agenda', '?aba=minha-escala', true)).toBe('agenda');
    expect(activeNavTab('/pad', '', true)).toBe('pad');
    expect(activeNavTab('/mais', '', true)).toBe('mais');
  });

  it('does not mark Repertório active when the tab is hidden', () => {
    expect(activeNavTab('/', '?aba=repertorios', false)).toBe('musicas');
  });

  it('hides the bar on details and forms', () => {
    for (const path of [
      '/musicas/abc',
      '/repertorios/r1',
      '/cantores/gabriela-rocha',
      '/nova',
      '/importar',
      '/pessoas',
      '/login',
    ]) {
      expect(activeNavTab(path, '', true)).toBeNull();
    }
  });

  it('a tela Funções fica sem barra inferior', () => {
    expect(activeNavTab('/agenda/funcoes', '', true)).toBeNull();
  });

  it('a tela Minha indisponibilidade fica sem barra inferior', () => {
    expect(activeNavTab('/agenda/indisponibilidade', '', true)).toBeNull();
  });

  it('a Agenda só fica ativa na raiz exata, não em telas /agenda/...', () => {
    expect(activeNavTab('/agenda/qualquer-coisa', '', true)).toBeNull();
  });

  it('lists the tabs in the design order', () => {
    expect(NAV_TABS.map((t) => t.label)).toEqual([
      'Músicas',
      'Repertório',
      'Agenda',
      'Banda',
      'Mais',
    ]);
  });

  it('drops Repertório from the bar when it is hidden', () => {
    expect(visibleNavTabs(true).map((t) => t.id)).toEqual([
      'musicas',
      'repertorio',
      'agenda',
      'pad',
      'mais',
    ]);
    expect(visibleNavTabs(false).map((t) => t.id)).toEqual(['musicas', 'agenda', 'pad', 'mais']);
  });
});
```

Em `apps/web/src/ui/BottomNav.test.tsx`, linha 48: trocar `'/busca',` por `'/agenda',`.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- navTabs BottomNav`
Expected: falha em `navTabs` (`'agenda'` não existe, `'/agenda'` devolve `null`) e em `BottomNav` (href `/busca` ainda no `NAV_TABS`).

- [ ] **Step 3: Implementar**

Substituir o conteúdo de `apps/web/src/ui/navTabs.ts` por:

```ts
export type NavTab = 'musicas' | 'repertorio' | 'agenda' | 'pad' | 'mais';

export interface NavTabItem {
  id: NavTab;
  label: string;
  to: string;
}

export const NAV_TABS: readonly NavTabItem[] = [
  { id: 'musicas', label: 'Músicas', to: '/' },
  { id: 'repertorio', label: 'Repertório', to: '/?aba=repertorios' },
  { id: 'agenda', label: 'Agenda', to: '/agenda' },
  { id: 'pad', label: 'Banda', to: '/pad' },
  { id: 'mais', label: 'Mais', to: '/mais' },
];

/** The bar's tabs; Repertório only when `showRepertorio` (a ministry, or still loading it). */
export function visibleNavTabs(showRepertorio: boolean): readonly NavTabItem[] {
  return NAV_TABS.filter((tab) => tab.id !== 'repertorio' || showRepertorio);
}

/**
 * Which tab is selected on this location, or null when the bottom bar is hidden. The bar only
 * shows on the five root screens; the cifra, a setlist, the forms, the singer page and the
 * Agenda's own detail screens (/agenda/funcoes, /agenda/indisponibilidade) are full-screen
 * details with their own back link. The Agenda match is exact: `/agenda/...` has no bar.
 * With Repertório hidden, `?aba=repertorios` falls back to Músicas, the same as the home screen.
 */
export function activeNavTab(
  pathname: string,
  search: string,
  showRepertorio: boolean,
): NavTab | null {
  if (pathname === '/') {
    const repertorios = new URLSearchParams(search).get('aba') === 'repertorios';
    return repertorios && showRepertorio ? 'repertorio' : 'musicas';
  }
  if (pathname === '/agenda') return 'agenda';
  if (pathname === '/pad') return 'pad';
  if (pathname === '/mais') return 'mais';
  return null;
}
```

Em `apps/web/src/ui/BottomNav.tsx`, trocar o bloco `busca:` do objeto `ICONS` por:

```tsx
  agenda: (
    <>
      {/* Calendário do Feather Icons (MIT), de Cole Bemis, adaptado ao traço da barra. */}
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </>
  ),
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- navTabs BottomNav`
Expected: todos verdes. Depois `npm run typecheck` (o `Record<NavTab, ReactNode>` do `ICONS` só fecha com a chave `agenda`).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/ui/navTabs.ts apps/web/src/ui/navTabs.test.ts apps/web/src/ui/BottomNav.tsx apps/web/src/ui/BottomNav.test.tsx
git commit -m "feat(nav): aba Agenda no lugar de Busca na barra inferior" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T5: ícone de indisponibilidade (`ui/menuIcons.tsx`)

**Files:**
- Modify: `apps/web/src/ui/menuIcons.tsx` (acrescenta `UnavailableIcon`)
- Modify: `apps/web/src/ui/menuIcons.test.tsx` (acrescenta um `describe`; o `TrashIcon` da #193 fica)

**Interfaces:**
- Consumes: nada.
- Produces: `UnavailableIcon`. Usado por T9.

- [ ] **Step 1: Escrever o teste que falha**

Em `apps/web/src/ui/menuIcons.test.tsx`, trocar o import por `import { TrashIcon, UnavailableIcon } from './menuIcons';` e acrescentar:

```tsx
describe('UnavailableIcon', () => {
  it('é um SVG de 20 px escondido de leitores de tela, com traço na cor do texto', () => {
    const { container } = render(<UnavailableIcon />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('20');
    expect(svg?.getAttribute('height')).toBe('20');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('stroke')).toBe('currentColor');
    expect(svg?.getAttribute('stroke-width')).toBe('1.9');
  });

  it('desenha um calendário (um retângulo) com um X no meio (duas linhas diagonais)', () => {
    const { container } = render(<UnavailableIcon />);
    expect(container.querySelectorAll('rect')).toHaveLength(1);
    expect(container.querySelectorAll('line')).toHaveLength(6);
  });
});
```

Nota: são 6 linhas: duas de argolas, uma de divisória e duas diagonais do X; o `rect` é o corpo do calendário. Conferir a contagem ao implementar.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- menuIcons`
Expected: falha (`UnavailableIcon` não é exportado).

- [ ] **Step 3: Implementar**

Acrescentar ao fim de `apps/web/src/ui/menuIcons.tsx`:

```tsx
/** Calendário com um X: atalho "Minha indisponibilidade" no cabeçalho da Agenda. 20 px, traço 1,9. */
export function UnavailableIcon() {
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
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="9.5" y1="13.5" x2="14.5" y2="18.5" />
      <line x1="14.5" y1="13.5" x2="9.5" y2="18.5" />
    </svg>
  );
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- menuIcons`
Expected: todos verdes (o `TrashIcon` da #193 segue verde).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/ui/menuIcons.tsx apps/web/src/ui/menuIcons.test.tsx
git commit -m "feat(ui): ícone de calendário com X para Minha indisponibilidade" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T6: CSS da Agenda (`ui/redesign-agenda.css`)

**Files:**
- Modify: `apps/web/src/ui/redesign-agenda.css` (acrescenta as classes `agenda-*` no fim)
- Modify: `apps/web/src/ui/redesign-agenda.test.ts` (acrescenta casos)

**Interfaces:**
- Consumes: tokens que já existem em `ui/styles.css` e `ui/redesign.css`: `--color-text`, `--color-muted`, `--color-border`, `--color-elevated`. Nenhum token novo.
- Produces: `.agenda-list`, `.agenda-card`, `.agenda-card-date`, `.agenda-card-day`, `.agenda-card-month`, `.agenda-card-body`, `.agenda-card-title`, `.agenda-card-meta`, `.agenda-card-repertorio`, `.agenda-icon-link`. Usados por T8 e T9.

- [ ] **Step 1: Escrever o teste que falha**

Em `apps/web/src/ui/redesign-agenda.test.ts`, acrescentar dentro do `describe` existente:

```ts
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

  it('o CSS da Agenda não usa o prefixo role- (papel de acesso)', () => {
    expect(code).not.toMatch(/\.agenda-[a-z-]*role/);
    expect(code).not.toMatch(/\.role-/);
  });
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- redesign-agenda`
Expected: os casos novos falham (classes ainda não existem); os das #192 e #193 seguem verdes.

- [ ] **Step 3: Implementar**

Conferir antes de gravar: `--color-elevated` existe em `ui/styles.css` ou `ui/redesign.css` (`git grep -n "\-\-color-elevated:" -- apps/web/src/ui`). Se não existir, usar `--color-surface`, sem criar token.

Acrescentar ao fim de `apps/web/src/ui/redesign-agenda.css`:

```css
/* Agenda (issue 194): lista de escalas, cartão e atalho de cabeçalho. Prefixo agenda-*. Só tokens existentes. */

.agenda-list {
  list-style: none;
  margin: 0;
  padding: 0;
}

.agenda-card {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 4px;
  border-bottom: 1px solid var(--color-border);
}

.agenda-card-date {
  display: grid;
  justify-items: center;
  flex: 0 0 56px;
  padding: 6px 0;
  border-radius: 12px;
  background: var(--color-elevated);
}

.agenda-card-day {
  color: var(--color-text);
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.1;
}

.agenda-card-month {
  color: var(--color-muted);
  font-size: 0.75rem;
  text-transform: uppercase;
}

.agenda-card-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.agenda-card-title {
  margin: 0;
  color: var(--color-text);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.agenda-card-meta,
.agenda-card-repertorio {
  margin: 0;
  color: var(--color-muted);
  font-size: 0.875rem;
}

.agenda-icon-link {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 999px;
  color: var(--color-text);
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- redesign-agenda`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/ui/redesign-agenda.css apps/web/src/ui/redesign-agenda.test.ts
git commit -m "style(agenda): cartão de escala e atalho de cabeçalho" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T7: folha "Nova escala" (`agenda/NovaEscalaSheet.tsx`)

**Files:**
- Create: `apps/web/src/agenda/NovaEscalaSheet.tsx`
- Create: `apps/web/src/agenda/NovaEscalaSheet.test.tsx`

**Interfaces:**
- Consumes: `checkScheduleTitle`, `checkScheduleDate`, `checkScheduleTime`, `SCHEDULE_TITLE_MAX` (T1); `AgendaApi.createSchedule` (T3); `useFocusTrap` de `viewer/useFocusTrap.ts`.
- Produces: `NovaEscalaSheet`. Usada por T10.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/NovaEscalaSheet.test.tsx`. API falsa: `const api = { createSchedule: vi.fn(async () => undefined) } as unknown as AgendaApi;`. Props de base: `ministryId: 'hajaluz'`, `createdBy: 'uid-admin'`, `onClose` e `onCreated` como `vi.fn()`. Preencher com `fireEvent.change` em `getByLabelText('Título')`, `getByLabelText('Data')`, `getByLabelText('Horário')`. Casos (nomes exatos):

1. `'foca o campo Título ao abrir'`.
2. `'título vazio: erro no campo e nenhuma chamada à API'`: mensagem "Digite o título da escala.".
3. `'título com mais de 80 caracteres: erro no campo'`: `'a'.repeat(81)` → "Use até 80 caracteres.".
4. `'data e horário vazios: um erro para cada campo'`: "Escolha a data." e "Escolha o horário.".
5. `'cria a escala com título aparado, data e horário'`: título "  Culto de domingo  ", data "2026-12-27", horário "19:30" → `createSchedule('hajaluz', { title: 'Culto de domingo', date: '2026-12-27', time: '19:30', createdBy: 'uid-admin' })`.
6. `'depois de criar, avisa quem chamou e não mostra erro'`: `onCreated` chamado uma vez.
7. `'erro do servidor: alerta do formulário e a folha continua aberta'`: `createSchedule` rejeita com `new Error('rede')` → `getByRole('alert')` com "Não foi possível criar a escala. Tente de novo."; `onCreated` não chamado; o diálogo continua.
8. `'Esc fecha sem criar'`: `fireEvent.keyDown(dialog, { key: 'Escape' })` → `onClose` chamado, `createSchedule` não.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- NovaEscalaSheet`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/NovaEscalaSheet.tsx`:

```tsx
import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { useFocusTrap } from '../viewer/useFocusTrap';
import type { AgendaApi } from './agendaApi';
import {
  checkScheduleDate,
  checkScheduleTime,
  checkScheduleTitle,
  SCHEDULE_TITLE_MAX,
} from './schedules';

export interface NovaEscalaSheetProps {
  api: AgendaApi;
  ministryId: string;
  createdBy: string;
  returnTo?: HTMLElement | null;
  onClose: () => void;
  /** A página recarrega a lista; a folha fecha antes. */
  onCreated: () => void;
}

interface FieldErrors {
  title?: string;
  date?: string;
  time?: string;
}

const TITLE_MESSAGES = {
  empty: 'Digite o título da escala.',
  'too-long': `Use até ${SCHEDULE_TITLE_MAX} caracteres.`,
} as const;
export const CREATE_FALLBACK = 'Não foi possível criar a escala. Tente de novo.';

export function NovaEscalaSheet({
  api,
  ministryId,
  createdBy,
  returnTo,
  onClose,
  onCreated,
}: NovaEscalaSheetProps) {
  const base = useId();
  const titleId = `${base}-sheet-title`;
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const dateRef = useRef<HTMLInputElement>(null);
  const timeRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useFocusTrap(rootRef, { onEscape: onClose, busy, opener: returnTo });
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  function onScrimClick(event: MouseEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && !busy) onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const next: FieldErrors = {};
    const titleProblem = checkScheduleTitle(title);
    if (titleProblem) next.title = TITLE_MESSAGES[titleProblem];
    if (checkScheduleDate(date)) next.date = 'Escolha a data.';
    if (checkScheduleTime(time)) next.time = 'Escolha o horário.';
    setErrors(next);
    if (next.title) titleRef.current?.focus();
    else if (next.date) dateRef.current?.focus();
    else if (next.time) timeRef.current?.focus();
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    setServerError(null);
    try {
      await api.createSchedule(ministryId, {
        title: title.trim(),
        date,
        time,
        createdBy,
      });
      onCreated();
    } catch {
      setBusy(false);
      setServerError(CREATE_FALLBACK);
    }
  }

  return (
    <div className="sheet-scrim" onClick={onScrimClick}>
      <div
        ref={rootRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="sheet"
      >
        <span className="sheet-handle" aria-hidden="true" />
        <h2 id={titleId} className="sheet-title">
          Nova escala
        </h2>
        <form className="gestao-sheet-form" onSubmit={(e) => void submit(e)} noValidate>
          <div className="field">
            <label htmlFor={`${base}-title`}>Título</label>
            <input
              id={`${base}-title`}
              ref={titleRef}
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={errors.title ? true : undefined}
              aria-describedby={errors.title ? `${base}-title-error` : undefined}
              disabled={busy}
            />
            {errors.title && (
              <p id={`${base}-title-error`} className="field-error">
                {errors.title}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${base}-date`}>Data</label>
            <input
              id={`${base}-date`}
              ref={dateRef}
              type="date"
              className="input"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-invalid={errors.date ? true : undefined}
              aria-describedby={errors.date ? `${base}-date-error` : undefined}
              disabled={busy}
            />
            {errors.date && (
              <p id={`${base}-date-error`} className="field-error">
                {errors.date}
              </p>
            )}
          </div>
          <div className="field">
            <label htmlFor={`${base}-time`}>Horário</label>
            <input
              id={`${base}-time`}
              ref={timeRef}
              type="time"
              className="input"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-invalid={errors.time ? true : undefined}
              aria-describedby={errors.time ? `${base}-time-error` : undefined}
              disabled={busy}
            />
            {errors.time && (
              <p id={`${base}-time-error`} className="field-error">
                {errors.time}
              </p>
            )}
          </div>
          {serverError && (
            <p role="alert" className="error-box">
              {serverError}
            </p>
          )}
          <div className="sheet-actions">
            <button type="button" className="btn" onClick={onClose} disabled={busy}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary sheet-actions-primary"
              disabled={busy}
              aria-busy={busy}
            >
              Criar escala
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
```

Nota: a folha usa `useId` como base, então os ids têm `:` (válidos em `htmlFor`). Não usar `maxLength` no título: o erro precisa aparecer no campo, não cortar a digitação.

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- NovaEscalaSheet`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/NovaEscalaSheet.tsx apps/web/src/agenda/NovaEscalaSheet.test.tsx
git commit -m "feat(agenda): folha Nova escala com título, data e horário obrigatórios" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T8: cartão e lista de escalas (`agenda/ScheduleList.tsx`)

**Files:**
- Create: `apps/web/src/agenda/ScheduleList.tsx`
- Create: `apps/web/src/agenda/ScheduleList.test.tsx`

**Interfaces:**
- Consumes: `Schedule` (`types.ts`); `weekdayName`, `dayMonthLabel` (T2); classes `agenda-*` (T6).
- Produces: `ScheduleCard`, `ScheduleList`. Usados por T10.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/ScheduleList.test.tsx`:

```tsx
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ScheduleList } from './ScheduleList';
import type { Schedule } from './types';

const culto: Schedule = {
  id: 's1',
  title: 'Culto de domingo',
  date: '2026-12-27',
  time: '19:30',
  createdAt: null,
  createdBy: 'uid-admin',
};
const ensaio: Schedule = {
  id: 's2',
  title: 'Ensaio',
  date: '2026-12-24',
  time: '19:00',
  createdAt: null,
  createdBy: 'uid-admin',
};

describe('ScheduleList', () => {
  it('mostra o bloco de dia e mês, o título, o dia da semana com o horário e "Sem repertório"', () => {
    const { container } = render(<ScheduleList schedules={[culto]} />);
    const card = container.querySelector('.agenda-card') as HTMLElement;
    expect(within(card).getByText('27')).toBeInTheDocument();
    expect(within(card).getByText('Dez')).toBeInTheDocument();
    expect(within(card).getByText('Culto de domingo')).toBeInTheDocument();
    expect(within(card).getByText('Domingo · 19:30')).toBeInTheDocument();
    expect(within(card).getByText('Sem repertório')).toBeInTheDocument();
  });

  it('mantém a ordem que a API entregou', () => {
    const { container } = render(<ScheduleList schedules={[ensaio, culto]} />);
    const titles = [...container.querySelectorAll('.agenda-card-title')].map((n) => n.textContent);
    expect(titles).toEqual(['Ensaio', 'Culto de domingo']);
  });

  it('o cartão não é link: sem tela de detalhe até a #198', () => {
    render(<ScheduleList schedules={[culto]} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- ScheduleList`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/ScheduleList.tsx`:

```tsx
import { dayMonthLabel, weekdayName } from '../ui/screenDate';
import type { Schedule } from './types';

/** Cartão de uma escala: só leitura, sem link (a tela de detalhe é da #198). Repertório fixo até a #198. */
export function ScheduleCard({ schedule }: { schedule: Schedule }) {
  const { day, month } = dayMonthLabel(schedule.date);
  return (
    <li className="agenda-card">
      <time className="agenda-card-date" dateTime={schedule.date}>
        <span className="agenda-card-day">{day}</span>
        <span className="agenda-card-month">{month}</span>
      </time>
      <div className="agenda-card-body">
        <p className="agenda-card-title">{schedule.title}</p>
        <p className="agenda-card-meta">{`${weekdayName(schedule.date)} · ${schedule.time}`}</p>
        <p className="agenda-card-repertorio">Sem repertório</p>
      </div>
    </li>
  );
}

export function ScheduleList({ schedules }: { schedules: readonly Schedule[] }) {
  return (
    <ul className="agenda-list">
      {schedules.map((schedule) => (
        <ScheduleCard key={schedule.id} schedule={schedule} />
      ))}
    </ul>
  );
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- ScheduleList`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/ScheduleList.tsx apps/web/src/agenda/ScheduleList.test.tsx
git commit -m "feat(agenda): cartão de escala sem link, com repertório fixo" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T9: atalho "Minha indisponibilidade" (`agenda/IndisponibilidadeLink.tsx`, comentário em `FuncoesGearLink.tsx`)

**Files:**
- Create: `apps/web/src/agenda/IndisponibilidadeLink.tsx`
- Create: `apps/web/src/agenda/IndisponibilidadeLink.test.tsx`
- Modify: `apps/web/src/agenda/FuncoesGearLink.tsx` (só o comentário de cima, que diz "Ainda sem tela raiz")

**Interfaces:**
- Consumes: `UnavailableIcon` (T5); classe `.agenda-icon-link` (T6).
- Produces: `IndisponibilidadeLink`. Usado por T10.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/IndisponibilidadeLink.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { IndisponibilidadeLink } from './IndisponibilidadeLink';

describe('IndisponibilidadeLink', () => {
  it('leva à tela Minha indisponibilidade, com nome acessível', () => {
    render(
      <MemoryRouter>
        <IndisponibilidadeLink />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link', { name: 'Minha indisponibilidade' });
    expect(link).toHaveAttribute('href', '/agenda/indisponibilidade');
    expect(link).toHaveClass('agenda-icon-link');
    expect(link.querySelector('svg')).not.toBeNull();
  });
});
```

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- IndisponibilidadeLink`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/IndisponibilidadeLink.tsx`:

```tsx
import { Link } from 'react-router';
import { UnavailableIcon } from '../ui/menuIcons';

/** Atalho do cabeçalho da Agenda para todos os membros: a própria indisponibilidade. */
export function IndisponibilidadeLink() {
  return (
    <Link to="/agenda/indisponibilidade" className="agenda-icon-link" aria-label="Minha indisponibilidade">
      <UnavailableIcon />
    </Link>
  );
}
```

Em `apps/web/src/agenda/FuncoesGearLink.tsx`, trocar a linha de comentário acima da função (única mudança do arquivo):

```tsx
/** Engrenagem da Agenda para o admin do ministério. Fica no cabeçalho da tela Agenda (#194). */
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- IndisponibilidadeLink FuncoesGearLink`
Expected: todos verdes (o teste de `FuncoesGearLink` da #192 não depende do comentário).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/IndisponibilidadeLink.tsx apps/web/src/agenda/IndisponibilidadeLink.test.tsx apps/web/src/agenda/FuncoesGearLink.tsx
git commit -m "feat(agenda): atalho Minha indisponibilidade no cabeçalho, para todos" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T10: tela raiz "Agenda" (`agenda/AgendaPage.tsx`)

**Files:**
- Create: `apps/web/src/agenda/AgendaPage.tsx`
- Create: `apps/web/src/agenda/AgendaPage.test.tsx`

**Interfaces:**
- Consumes: `AgendaApi.listSchedules` (T3); `NovaEscalaSheet` (T7); `ScheduleList` (T8); `IndisponibilidadeLink` (T9); `FuncoesGearLink` (#192); `ScreenHeader` e `dayEyebrow` (`ui/`).
- Produces: `AgendaPage`. Usada por T11.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/agenda/AgendaPage.test.tsx`. Renderizar com `MemoryRouter` (com `initialEntries` para `/agenda` ou `/agenda?aba=minha-escala`) e `AuthContext.Provider value={authStateFor('admin' | 'member')}`, como `FuncoesGearLink.test.tsx`. API falsa: `{ listSchedules: vi.fn(async () => []), createSchedule: vi.fn(async () => undefined) } as unknown as AgendaApi`. Escalas de exemplo: `ensaio` (`s2`, "Ensaio", `2026-12-24`, `19:00`) e `culto` (`s1`, "Culto de domingo", `2026-12-27`, `19:30`), nesta ordem. Casos (nomes exatos):

1. `'mostra Carregando… enquanto lê as escalas'`: `listSchedules` pendente → `getByRole('status')` com "Carregando…".
2. `'sem escalas, o admin vê o convite para criar; o membro vê o texto neutro'`: admin → "Toque em ＋ Nova escala para criar a primeira."; membro → "As escalas aparecem aqui quando forem criadas.".
3. `'lista as escalas na ordem da API, com dia da semana e horário'`: `listSchedules` devolve `[ensaio, culto]` → títulos na ordem; "Quinta · 19:00" e "Domingo · 19:30" presentes.
4. `'erro ao carregar: alerta e Tentar de novo recarrega'`: primeira chamada rejeita → `getByRole('alert')` com "Não foi possível carregar as escalas. Tente de novo."; clicar "Tentar de novo" chama `listSchedules` de novo e mostra "Ensaio".
5. `'só o admin vê ＋ Nova escala; o admin abre a folha'`: membro → `queryByRole('button', { name: '＋ Nova escala' })` nulo; admin → clicar abre o diálogo "Nova escala".
6. `'depois de criar, a folha fecha e a lista é lida de novo'`: admin cria pela folha (preencher título, data e horário, clicar "Criar escala") → `listSchedules` chamada de novo.
7. `'a aba Minha Escala mostra o estado fixo e não lê as escalas'`: `?aba=minha-escala` → "Nenhuma escala ainda." e "Quando você for escalado, aparece aqui."; `listSchedules` não chamado; sem FAB.
8. `'o atalho de indisponibilidade aparece para membro; a engrenagem só para admin'`: membro → link "Minha indisponibilidade" presente e "Funções da escala" ausente; admin → os dois presentes.
9. `'a aba ativa tem aria-current=page'`: em `/agenda` → "Agenda" com `aria-current="page"`; em `?aba=minha-escala` → "Minha Escala" com `aria-current="page"`.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- AgendaPage`
Expected: falha de importação.

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/AgendaPage.tsx`:

```tsx
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ScreenHeader } from '../ui/ScreenHeader';
import { dayEyebrow } from '../ui/screenDate';
import type { AgendaApi } from './agendaApi';
import { FuncoesGearLink } from './FuncoesGearLink';
import { IndisponibilidadeLink } from './IndisponibilidadeLink';
import { NovaEscalaSheet } from './NovaEscalaSheet';
import { ScheduleList } from './ScheduleList';
import type { Schedule } from './types';

export interface AgendaPageProps {
  api: AgendaApi;
  ministryId: string;
  createdBy: string;
  isAdmin: boolean;
}

export function AgendaPage({ api, ministryId, createdBy, isAdmin }: AgendaPageProps) {
  const [now] = useState(() => new Date());
  const [params] = useSearchParams();
  const minhaEscala = params.get('aba') === 'minha-escala';
  const [schedules, setSchedules] = useState<Schedule[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false);
  const [opener, setOpener] = useState<HTMLElement | null>(null);

  useEffect(() => {
    // A aba Minha Escala não lê nada nesta entrega (#197 traz a lista e a presença).
    if (minhaEscala) return;
    let active = true;
    setLoadError(false);
    api.listSchedules(ministryId).then(
      (list) => {
        if (active) setSchedules(list);
      },
      () => {
        if (active) setLoadError(true);
      },
    );
    return () => {
      active = false;
    };
  }, [api, ministryId, attempt, minhaEscala]);

  const reload = () => setAttempt((n) => n + 1);

  return (
    <section>
      <ScreenHeader
        eyebrow={dayEyebrow(now)}
        title="Agenda"
        actions={
          <>
            <FuncoesGearLink />
            <IndisponibilidadeLink />
          </>
        }
      />
      <nav aria-label="Seções" className="tabs">
        <Link to="/agenda" className="tab" aria-current={minhaEscala ? undefined : 'page'}>
          Agenda
        </Link>
        <Link
          to="/agenda?aba=minha-escala"
          className="tab"
          aria-current={minhaEscala ? 'page' : undefined}
        >
          Minha Escala
        </Link>
      </nav>

      {minhaEscala ? (
        <div className="empty-card">
          <p className="empty-card-title">Nenhuma escala ainda.</p>
          <p className="empty-card-text">Quando você for escalado, aparece aqui.</p>
        </div>
      ) : (
        <div>
          {loadError && (
            <div role="alert" className="error-box">
              <p>Não foi possível carregar as escalas. Tente de novo.</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setLoadError(false);
                  reload();
                }}
              >
                Tentar de novo
              </button>
            </div>
          )}
          {!loadError && schedules === null && (
            <p role="status" className="status">
              Carregando…
            </p>
          )}
          {schedules !== null && schedules.length === 0 && (
            <div className="empty-card">
              <p className="empty-card-title">Nenhuma escala ainda.</p>
              <p className="empty-card-text">
                {isAdmin
                  ? 'Toque em ＋ Nova escala para criar a primeira.'
                  : 'As escalas aparecem aqui quando forem criadas.'}
              </p>
            </div>
          )}
          {schedules !== null && schedules.length > 0 && <ScheduleList schedules={schedules} />}
        </div>
      )}

      {isAdmin && !minhaEscala && (
        <button
          type="button"
          className="fab"
          onClick={(event) => {
            setOpener(event.currentTarget);
            setCreating(true);
          }}
        >
          ＋ Nova escala
        </button>
      )}
      {creating && (
        <NovaEscalaSheet
          api={api}
          ministryId={ministryId}
          createdBy={createdBy}
          returnTo={opener}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            reload();
          }}
        />
      )}
    </section>
  );
}
```

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- AgendaPage`
Expected: todos verdes.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/AgendaPage.tsx apps/web/src/agenda/AgendaPage.test.tsx
git commit -m "feat(agenda): tela Agenda com abas, estados de carga, vazio e erro, e criação para admin" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T11: rota `/agenda` e volta das telas da Agenda (`agenda/AgendaRoute.tsx`, `App.tsx`, `FuncoesRoute.tsx`, `IndisponibilidadeRoute.tsx`)

**Files:**
- Create: `apps/web/src/agenda/AgendaRoute.tsx`
- Modify: `apps/web/src/App.tsx` (import e uma linha de rota, no grupo `<RequireAccess>`, antes de `/agenda/indisponibilidade`)
- Modify: `apps/web/src/agenda/FuncoesRoute.tsx` (`backTo="/agenda"`)
- Modify: `apps/web/src/agenda/IndisponibilidadeRoute.tsx` (`backTo="/agenda"`)
- Create: `apps/web/src/App.agenda.test.tsx`

**Interfaces:**
- Consumes: `createAgendaApi` (T3 e #192); `AgendaPage` (T10); `isMinistryAdmin` (`auth/permissions.ts`); `useAuth`.
- Produces: a rota `/agenda`. Não altera as props de `App`.

- [ ] **Step 1: Escrever o teste que falha**

Criar `apps/web/src/App.agenda.test.tsx` copiando o `setup(scenario)` de `App.funcoes.test.tsx` (que copia o de `App.upload.test.tsx`), com o mesmo `vi.mock` de agenda, e acrescentando `listSchedules` à API falsa:

```ts
vi.mock('./agenda/agendaApi', () => ({
  createAgendaApi: vi.fn(() => fakeAgendaApi()),
}));
```

`fakeAgendaApi()` devolve `listSchedules` (`vi.fn(async () => [])`), `listRoles` e `listMembers` (`[]`), e as demais funções como `vi.fn`. Passar `initialPath="/agenda"`. Casos:

1. `'membro vê a Agenda com a aba ativa na barra inferior'`: heading "Agenda" (nível 1) visível; `getByRole('link', { name: 'Agenda' })` com `aria-current="page"` dentro de `navigation` "Principal".
2. `'membro não vê + Nova escala'`: `queryByRole('button', { name: '＋ Nova escala' })` nulo.
3. `'admin vê + Nova escala'`: cenário de admin → botão presente.
4. `'a aba Minha Escala aparece com o estado fixo'`: navegar para `/agenda?aba=minha-escala` (ou clicar no link "Minha Escala") → "Nenhuma escala ainda." visível.
5. `'Funções volta para a Agenda'`: cenário de admin, `initialPath="/agenda/funcoes"` → link "Voltar" com `href="/agenda"`.
6. `'Minha indisponibilidade volta para a Agenda'`: `initialPath="/agenda/indisponibilidade"`, membro → link "Voltar" com `href="/agenda"`.

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- App.agenda`
Expected: falha (a rota `/agenda` não existe; o membro cai em `*` → `/`).

- [ ] **Step 3: Implementar**

Criar `apps/web/src/agenda/AgendaRoute.tsx`:

```tsx
import { useMemo } from 'react';
import { Navigate } from 'react-router';
import { isMinistryAdmin } from '../auth/permissions';
import { useAuth } from '../auth/useAuth';
import type { FirebaseServices } from '../lib/firebase';
import { AgendaPage } from './AgendaPage';
import { createAgendaApi } from './agendaApi';

/** Rota /agenda: qualquer membro (o RequireAccess já garante o acesso ao ministério). */
export function AgendaRoute({ services }: { services: FirebaseServices }) {
  const auth = useAuth();
  const { user, ministry } = auth;
  const api = useMemo(() => createAgendaApi(services), [services]);
  // Sem ministério (ex.: admin da app sem vínculo) não há escala a listar: volta à Início, como as outras rotas.
  if (!ministry) return <Navigate to="/" replace />;
  return (
    <AgendaPage
      key={ministry.id}
      api={api}
      ministryId={ministry.id}
      createdBy={user?.uid ?? ''}
      isAdmin={isMinistryAdmin(auth)}
    />
  );
}
```

Em `apps/web/src/App.tsx`:
- importar: `import { AgendaRoute } from './agenda/AgendaRoute';`
- dentro do grupo `<Route element={<RequireAccess ... />}>`, logo antes da linha de `/agenda/indisponibilidade`, acrescentar:
  `<Route path="/agenda" element={<AgendaRoute services={services} />} />`

Em `apps/web/src/agenda/FuncoesRoute.tsx`, trocar a renderização de `FuncoesPage` para passar `backTo="/agenda"`:

```tsx
    <FuncoesPage
      key={ministry.id}
      api={api}
      ministryId={ministry.id}
      createdBy={user?.uid ?? ''}
      backTo="/agenda"
    />
```

Em `apps/web/src/agenda/IndisponibilidadeRoute.tsx`, acrescentar `backTo="/agenda"` à `IndisponibilidadePage`, depois de `memberName`.

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web -- App.agenda` e depois `npm test -w apps/web -- App.`
Expected: `App.agenda` verde; os outros `App.*` seguem verdes (inclusive `App.funcoes` e `App.indisponibilidade`).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/agenda/AgendaRoute.tsx apps/web/src/agenda/FuncoesRoute.tsx apps/web/src/agenda/IndisponibilidadeRoute.tsx apps/web/src/App.tsx apps/web/src/App.agenda.test.tsx
git commit -m "feat(agenda): rota /agenda para qualquer membro e volta das telas filhas" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T12: remover a aba Busca e migrar os testes (`search/BuscaPage*`, `App.tsx`, `search/HarpaSection.test.tsx`, `viewer/ViewerBack.test.tsx`, `routes/routes.test.tsx`, `routes/returnPath.test.ts`)

**Files:**
- Delete: `apps/web/src/search/BuscaPage.tsx`
- Delete: `apps/web/src/search/BuscaPage.test.tsx`
- Modify: `apps/web/src/App.tsx` (remove o import de `BuscaPage` e a rota `/busca`)
- Modify: `apps/web/src/search/HarpaSection.test.tsx` (remove os casos da Busca; porta a ordenação da Harpa para `/?aba=harpa`)
- Modify: `apps/web/src/viewer/ViewerBack.test.tsx` (**altera `viewer/`: D12**)
- Modify: `apps/web/src/routes/routes.test.tsx` (`/busca` → `/agenda`)
- Modify: `apps/web/src/routes/returnPath.test.ts` (strings)

**Interfaces:**
- Consumes: `HomePage` (`search/HomePage.tsx`, sem mudança); `AgendaRoute` (T11).
- Produces: nada novo. A rota `/busca` deixa de existir.

- [ ] **Step 1: Escrever o teste que falha**

Antes de apagar, confirmar que a ordenação da Harpa por número continua coberta pela Início. **Não acrescentar caso novo**: `apps/web/src/search/HarpaSection.test.tsx` já tem `'opens the Harpa tab from the url and sorts hymns by number, then title'` (`/?aba=harpa`), que cobre a ordenação na Início. Os quatro casos da Busca que ordenam ou filtram (ver Step 3.3) saem junto com a Busca.

Em `apps/web/src/routes/routes.test.tsx`, na tabela `it.each` (linhas 398 a 407):
- trocar `['/busca', 'member']` por `['/agenda', 'member']`, e o bloco `if (path === '/busca') ... name: 'Busca'` por `if (path === '/agenda') expect(screen.getByRole('heading', { level: 1, name: 'Agenda' })).toBeInTheDocument();`;
- **remover** `['/busca', 'appAdmin']` da tabela. O admin da app não tem ministério, e `AgendaRoute` o manda para `/` (`<Navigate>`, T11). Esse caso tem asserção própria, logo abaixo da tabela:

```tsx
  it('/agenda: admin da app sem ministério é redirecionado para a Início', async () => {
    await setup('/agenda', 'appAdmin');
    expect(homeMarker()).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: 'Agenda' })).toBeNull();
  });
```

Na linha 545 (visitante sem acesso), trocar `'/busca',` por `'/agenda',`.

Em `apps/web/src/routes/returnPath.test.ts`, linhas 8 e 10: trocar `/busca?q=sonda` por `/?q=sonda` e `/busca?q=a#top` por `/?q=a#top` (nos dois lados de cada par).

- [ ] **Step 2: Ver falhar**

Run: `npm test -w apps/web -- HarpaSection routes returnPath`
Expected: o caso novo da Harpa passa ou falha conforme a fixture (o `renderWith` do arquivo renderiza a Início e a Busca juntas; se a ordenação divergir, ajustar a expectativa para a ordem real da Início e registrar); `routes.test` falha no caso `/agenda` só se `AgendaRoute` não estiver montado (já está, T11).

- [ ] **Step 3: Implementar**

1. Remover os arquivos: `git rm apps/web/src/search/BuscaPage.tsx apps/web/src/search/BuscaPage.test.tsx`.
2. Em `apps/web/src/App.tsx`: remover `import { BuscaPage } from './search/BuscaPage';` e a linha `<Route path="/busca" element={<BuscaPage />} />`.
3. Em `apps/web/src/search/HarpaSection.test.tsx`:
   - remover `import { BuscaPage } from './BuscaPage';`;
   - no helper `renderWith` (linhas ~62 a 84), remover o parâmetro `page` (`page: 'home' | 'busca' = 'home'`) e o ramo `page === 'home' ? ... : <BuscaPage />`: fica só `<SetlistApiProvider api={setlistApi}><HomePage /></SetlistApiProvider>`, sem ternário. Sem isso o arquivo não compila (`BuscaPage` órfão);
   - remover os quatro casos que usam `renderWith('/busca...', 'busca')` (`'Busca "Tudo" has a Harpa section...'`, `'Busca sorts the Harpa section by hymn number'`, `'Busca has a Harpa filter...'`, `'Músicas and Cantores filters hide the Harpa section'`);
   - manter `'opens the Harpa tab from the url and sorts hymns by number, then title'` (linha ~109, já existente) e `'searches inside the Harpa tab only'`.
4. Em `apps/web/src/viewer/ViewerBack.test.tsx` (**viewer/: exige teste no celular, D12**):
   - remover `import { BuscaPage } ...`;
   - remover `<Route path="/busca" element={<BuscaPage />} />`;
   - no comentário de `renderApp`, trocar "list, busca, singer and cifra" por "list, singer and cifra";
   - remover o caso `it('returns to Busca with its query and filter', ...)`. O caso "returns to the list with the same query" já cobre a volta à Início com a busca.
5. Não tocar `apps/web/src/pad/PadProvider.test.tsx` (D12): as strings `/busca` ali são só destinos de navegação.

- [ ] **Step 4: Ver passar**

Run: `npm test -w apps/web` (todos os workspace web)
Expected: verde. Depois `npm run typecheck` (sem `BuscaPage` órfão e sem import quebrado) e `npm run lint`.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web/src/search apps/web/src/App.tsx apps/web/src/viewer/ViewerBack.test.tsx apps/web/src/routes/routes.test.tsx apps/web/src/routes/returnPath.test.ts
git commit -m "refactor(search): remove a aba Busca; a Início segue com Músicas, Cantores, Harpa e letra" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

Nota: `git add -A` aqui cobre só os caminhos listados (a remoção de `BuscaPage*` entra por ele). Conferir `git status` antes do commit: só esses arquivos.

---

### T13: E2E (`e2e/agenda.spec.ts` novo; `e2e/lyrics.spec.ts`; `e2e/visitor.spec.ts`)

**Files:**
- Create: `e2e/agenda.spec.ts`
- Modify: `e2e/lyrics.spec.ts` (linha 31: `/busca` → `/`)
- Modify: `e2e/visitor.spec.ts` (linha 22: `/busca` → `/agenda`)

**Interfaces:**
- Consumes: fixtures de `e2e/fixtures/app.ts` (`signInAs`, `registerVisitor`, `promoteToMember`, `shot`). Modelo: `e2e/funcoes.spec.ts` (#192) e `e2e/indisponibilidade.spec.ts` (#193).
- Produces: 1 teste E2E novo. Roda no CI (`npm run test:e2e`), não localmente neste Windows (sem Java/Docker).

- [ ] **Step 1: Escrever o teste**

`e2e/lyrics.spec.ts`: na linha 31, `await page.goto('/busca');` → `await page.goto('/');`, e o comentário "Busca:" da linha 30 → "Início, aba Músicas:". O heading "Na letra" e o cartão da música já existem na Início. O nome do screenshot (`lyrics-1-busca`) pode ficar; trocar para `lyrics-1-inicio` se o time preferir.

`e2e/visitor.spec.ts`: na lista `appRoutes` (linha 22), trocar `'/busca',` por `'/agenda',`.

`e2e/agenda.spec.ts` (novo), um teste em ordem (o E2E compartilha o emulador, `workers: 1`):

```ts
import {
  expect,
  openSession,
  promoteToMember,
  registerVisitor,
  shot,
  signInAs,
  signInWithPopup,
  test,
} from './fixtures/app';

// Um único teste, em ordem: o E2E compartilha o emulador (workers: 1).
test('admin cria uma escala; membro vê a lista, a aba Minha Escala e nenhum botão de criar', async ({
  page,
  browser,
}, testInfo) => {
  const musico = await registerVisitor('musico');
  await promoteToMember(browser, testInfo, musico);

  await signInAs(page, 'admin');
  await page.goto('/agenda');
  await expect(page.getByRole('heading', { name: 'Agenda', exact: true })).toBeVisible();
  // Barra inferior escopada: "Agenda" também é o nome da aba interna da própria tela.
  const barra = page.getByRole('navigation', { name: 'Principal' });
  await expect(barra.getByRole('link', { name: 'Agenda' })).toHaveAttribute('aria-current', 'page');

  await page.getByRole('button', { name: '＋ Nova escala' }).click();
  await page.getByLabel('Título').fill('Culto de domingo');
  await page.getByLabel('Data').fill('2026-12-27');
  await page.getByLabel('Horário').fill('19:30');
  await page.getByRole('button', { name: 'Criar escala' }).click();
  await expect(page.getByText('Culto de domingo', { exact: true })).toBeVisible();
  await expect(page.getByText('Domingo · 19:30')).toBeVisible();
  await expect(page.getByText('Sem repertório')).toBeVisible();
  await shot(page, testInfo, 'agenda-1-criada');

  // Aba Minha Escala: estado fixo nesta entrega
  await page.getByRole('link', { name: 'Minha Escala' }).click();
  await expect(page.getByText('Nenhuma escala ainda.')).toBeVisible();

  // Membro: sessão própria (o admin continua logado na sua), vê a escala e não vê o botão de criar
  const membro = await openSession(browser, testInfo);
  try {
    await signInWithPopup(membro.page, musico);
    await membro.page.goto('/agenda');
    await expect(membro.page.getByText('Culto de domingo', { exact: true })).toBeVisible();
    await expect(membro.page.getByRole('button', { name: '＋ Nova escala' })).toHaveCount(0);
    await expect(membro.page.getByRole('link', { name: 'Minha indisponibilidade' })).toBeVisible();
    await expect(membro.page.getByRole('link', { name: 'Funções da escala' })).toHaveCount(0);
    await shot(membro.page, testInfo, 'agenda-2-membro');
  } finally {
    await membro.context.close();
  }
});
```

Conferir antes de fechar: as assinaturas de `registerVisitor`, `promoteToMember`, `signInWithPopup` e `shot` em `e2e/fixtures/app.ts`, e como `e2e/indisponibilidade.spec.ts` (#193) faz o login do membro recém-promovido. Se `Culto de domingo` aparecer também no cartão de outro teste do mesmo emulador, usar um título único.

- [ ] **Step 2: Rodar**

Local: não roda neste Windows (sem Java 21 para o emulador). Rodar no CI (`npm run test:e2e`) ou, com Docker, `docker compose run --rm --no-deps emulators npm run test:e2e`. Se não rodar, dizer isso no relatório, sem marcar como verde.

- [ ] **Step 3: Commit**

```bash
git add e2e/agenda.spec.ts e2e/lyrics.spec.ts e2e/visitor.spec.ts
git commit -m "test(e2e): Agenda (criar escala, membro vê a lista) e fluxo de letra na Início" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T14: documentação (`docs/sistema.md`, `docs/design-system.md`)

**Files:**
- Modify: `docs/sistema.md` (300 linhas hoje; acrescentar a Agenda, tirar a Busca e enxugar para não passar de 300)
- Modify: `docs/design-system.md` (linhas 81, 94, 99 e 173 citam a Busca como aba da barra e como tela)

**Interfaces:**
- Consumes: decisões D1, D4, D8, D10 e D12 deste plano.

- [ ] **Step 1: `docs/sistema.md`**

- Tabela de telas, linha 17 (`/busca, /pad`, "Busca; Banda"): trocar por uma linha `/agenda` (Agenda, membro e admin) e uma linha `/pad` (Banda, com o texto atual da descrição da Banda, sem mudança). A descrição da Agenda: "Lista de escalas (dia, título, dia da semana e horário; repertório fixo em "Sem repertório" até a #198). Criar escala só admin (título, data e horário obrigatórios). Aba Minha Escala com estado vazio fixo até a #197. Atalhos do cabeçalho: Funções (admin) e Minha indisponibilidade (todos)."
- Em "Limites conhecidos e pendências": (a) a Busca com o filtro "Tudo" saiu; as buscas ficam na Início (Músicas, Cantores, Harpa e "Na letra"); (b) a lista mostra todas as escalas, inclusive passadas, em ordem crescente (decisão D4, a confirmar); (c) escala sem editar nem excluir pela interface, embora a Rule já permita título e horário e a exclusão pelo admin; (d) `/busca` antigo cai em `/`.
- Enxugar para ≤ 300 linhas: o arquivo já está em 300. Cada linha acrescentada exige tirar outra. Achar seção redundante ou repetida e condensar, sem perder informação. Registrar no commit quantas linhas foram tiradas e de onde.
- **Demais menções a "Busca" como tela ou aba em `sistema.md`** (ajuste 4, achadas por `grep -n "Busca" docs/sistema.md`):
  - linha 31: "Barra inferior (Músicas, Repertório, Busca, Banda, Mais)" → trocar "Busca" por "Agenda";
  - linha 36: "Ficam só na seção Harpa, fora de Músicas, Cantores e Busca." → "fora de Músicas e Cantores.";
  - linha 38: "Vale em Tudo, Músicas e Harpa (Busca) e nas abas Músicas e Harpa da Início" → "Vale nas abas Músicas e Harpa da Início" (o filtro Tudo e a Busca saem; a folha Adicionar música tem o próprio filtro Tudo, que fica);
  - linha 294: "(`catalog/search.ts`, `HomePage`, `BuscaPage`)" → sem `BuscaPage`.
  - Linhas 5, 16, 33, 58 e 86 citam "busca" como funcionalidade genérica (busca na Início, busca na folha), e ficam.

- [ ] **Step 2: `docs/design-system.md`**

- Linha 81: "`redesign.css` (cabeçalhos, barra inferior, Mais, Busca, Banda, listas)" → trocar "Busca" por "Agenda".
- Linha 94 (Barra inferior): "5 abas (Músicas, Repertório, Busca, Banda, Mais)" → "5 abas (Músicas, Repertório, Agenda, Banda, Mais)". Manter o resto da linha.
- Linha 95 (Telas de detalhe): "(mesma busca, aba e tipo)" → "(mesma busca e aba da Início)". O filtro "tipo" da Busca deixa de existir.
- Linha 99 (Bloco fixo de busca): trocar "na **Busca** leva campo + filtros; na **Home** leva campo + segmento" por "na **Início** leva campo + segmento". Na coluna "Fonte", tirar `BuscaPage` (fica `HomePage`).
- Linha 173 (mapa do Paper): **não mexer**. É o mapa histórico das telas originais do Paper, não a barra atual. Registrar no PR "Paper pendente" (D13).
- Na tabela de componentes, acrescentar duas linhas: **Cartão de escala** (`.agenda-card`, bloco de data em `--color-elevated`, título e linha de metadados em `--color-muted`, sem link) e **Atalho de cabeçalho** (`.agenda-icon-link`, 44 px, círculo, ícone de 20 px). Sem token novo.

- [ ] **Step 2b: comentários e textos residuais que citam "Busca" como tela** (ajuste 4; só texto de comentário e de rótulo de teste, nenhuma lógica):
  - `apps/web/src/catalog/search.ts` linha 6: "fora de Músicas, Cantores e Busca" → "fora de Músicas e Cantores." Linha 37: "(como na Busca)" → "(como na Início)".
  - `apps/web/src/ui/redesign.css` linha 2 (cabeçalho do arquivo): "screen headers, bottom bar, Mais, Busca and Banda (Pad)" → trocar "Busca" por "Início e Agenda". Linha 132: "Busca and Home:" → "Início:" (o bloco fixo de busca, que agora só existe na Início).
  - `apps/web/src/setlists/AddSongSheet.test.tsx` linha 74: `describe('AddSongSheet sections (like Busca)'` → `describe('AddSongSheet sections (filtros da folha)'`.
  - `e2e/lyrics.spec.ts` linha 30: comentário "Busca:" → "Início, aba Músicas:"; linha 31: `page.goto('/busca')` → `page.goto('/')` (T13 já cobre); o nome do screenshot `lyrics-1-busca` → `lyrics-1-inicio`.
  - Não tocar: `apps/web/src/pad/PadProvider.test.tsx` (D12); as menções a "busca por letra", "busca de músicas", "Limpar busca" e `SearchInput`, que são funcionalidade viva.
  - Verificação do Step 3: `git grep -n -i "busca" -- docs apps e2e` (ver T15) deve mostrar só as ocorrências aceitas.

- [ ] **Step 3: Verificar**

Run: `npm run test:harness` (confere que todo token citado está documentado).
Expected: verde. Conferir `wc -l docs/sistema.md` (≤ 300).

- [ ] **Step 4: Commit**

```bash
git add docs/sistema.md docs/design-system.md
git commit -m "docs(agenda): tela Agenda e remoção da Busca em sistema.md e design-system" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

---

### T15: verificação final e PR rascunho (orquestrador)

**Files:** nenhum arquivo novo.

- [ ] **Step 1: Verificação local**

Run, nesta ordem:
- `npm test -w apps/web` → todos verdes.
- `npm run lint`
- `npm run typecheck`
- `npm run build`
- `npm run test:harness`
- `npx prettier --check apps/web/src/agenda apps/web/src/ui apps/web/src/App.tsx apps/web/src/App.agenda.test.tsx apps/web/src/search/HarpaSection.test.tsx apps/web/src/viewer/ViewerBack.test.tsx apps/web/src/routes apps/web/src/ui e2e/agenda.spec.ts e2e/lyrics.spec.ts e2e/visitor.spec.ts docs/sistema.md docs/design-system.md`

- [ ] **Step 2: Conferências de escopo**

- `git grep -n "busca\|Busca" -- apps e2e docs/sistema.md docs/design-system.md`: as únicas ocorrências aceitas são "Buscar música, cantor ou letra…" (campo da Início), `apps/web/src/pad/PadProvider.test.tsx` (D12, destino de navegação), `searchSongSections`/`lyricsSearch` e nomes de busca da Início. Qualquer aba "Busca" ou `/busca` fora disso é pendência.
- `git diff --name-only origin/develop...HEAD`: `apps/web/src/viewer/ViewerBack.test.tsx` **aparece** → a trava de `teste-celular-ok` vale (D12). Parar e pedir o "ok" da pessoa antes do merge; não remover a mudança para contornar a trava.
- `firestore.rules` e `firestore.indexes.json` não mudaram.
- `git grep -n "#[0-9a-fA-F]\{3,8\}" -- apps/web/src/ui/redesign-agenda.css` → vazio.
- Nenhum arquivo de `.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md` ou `CLAUDE.md`.

- [ ] **Step 3: Revisão**

`code-reviewer` (Sonnet, high) no diff inteiro. Pendência crítica ou importante aberta bloqueia o PR de sair de rascunho.

- [ ] **Step 4: Push e PR rascunho**

- `git push -u origin feat/194-agenda-navegacao`
- Corpo do PR em arquivo temporário fora do repositório, seguindo `.github/pull_request_template.md`, com:
  - `Resolve #194` e `Parte de #183`.
  - "Paper pendente: Agenda (aba Agenda, aba Minha Escala, cartão de escala, Nova escala, atalhos do cabeçalho, barra com Agenda no lugar de Busca)" (D13).
  - Teste no celular: **sim**, por `apps/web/src/viewer/ViewerBack.test.tsx` (D12). Roteiro: abrir uma cifra a partir da Início com busca, tocar em "Voltar" e ver a Início com a busca de volta.
  - D1 a D14: os desvios e defaults deste plano, com destaque para a igualdade exata da barra (D1), a remoção da Busca (D10) e a ordem crescente com datas passadas (D4).
  - O que testar na produção: admin cria uma escala; membro vê a lista e o atalho de indisponibilidade; a aba Minha Escala mostra o estado vazio; `/busca` antigo cai na Início.
  - Fim do corpo: `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- `gh pr create --base develop --draft --title "feat(agenda): tela Agenda e navegação" --body-file <arquivo>` (`--base` é obrigatório).

- [ ] **Step 5: Conferir**

`gh pr view --json isDraft,baseRefName,title` → rascunho, base `develop`.
