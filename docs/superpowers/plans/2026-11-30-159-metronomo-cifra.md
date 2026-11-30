# Metrônomo e BPM na cifra (#159) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recomendado pelo roteiro `entregar-issue`) ou superpowers:executing-plans para executar tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Goal:** Mostrar o BPM da música no cabeçalho da cifra, oferecer um botão de metrônomo (clique Web Audio agendado no relógio do áudio, acento no tempo 1, luz de 12 px) e deixar o admin definir, editar ou remover o BPM pela folha "Definir BPM". Parte da #84; a aba Banda é a #160.

**Architecture:** Só frontend. O backend já existe (#158): `SongSummary.bpm`, `CatalogApi.updateSongBpm` e a callable `updateSongBpm`. A matemática do tempo e da luz é pura (`metronome/beats.ts`). O motor de áudio (`metronome/metronomeEngine.ts`) entra por import dinâmico, num chunk próprio, e recebe um `AudioContext` criado dentro do toque. O hook `useMetronome` é dono do contexto e do ciclo de vida. A luz é lida do mesmo relógio do `AudioContext` por `requestAnimationFrame`, sem estado do React a 60 fps. A folha de BPM reaproveita o padrão `.sheet` e o menu "Gerenciar" existente.

**Tech Stack:** React 19 + TypeScript strict (`apps/web`), Web Audio API, Vitest + Testing Library (jsdom), Playwright (E2E). Sem dependência nova.

**Spec:** `docs/superpowers/specs/2026-11-13-church-cifras-design.md` (modelo de `songs`); `docs/superpowers/specs/2026-11-17-pad-design.md` (§3 e §8, a editar); `docs/design-system.md` (§5, §8, a editar); issue #84 (critérios de aceite 3 a 6 e 8); issue #159.

## Global Constraints

- Só tokens de cor de `ui/styles.css`; nenhum `#hex` novo (`metronomeCss.test.ts` confere o bloco novo).
- Texto de UI em pt-BR; identificadores em inglês; commits em Conventional Commits em inglês, com o trailer `Co-Authored-By` do harness.
- Alvos de toque de 44 px no botão do metrônomo e nos botões − e +.
- Rótulos exatos: "Ligar metrônomo" / "Parar metrônomo" (com `aria-pressed`), "Definir BPM" / "Editar BPM", "Remover BPM", "Salvar", "Cancelar", "Use um valor de 40 a 220.", "BPM salvo.", "BPM removido.", "Não foi possível ligar o metrônomo. Toque de novo.", "Não foi possível salvar o BPM. Tente de novo.".
- BPM: inteiro de 40 a 220 (`isValidBpm`, `BPM_MIN`, `BPM_MAX` de `@cifras/chords`).
- Metrônomo: compasso 4/4 fixo; clique em todo tempo; acento no tempo 1; luz de 12 px; decaimento de 120 ms.
- Chave nova do volume: `cifras.metronome.volume` (nunca `cifras.pad.volume`).
- Não tocar em `.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md`, `CLAUDE.md`, `firestore.rules`, `storage.rules`.
- Sem backend, sem Rules, sem índice, sem variável de ambiente: nenhuma tarefa de `apps/functions` ou `tests/rules`.
- Executar dentro da worktree `C:/Users/Kaique/orca/projects/159-metronomo-cifra` (branch `feat/159-metronomo-cifra`).

## Review Focus

1. Usuário de ministério (admin do ministério, não admin da app) abre o menu "Gerenciar": deve ver "Definir BPM" e nada mais. Teste: Task D1 (`ministry admin only gets Definir BPM`) e Task A4 (`canEditBpm sem canManage`).
2. Valor digitado fora da faixa (39, 221, 12.5, texto, vazio): a folha mostra "Use um valor de 40 a 220." e não chama o servidor. Teste: Task A3 (`parseBpmInput`) e Task D1 (`refuses an out-of-range value`).
3. Música sem BPM: membro não vê pílula, botão do metrônomo nem nada de andamento. Teste: Task D1 (`without BPM`).
4. Acima de 180 BPM a luz pisca no máximo 3 vezes por segundo, com clique em todos os tempos. Teste: Task A1 (`never flashes more than 3 times per second`).
5. Clique ao ligar/desligar e ao trocar o volume não estala (rampas próprias). Teste: Task B1 (`fades the master in and out`, `volume ramps`).
6. Trocar de música, sair da cifra ou desmontar a tela para o metrônomo e libera o contexto. Teste: Task B2 (`unmounting disposes`), Task D1 (remount pela chave).
7. Contexto de áudio que não entra em `running` por 3 s avisa o erro e libera tudo. Teste: Task B1 (`gives up`) e Task B2 (`onGiveUp`).

## Decisões de implementação

| Decisão | Motivo |
| --- | --- |
| O menu "Gerenciar" aparece para `canManageSongs(auth) \|\| canUpload(auth)`; cada item tem gate próprio (`canManage` para nome/cantor/apagar, `canEditBpm` para BPM) | `canManageSongs` é só admin da app; o BPM é do admin do ministério também (como `requireUploader`) |
| O gatilho continua o texto "Gerenciar" (o spec diz "⋯") | Não mudar rótulo de UI existente nesta entrega |
| Mudar o BPM com o metrônomo tocando para o metrônomo (a chave do componente inclui o BPM) | Evita trocar o andamento sem toque |
| Luz e indicador atualizados por `requestAnimationFrame` lendo `ctx.currentTime` | Mesmo relógio do agendador; sem re-render do React a cada quadro |
| "1 2 3 4" aparece só com `prefers-reduced-motion` (CSS), e o tempo atual muda de cor sem animação | Indicador estático, sem movimento |
| Acima de 180 BPM a luz pisca só nos tempos pares | 220 BPM em meio-tempo dá 1,8 piscada por segundo; 180 BPM cheio dá 3 |
| "Remover BPM" sem caixa de confirmação | Reversível (basta definir de novo); a folha já tem Cancelar. Ponto para o designer confirmar |
| `aria-pressed` e rótulo que muda ao mesmo tempo | Pedido literal da issue. O code-reviewer pode apontar a redundância |
| `trackGain` copiado para o motor do metrônomo, sem mexer no `padEngine` | Não tocar no motor do pad nesta entrega. Débito: unificar depois |
| `requestPlaybackAudioSession` vai para `apps/web/src/audio/playbackSession.ts` | Compartilhado pelo pad e pelo metrônomo; o teste do pad segue igual |

## Mapa de arquivos e ordem

| Tarefa | Agente | Arquivos (criar / alterar) | Depende de |
| --- | --- | --- | --- |
| A1 | frontend-dev | `apps/web/src/metronome/beats.ts`, `beats.test.ts` | — |
| A2 | frontend-dev | `apps/web/src/audio/playbackSession.ts`, `playbackSession.test.ts`, altera `apps/web/src/pad/PadProvider.tsx` | — |
| A3 | frontend-dev | `apps/web/src/viewer/bpmInput.ts`, `bpmInput.test.ts`, `apps/web/src/viewer/BpmSheet.tsx`, `BpmSheet.test.tsx` | — |
| A4 | frontend-dev | altera `apps/web/src/viewer/ManageMenu.tsx`, cria `apps/web/src/viewer/ManageMenu.test.tsx` | — |
| A5 | frontend-dev | altera `apps/web/src/ui/redesign-cifra.css`, altera `apps/web/src/viewer/barIcons.tsx`, cria `apps/web/src/ui/metronomeCss.test.ts` | — |
| A6 | frontend-dev | altera `docs/sistema.md`, `docs/superpowers/specs/2026-11-17-pad-design.md`, `docs/design-system.md` | — |
| B1 | frontend-dev | `apps/web/src/metronome/metronomeEngine.ts`, `metronomeEngine.test.ts`, altera `apps/web/src/pad/testing/fakeAudio.ts` | A1 |
| B2 | frontend-dev | `apps/web/src/metronome/useMetronome.ts`, `useMetronome.test.tsx`, `apps/web/src/metronome/useBeatLight.ts`, `useBeatLight.test.tsx` | A1, A2, B1 |
| C1 | frontend-dev | `apps/web/src/metronome/MetronomeControl.tsx`, `MetronomeControl.test.tsx` | B2, A5 |
| D1 | frontend-dev | altera `apps/web/src/viewer/ViewerPage.tsx`, `ViewerPage.manage.test.tsx`; cria `apps/web/src/viewer/ViewerPage.bpm.test.tsx` | A3, A4, A5, C1 |
| E1 | frontend-dev | altera `e2e/fixtures/emulator.ts`; cria `e2e/bpm.spec.ts` | D1 |
| P1 | designer | só Paper (sem arquivo do repositório) | nenhuma; precisa estar pronto antes do PR sair do rascunho |

Grupos paralelos: **G1** = A1, A2, A3, A4, A5, A6 (arquivos disjuntos entre si). **G2** = B1 (depois de A1). **G3** = B2 (depois de A2 e B1). **G4** = C1 (depois de B2). **G5** = D1 (depois de A3, A4, A5 e C1). **G6** = E1 (depois de D1). P1 roda em paralelo a G1 a G6.

Ninguém além de A2 toca `PadProvider.tsx`; ninguém além de D1 toca `ViewerPage.tsx`; ninguém além de A5 toca `redesign-cifra.css` nem `barIcons.tsx`.

---

### Task A1: Matemática do tempo e agendador puro (frontend-dev)

**Files:**
- Create: `apps/web/src/metronome/beats.ts`
- Test: `apps/web/src/metronome/beats.test.ts`

**Interfaces:**
- Produces (usados por B1, B2): constantes `BEATS_PER_BAR = 4`, `LOOKAHEAD_SEC = 0.12`, `HALF_TIME_ABOVE_BPM = 180`, `FLASH_DECAY_SEC = 0.12`, `STRONG_LEVEL = 1`, `WEAK_LEVEL = 0.5`; `interface Beat { index: number; time: number; accent: boolean; flashes: boolean }`; `beatPeriod(bpm): number` (= 60 / bpm); `beatTime(start, bpm, index): number`; `beatInfo(start, bpm, index): Beat`; `beatIndexAt(start, bpm, now): number` (-1 antes de `start`); `flashLevel(start, bpm, now): number` (0 a 1); `createBeatScheduler(start, bpm): { takeUntil(horizon: number): Beat[] }`; `type BeatScheduler = ReturnType<typeof createBeatScheduler>`.

- [ ] **Step 1: Escrever os testes que falham**

Casos obrigatórios em `beats.test.ts` (uma `it` por caso):
- `period and time`: `beatPeriod(120) === 0.5`; `beatTime(10, 120, 3) === 11.5`.
- `accents tempo 1 only`: para índices 0 a 8 em 120 BPM, `accent` é `[true,false,false,false,true,false,false,false,true]`.
- `flashes on every beat up to 180 and on even beats above`: `beatInfo(0,180,i).flashes` para i = 1,2,3 é `[true,true,true]`; `beatInfo(0,181,i).flashes` para i = 0..3 é `[true,false,true,false]`.
- `never flashes more than 3 times per second`: para cada BPM de 40 a 220, `createBeatScheduler(0, bpm).takeUntil(60).filter(b => b.flashes).length / 60 <= 3`.
- `finds the beat in progress`: `beatIndexAt(1,120,0.9) === -1`, `beatIndexAt(1,120,1) === 0`, `beatIndexAt(1,120,1.5) === 1`.
- `lights strong on tempo 1 and weak after, decaying in 120 ms`: `flashLevel(0,120,0) ≈ 1`; `flashLevel(0,120,0.5) ≈ 0.5`; `flashLevel(0,120,0.06) ≈ 0.5`; `flashLevel(0,120,0.56) ≈ 0.25`; `flashLevel(0,120,0.12) === 0`; `flashLevel(0,120,-1) === 0`.
- `schedules each beat once, before the horizon`: com `createBeatScheduler(0, 60)`, `takeUntil(2.5)` devolve índices `[0,1,2]`; de novo `takeUntil(2.5)` devolve `[]`; `takeUntil(3.5)` devolve índice `[3]`.

- [ ] **Step 2: Rodar e ver falhar**

Run: `npm test -w @cifras/web -- src/metronome/beats.test.ts`
Expected: FAIL (módulo não existe).

- [ ] **Step 3: Implementar `beats.ts`**

Assinaturas exatas da seção Produces. Regras:
- `beatInfo`: `accent = index % BEATS_PER_BAR === 0`; `flashes = bpm > HALF_TIME_ABOVE_BPM ? index % 2 === 0 : true`.
- `beatIndexAt`: se `now < start` devolve -1; senão `Math.floor((now - start) / beatPeriod(bpm) + 1e-9)`.
- `flashLevel`: índice atual; se -1 ou o tempo não pisca, 0; senão `max(0, 1 - (now - beatTime) / FLASH_DECAY_SEC) * (accent ? STRONG_LEVEL : WEAK_LEVEL)`.
- `createBeatScheduler`: contador `next` começando em 0; `takeUntil` empilha `beatInfo(start, bpm, next)` enquanto `beatTime(start, bpm, next) < horizon` e incrementa `next`.

- [ ] **Step 4: Rodar e ver passar**

Run: `npm test -w @cifras/web -- src/metronome/beats.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

`git add apps/web/src/metronome/beats.ts apps/web/src/metronome/beats.test.ts && git commit -m "feat(metronome): matemática dos tempos e agendador puro"`

---

### Task A2: Sessão de áudio de playback compartilhada (frontend-dev)

**Files:**
- Create: `apps/web/src/audio/playbackSession.ts`, `apps/web/src/audio/playbackSession.test.ts`
- Modify: `apps/web/src/pad/PadProvider.tsx` (remover a função local `requestPlaybackAudioSession` e o comentário dela, nas linhas 38 a 50; acrescentar `import { requestPlaybackAudioSession } from '../audio/playbackSession';` logo depois de `import type { KeyName } from '@cifras/chords';`)

**Interfaces:**
- Produces: `requestPlaybackAudioSession(): void` (usado por B2 e pelo pad). Comportamento idêntico ao atual: define `navigator.audioSession.type = 'playback'` se existir; engole exceções.

- [ ] **Step 1: Teste que falha** (`playbackSession.test.ts`): `sets type to playback when the API exists`; `does nothing when the API is absent` (não lança); `ignores a setter that throws` (não lança). Usar `Object.defineProperty(navigator, 'audioSession', { value, configurable: true })` e `delete` no `afterEach`.

- [ ] **Step 2: Rodar e ver falhar**: `npm test -w @cifras/web -- src/audio/playbackSession.test.ts` → FAIL (módulo não existe).

- [ ] **Step 3: Implementar** `playbackSession.ts` com a função acima (mesmo corpo de `PadProvider.tsx`) e aplicar a alteração em `PadProvider.tsx` descrita em Files.

- [ ] **Step 4: Rodar e ver passar** o teste novo e o do pad: `npm test -w @cifras/web -- src/audio src/pad/PadProvider.test.tsx` → PASS (o bloco `audioSession` do pad continua verde).

- [ ] **Step 5: Commit**: `refactor(audio): sessão de áudio de playback compartilhada com o metrônomo`

---

### Task A3: Entrada de BPM e folha "Definir BPM" (frontend-dev)

**Files:**
- Create: `apps/web/src/viewer/bpmInput.ts`, `apps/web/src/viewer/bpmInput.test.ts`, `apps/web/src/viewer/BpmSheet.tsx`, `apps/web/src/viewer/BpmSheet.test.tsx`

**Interfaces:**
- Produces (bpmInput.ts): `BPM_RANGE_MESSAGE = 'Use um valor de 40 a 220.'`; `type BpmParse = { ok: true; value: number } | { ok: false; message: string }`; `parseBpmInput(text: string): BpmParse`; `stepBpm(text: string, delta: number, fallback?: number): number` (fallback 120).
- Produces (BpmSheet.tsx): `interface BpmSheetProps { current: number | null; busy: boolean; error: string | null; onSave: (value: number | null) => void; onCancel: () => void }`; `export function BpmSheet(props: BpmSheetProps)`.

- [ ] **Step 1: Testes que falham**
  - `bpmInput.test.ts`: `parseBpmInput('120')` ok com 120; `' 40 '` ok 40; `'220'` ok; `'39'`, `'221'`, `'12.5'`, `'1e2'`, `'abc'`, `''` dão `ok: false` com `message === BPM_RANGE_MESSAGE`. `stepBpm('', 1) === 120`; `stepBpm('120', 1) === 121`; `stepBpm('40', -1) === 40`; `stepBpm('220', 1) === 220`.
  - `BpmSheet.test.tsx`: título `Definir BPM` com `current={null}` e `Editar BPM` com 120; campo `getByLabelText('BPM')` com valor '120'; botão "Remover BPM" só com `current` preenchido; `Salvar` com 130 chama `onSave(130)`; valor '300' mostra "Use um valor de 40 a 220." e não chama `onSave`; "+" com '120' põe '121'; prop `error` aparece em `role="alert"`; `busy` troca o botão para "Salvando…" e desabilita; "Remover BPM" chama `onSave(null)`. A folha é `role="dialog"` com nome igual ao título.

- [ ] **Step 2: Rodar e ver falhar**: `npm test -w @cifras/web -- src/viewer/bpmInput.test.ts src/viewer/BpmSheet.test.tsx` → FAIL.

- [ ] **Step 3: Implementar**
  - `bpmInput.ts`: `parseBpmInput` aceita só `/^\d+$/` depois de `trim()` e checa com `isValidBpm`; `stepBpm` devolve `fallback` se o texto não for `/^\d+$/`, senão `Math.min(BPM_MAX, Math.max(BPM_MIN, base + delta))`.
  - `BpmSheet.tsx`: estrutura `.sheet-scrim` + `div.sheet.bpm-sheet[role=dialog][aria-modal=true][aria-labelledby]`, alça `.sheet-handle`, título `h2.sheet-title`, `form noValidate`. Campo: `label` "BPM" ligado ao `input type="number" inputMode="numeric" min=40 max=220 step=1`; botões `.btn.btn-icon` com `aria-label` "Diminuir BPM" (−) e "Aumentar BPM" (+) dentro de `.bpm-stepper`. Erro de faixa em `p.field-error` ligado por `aria-describedby`. Erro do servidor em `p[role=alert].error`. Ações em `.sheet-actions`: "Cancelar" (`.btn`) e "Salvar" (`.btn.btn-primary.sheet-actions-primary`). "Remover BPM" (`.btn.bpm-sheet-remove`) fora de `.sheet-actions` e só com `current !== null`. Foco com `useFocusTrap(rootRef, { onEscape: onCancel, busy })`. Scrim: toque fora fecha se não estiver `busy`.

- [ ] **Step 4: Rodar e ver passar**: os dois arquivos de teste → PASS.

- [ ] **Step 5: Commit**: `feat(viewer): folha Definir BPM com validação de 40 a 220`

---

### Task A4: Itens de BPM no menu Gerenciar (frontend-dev)

**Files:**
- Modify: `apps/web/src/viewer/ManageMenu.tsx`
- Create: `apps/web/src/viewer/ManageMenu.test.tsx`

**Interfaces:**
- Produces: `type ManageAction = 'edit' | 'edit-bpm' | 'delete-key' | 'delete-song'`; `ManageMenuProps` ganha `canManage: boolean` (admin da app: itens nome/cantor, tom, música), `canEditBpm: boolean`, `hasBpm: boolean`. O gatilho continua "Gerenciar".
- Regra: o item de BPM aparece se `canEditBpm`, com o texto `hasBpm ? 'Editar BPM' : 'Definir BPM'`, sempre antes dos itens de `canManage`. O grupo continua `role="group" aria-label="Gerenciar música"`.

- [ ] **Step 1: Testes que falham** (`ManageMenu.test.tsx`): com `canEditBpm` e não `canManage` a lista de itens é `['Definir BPM']`; com `hasBpm` é `['Editar BPM']`; com `canManage` e `keyName='G'` e sem BPM a lista é `['Definir BPM', 'Editar nome e cantor', 'Apagar tom G', 'Apagar música']` (com `canEditBpm` também); só `canManage` sem `canEditBpm` não tem item de BPM; clicar em "Definir BPM" chama `onSelect('edit-bpm')`.
- [ ] **Step 2: Rodar e ver falhar**: `npm test -w @cifras/web -- src/viewer/ManageMenu.test.tsx` → FAIL.
- [ ] **Step 3: Implementar** as props e a ordem acima. Não mudar o comportamento de disclosure (`useDismissable`, `trigger.focus()` antes de `onSelect`).
- [ ] **Step 4: Rodar e ver passar** o teste novo e `npm test -w @cifras/web -- src/viewer/ViewerPage.manage.test.tsx` (este último ainda falha até D1: é esperado; registrar).
- [ ] **Step 5: Commit**: `feat(viewer): item Definir/Editar BPM no menu Gerenciar`

---

### Task A5: Estilos da pílula, do metrônomo e ícone (frontend-dev)

**Files:**
- Modify: `apps/web/src/ui/redesign-cifra.css` (acrescentar, no fim, um bloco que começa com o comentário `/* Andamento (#159) ... */`)
- Modify: `apps/web/src/viewer/barIcons.tsx` (acrescentar `export function MetronomeIcon()`)
- Create: `apps/web/src/ui/metronomeCss.test.ts`

**Interfaces:**
- Produces: `MetronomeIcon()` (SVG 20 px, `aria-hidden`, `stroke="currentColor"`, usa o pêndulo de um trapézio; sem cor fixa). Classes CSS usadas por C1, D1 e A3: `.viewer-meta`, `.bpm-pill`, `.metronome-control`, `.metronome-light`, `.metronome-beats` (com `data-beat` 0 a 3), `.bpm-stepper`, `.bpm-sheet-remove`.

- [ ] **Step 1: Teste que falha** (`metronomeCss.test.ts`): lê `redesign-cifra.css`, pega a seção a partir de `/* Andamento (#159)`, e confere:
  - `.metronome-light` tem `width: 12px` e `height: 12px`;
  - a seção não contém `transition` nem `animation`;
  - a seção não contém hex (`/#[0-9a-fA-F]{3,8}\b/`);
  - `.bpm-pill` usa `var(--color-elevated)`;
  - existe `@media (prefers-reduced-motion: reduce)` que esconde `.metronome-light` e mostra `.metronome-beats`.
- [ ] **Step 2: Rodar e ver falhar**: `npm test -w @cifras/web -- src/ui/metronomeCss.test.ts` → FAIL.
- [ ] **Step 3: Implementar** o bloco CSS abaixo, sem alterar nenhuma regra existente:

```css
/* Andamento (#159): pílula N BPM no cabeçalho, metrônomo na barra, luz do tempo e folha Definir BPM. */
.viewer-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.bpm-pill {
  display: inline-flex; align-items: center; min-height: 28px; padding: 0 12px;
  border: 1px solid var(--color-border-strong); border-radius: 999px;
  background: var(--color-elevated); color: var(--color-text);
  font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 0.8125rem; font-weight: 700;
}
.metronome-control { display: inline-flex; align-items: center; gap: 8px; }
.metronome-control .btn[aria-pressed='true'] { border-color: var(--color-accent); background: var(--color-accent-soft); }
.metronome-light { flex-shrink: 0; width: 12px; height: 12px; border-radius: 999px; background: var(--color-accent); opacity: 0; }
.metronome-beats {
  display: none; gap: 6px; color: var(--color-muted);
  font-family: ui-monospace, 'SF Mono', Menlo, Consolas, monospace; font-size: 0.8125rem; font-weight: 700;
}
.metronome-beats span { min-width: 14px; text-align: center; }
.metronome-beats[data-beat='0'] span:nth-child(1),
.metronome-beats[data-beat='1'] span:nth-child(2),
.metronome-beats[data-beat='2'] span:nth-child(3),
.metronome-beats[data-beat='3'] span:nth-child(4) { color: var(--color-accent-text); }
.metronome-control input[type='range'] { width: 84px; }
.bpm-stepper { display: flex; align-items: center; gap: 8px; }
.bpm-stepper .btn { min-width: 44px; min-height: 44px; }
.bpm-stepper .input { text-align: center; }
.bpm-sheet-remove { color: var(--color-error); }
@media (prefers-reduced-motion: reduce) {
  .metronome-light { display: none; }
  .metronome-beats { display: inline-flex; }
}
```

- [ ] **Step 4: Rodar e ver passar** `metronomeCss.test.ts`, e `npm test -w @cifras/web -- src/ui` (regras de tema e viewer layout continuam verdes).
- [ ] **Step 5: Commit**: `style(viewer): pílula de BPM, botão e luz do metrônomo`

---

### Task A6: Documentação (frontend-dev)

**Files:**
- Modify: `docs/sistema.md`, `docs/superpowers/specs/2026-11-17-pad-design.md`, `docs/design-system.md`

**Pontos exatos:**
- `docs/sistema.md`:
  - Visualizador: cabeçalho passa a mostrar a pílula **N BPM** quando a música tem BPM; a barra de ações ganha **Metrônomo** (só com BPM; clique e luz no tempo; para ao trocar de música e ao sair da cifra).
  - Administração: "Gerenciar › Definir/Editar BPM" (admin do ministério ou da app), folha de 40 a 220, "Remover BPM"; o BPM é do catálogo global.
  - Não-objetivos: a linha de camadas/metrônomo vira "Camadas de som; sincronizar o pad entre aparelhos" (sem metrônomo e andamento).
  - Limites: "Metrônomo (#159): iOS com a chave de silêncio ligada não toca; tela bloqueada pode parar o clique; Bluetooth atrasa 100 a 300 ms; compasso 4/4 fixo; só verificável no aparelho".
  - Pendências: "Roteiro de teste no celular do metrônomo (#159) pendente".
  - O arquivo tem 302 linhas hoje: a entrega não pode subir o total; enxugar o equivalente ao que acrescentar.
- `pad-design.md`: §3, item de não-objetivos, troca "Camadas (pad + outros sons), metrônomo, andamento [decisão nossa]" por "Camadas (pad + outros sons) [decisão nossa]. Metrônomo e andamento saíram deste não-objetivo na #84 (BPM e clique na cifra, #159)." §8: acrescentar uma frase "Metrônomo e andamento: fora deste spec desde a #84 (ver #159)."
- `design-system.md`:
  - §5, linha "Barra da cifra": WhatsApp (glifo verde), **Metrônomo** (só com BPM; ícone de metrônomo, 44 px, `aria-pressed`, "Ligar/Parar metrônomo"), **Pad**, **Mudar tom**; sem download.
  - §5, linha nova **Andamento (BPM)**: pílula `N BPM` (mono 700, 28 px, `--color-elevated`) no cabeçalho, só com BPM; luz de 12 px em `--color-accent` (opacidade pelo relógio do áudio, queda de 120 ms, tempo 1 forte); com reduzir movimento, "1 2 3 4" estático com o tempo atual em `--color-accent-text`; folha **Definir BPM** no padrão `.sheet`; acima de 180 BPM a luz pisca só nos tempos pares. Apontar `ViewerPage`, `metronome/`, `redesign-cifra.css`.
  - §8: telas `51 Cifra com BPM`, `52 Metrônomo ligado`, `53 Definir BPM` (escuro) e `L14 · Cifra com BPM (claro)`, `L15 · Metrônomo ligado (claro)`. O designer confirma os nomes na tarefa P1.

- [ ] **Step 1: Conferir o estado atual** com `grep -n "metrônomo" docs/superpowers/specs/2026-11-17-pad-design.md docs/sistema.md` (esperado: as linhas listadas acima).
- [ ] **Step 2: Editar** os pontos acima.
- [ ] **Step 3: Verificar**: `npm run test:harness` (o teste de tokens continua verde) e `wc -l docs/sistema.md` (não maior que 302).
- [ ] **Step 4: Commit**: `docs: BPM e metrônomo na cifra (#159)`

---

### Task B1: Motor de cliques (frontend-dev)

**Files:**
- Create: `apps/web/src/metronome/metronomeEngine.ts`, `apps/web/src/metronome/metronomeEngine.test.ts`
- Modify: `apps/web/src/pad/testing/fakeAudio.ts` (aditivo: `class FakeOscillator`; em `FakeAudioContext`, `readonly oscillators: FakeOscillator[] = []`, `createOscillator()`, `closed = false` e `close(): Promise<void>` que marca `closed` e `state = 'closed'`)

**Interfaces:**
- Consumes: `createBeatScheduler`, `LOOKAHEAD_SEC`, `Beat`, `BeatScheduler` de `./beats` (A1); `GainSchedule` de `../pad/padGainModel` (existente).
- Produces:
  - `CLICK = { attackSec: 0.002, decaySec: 0.03, accentHz: 1500, beatHz: 1000, accentPeak: 0.9, beatPeak: 0.6 }`
  - `FADE = { inSec: 0.05, outSec: 0.08, volumeSec: 0.03 }`
  - `TICK_MS = 25`, `GIVE_UP_MS = 3000`
  - `interface MetronomeEngine { start(bpm: number, startTime: number): void; setVolume(volume: number): void; stop(): void; dispose(): void }`
  - `interface MetronomeEngineDeps { ctx: AudioContext; onGiveUp?: () => void }`
  - `createMetronomeEngine(deps: MetronomeEngineDeps): MetronomeEngine`

**Comportamento (o que o código precisa fazer):**
- O motor cria um ganho mestre ligado a `ctx.destination`; o volume é guardado ao quadrado (como no pad) e começa em 1.
- `start`: marca `running`, cria o agendador com `startTime`, faz a rampa de entrada do mestre de 0 até o volume em `FADE.inSec` a partir de `ctx.currentTime`, e agenda cliques. Cada clique é um oscilador senoidal com frequência `accentHz` (acento) ou `beatHz`, passando por um ganho próprio com ataque de `attackSec` e queda até zero em `decaySec`, para o mestre. A agenda é refeita a cada `TICK_MS` por `setTimeout`, com o horizonte `ctx.currentTime + LOOKAHEAD_SEC`. Os tempos vêm do relógio do contexto, não do timer.
- Rampas de volume e de saída usam um modelo `trackGain` (cópia do padrão de `padEngine`: `valueAt` pelo `GainSchedule` e depois `cancelScheduledValues` + `setValueAtTime(current)` + `linearRampToValueAtTime`).
- `stop`: para de agendar, cancela timers e faz a rampa do mestre até 0 em `FADE.outSec`.
- `setVolume`: guarda o valor; se estiver rodando, rampa em `FADE.volumeSec`.
- `statechange` e `visibilitychange`: se o contexto sai de `running` com a página visível, chama `ctx.resume()`; se em 3 s ainda não estiver `running`, chama `onGiveUp`. Com a página oculta não conta o tempo (o sistema é quem decide). Ao voltar a `running`, cancela o contador.
- `dispose`: cancela tudo, remove os listeners e desconecta o mestre. Não fecha o contexto (quem criou fecha).

- [ ] **Step 1: Testes que falham** (`metronomeEngine.test.ts`, com `vi.useFakeTimers()` e um helper `run(fake, seconds)` que avança `fake.advanceBy(0.025)` e `vi.advanceTimersByTime(25)` em loop):
  - `starts clicks at the given instant, accent on tempo 1`: `start(120, 0.05)`, `run(fake, 2.1)`; os cinco primeiros osciladores têm `startedAt` aproximadamente `[0.05, 0.55, 1.05, 1.55, 2.05]` (use arredondamento a milissegundos) e frequências `[1500, 1000, 1000, 1000, 1500]`.
  - `fades the master in and out`: com `setVolume(0.6)` antes de `start`, `fake.gains[0].gain.valueAt(t + FADE.inSec) ≈ 0.36` (com `t = 0`); depois de `stop()`, `valueAt(t2 + FADE.outSec) ≈ 0` e nenhum oscilador novo após `stop`.
  - `volume ramps while playing`: `setVolume(0.2)` faz `valueAt(now + FADE.volumeSec) ≈ 0.04`.
  - `resumes on statechange and gives up after 3 s`: `resumeSucceeds = false`; depois de `start`, `fake.setState('suspended')`; `resumeCalls > 0`; `vi.advanceTimersByTime(GIVE_UP_MS)` chama `onGiveUp` uma vez.
  - `dispose disconnects the master and stops listening`: depois de `dispose()`, `fake.gains[0].disconnected === true`.
- [ ] **Step 2: Rodar e ver falhar**: `npm test -w @cifras/web -- src/metronome/metronomeEngine.test.ts` → FAIL.
- [ ] **Step 3: Implementar** `metronomeEngine.ts` e a parte aditiva do `fakeAudio.ts` conforme acima.
- [ ] **Step 4: Rodar e ver passar** o teste novo e o do pad: `npm test -w @cifras/web -- src/metronome src/pad` → PASS.
- [ ] **Step 5: Commit**: `feat(metronome): motor de cliques no relógio do AudioContext`

---

### Task B2: Hook do metrônomo e luz no relógio (frontend-dev)

**Files:**
- Create: `apps/web/src/metronome/useMetronome.ts`, `apps/web/src/metronome/useMetronome.test.tsx`, `apps/web/src/metronome/useBeatLight.ts`, `apps/web/src/metronome/useBeatLight.test.tsx`

**Interfaces:**
- Consumes: `requestPlaybackAudioSession` (A2); `useWakeLock` de `../pad/useWakeLock`; `createMetronomeEngine`, `MetronomeEngine` (B1); `beatIndexAt`, `flashLevel`, `BEATS_PER_BAR` (A1).
- Produces (`useMetronome.ts`):
  - `type MetronomeStatus = 'off' | 'loading' | 'playing' | 'error'`
  - `METRONOME_VOLUME_KEY = 'cifras.metronome.volume'`, `START_DELAY_SEC = 0.05`, `METRONOME_ERROR = 'Não foi possível ligar o metrônomo. Toque de novo.'`
  - `readMetronomeVolume(storage: Pick<Storage, 'getItem'> | undefined): number` (padrão 0,6; fora de 0..1 ou inválido, 0,6)
  - `interface UseMetronomeOptions { bpm: number; storage?: Pick<Storage, 'getItem' | 'setItem'>; createContext?: () => AudioContext; loadEngine?: () => Promise<{ createMetronomeEngine: typeof createMetronomeEngine }> }`
  - `interface UseMetronome { status; startTime: number | null; volume: number; now: () => number; toggle: () => void; setVolume: (volume: number) => void }`
  - `useMetronome(options: UseMetronomeOptions): UseMetronome`. Padrões: `createContext` = `new AudioContext({ latencyHint: 'interactive' })`; `loadEngine` = `() => import('./metronomeEngine')`.
- Produces (`useBeatLight.ts`): `useBeatLight({ active, start, bpm, now, light, beats }: { active: boolean; start: number | null; bpm: number; now: () => number; light: RefObject<HTMLElement | null>; beats: RefObject<HTMLElement | null> }): void`.

**Regras do hook (a ordem importa):**
- `toggle` com status `playing` ou `loading` chama `stop()`.
- Caso contrário, de forma síncrona no toque: `release()` (libera o que sobrou), `requestPlaybackAudioSession()`, `createContext()` (guardado em `ctxRef`), `ctx.resume()` sem esperar, `runRef` vira o número desta execução, status `loading`, e então `loadEngine()`.
- Ao carregar o motor: se a execução mudou ou o hook foi desmontado, não faz nada. Senão cria o motor com `onGiveUp` (que chama `fail()` se a execução ainda for a atual), aplica `setVolume(volumeRef)`, chama `start(bpmRef, ctx.currentTime + START_DELAY_SEC)`, guarda `startTime`, status `playing`.
- Qualquer erro no carregamento ou no `createContext` vira `error` e libera o contexto.
- `stop()`: incrementa a execução, status `off`, chama `engine.stop()` e agenda `release()` em 200 ms (tempo da rampa de saída). Sem motor, `release()` direto.
- `release()`: cancela o agendamento de saída, incrementa a execução, dispara `dispose` no motor e fecha o contexto (`ctx.close()` dentro de `try`).
- `setVolume` guarda o valor, passa ao motor e grava em `storage` com a chave `METRONOME_VOLUME_KEY`.
- Desmontagem: `release()` (e `aliveRef` false).
- `useWakeLock(status === 'playing')`.
- `bpmRef` atualizado em `useEffect`, nunca durante a renderização.

- [ ] **Step 1: Testes que falham**
  - `useMetronome.test.tsx`: (a) `creates the context inside the tap`: `act(() => toggle())` chama `createContext` uma vez antes de qualquer `await`; depois `waitFor` status `playing`; `engine.start` chamado com `(120, 0.05)`; (b) `stop fades out and frees the engine and context`: depois de tocar, `toggle()` deixa status `off`, `engine.stop` chamado e, após `waitFor`, `engine.dispose` e `ctx.closed === true`; (c) `error when the engine does not load`: `loadEngine` rejeita, status `error`, `ctx.closed === true`; (d) `gives up through onGiveUp`: capturar `onGiveUp` no `createMetronomeEngine`, chamar, status `error`; (e) `volume comes from its own key`: `readMetronomeVolume({ getItem: () => '0.3' }) === 0.3`, `readMetronomeVolume({ getItem: () => 'x' }) === 0.6`, `readMetronomeVolume(undefined) === 0.6`, `setVolume(0.2)` grava com `METRONOME_VOLUME_KEY` e `'0.2'`; (f) `unmounting disposes the engine and closes the context`.
  - `useBeatLight.test.tsx`: stub de `requestAnimationFrame` que guarda o callback e um `runFrame()`; com `start = 1`, `bpm = 120`, `now = () => 1.0` a opacidade da luz vira `'1'`; com `1.06` vira `'0.5'`; com `1.5` `dataset.beat === '1'`; ao `active=false` a luz volta a `'0'`.
- [ ] **Step 2: Rodar e ver falhar**: `npm test -w @cifras/web -- src/metronome/useMetronome.test.tsx src/metronome/useBeatLight.test.tsx` → FAIL.
- [ ] **Step 3: Implementar** os dois arquivos seguindo as regras acima. O `useBeatLight` escreve `light.style.opacity = String(flashLevel(...))` e `beats.dataset.beat = String(index % BEATS_PER_BAR)` a cada quadro; no cleanup, cancela o quadro, zera a luz e apaga `data-beat`.
- [ ] **Step 4: Rodar e ver passar**: os dois testes → PASS. Conferir lint: `npm run lint`.
- [ ] **Step 5: Commit**: `feat(metronome): hook com contexto próprio, volume e luz no relógio`

---

### Task C1: Botão e luz na barra da cifra (frontend-dev)

**Files:**
- Create: `apps/web/src/metronome/MetronomeControl.tsx`, `apps/web/src/metronome/MetronomeControl.test.tsx`

**Interfaces:**
- Consumes: `useMetronome`, `METRONOME_ERROR` (B2); `useBeatLight` (B2); `MetronomeIcon` (A5); classes de A5.
- Produces: `interface MetronomeControlProps { bpm: number }`; `export function MetronomeControl({ bpm }: MetronomeControlProps)`.

**Estrutura:** `div.metronome-control` com o botão `.btn.btn-icon` (`aria-label` = "Ligar metrônomo" ou "Parar metrônomo", `aria-pressed` = tocando, `aria-busy` no carregamento, `onClick` = `toggle`, conteúdo `<MetronomeIcon />`). Quando tocando: `span.metronome-light` (`aria-hidden`), `span.metronome-beats` (`aria-hidden`) com quatro `span` 1, 2, 3, 4, e `input type="range"` (`aria-label="Volume do metrônomo"`, 0 a 100, valor = volume × 100, `onChange` chama `setVolume(valor / 100)`). Quando `status === 'error'`: `p[role=alert].muted` com `METRONOME_ERROR`.

- [ ] **Step 1: Testes que falham**: mockar `./useMetronome` com `importOriginal` (para manter `METRONOME_ERROR`) e `useMetronome: vi.fn()`; stub de `requestAnimationFrame`. Casos: (a) desligado: botão "Ligar metrônomo", `aria-pressed="false"`, sem `.metronome-light`; (b) clique chama `toggle`; (c) tocando: "Parar metrônomo", `aria-pressed="true"`, `.metronome-light` presente, `.metronome-beats` com texto `1234`; slider "Volume do metrônomo" com `fireEvent.change(... { target: { value: '30' } })` chama `setVolume(0.3)`; (d) `status: 'error'`: `getByRole('alert')` com `METRONOME_ERROR`.
- [ ] **Step 2: Rodar e ver falhar**: `npm test -w @cifras/web -- src/metronome/MetronomeControl.test.tsx` → FAIL.
- [ ] **Step 3: Implementar**. `useBeatLight({ active: playing, start: startTime, bpm, now, light: lightRef, beats: beatsRef })`.
- [ ] **Step 4: Rodar e ver passar**: o teste → PASS.
- [ ] **Step 5: Commit**: `feat(metronome): botão e luz do metrônomo na barra da cifra`

---

### Task D1: Integração na cifra (frontend-dev)

**Files:**
- Modify: `apps/web/src/viewer/ViewerPage.tsx`, `apps/web/src/viewer/ViewerPage.manage.test.tsx`
- Create: `apps/web/src/viewer/ViewerPage.bpm.test.tsx`

**Interfaces:**
- Consumes: `MetronomeControl` (C1); `BpmSheet` e `BPM_RANGE_MESSAGE` (A3); `ManageMenu` com `canManage`, `canEditBpm`, `hasBpm` (A4); `canUpload` de `../auth/permissions`; `api.updateSongBpm` (já existe em `CatalogApi`).

**Edições exatas em `ViewerPage.tsx`:**
1. Imports: `canUpload` junto de `canChangeKey`, `canManageSongs` (permissions); `import { MetronomeControl } from '../metronome/MetronomeControl';`; `import { BpmSheet } from './BpmSheet';`; `import { BPM_RANGE_MESSAGE } from './bpmInput';`.
2. Estado: `const [bpmSaved, setBpmSaved] = useState<'saved' | 'removed' | null>(null);` logo depois de `metaSaved`.
3. No bloco de reset por troca de música (`stateSongId !== songId`) e em `startManage`, zerar `bpmSaved` como já se faz com `metaSaved`.
4. Logo depois de `const admin = canManageSongs(auth);`: `const canEditBpm = admin || canUpload(auth);`.
5. Função `saveBpm(value: number | null)`: se `value === (song.bpm ?? null)`, fecha a folha; senão `setManage({ action: 'edit-bpm', key: null, busy: true, error: null })`, `await api.updateSongBpm(songId, value)`, fecha, `setBpmSaved(value === null ? 'removed' : 'saved')`; no `catch`, `setManage` com `busy: false` e `error` = `BPM_RANGE_MESSAGE` se `errorCode(error) === 'invalid-argument'`, senão "Não foi possível salvar o BPM. Tente de novo.".
6. Menu: renderizar `ManageMenu` quando `admin || canEditBpm`, passando `canManage={admin}`, `canEditBpm={canEditBpm}`, `hasBpm={song.bpm !== undefined}`.
7. Cabeçalho: trocar `<p className="muted">{song.artistName}</p>` por `<div className="viewer-meta"><p className="muted">{song.artistName}</p>{song.bpm !== undefined && <span className="bpm-pill">{`${song.bpm} BPM`}</span>}</div>`.
8. Logo depois do aviso `metaSaved`: `{bpmSaved && <p role="status" className="notice">{bpmSaved === 'saved' ? 'BPM salvo.' : 'BPM removido.'}</p>}`.
9. Na barra, entre o botão do WhatsApp e `<PadControl>`: `{song.bpm !== undefined && <MetronomeControl key={`${song.id}:${song.bpm}`} bpm={song.bpm} />}`. A chave faz a troca de música e a troca de BPM desmontar e parar o metrônomo.
10. Depois do `ConfirmDialog` de `delete-song`: `{manage?.action === 'edit-bpm' && <BpmSheet current={song.bpm ?? null} busy={manage.busy} error={manage.error} onSave={(value) => void saveBpm(value)} onCancel={closeManage} />}`.

**Edição em `ViewerPage.manage.test.tsx`:** a lista de "admin sees the menu items" passa a ser `['Definir BPM', 'Editar nome e cantor', 'Apagar tom G', 'Apagar música']`.

**Testes novos em `ViewerPage.bpm.test.tsx`:** mockar `./PdfPages` e `../metronome/MetronomeControl` (renderiza `<div data-testid="metronome">metronomo {bpm}</div>`); `ResizeObserver` stub; copiar o `Page`/`setup` de `ViewerPage.manage.test.tsx` com `fakeCatalogApi` (`updateSongBpm: vi.fn(() => Promise.resolve())`) e `authStateFor`. Casos:
- membro com BPM 120: texto "120 BPM", `data-testid=metronome` com "metronomo 120", sem "Gerenciar";
- membro sem BPM: nenhum texto com BPM, sem metrônomo;
- admin de ministério (`authStateFor('admin')`, sem `appAdmin`): menu só com `['Definir BPM']`;
- salvar 130 na folha: `updateSongBpm` com `('s1', 130)` e "BPM salvo.";
- 300 na folha: "Use um valor de 40 a 220." e `updateSongBpm` não chamado;
- song com 120, "Editar BPM" > "Remover BPM": `updateSongBpm('s1', null)` e "BPM removido.";
- erro `{ code: 'functions/invalid-argument' }`: mensagem da faixa dentro da folha (`role="alert"`), folha ainda aberta; erro genérico `{ code: 'functions/internal' }`: "Não foi possível salvar o BPM. Tente de novo.".

- [ ] **Step 1: Escrever os testes que falham** (o novo e a edição do manage).
- [ ] **Step 2: Rodar e ver falhar**: `npm test -w @cifras/web -- src/viewer/ViewerPage.bpm.test.tsx src/viewer/ViewerPage.manage.test.tsx` → FAIL.
- [ ] **Step 3: Aplicar as edições 1 a 10.**
- [ ] **Step 4: Rodar e ver passar**: `npm test -w @cifras/web -- src/viewer` → PASS (inclui `ViewerPage.test`, `ViewerPage.pad.test`, `ViewerPage.setlist.test`, `ViewerPage.transpose.test`).
- [ ] **Step 5: Commit**: `feat(viewer): BPM na cifra, metrônomo na barra e folha de edição`

---

### Task E1: E2E do BPM e do metrônomo (frontend-dev)

**Files:**
- Modify: `e2e/fixtures/emulator.ts` (`seedSong(title, artist, keys, options: { bpm?: number } = {})`; quando `bpm` existir, acrescentar `bpm: { integerValue: String(bpm) }` em `fields`)
- Create: `e2e/bpm.spec.ts`

**Casos (só UI e estado; áudio e luz ficam para o roteiro manual, com comentário no topo do arquivo):**
- membro vê "120 BPM" (`getByText('120 BPM', { exact: true })`), o botão "Ligar metrônomo" com `aria-pressed="false"`; ao clicar, "Parar metrônomo" com `aria-pressed="true"`; ao clicar de novo, volta a "Ligar metrônomo"; membro não vê "Gerenciar".
- música sem BPM, membro: não há botão "Ligar metrônomo" (`toHaveCount(0)`).
- admin (`signInAs(page, 'admin')`): "Gerenciar" > "Definir BPM" > dialog "Definir BPM"; `getByLabel('BPM', { exact: true })` com 300 e "Salvar" mostra "Use um valor de 40 a 220."; com 130 e "Salvar" mostra o status "BPM salvo." e "130 BPM"; "Gerenciar" > "Editar BPM" > dialog "Editar BPM" > "Remover BPM" mostra "BPM removido." e some "130 BPM".

Usar `expect`, `signInAs`, `test` de `./fixtures/app`, `seedSong` de `./fixtures/emulator`, `lettersTag` de `./fixtures/names`, como `manage.spec.ts`.

- [ ] **Step 1: Escrever o spec** (vai falhar sem as funções de fixture novas e sem a UI; por isso o passo 2 é rodar o E2E inteiro depois da D1).
- [ ] **Step 2: Rodar**: `npm run test:e2e` (com o emulador) ou, no contêiner, `npm run e2e -w @cifras/e2e -- bpm.spec.ts` → PASS.
- [ ] **Step 3: Commit**: `test(e2e): BPM e metrônomo na cifra`

---

### Tarefa P1: Paper (designer, fora do repositório)

- Desenhar, no arquivo "Church - Cifras" (id `01M7BN04NKJ00S1T4XVC8HRGRS`), as telas **51 Cifra com BPM**, **52 Metrônomo ligado** e **53 Definir BPM**, no escuro, e os claros **L14** e **L15** (o pedido fala em L14/L15 para o claro; a regra de tela raiz não cobre a cifra: confirmar com a pessoa se os claros entram).
- Conferir: pílula em mono no cabeçalho; ícone do metrônomo; luz de 12 px; "1 2 3 4" para reduzir movimento; folha com − e +, Salvar, Cancelar e "Remover BPM" (vermelho, sem confirmação); barra com 3 botões + volume em 360 px.
- Entregar: nomes finais dos artboards (para A6) e o que mudou em relação ao padrão. Se o Paper estiver indisponível, escrever "Paper pendente: <o que>" no PR.

---

## Verificação final (antes do PR)

- `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` e `npm run test:harness` verdes.
- `npx prettier --check` nos arquivos alterados.
- `npm run build`: confirmar que `metronomeEngine` virou chunk próprio (procurar em `apps/web/dist/assets` um arquivo com o motor separado do bundle de entrada).
- Sem `npm run test:rules`: nenhuma regra mudou.
- Revisão: `code-reviewer` (Haiku, high) por tarefa; relatório final (Sonnet, high) sem pendência crítica ou importante.

## PR

- Branch `feat/159-metronomo-cifra`, PR para `develop`, rascunho: `gh pr create --base develop --draft --title "feat(viewer): BPM na cifra e metrônomo (#159)" --body-file <arquivo>`. Corpo pelo template, com `Resolve #159` e `Parte de #84`.
- Etiquetas pelo orquestrador: `revisado` e `qa-ok` quando couber; `teste-celular-ok` só depois do "ok" da pessoa (a entrega mexe em `apps/web/src/viewer/`).
- A fila do site de teste (`no-site-teste`) é do orquestrador.
- Dependência: o site de teste usa as Functions de produção. A #158 (`updateSongBpm`) tem de estar liberada para `main` antes do teste no celular.

## Roteiro de teste no celular

> O site de teste usa os dados de produção: não crie, altere nem apague dados reais além do que o roteiro pede.

**Antes:** a #158 em produção. Site de teste publicado pelo workflow a partir da `main`: `gh workflow run site-teste.yml --ref main -f branch=feat/159-metronomo-cifra -f issue=159`; se o workflow ainda não estiver na `main`, o passo é manual (`docs/deploy.md`).

**Dado de teste:** uma música indicada pela pessoa. Única alteração permitida: definir BPM 120 nela, e remover no fim.

**Passos** (Android e iPhone; anotar o resultado de cada passo):
1. Entrar como membro em `https://louvor-hajaluz-teste.web.app`. A faixa "TESTE · #159" aparece no topo. Abrir uma música sem BPM: sem pílula "N BPM" e sem botão de metrônomo.
2. Abrir a música indicada: pílula "120 BPM" no cabeçalho; botão de metrônomo entre WhatsApp e Pad.
3. Tocar em "Ligar metrônomo": clique regular; o tempo 1 é mais forte; a luz de 12 px pisca forte no tempo 1 e mais fraca nos outros; o botão fica pressionado e vira "Parar metrônomo".
4. Com o metrônomo tocando, ligar e desligar o Pad: nenhum estalo no Pad nem no metrônomo. Mexer no volume do metrônomo (controle que aparece ao tocar): sem estalo.
5. Trocar de música (próxima do repertório ou pela busca): o metrônomo para e não começa na nova.
6. Ligar de novo e sair da cifra (‹ Voltar): para.
7. Com "Reduzir movimento" ligado no aparelho: a luz some e aparece "1 2 3 4" estático, com o tempo atual em âmbar.
8. Com a chave de silêncio do iPhone ligada: anotar se o clique some (limite aceito, como o pad).
9. Tela bloqueada por 30 s com o metrônomo ligado: anotar se para e o que aparece ao voltar (ou a mensagem "Não foi possível ligar o metrônomo. Toque de novo.").
10. Fone Bluetooth: anotar o atraso entre a luz e o clique (100 a 300 ms é o esperado).
11. Conta de admin: "Gerenciar" > "Editar BPM": 300 mostra "Use um valor de 40 a 220."; 130 mostra "BPM salvo."; ao fim, "Remover BPM" mostra "BPM removido.". Membro não vê "Gerenciar".
12. Largura de 360 px: a barra quebra sem rolagem horizontal e os botões ficam com 44 px.

**Registrar:** "ok" ou o passo que falhou, com aparelho, sistema e navegador. Não corrigir no celular.

## Pontos para a pessoa confirmar (se quiser)

- "Remover BPM" sem confirmação (decisão de design).
- Claros L14 e L15 do Paper, já que a cifra não é tela raiz.
- `aria-pressed` junto com rótulo que muda (pedido da issue).
