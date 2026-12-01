# Banda: abas Pad e Metrônomo, metrônomo completo (#166) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recomendado pelo roteiro `entregar-issue`) ou superpowers:executing-plans para executar tarefa por tarefa. Os passos usam checkbox (`- [ ]`).

**Goal:** Dar à aba Banda duas abas internas (Pad e Metrônomo, em pílula). A aba Metrônomo traz o metrônomo completo da referência Soundbrenner com o design system do app: BPM manual (40 a 240, padrão 100 sem cifra), roda giratória, Tap, nome italiano do andamento, compasso configurável, blocos de acento tocáveis, subdivisões, timbres e clique mecânico, piscar com limite de 3 por segundo, presets guardados só no aparelho e volume com mudo. Parte da #84; depende da #158, #159 e #160 (em produção). Altera `pad/` e exige teste no celular.

**Architecture:** Só frontend. Nenhum backend, Rules, índice, variável ou Function. O motor do clique continua no chunk sob demanda (`metronomeEngine.ts`), agendado no relógio do AudioContext com lookahead (nunca `setInterval` para o clique). Toda a matemática (tempos, acentos, piscar, roda, Tap, presets, preferências, aba inicial, origem do BPM) vai para módulos puros testados primeiro. O `MetronomeProvider` (no nível do app, ao lado do `PadProvider`) guarda o padrão (BPM, compasso, acentos, subdivisão) e a origem do BPM (seguir a cifra ou manual). A aba Metrônomo (`MetronomePanel`) entra por `lazy` dentro de `PadPage`. A cifra mantém o botão, a luz e o painel de volume de hoje. O `PadProvider`, o motor do pad e a rota `/pad` não mudam.

**Tech Stack:** React 19 + TypeScript strict (`apps/web`), Web Audio API (já existente), Vitest + Testing Library (jsdom), Playwright (E2E). Sem dependência nova.

**Spec:** `docs/superpowers/specs/2026-11-17-pad-design.md` (nota da #84 em §3 e no fim, a editar); `docs/superpowers/specs/2026-11-13-church-cifras-design.md`; `docs/design-system.md` (§2, §4, §5 e §8, a editar); `docs/sistema.md` (a editar); issue #84 (Decisões e critérios 4, 5, 7 e 8); issue #166; plano da #160 (`docs/superpowers/plans/2026-11-30-160-aba-banda.md`) como modelo de estrutura.

**Referência de comportamento:** `C:/Users/Kaique/Downloads/metr_nomo_soundbrenner_web(2).html` (só comportamento: o layout segue o design system e o Paper 58–58h, L19 e L19b). Tudo o que a referência faz com cor fixa, sombra ou fonte própria é trocado por tokens.

**Worktree:** executar em `C:/Users/Kaique/orca/projects/166-banda-metronomo`, branch `feat/166-banda-metronomo` (a partir de `origin/develop`, com #158, #159 e #160). Commit por tarefa na própria branch, Conventional Commits em inglês, sem push. Comandos de teste: `npm test -w @cifras/web -- <arquivo>`.

## Global Constraints

- Só tokens de cor de `ui/styles.css` (`var(--color-…)`). Nenhum `#hex` em CSS, nem em comentário. Em comentários de código, escreva "issue 166" (o teste `themeTokens` lê `#NNN` como cor). Nenhum token novo.
- Tokens usados: `--color-bg`, `--color-surface`, `--color-elevated`, `--color-text`, `--color-muted`, `--color-border`, `--color-border-strong`, `--color-accent`, `--color-accent-text`, `--color-accent-soft`, `--color-on-accent`, `--color-success`, `--color-error`, `--color-error-soft`, `--color-warn-soft`. Sombra só `rgb(0 0 0 / x%)`.
- Alvos de toque de 44 px em todo botão novo (incluindo botões de bloco, −1/+1, opções, trio, rodapé e linhas de preset). Sem exceção.
- Texto de UI em pt-BR; identificadores em inglês.
- Não tocar em: `apps/web/src/pad/PadProvider.tsx`, `pad/padEngine.ts`, `pad/usePad.ts`, `pad/PadControl.tsx`, `pad/PadMini.tsx`, `pad/useWakeLock.ts`, `audio/playbackSession.ts`, `viewer/BpmSheet.tsx`, `ui/BottomNav.tsx`, `ui/navTabs.ts`, `App.tsx`, `apps/functions`, `packages/*`, `firestore.rules`, `storage.rules`, `tests/rules`, `.claude/`, `.github/workflows/`, `firebase.json`, `cors.json`, `AGENTS.md`, `CLAUDE.md`.
- Rótulos que **não mudam**: "Banda" (aba e cabeçalho), eyebrow "Fundo musical", "Pad", "Pad desligado", "Pad D tocando", "Tons · toque para trocar", o botão "Pad" da cifra, `aria-label` "Ligar metrônomo" / "Parar metrônomo" (com `aria-pressed`) e "Volume do metrônomo".
- Não mudar a rota `/pad` nem o id `pad` (`NavTab`, `visibleNavTabs`, `activeNavTab`, `padRoute`). A bolinha verde da barra inferior acende com o pad ou com o metrônomo tocando (`BottomNav` usa `bandPlaying`); desvio do plano original.
- Metrônomo não liga sozinho: só `toggle` e `toggleFromSong` chamam `createContext`, e os dois só dentro do toque (iOS).
- Chunk: `MetronomePanel` (com as folhas) entra por `React.lazy` em `PadPage`. A cifra não pode carregar as folhas (meta: abrir cifra em menos de 1 s).
- Desvio: o Paper foi feito pelo designer (57, 57e, 58 a 58h, L17, L19, L19b), e o `BottomNav` mudou (a bolinha verde acende também com o metrônomo tocando). Esta entrega não tinha Paper previsto; ver Riscos.

## Review Focus

1. Piscar: nenhuma luz passa de 3 piscadas por segundo para qualquer BPM de 40 a 240, compasso de 1 a 16 e denominador 2, 4, 8 ou 16. Teste: Tarefa 2 (`never flashes more than 3 times per second`). Sem piscar com `prefers-reduced-motion` ou com a chave "Piscar no tempo" desligada. Teste: Tarefas 10 e 20.
2. Origem do BPM: "Da cifra" segue a cifra aberta com BPM e para ao abrir outra cifra (com ou sem BPM), ao mudar o BPM dela ou ao perder o BPM. "Manual" não para ao trocar de cifra. Teste: Tarefas 8 e 12.
3. Mudar BPM, compasso, acentos e subdivisão com o metrônomo tocando não para o clique nem gera clique duplo; o tempo segue o relógio do AudioContext. Teste: Tarefas 2 (`retime`) e 9 (`update`).
4. Pad intacto: `pad/PadProvider.tsx` e `pad/padEngine.ts` sem diff (`git diff --stat develop -- apps/web/src/pad/PadProvider.tsx apps/web/src/pad/padEngine.ts` vazio).
5. Sem `#hex` em CSS nem em comentário; todo botão novo com 44 px. Teste: Tarefa 20.
6. Textos antigos removidos dos testes e E2E: `git grep -n "Abra uma cifra com BPM\|Metrônomo desligado\|Sem BPM manual\|compasso 4/4 fixo" -- apps e2e docs` sem resultado (exceto o histórico de planos antigos).
7. `docs/sistema.md` fica em ~301 linhas (troca, não soma).

## Decisões de implementação

| Decisão | Motivo |
| --- | --- |
| BPM conta semínimas por minuto; um tempo vale `4/denominador` semínimas (como a referência) | Compasso 6/8 a 120 é 120 semínimas por minuto, com tempos de colcheia |
| BPM manual é inteiro (40 a 240); sem vírgula no teclado numérico | A música guarda inteiro (`songs.bpm`); evita dois formatos para o mesmo número. Desvio da referência (que aceita decimal). Ver "Pontos para a pessoa confirmar" |
| Piscar: um limite único de 3 piscadas por segundo, calculado em `flashPlan`. Enquanto a taxa de tempos é ≤ 3/s, todo tempo pisca; acima, só o tempo 1, a cada `k` compassos quando o compasso também passa de 3/s | Atende "acima de 180 BPM só o tempo 1" em compasso /4 (180 BPM dá 3 tempos por segundo) e mantém o limite WCAG 2.3.1 também em /8, /16 e compassos curtos, que a regra "180 BPM" sozinha não cobre. Ver Riscos |
| Subdivisões não piscam; os blocos de acento marcam o tempo atual com um contorno que muda de posição, sem variação de luminosidade | Só a luz (e o tempo 1) piscam; o contorno não é flash |
| Relógio: `createBeatScheduler` com lookahead de 120 ms, como hoje; a mudança ao vivo re-ancora o próximo tempo (mesmo compasso mantém a fase; compasso novo volta ao tempo 1) | Nada de `setInterval` para o clique; sem atraso nem rajada na troca |
| Ao vivo (`update`) em vez de parar e religar | Pedido: mudar o andamento com o clique tocando não corta o som |
| Origem: estado `{ follow, track, manualBpm }`. `follow` começa `true` (padrão "Da cifra"); qualquer ajuste manual (roda, teclado, Tap, −1/+1, predefinido) põe `follow = false`; "Usar da cifra" põe `true` | Literal: "manual não para ao trocar de cifra"; "Usar da cifra · música BPM" volta à origem |
| Perder o BPM da cifra seguida (ou remover) passa a origem a "Manual" com o último BPM (sem salto) | Sem BPM novo na tela |
| Parar por troca de cifra só vale para a origem "Da cifra" (`leftSong`) | Pedido literal; a origem manual é a exceção de propósito |
| Ligar pela cifra (`toggleFromSong`) põe a origem em "Da cifra" e liga com o BPM da cifra; a cifra mostra "parar" enquanto o metrônomo toca, qualquer que seja o BPM | A cifra "continua com liga/desliga"; a luz da cifra só pisca quando o clique foi ligado por ela (`playingSongId`) |
| Reset (`×` no topo): para, volta a 4/4, acentos padrão, semínima, e segue a cifra se houver (senão 100 manual) | Mantém o chip coerente depois do reset |
| Presets de fábrica (4, da referência) não podem ser apagados; os da pessoa podem | Os de fábrica são referência. Ver "Pontos para a pessoa confirmar" |
| Presets só no aparelho (`cifras.metronome.presets.v1`); nome único sem diferença de maiúsculas, até 30 caracteres | Pedido; a comparação usa a mesma limpeza do salvamento |
| Clique mecânico (catraca) só toca com o metrônomo ligado | Não criar contexto de áudio só para um tique. Desvio da referência (que toca sem ligar). Ver "Pontos para a pessoa confirmar" |
| Sem auto-escolha de timbre por tempo; timbre, clique e piscar vivem em `cifras.metronome.prefs.v1` | Preferências do aparelho; o volume segue em `cifras.metronome.volume` |
| Aba inicial: a que toca (os dois tocando: Metrônomo); senão, a última usada (`cifras.banda.aba.v1`); na primeira vez, Pad | Pedido. Lida uma vez, na montagem da Banda |
| Abas internas como `role="tablist"`/`role="tab"`, com `aria-selected` e painel `role="tabpanel"` | Acessível e testável por `getByRole('tab')` |
| Folhas com "Cancelar" e "Confirmar" (ou "Concluir") de `.sheet-actions`, no lugar do X e do ✓ da referência | Padrão do design system §5 (folha e scrim) |
| Excluir preset pede confirmação com `ConfirmDialog` de `viewer/` | Destrutivo: padrão de diálogo do design system §5 |
| Roda: Pointer Events com `setPointerCapture`, `touch-action: none`, transformação `rotate()` no rotor; teclado: setas ±1, Shift ±10; botões −1/+1. Sem roda do mouse | Pedido; o arraste é testado pela matemática pura (`jogMath.ts`) |
| Volume próprio mantido; mudo é de sessão (não persiste), com o valor guardado | Mudo é gesto rápido; volume lembrado |
| A seção de cada aba mantém a ordem: Pad como está; Metrônomo no lugar da seção antiga | Pad intacto no topo |
| Acima de 180 BPM a luz de 4/4 já é a do tempo 1 (`flashPlan`); nada muda para a cifra | Mesma regra nos dois lugares |

## Mapa de arquivos e ordem

Cada tarefa lista os arquivos que cria ou toca. **Grupos paralelos não compartilham arquivos.** Um grupo só começa quando o anterior fechou. Implementação: `frontend-dev` (Haiku, low). Pré-voo do plano: Haiku, high. Conferência de cada tarefa: `code-reviewer` (Haiku, high). Correção: Haiku, medium; depois de 2 falhas, Sonnet, high.

| Grupo | Tarefa | Arquivos (criar / alterar / apagar) | Depende de |
| --- | --- | --- | --- |
| G1 | T1 `pattern.ts` | `metronome/pattern.ts`, `metronome/pattern.test.ts` | — |
| G2 (paralelo) | T2 `beats.ts` | `metronome/beats.ts`, `metronome/beats.test.ts` (reescritos) | T1 |
| G2 | T3 `clickSpec.ts` | `metronome/clickSpec.ts`, `metronome/clickSpec.test.ts` | T1 |
| G2 | T4 `jogMath.ts` | `metronome/jogMath.ts`, `metronome/jogMath.test.ts` | — |
| G2 | T5 `tap.ts` | `metronome/tap.ts`, `metronome/tap.test.ts` | T1 |
| G2 | T6 `presets.ts` | `metronome/presets.ts`, `metronome/presets.test.ts` | T1 |
| G2 | T7 `prefs.ts`, `bandaTab.ts` | `metronome/prefs.ts`, `metronome/prefs.test.ts`, `banda/bandaTab.ts`, `banda/bandaTab.test.ts` | — |
| G2 | T8 `tempoState.ts` | `metronome/tempoState.ts`, `metronome/tempoState.test.ts` | T1 |
| G3 (paralelo) | T9 `metronomeEngine.ts` | `metronome/metronomeEngine.ts`, `metronome/metronomeEngine.test.ts` (reescritos) | T2, T3 |
| G3 | T10 luz | `metronome/useBeatLight.ts`, `metronome/useBeatLight.test.tsx` (reescritos), `metronome/useReducedMotion.ts`, `metronome/useReducedMotion.test.ts` | T2, T7 |
| G4 | T11 `useMetronome.ts` | `metronome/useMetronome.ts`, `metronome/useMetronome.test.tsx` (reescritos) | T9 |
| G4 | T12 provider | `metronome/MetronomeContext.ts`, `metronome/MetronomeProvider.tsx`, `metronome/MetronomeProvider.test.tsx` (reescritos) | T8, T11 |
| G5 (paralelo) | T13 `AccentBlocks` | `metronome/AccentBlocks.tsx`, `metronome/AccentBlocks.test.tsx` | T1, T12 |
| G5 | T14 `BpmWheel` | `metronome/BpmWheel.tsx`, `metronome/BpmWheel.test.tsx` | T4, T12 |
| G5 | T15 folha BPM | `metronome/MetronomeBpmSheet.tsx`, `metronome/MetronomeBpmSheet.test.tsx` | T12 |
| G5 | T16 folha Subdivisão | `metronome/SubdivisionSheet.tsx`, `metronome/SubdivisionSheet.test.tsx` | T2 |
| G5 | T17 folha Timbre | `metronome/TimbreSheet.tsx`, `metronome/TimbreSheet.test.tsx` | T3, T7, T12 |
| G5 | T18 folha Presets | `metronome/PresetSheet.tsx`, `metronome/PresetSheet.test.tsx` | T6, T12 |
| G5 | T20 CSS | `ui/redesign-metronome.css` (novo), `ui/redesign-metronome.test.ts` (novo), `ui/redesign.css` (remover bloco), `ui/metronomeCardCss.test.ts` (apagar), `ui/themeTokens.test.ts` (lista), `main.tsx` (import) | — |
| G6 (paralelo) | T19 folha Compasso | `metronome/CompassoSheet.tsx`, `metronome/CompassoSheet.test.tsx` | T13 |
| G6 | T21 painel | `metronome/MetronomePanel.tsx`, `metronome/MetronomePanel.test.tsx` (novos), `metronome/MetronomeSection.tsx` e `.test.tsx` (apagar) | T13–T18, T20 |
| G6 | T22 botão da cifra | `metronome/MetronomeControl.tsx`, `metronome/MetronomeControl.test.tsx`, `viewer/ViewerPage.bpm.test.tsx` | T2, T12 |
| G7 | T23 abas da Banda | `banda/BandaTabs.tsx`, `banda/BandaTabs.test.tsx` (novos), `pad/PadPage.tsx`, `pad/PadPage.test.tsx` | T7, T21 |
| G8 (paralelo) | T24 E2E | `e2e/pad.spec.ts` (alterar) | T23 |
| G8 | T25 docs | `docs/sistema.md`, `docs/design-system.md`, `docs/superpowers/specs/2026-11-17-pad-design.md` | T23 |

> `banda/` é a pasta nova das abas internas. `pad/PadPage.tsx` continua sendo a tela da rota `/pad`.

Cada tarefa segue o ciclo: **(a)** escrever o teste e rodar, vendo falhar; **(b)** implementar o mínimo; **(c)** rodar e ver passar; **(d)** rodar `npm run typecheck -w @cifras/web` e `npm run lint` no fim da tarefa; **(e)** commit na branch.

---

### Tarefa 1: Padrão do metrônomo (`pattern.ts`) (G1)

**Files:**
- Create: `apps/web/src/metronome/pattern.ts`
- Create: `apps/web/src/metronome/pattern.test.ts`

- [ ] **Step 1: Teste**

```ts
// apps/web/src/metronome/pattern.test.ts
import { describe, expect, it } from 'vitest';
import {
  BPM_MAX,
  BPM_MIN,
  clampBpm,
  cycleAccent,
  defaultAccents,
  isDenominator,
  resizeAccents,
  subdivisionSteps,
  tempoMarking,
} from './pattern';

describe('pattern', () => {
  it('clamps the manual BPM to 40 to 240 as an integer', () => {
    expect(BPM_MIN).toBe(40);
    expect(BPM_MAX).toBe(240);
    expect(clampBpm(12.6)).toBe(40);
    expect(clampBpm(100.4)).toBe(100);
    expect(clampBpm(999)).toBe(240);
    expect(clampBpm(Number.NaN)).toBe(100);
  });

  it('names the tempo with the reference ranges', () => {
    expect(tempoMarking(59)).toBe('Largo');
    expect(tempoMarking(60)).toBe('Adagio');
    expect(tempoMarking(75)).toBe('Adagio');
    expect(tempoMarking(76)).toBe('Andante');
    expect(tempoMarking(107)).toBe('Andante');
    expect(tempoMarking(108)).toBe('Moderato');
    expect(tempoMarking(119)).toBe('Moderato');
    expect(tempoMarking(120)).toBe('Allegro');
    expect(tempoMarking(155)).toBe('Allegro');
    expect(tempoMarking(156)).toBe('Vivace');
    expect(tempoMarking(175)).toBe('Vivace');
    expect(tempoMarking(176)).toBe('Presto');
  });

  it('starts with a strong first block and normal blocks after it', () => {
    expect(defaultAccents(4)).toEqual([3, 1, 1, 1]);
    expect(defaultAccents(1)).toEqual([3]);
  });

  it('cycles a block forte, medio, normal, mudo and back to forte', () => {
    expect(cycleAccent(3)).toBe(2);
    expect(cycleAccent(2)).toBe(1);
    expect(cycleAccent(1)).toBe(0);
    expect(cycleAccent(0)).toBe(3);
  });

  it('keeps the blocks that exist when the meter changes and adds normal ones', () => {
    expect(resizeAccents([3, 2, 0, 1], 2)).toEqual([3, 2]);
    expect(resizeAccents([3, 1], 4)).toEqual([3, 1, 1, 1]);
  });

  it('accepts only the four denominators', () => {
    expect([2, 4, 8, 16].every(isDenominator)).toBe(true);
    expect(isDenominator(3)).toBe(false);
    expect(isDenominator(32)).toBe(false);
  });

  it('lists the six subdivisions with their offsets inside one tempo', () => {
    expect(subdivisionSteps('quarter')).toEqual([{ offset: 0, main: true }]);
    expect(subdivisionSteps('triplet')).toHaveLength(3);
    expect(subdivisionSteps('offbeat')).toEqual([{ offset: 0.5, main: false }]);
    expect(subdivisionSteps('dotted')[1]).toEqual({ offset: 0.75, main: false });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar** (`npm test -w @cifras/web -- pattern.test.ts` → "Cannot find module './pattern'").

- [ ] **Step 3: Implementar**

```ts
// apps/web/src/metronome/pattern.ts
/**
 * Padrão do metrônomo: andamento, compasso, acentos e subdivisão. Só dados e funções puras (sem
 * Web Audio e sem React). BPM conta semínimas por minuto; um tempo vale 4/denominador semínimas.
 */

export const BPM_MIN = 40;
export const BPM_MAX = 240;
export const DEFAULT_MANUAL_BPM = 100;
export const NUMERATOR_MIN = 1;
export const NUMERATOR_MAX = 16;
export const DENOMINATORS = [2, 4, 8, 16] as const;
export type Denominator = (typeof DENOMINATORS)[number];

/** 0 mudo, 1 normal, 2 médio, 3 forte. */
export type Accent = 0 | 1 | 2 | 3;

export const SUBDIVISIONS = [
  'quarter',
  'eighth',
  'triplet',
  'sixteenth',
  'dotted',
  'offbeat',
] as const;
export type Subdivision = (typeof SUBDIVISIONS)[number];

export interface Pattern {
  bpm: number;
  numerator: number;
  denominator: Denominator;
  accents: readonly Accent[];
  subdivision: Subdivision;
}

export interface SubStep {
  /** Posição dentro do tempo, em fração (0 a 1). */
  offset: number;
  /** `true` é o clique do tempo; `false` é um subtempo (sempre com o timbre de subtempo). */
  main: boolean;
}

const STEPS: Record<Subdivision, readonly SubStep[]> = {
  quarter: [{ offset: 0, main: true }],
  eighth: [
    { offset: 0, main: true },
    { offset: 0.5, main: false },
  ],
  triplet: [
    { offset: 0, main: true },
    { offset: 1 / 3, main: false },
    { offset: 2 / 3, main: false },
  ],
  sixteenth: [
    { offset: 0, main: true },
    { offset: 0.25, main: false },
    { offset: 0.5, main: false },
    { offset: 0.75, main: false },
  ],
  dotted: [
    { offset: 0, main: true },
    { offset: 0.75, main: false },
  ],
  offbeat: [{ offset: 0.5, main: false }],
};

export function subdivisionSteps(subdivision: Subdivision): readonly SubStep[] {
  return STEPS[subdivision];
}

export function clampBpm(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_MANUAL_BPM;
  return Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value)));
}

export function isDenominator(value: number): value is Denominator {
  return (DENOMINATORS as readonly number[]).includes(value);
}

export function defaultAccents(numerator: number): Accent[] {
  return Array.from({ length: numerator }, (_, index): Accent => (index === 0 ? 3 : 1));
}

/** Ajusta os blocos ao novo compasso: os existentes ficam; os novos entram como normal. */
export function resizeAccents(accents: readonly Accent[], numerator: number): Accent[] {
  return Array.from({ length: numerator }, (_, index): Accent => accents[index] ?? 1);
}

/** Toque no bloco: forte → médio → normal → mudo → forte. */
export function cycleAccent(accent: Accent): Accent {
  return accent === 0 ? 3 : ((accent - 1) as Accent);
}

/** Nome italiano do andamento (as faixas da referência). */
export function tempoMarking(bpm: number): string {
  if (bpm < 60) return 'Largo';
  if (bpm < 76) return 'Adagio';
  if (bpm < 108) return 'Andante';
  if (bpm < 120) return 'Moderato';
  if (bpm < 156) return 'Allegro';
  if (bpm < 176) return 'Vivace';
  return 'Presto';
}
```

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): padrão do metrônomo puro (issue 166)`.

---

### Tarefa 2: Relógio, luz e limite de piscar (`beats.ts`) (G2)

**Files:**
- Rewrite: `apps/web/src/metronome/beats.ts`
- Rewrite: `apps/web/src/metronome/beats.test.ts`

Substitui `beatInfo`, `beatIndexAt`, `flashLevel` antigos (assinatura muda: recebem `Anchor`).

- [ ] **Step 1: Teste**

```ts
// apps/web/src/metronome/beats.test.ts
import { describe, expect, it } from 'vitest';
import type { Pattern } from './pattern';
import {
  createBeatScheduler,
  flashLevel,
  flashPlan,
  MAX_FLASHES_PER_SEC,
  tempoAt,
  tempoIndexAt,
  tempoPeriod,
  type Anchor,
} from './beats';

const P = (over: Partial<Pattern> = {}): Pattern => ({
  bpm: 120,
  numerator: 4,
  denominator: 4,
  accents: [3, 1, 1, 1],
  subdivision: 'quarter',
  ...over,
});

describe('tempo period', () => {
  it('counts quarter notes: 4/4 at 120 is 0.5 s, 6/8 at 120 is 0.25 s per tempo', () => {
    expect(tempoPeriod(120, 4)).toBeCloseTo(0.5);
    expect(tempoPeriod(120, 8)).toBeCloseTo(0.25);
    expect(tempoPeriod(120, 2)).toBeCloseTo(1);
  });
});

describe('tempoAt', () => {
  it('gives the accent of the block, wrapping by the meter', () => {
    const anchor: Anchor = { start: 0, pattern: P({ numerator: 3, accents: [3, 1, 2] }) };
    expect(tempoAt(anchor, 0).accent).toBe(3);
    expect(tempoAt(anchor, 2).accent).toBe(2);
    expect(tempoAt(anchor, 3).accent).toBe(3);
    expect(tempoAt(anchor, 3).bar).toBe(1);
    expect(tempoAt(anchor, 4).beatInBar).toBe(1);
  });
});

describe('flashPlan (3 flashes per second at most)', () => {
  it('flashes every tempo while the tempo rate is at most 3 per second', () => {
    expect(flashPlan(120, 4, 4)).toEqual({ everyTempo: true, barEvery: 1 });
    expect(flashPlan(180, 4, 4)).toEqual({ everyTempo: true, barEvery: 1 });
  });

  it('above 180 BPM in 4/4 only the tempo 1 flashes', () => {
    expect(flashPlan(181, 4, 4).everyTempo).toBe(false);
    expect(flashPlan(200, 4, 4)).toEqual({ everyTempo: false, barEvery: 1 });
  });

  it('skips bars when even the bar rate is above 3 per second', () => {
    // 240 BPM, 1/4: a bar lasts 0.25 s (4 per second); flashes every 2nd bar (2 per second)
    expect(flashPlan(240, 1, 4)).toEqual({ everyTempo: false, barEvery: 2 });
  });

  it('never flashes more than 3 times per second for any meter or tempo', () => {
    for (const denominator of [2, 4, 8, 16] as const) {
      for (let numerator = 1; numerator <= 16; numerator += 1) {
        for (let bpm = 40; bpm <= 240; bpm += 1) {
          const plan = flashPlan(bpm, numerator, denominator);
          const tempoRate = (bpm / 60) * (denominator / 4);
          const rate = plan.everyTempo ? tempoRate : tempoRate / numerator / plan.barEvery;
          expect(rate).toBeLessThanOrEqual(MAX_FLASHES_PER_SEC + 1e-9);
        }
      }
    }
  });
});

describe('flashLevel', () => {
  it('peaks on the strong tempo 1 and falls over 120 ms', () => {
    const anchor: Anchor = { start: 0, pattern: P() };
    expect(flashLevel(anchor, 0)).toBeCloseTo(1);
    expect(flashLevel(anchor, 0.06)).toBeCloseTo(0.5);
    expect(flashLevel(anchor, 0.2)).toBe(0);
  });

  it('a normal tempo peaks at half strength', () => {
    const anchor: Anchor = { start: 0, pattern: P() };
    expect(flashLevel(anchor, 0.5)).toBeCloseTo(0.5);
  });

  it('is zero before the start and on a tempo that does not flash', () => {
    const anchor: Anchor = { start: 1, pattern: P({ bpm: 200 }) };
    expect(flashLevel(anchor, 0.5)).toBe(0);
    // 200 BPM in 4/4: only tempo 1 (bar 0, bar 1, ...) flashes; tempo 2 at 1.3 s does not
    expect(flashLevel(anchor, 1 + 0.3 + 0.01)).toBe(0);
  });
});

describe('tempoIndexAt', () => {
  it('returns -1 before the start and the tempo index after it', () => {
    const anchor: Anchor = { start: 1, pattern: P() };
    expect(tempoIndexAt(anchor, 0.5)).toBe(-1);
    expect(tempoIndexAt(anchor, 1.6)).toBe(1);
  });
});

describe('createBeatScheduler', () => {
  it('hands out tempos in order before the horizon, skipping the ones before notBefore', () => {
    const scheduler = createBeatScheduler(0, P());
    expect(scheduler.takeUntil(1.1).map((t) => t.index)).toEqual([0, 1, 2]);
    expect(scheduler.takeUntil(1.1)).toEqual([]);
    // a late tick (tab woken up) does not replay the past
    const late = createBeatScheduler(0, P());
    expect(late.takeUntil(1.1, 1.0).map((t) => t.index)).toEqual([2]);
  });

  it('retime at the same meter keeps the next tempo at the same instant', () => {
    const scheduler = createBeatScheduler(0, P());
    scheduler.takeUntil(0.6); // tempos 0 and 1 (0.0 and 0.5) are out
    const before = tempoAt(scheduler.anchor(), 2).time; // 1.0
    scheduler.retime(P({ bpm: 60 })); // period 1 s from now on
    expect(tempoAt(scheduler.anchor(), 2).time).toBeCloseTo(before);
    expect(tempoAt(scheduler.anchor(), 3).time).toBeCloseTo(before + 1);
  });

  it('retime to another meter restarts on tempo 1 at the next instant', () => {
    const scheduler = createBeatScheduler(0, P());
    scheduler.takeUntil(0.6);
    const nextInstant = tempoAt(scheduler.anchor(), 2).time;
    const anchor = scheduler.retime(P({ numerator: 3, accents: [3, 1, 1] }));
    expect(anchor.start).toBeCloseTo(nextInstant);
    expect(scheduler.takeUntil(nextInstant + 0.01)[0]?.index).toBe(0);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar**

```ts
// apps/web/src/metronome/beats.ts
/**
 * Matemática pura do metrônomo: tempos, acentos, luz e relógio. Sem Web Audio e sem React.
 * `start` e `now` estão no mesmo relógio (segundos do AudioContext).
 */
import type { Accent, Pattern } from './pattern';

/** Clique e luz são agendados com esta antecedência, no relógio do AudioContext (s). */
export const LOOKAHEAD_SEC = 0.12;
export const FLASH_DECAY_SEC = 0.12;
/** Limite de piscadas por segundo (WCAG 2.3.1), para a luz e para o tempo 1. */
export const MAX_FLASHES_PER_SEC = 3;
const STRONG_LEVEL = 1;
const OTHER_LEVEL = 0.5;

export interface Anchor {
  /** Instante (relógio do AudioContext) do tempo de índice 0. */
  start: number;
  pattern: Pattern;
}

export interface Tempo {
  index: number;
  time: number;
  bar: number;
  beatInBar: number;
  accent: Accent;
}

/** Segundos por tempo: 4/denominador semínimas, cada uma 60/bpm. */
export function tempoPeriod(bpm: number, denominator: number): number {
  return (60 / bpm) * (4 / denominator);
}

export function tempoAt(anchor: Anchor, index: number): Tempo {
  const { start, pattern } = anchor;
  const beatInBar = index % pattern.numerator;
  const accent: Accent = pattern.accents[beatInBar] ?? 1;
  return {
    index,
    time: start + index * tempoPeriod(pattern.bpm, pattern.denominator),
    bar: Math.floor(index / pattern.numerator),
    beatInBar,
    accent,
  };
}

/** Índice do tempo em andamento em `now`; -1 antes de `start`. */
export function tempoIndexAt(anchor: Anchor, now: number): number {
  if (now < anchor.start) return -1;
  const period = tempoPeriod(anchor.pattern.bpm, anchor.pattern.denominator);
  return Math.floor((now - anchor.start) / period + 1e-9);
}

export interface FlashPlan {
  everyTempo: boolean;
  /** Só com `everyTempo` falso: o tempo 1 pisca a cada `barEvery` compassos. */
  barEvery: number;
}

/**
 * Quais tempos piscam, no máximo 3 piscadas por segundo. Enquanto a taxa de tempos cabe, todo
 * tempo pisca; acima, só o tempo 1, a cada `k` compassos quando nem o compasso cabe.
 */
export function flashPlan(bpm: number, numerator: number, denominator: number): FlashPlan {
  const tempoRate = (bpm / 60) * (denominator / 4);
  if (tempoRate <= MAX_FLASHES_PER_SEC) return { everyTempo: true, barEvery: 1 };
  const barRate = tempoRate / numerator;
  return {
    everyTempo: false,
    barEvery: Math.max(1, Math.ceil(barRate / MAX_FLASHES_PER_SEC)),
  };
}

/** Luz (0 a 1) em `now`: pico no tempo, queda linear em 120 ms. Só o tempo que pisca acende. */
export function flashLevel(anchor: Anchor, now: number): number {
  const index = tempoIndexAt(anchor, now);
  if (index === -1) return 0;
  const { pattern } = anchor;
  const plan = flashPlan(pattern.bpm, pattern.numerator, pattern.denominator);
  const tempo = tempoAt(anchor, index);
  const flashes = plan.everyTempo || (tempo.beatInBar === 0 && tempo.bar % plan.barEvery === 0);
  if (!flashes) return 0;
  const peak = tempo.accent === 3 ? STRONG_LEVEL : OTHER_LEVEL;
  return Math.max(0, 1 - (now - tempo.time) / FLASH_DECAY_SEC) * peak;
}

export interface BeatScheduler {
  /** Tempos ainda não agendados que começam antes de `horizon`, em ordem. Os anteriores a `notBefore` são pulados. */
  takeUntil(horizon: number, notBefore?: number): Tempo[];
  /**
   * Novo padrão a partir do próximo tempo, sem parar. Mesmo compasso: o próximo tempo mantém o
   * instante e o período muda daí em diante. Compasso diferente: o próximo tempo vira o tempo 1.
   */
  retime(pattern: Pattern): Anchor;
  anchor(): Anchor;
}

export function createBeatScheduler(start: number, pattern: Pattern): BeatScheduler {
  let current: Anchor = { start, pattern };
  let next = 0;
  return {
    takeUntil(horizon, notBefore = -Infinity) {
      const out: Tempo[] = [];
      while (tempoAt(current, next).time < horizon) {
        const tempo = tempoAt(current, next);
        if (tempo.time >= notBefore) out.push(tempo);
        next += 1;
      }
      return out;
    },
    retime(pattern) {
      const old = current.pattern;
      const at = current.start + next * tempoPeriod(old.bpm, old.denominator);
      const sameMeter =
        old.numerator === pattern.numerator && old.denominator === pattern.denominator;
      if (sameMeter) {
        current = {
          start: at - next * tempoPeriod(pattern.bpm, pattern.denominator),
          pattern,
        };
      } else {
        current = { start: at, pattern };
        next = 0;
      }
      return current;
    },
    anchor: () => current,
  };
}
```

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): relógio, limite de piscar e retime (issue 166)`.

---

### Tarefa 3: Timbres do clique (`clickSpec.ts`) (G2)

**Files:**
- Create: `apps/web/src/metronome/clickSpec.ts`
- Create: `apps/web/src/metronome/clickSpec.test.ts`

- [ ] **Step 1: Teste**

```ts
// apps/web/src/metronome/clickSpec.test.ts
import { describe, expect, it } from 'vitest';
import { clickSpec, DETENT, TIMBRES } from './clickSpec';

describe('clickSpec', () => {
  it('lists the four timbres in the reference order', () => {
    expect(TIMBRES.map((t) => t.id)).toEqual(['wood', 'digital', 'drum', 'soft']);
    expect(TIMBRES[0]).toEqual({ id: 'wood', name: 'Madeira', desc: 'Clássico orgânico' });
  });

  it('gives the wood click by accent (forte, médio, normal)', () => {
    expect(clickSpec('wood', 3, false)).toEqual({ wave: 'triangle', freq: 1380, peak: 0.92, decay: 0.055 });
    expect(clickSpec('wood', 2, false).freq).toBe(1040);
    expect(clickSpec('wood', 1, false).freq).toBe(820);
  });

  it('gives the subdivision click its own quieter spec for every timbre', () => {
    expect(clickSpec('wood', 3, true)).toEqual({ wave: 'triangle', freq: 580, peak: 0.28, decay: 0.028 });
    expect(clickSpec('digital', 1, true).wave).toBe('square');
    expect(clickSpec('drum', 1, true).freq).toBe(420);
  });

  it('uses the subdivision spec for a muted tempo (only the subdivisions sound)', () => {
    expect(clickSpec('soft', 0, false)).toEqual(clickSpec('soft', 1, true));
  });

  it('has the mechanical detent: triangle from 1850 to 380 Hz in 8 ms', () => {
    expect(DETENT).toEqual({ wave: 'triangle', fromHz: 1850, toHz: 380, peak: 0.15, decaySec: 0.008 });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar**

```ts
// apps/web/src/metronome/clickSpec.ts
/** Timbres do clique (síntese, sem arquivo de áudio). Valores da referência, em tabela. */
import type { Accent } from './pattern';

export type Timbre = 'wood' | 'digital' | 'drum' | 'soft';

export const TIMBRES: readonly { id: Timbre; name: string; desc: string }[] = [
  { id: 'wood', name: 'Madeira', desc: 'Clássico orgânico' },
  { id: 'digital', name: 'Digital', desc: 'Pulso eletrônico' },
  { id: 'drum', name: 'Bateria', desc: 'Bumbo e caixa' },
  { id: 'soft', name: 'Suave', desc: 'Estúdio silencioso' },
];

export interface ClickSpec {
  wave: OscillatorType;
  freq: number;
  peak: number;
  decay: number;
}

const spec = (wave: OscillatorType, freq: number, peak: number, decay: number): ClickSpec => ({
  wave,
  freq,
  peak,
  decay,
});

interface TimbreTable {
  sub: ClickSpec;
  1: ClickSpec;
  2: ClickSpec;
  3: ClickSpec;
}

const TABLE: Record<Timbre, TimbreTable> = {
  wood: {
    sub: spec('triangle', 580, 0.28, 0.028),
    1: spec('triangle', 820, 0.55, 0.042),
    2: spec('triangle', 1040, 0.74, 0.048),
    3: spec('triangle', 1380, 0.92, 0.055),
  },
  digital: {
    sub: spec('square', 660, 0.14, 0.025),
    1: spec('square', 880, 0.25, 0.035),
    2: spec('square', 1320, 0.34, 0.04),
    3: spec('square', 1760, 0.42, 0.045),
  },
  drum: {
    sub: spec('sine', 420, 0.32, 0.035),
    1: spec('sine', 520, 0.65, 0.05),
    2: spec('sine', 340, 0.8, 0.07),
    3: spec('sine', 240, 0.98, 0.09),
  },
  soft: {
    sub: spec('sine', 480, 0.22, 0.04),
    1: spec('sine', 600, 0.48, 0.055),
    2: spec('sine', 760, 0.62, 0.06),
    3: spec('sine', 960, 0.78, 0.07),
  },
};

/** Clique de um tempo (`accent` 1 a 3) ou de um subtempo (`sub`). Acento 0 é mudo: quem chama não toca. */
export function clickSpec(timbre: Timbre, accent: Accent, sub: boolean): ClickSpec {
  const table = TABLE[timbre];
  if (sub || accent === 0) return table.sub;
  return table[accent];
}

/** Clique mecânico da roda giratória (catraca), só com o metrônomo ligado. */
export const DETENT = {
  wave: 'triangle' as OscillatorType,
  fromHz: 1850,
  toHz: 380,
  peak: 0.15,
  decaySec: 0.008,
};
```

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): timbres do clique em tabela (issue 166)`.

---

### Tarefa 4: Matemática da roda e do tambor (`jogMath.ts`) (G2)

**Files:**
- Create: `apps/web/src/metronome/jogMath.ts`
- Create: `apps/web/src/metronome/jogMath.test.ts`

- [ ] **Step 1: Teste**

```ts
// apps/web/src/metronome/jogMath.test.ts
import { describe, expect, it } from 'vitest';
import { accumulate, DEG_PER_BPM_STEP, DRUM_STEP_PX, wheelDeltaDeg, type WheelSample } from './jogMath';

const at = (x: number, y: number): WheelSample => ({ x, y, cx: 0, cy: 0 });

describe('jogMath', () => {
  it('keeps the step sizes of the reference', () => {
    expect(DEG_PER_BPM_STEP).toBe(4.5);
    expect(DRUM_STEP_PX).toBe(34);
  });

  it('turns the wheel with the finger on the rim (circular motion)', () => {
    // from 0 deg to 10 deg at radius 100 (rim)
    const r = 100;
    const a = at(r, 0);
    const b = at(r * Math.cos((10 * Math.PI) / 180), r * Math.sin((10 * Math.PI) / 180));
    expect(wheelDeltaDeg(a, b)).toBeCloseTo(10, 5);
  });

  it('falls back to the horizontal drag near the centre', () => {
    expect(wheelDeltaDeg(at(5, 0), at(15, 0))).toBeCloseTo(12); // dx 10 * 1.2
  });

  it('wraps the angle across 180 degrees', () => {
    const a = at(-100, 1);
    const b = at(-100, -1);
    expect(Math.abs(wheelDeltaDeg(a, b))).toBeLessThan(5);
  });

  it('accumulates degrees into whole steps and keeps the rest', () => {
    expect(accumulate(0, 9, DEG_PER_BPM_STEP)).toEqual({ steps: 2, remainder: 0 });
    const small = accumulate(0, 4, DEG_PER_BPM_STEP);
    expect(small.steps).toBe(0);
    expect(small.remainder).toBeCloseTo(4 / 4.5);
    expect(accumulate(small.remainder, 1, DEG_PER_BPM_STEP).steps).toBe(1);
    expect(accumulate(0, -9, DEG_PER_BPM_STEP).steps).toBe(-2);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar**

```ts
// apps/web/src/metronome/jogMath.ts
/** Geometria da roda giratória e do tambor do compasso. Sem DOM. */

export const DEG_PER_BPM_STEP = 4.5;
export const DRUM_STEP_PX = 34;
const RIM_RADIUS_PX = 28;
const RIM_MAX_DELTA_DEG = 45;
const DRAG_X_FACTOR = 1.2;

/** Posição do dedo e centro da roda, no mesmo referencial (px da janela). */
export interface WheelSample {
  x: number;
  y: number;
  cx: number;
  cy: number;
}

export function angleOf(sample: WheelSample): number {
  return (Math.atan2(sample.y - sample.cy, sample.x - sample.cx) * 180) / Math.PI;
}

export function radiusOf(sample: WheelSample): number {
  return Math.hypot(sample.x - sample.cx, sample.y - sample.cy);
}

/**
 * Graus que a roda gira entre duas posições do dedo. Na borda, gira pelo círculo; perto do centro,
 * gira pelo arraste horizontal (como a referência).
 */
export function wheelDeltaDeg(prev: WheelSample, next: WheelSample): number {
  let diff = angleOf(next) - angleOf(prev);
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  const dx = next.x - prev.x;
  const onRim = radiusOf(next) > RIM_RADIUS_PX && Math.abs(diff) < RIM_MAX_DELTA_DEG;
  return onRim ? diff : dx * DRAG_X_FACTOR;
}

/** Acumula um deslocamento em passos inteiros de `unit`; o resto segue para o próximo movimento. */
export function accumulate(
  remainder: number,
  delta: number,
  unit: number,
): { steps: number; remainder: number } {
  const total = remainder + delta / unit;
  const steps = Math.trunc(total);
  return { steps, remainder: total - steps };
}
```

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): geometria da roda e do tambor (issue 166)`.

---

### Tarefa 5: Tap tempo (`tap.ts`) (G2)

**Files:**
- Create: `apps/web/src/metronome/tap.ts`
- Create: `apps/web/src/metronome/tap.test.ts`

- [ ] **Step 1: Teste**

```ts
// apps/web/src/metronome/tap.test.ts
import { describe, expect, it } from 'vitest';
import { addTap, tapBpm, TAP_KEEP, TAP_RESET_MS } from './tap';

describe('tap tempo', () => {
  it('keeps the last five taps and resets after a pause of more than 2 s', () => {
    expect(TAP_KEEP).toBe(5);
    expect(TAP_RESET_MS).toBe(2000);
    let taps: number[] = [];
    for (const t of [0, 500, 1000, 1500, 2000, 2500]) taps = addTap(taps, t);
    expect(taps).toEqual([500, 1000, 1500, 2000, 2500]);
    expect(addTap(taps, 5000)).toEqual([5000]);
  });

  it('gives the BPM by the average interval of the taps', () => {
    expect(tapBpm([0, 500, 1000])).toBe(120);
    expect(tapBpm([0, 500, 1000, 1400])).toBe(Math.round(60000 / ((1400 - 0) / 3)));
  });

  it('needs two taps and clamps to 40 to 240', () => {
    expect(tapBpm([0])).toBeNull();
    expect(tapBpm([0, 100])).toBe(240);
    expect(tapBpm([0, 2000])).toBe(40);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar**

```ts
// apps/web/src/metronome/tap.ts
import { clampBpm } from './pattern';

export const TAP_KEEP = 5;
export const TAP_RESET_MS = 2000;

/** Acrescenta um toque (ms). Mais de 2 s desde o último zera a sequência; guarda os últimos 5. */
export function addTap(taps: readonly number[], now: number): number[] {
  const last = taps[taps.length - 1];
  const fresh = last !== undefined && now - last > TAP_RESET_MS ? [] : [...taps];
  fresh.push(now);
  return fresh.slice(-TAP_KEEP);
}

/** BPM pela média dos intervalos entre os toques; null com menos de dois. */
export function tapBpm(taps: readonly number[]): number | null {
  if (taps.length < 2) return null;
  const first = taps[0] ?? 0;
  const last = taps[taps.length - 1] ?? first;
  const avgMs = (last - first) / (taps.length - 1);
  return clampBpm(60000 / avgMs);
}
```

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): tap tempo puro (issue 166)`.

---

### Tarefa 6: Presets (`presets.ts`) (G2)

**Files:**
- Create: `apps/web/src/metronome/presets.ts`
- Create: `apps/web/src/metronome/presets.test.ts`

- [ ] **Step 1: Teste**

```ts
// apps/web/src/metronome/presets.test.ts
import { describe, expect, it } from 'vitest';
import type { Pattern } from './pattern';
import {
  cleanPresetName,
  FACTORY_PRESETS,
  isPresetNameTaken,
  parsePersonalPresets,
  presetFromPattern,
  suggestPresetName,
} from './presets';

describe('presets', () => {
  it('has the four factory presets of the reference, with names in pt-BR', () => {
    expect(FACTORY_PRESETS.map((p) => p.name)).toEqual([
      'Padrão Estúdio',
      'Groove 5/8',
      'Valsa 3/4',
      'Progressivo 7/8',
    ]);
    expect(FACTORY_PRESETS[1]).toMatchObject({ bpm: 136, numerator: 5, denominator: 8, accents: [3, 1, 1, 2, 1] });
  });

  it('cleans names: spaces collapse, trims, 30 characters at most', () => {
    expect(cleanPresetName('  Culto   da noite ')).toBe('Culto da noite');
    expect(cleanPresetName('x'.repeat(40))).toHaveLength(30);
  });

  it('refuses a duplicate name, ignoring case and spacing, factory names included', () => {
    const mine = [{ ...FACTORY_PRESETS[0]!, name: 'Ensaio  Sábado' }];
    expect(isPresetNameTaken('ensaio sábado', mine)).toBe(true);
    expect(isPresetNameTaken('valsa 3/4', FACTORY_PRESETS)).toBe(true);
    expect(isPresetNameTaken('Ensaio', mine)).toBe(false);
    expect(isPresetNameTaken('   ', mine)).toBe(false);
  });

  it('reads only valid personal presets from storage', () => {
    expect(parsePersonalPresets(null)).toEqual([]);
    expect(parsePersonalPresets('não é json')).toEqual([]);
    const valid = { ...FACTORY_PRESETS[2]!, name: 'Minha' };
    const raw = JSON.stringify([valid, { name: 'quebrado' }, 7]);
    expect(parsePersonalPresets(raw)).toEqual([valid]);
  });

  it('takes a pattern into a preset and suggests the next free name', () => {
    const pattern: Pattern = {
      bpm: 90,
      numerator: 3,
      denominator: 4,
      accents: [3, 1, 2],
      subdivision: 'eighth',
    };
    expect(presetFromPattern('  Valsa  ', pattern)).toEqual({
      name: 'Valsa',
      bpm: 90,
      numerator: 3,
      denominator: 4,
      accents: [3, 1, 2],
      subdivision: 'eighth',
    });
    expect(suggestPresetName([])).toBe('Preset 1');
    expect(suggestPresetName([{ ...FACTORY_PRESETS[0]!, name: 'Preset 1' }])).toBe('Preset 2');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar**

```ts
// apps/web/src/metronome/presets.ts
import { type Accent, type Denominator, isDenominator, type Pattern, SUBDIVISIONS, type Subdivision } from './pattern';

export interface Preset {
  name: string;
  bpm: number;
  numerator: number;
  denominator: Denominator;
  accents: Accent[];
  subdivision: Subdivision;
}

/** Só no aparelho. Os presets da pessoa ficam aqui; os de fábrica não vão para o storage. */
export const PRESETS_KEY = 'cifras.metronome.presets.v1';
export const PRESET_NAME_MAX = 30;

export const FACTORY_PRESETS: readonly Preset[] = [
  { name: 'Padrão Estúdio', bpm: 120, numerator: 4, denominator: 4, accents: [3, 1, 1, 1], subdivision: 'quarter' },
  { name: 'Groove 5/8', bpm: 136, numerator: 5, denominator: 8, accents: [3, 1, 1, 2, 1], subdivision: 'quarter' },
  { name: 'Valsa 3/4', bpm: 108, numerator: 3, denominator: 4, accents: [3, 1, 1], subdivision: 'quarter' },
  { name: 'Progressivo 7/8', bpm: 148, numerator: 7, denominator: 8, accents: [3, 1, 2, 1, 2, 1, 1], subdivision: 'quarter' },
];

export function cleanPresetName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, PRESET_NAME_MAX);
}

function fold(name: string): string {
  return cleanPresetName(name).toLocaleLowerCase('pt-BR');
}

export function isPresetNameTaken(name: string, presets: readonly Preset[]): boolean {
  const key = fold(name);
  return key !== '' && presets.some((preset) => fold(preset.name) === key);
}

function isPreset(value: unknown): value is Preset {
  if (typeof value !== 'object' || value === null) return false;
  const p = value as Record<string, unknown>;
  return (
    typeof p.name === 'string' &&
    typeof p.bpm === 'number' &&
    typeof p.numerator === 'number' &&
    typeof p.denominator === 'number' &&
    isDenominator(p.denominator) &&
    Array.isArray(p.accents) &&
    typeof p.subdivision === 'string' &&
    (SUBDIVISIONS as readonly string[]).includes(p.subdivision)
  );
}

export function parsePersonalPresets(raw: string | null): Preset[] {
  if (raw === null) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPreset) : [];
  } catch {
    return [];
  }
}

export function presetFromPattern(
  name: string,
  pattern: Pattern,
): Preset {
  return {
    name: cleanPresetName(name),
    bpm: pattern.bpm,
    numerator: pattern.numerator,
    denominator: pattern.denominator,
    accents: [...pattern.accents],
    subdivision: pattern.subdivision,
  };
}

/** "Preset N" com o menor N livre entre todos os presets (de fábrica e da pessoa). */
export function suggestPresetName(all: readonly Preset[]): string {
  for (let n = all.length + 1; ; n += 1) {
    const name = `Preset ${n}`;
    if (!isPresetNameTaken(name, all)) return name;
  }
}
```

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): presets puros e validação (issue 166)`.

---

### Tarefa 7: Preferências e aba inicial da Banda (`prefs.ts`, `bandaTab.ts`) (G2)

**Files:**
- Create: `apps/web/src/metronome/prefs.ts`, `apps/web/src/metronome/prefs.test.ts`
- Create: `apps/web/src/banda/bandaTab.ts`, `apps/web/src/banda/bandaTab.test.ts`

- [ ] **Step 1: Testes**

```ts
// apps/web/src/metronome/prefs.test.ts
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_PREFS, PREFS_KEY, readPrefs, writePrefs } from './prefs';

const storageWith = (raw: string | null) => ({ getItem: vi.fn(() => raw), setItem: vi.fn() });

describe('metronome prefs', () => {
  it('defaults to wood, click and flash on, and stays on the device key', () => {
    expect(PREFS_KEY).toBe('cifras.metronome.prefs.v1');
    expect(readPrefs(undefined)).toEqual(DEFAULT_PREFS);
    expect(DEFAULT_PREFS).toEqual({ timbre: 'wood', tick: true, flash: true });
  });

  it('keeps the valid fields and falls back per field', () => {
    const raw = JSON.stringify({ timbre: 'drum', tick: false, flash: 'sim' });
    expect(readPrefs(storageWith(raw))).toEqual({ timbre: 'drum', tick: false, flash: true });
    expect(readPrefs(storageWith('{quebrado'))).toEqual(DEFAULT_PREFS);
  });

  it('writes the whole object', () => {
    const storage = storageWith(null);
    writePrefs(storage, { timbre: 'soft', tick: false, flash: false });
    expect(storage.setItem).toHaveBeenCalledWith(
      PREFS_KEY,
      JSON.stringify({ timbre: 'soft', tick: false, flash: false }),
    );
  });
});
```

```ts
// apps/web/src/banda/bandaTab.test.ts
import { describe, expect, it, vi } from 'vitest';
import { BANDA_TAB_KEY, initialBandaTab, readStoredTab, writeStoredTab } from './bandaTab';

describe('bandaTab', () => {
  it('opens the tab of what is playing', () => {
    expect(initialBandaTab({ padPlaying: true, metronomePlaying: false, stored: 'metronomo' })).toBe('pad');
    expect(initialBandaTab({ padPlaying: false, metronomePlaying: true, stored: 'pad' })).toBe('metronomo');
  });

  it('with both playing opens Metrônomo; with none, the last one used, and Pad the first time', () => {
    expect(initialBandaTab({ padPlaying: true, metronomePlaying: true, stored: 'pad' })).toBe('metronomo');
    expect(initialBandaTab({ padPlaying: false, metronomePlaying: false, stored: 'metronomo' })).toBe('metronomo');
    expect(initialBandaTab({ padPlaying: false, metronomePlaying: false, stored: null })).toBe('pad');
  });

  it('reads and writes the tab on its own key, ignoring junk', () => {
    expect(BANDA_TAB_KEY).toBe('cifras.banda.aba.v1');
    const storage = { getItem: vi.fn(() => 'lixo'), setItem: vi.fn() };
    expect(readStoredTab(storage)).toBeNull();
    expect(readStoredTab(undefined)).toBeNull();
    writeStoredTab(storage, 'metronomo');
    expect(storage.setItem).toHaveBeenCalledWith(BANDA_TAB_KEY, 'metronomo');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar**

```ts
// apps/web/src/metronome/prefs.ts
import type { Timbre } from './clickSpec';
import { TIMBRES } from './clickSpec';

export const PREFS_KEY = 'cifras.metronome.prefs.v1';

export interface MetronomePrefs {
  timbre: Timbre;
  /** Clique mecânico da roda giratória. */
  tick: boolean;
  /** "Piscar no tempo". Desligado: nenhuma luz pisca. */
  flash: boolean;
}

export const DEFAULT_PREFS: MetronomePrefs = { timbre: 'wood', tick: true, flash: true };

type Read = Pick<Storage, 'getItem'>;
type Write = Pick<Storage, 'setItem'>;

export function readPrefs(storage: Read | undefined): MetronomePrefs {
  let raw: unknown;
  try {
    raw = JSON.parse(storage?.getItem(PREFS_KEY) ?? 'null');
  } catch {
    raw = null;
  }
  if (typeof raw !== 'object' || raw === null) return { ...DEFAULT_PREFS };
  const p = raw as Record<string, unknown>;
  const timbre = TIMBRES.find((t) => t.id === p.timbre)?.id ?? DEFAULT_PREFS.timbre;
  return {
    timbre,
    tick: typeof p.tick === 'boolean' ? p.tick : DEFAULT_PREFS.tick,
    flash: typeof p.flash === 'boolean' ? p.flash : DEFAULT_PREFS.flash,
  };
}

export function writePrefs(storage: Write | undefined, prefs: MetronomePrefs): void {
  try {
    storage?.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // quota or private mode: the choice still applies, it just isn't remembered
  }
}
```

```ts
// apps/web/src/banda/bandaTab.ts
export type BandaTab = 'pad' | 'metronomo';

export const BANDA_TAB_KEY = 'cifras.banda.aba.v1';

type Read = Pick<Storage, 'getItem'>;
type Write = Pick<Storage, 'setItem'>;

export function readStoredTab(storage: Read | undefined): BandaTab | null {
  try {
    const raw = storage?.getItem(BANDA_TAB_KEY);
    return raw === 'pad' || raw === 'metronomo' ? raw : null;
  } catch {
    return null;
  }
}

export function writeStoredTab(storage: Write | undefined, tab: BandaTab): void {
  try {
    storage?.setItem(BANDA_TAB_KEY, tab);
  } catch {
    // storage blocked: the tab opens on Pad next time
  }
}

/** Aba inicial: com as duas tocando, Metrônomo; a que toca, se só uma; senão, a última usada; na primeira vez, Pad. */
export function initialBandaTab(input: {
  padPlaying: boolean;
  metronomePlaying: boolean;
  stored: BandaTab | null;
}): BandaTab {
  if (input.padPlaying && input.metronomePlaying) return 'metronomo';
  if (input.padPlaying !== input.metronomePlaying) return input.padPlaying ? 'pad' : 'metronomo';
  return input.stored ?? 'pad';
}
```

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(banda): preferências do metrônomo e aba inicial (issue 166)`.

---

### Tarefa 8: Origem do BPM e padrão montado (`tempoState.ts`) (G2)

**Files:**
- Create: `apps/web/src/metronome/tempoState.ts`
- Create: `apps/web/src/metronome/tempoState.test.ts`

- [ ] **Step 1: Teste**

```ts
// apps/web/src/metronome/tempoState.test.ts
import { describe, expect, it } from 'vitest';
import {
  activeBpm,
  buildPattern,
  DEFAULT_SHAPE,
  initialTempo,
  leftSong,
  origin,
  startedFrom,
  withFollow,
  withManualBpm,
  withReset,
  withTrack,
} from './tempoState';

const aurora = { songId: 's1', title: 'Aurora', bpm: 120 };

describe('tempo state', () => {
  it('starts following a cifra, with 100 BPM manual while there is none', () => {
    const s = initialTempo();
    expect(activeBpm(s)).toBe(100);
    expect(origin(s)).toBe('manual');
  });

  it('follows the cifra with BPM as soon as one is opened', () => {
    const s = withTrack(initialTempo(), aurora);
    expect(activeBpm(s)).toBe(120);
    expect(origin(s)).toBe('cifra');
  });

  it('a manual BPM leaves the cifra behind and keeps it when the song changes', () => {
    const manual = withManualBpm(withTrack(initialTempo(), aurora), 132);
    expect(origin(manual)).toBe('manual');
    expect(activeBpm(withTrack(manual, { songId: 's2', title: 'Brisa', bpm: 96 }))).toBe(132);
  });

  it('"Usar da cifra" brings the cifra back', () => {
    const manual = withManualBpm(withTrack(initialTempo(), aurora), 132);
    expect(activeBpm(withFollow(manual))).toBe(120);
  });

  it('losing the BPM of the followed cifra keeps the last value as manual, with no jump', () => {
    const lost = withTrack(withTrack(initialTempo(), aurora), null);
    expect(origin(lost)).toBe('manual');
    expect(activeBpm(lost)).toBe(120);
    expect(lost.track).toBeNull();
  });

  it('reset follows the cifra if there is one, else 100 manual', () => {
    expect(activeBpm(withReset(withManualBpm(initialTempo(), 60)))).toBe(100);
    expect(activeBpm(withReset(withManualBpm(withTrack(initialTempo(), aurora), 60)))).toBe(120);
  });

  it('stops only the followed cifra when another song opens or loses its BPM', () => {
    const playing = startedFrom(withTrack(initialTempo(), aurora));
    expect(leftSong(playing, { songId: 's1', bpm: 120 })).toBe(false);
    expect(leftSong(playing, { songId: 's2', bpm: 96 })).toBe(true);
    expect(leftSong(playing, { songId: 's2', bpm: undefined })).toBe(true);
    expect(leftSong(playing, { songId: 's1', bpm: 130 })).toBe(true);
    const manual = startedFrom(withManualBpm(withTrack(initialTempo(), aurora), 132));
    expect(leftSong(manual, { songId: 's2', bpm: 96 })).toBe(false);
    expect(leftSong(null, { songId: 's2', bpm: 96 })).toBe(false);
  });

  it('builds the pattern the engine plays from the BPM and the shape', () => {
    const pattern = buildPattern(withTrack(initialTempo(), aurora), DEFAULT_SHAPE);
    expect(pattern).toEqual({
      bpm: 120,
      numerator: 4,
      denominator: 4,
      accents: [3, 1, 1, 1],
      subdivision: 'quarter',
    });
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar**

```ts
// apps/web/src/metronome/tempoState.ts
/** Origem do BPM (seguir a cifra ou manual) e padrão montado. Puro: sem React e sem Web Audio. */
import { type Accent, type Denominator, DEFAULT_MANUAL_BPM, clampBpm, type Pattern, type Subdivision } from './pattern';

export interface TrackInfo {
  songId: string;
  title: string;
  bpm: number;
}

export interface TempoState {
  /** Segue a cifra aberta com BPM (quando houver). */
  follow: boolean;
  track: TrackInfo | null;
  manualBpm: number;
}

export type Shape = Omit<Pattern, 'bpm'>;

export const DEFAULT_SHAPE: Shape = {
  numerator: 4,
  denominator: 4,
  accents: [3, 1, 1, 1] as Accent[],
  subdivision: 'quarter' as Subdivision,
};

export function initialTempo(): TempoState {
  return { follow: true, track: null, manualBpm: DEFAULT_MANUAL_BPM };
}

export function activeBpm(s: TempoState): number {
  return s.follow && s.track ? s.track.bpm : s.manualBpm;
}

export function origin(s: TempoState): 'cifra' | 'manual' {
  return s.follow && s.track ? 'cifra' : 'manual';
}

/** A cifra aberta com BPM informa a música. Sem BPM (`null`), quem seguia passa a manual com o último BPM. */
export function withTrack(s: TempoState, track: TrackInfo | null): TempoState {
  if (track) return { ...s, track };
  if (s.track === null || !s.follow) return { ...s, track: null };
  return { follow: false, track: null, manualBpm: s.track.bpm };
}

/** Ajuste manual (roda, teclado, Tap, −1/+1, predefinido): a origem vira manual. */
export function withManualBpm(s: TempoState, bpm: number): TempoState {
  return { ...s, follow: false, manualBpm: clampBpm(bpm) };
}

/** "Usar da cifra": volta a seguir a cifra aberta com BPM. */
export function withFollow(s: TempoState): TempoState {
  return { ...s, follow: true };
}

/** Reset: segue a cifra se houver; senão o padrão manual. */
export function withReset(s: TempoState): TempoState {
  return { ...s, follow: true, manualBpm: DEFAULT_MANUAL_BPM };
}

export interface Started {
  follow: boolean;
  songId: string | null;
  bpm: number;
}

export function startedFrom(s: TempoState): Started {
  return s.follow && s.track
    ? { follow: true, songId: s.track.songId, bpm: s.track.bpm }
    : { follow: false, songId: null, bpm: s.manualBpm };
}

/** Para quando a cifra seguida foi trocada (outra, com ou sem BPM) ou teve o BPM mudado. Manual não para. */
export function leftSong(
  started: Started | null,
  opened: { songId: string; bpm: number | undefined },
): boolean {
  if (!started || !started.follow) return false;
  return opened.songId !== started.songId || opened.bpm !== started.bpm;
}

export function buildPattern(s: TempoState, shape: Shape): Pattern {
  return {
    bpm: activeBpm(s),
    numerator: shape.numerator,
    denominator: shape.denominator as Denominator,
    accents: shape.accents,
    subdivision: shape.subdivision,
  };
}
```

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): origem do BPM e padrão montado (issue 166)`.

---

### Tarefa 9: Motor do clique (`metronomeEngine.ts`) (G3)

**Files:**
- Rewrite: `apps/web/src/metronome/metronomeEngine.ts`
- Rewrite: `apps/web/src/metronome/metronomeEngine.test.ts`

Mantém `trackGain`, `FADE`, `TICK_MS`, `GIVE_UP_MS` e a lógica de `resume`/`GIVE_UP` do motor atual (sem mudança de comportamento de ciclo de vida). Muda o clique (tabela `clickSpec`), o padrão (`Pattern`) e adiciona `update`, `setTimbre`, `playDetent`.

- [ ] **Step 1: Testes (principais; o restante do arquivo antigo que não muda é preservado)**

```ts
// apps/web/src/metronome/metronomeEngine.test.ts (trechos novos; manter os testes de ciclo de vida)
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeAudioContext, type FakeGainNode } from '../pad/testing/fakeAudio';
import type { Pattern } from './pattern';
import { createMetronomeEngine, FADE } from './metronomeEngine';

const P = (over: Partial<Pattern> = {}): Pattern => ({
  bpm: 120, numerator: 4, denominator: 4, accents: [3, 1, 1, 1], subdivision: 'quarter', ...over,
});
const masterOf = (fake: FakeAudioContext): FakeGainNode => {
  const master = fake.gains[0];
  if (!master) throw new Error('no master gain');
  return master;
};
function run(fake: FakeAudioContext, seconds: number): void {
  const steps = Math.round(seconds / 0.025);
  for (let i = 0; i < steps; i += 1) {
    fake.advanceBy(0.025);
    vi.advanceTimersByTime(25);
  }
}

describe('metronomeEngine (pattern)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('clicks at the anchor, accent (wood, forte) on tempo 1 and normal (wood, normal) after', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    const anchor = engine.start(P(), 0.05);
    expect(anchor).toEqual({ start: 0.05, pattern: P() });
    run(fake, 1.1);
    const first = fake.oscillators.slice(0, 3);
    expect(first.map((o) => Math.round((o.startedAt ?? -1) * 1000) / 1000)).toEqual([0.05, 0.55, 1.05]);
    expect(first.map((o) => o.frequency.value)).toEqual([1380, 820, 820]);
    engine.dispose();
  });

  it('adds the subdivision clicks at the subdivision offsets, at the subdivision pitch', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(P({ subdivision: 'eighth' }), 0);
    run(fake, 0.6);
    const times = fake.oscillators.map((o) => Math.round((o.startedAt ?? -1) * 100) / 100);
    expect(times.slice(0, 4)).toEqual([0, 0.25, 0.5, 0.75]);
    expect(fake.oscillators[1]?.frequency.value).toBe(580);
    engine.dispose();
  });

  it('muted tempo 1 gives no main click; its subdivisions still sound', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(P({ accents: [0, 1, 1, 1], subdivision: 'eighth' }), 0);
    run(fake, 0.3);
    expect(fake.oscillators.map((o) => o.frequency.value)).toEqual([580]);
    engine.dispose();
  });

  it('update changes tempo without stopping, keeping the next tempo at the same instant', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(P(), 0);
    run(fake, 0.6);
    const anchor = engine.update(P({ bpm: 60 }));
    expect(anchor).not.toBeNull();
    run(fake, 2.5); // 0.6 s + 2.5 s = 3.1 s: the tempo at 3.0 s is scheduled too
    const times = fake.oscillators.map((o) => Math.round((o.startedAt ?? -1) * 100) / 100);
    expect(times).toEqual([0, 0.5, 1, 2, 3]);
    engine.dispose();
  });

  it('update returns null when the engine is not playing', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    expect(engine.update(P())).toBeNull();
    engine.dispose();
  });

  it('the detent is a short triangle blip, only while playing', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.playDetent();
    expect(fake.oscillators).toHaveLength(0);
    engine.start(P(), 0);
    engine.playDetent();
    const blip = fake.oscillators.at(-1);
    expect(blip?.type).toBe('triangle');
    expect(blip?.frequency.value).toBe(1850);
    engine.dispose();
  });

  it('switches the timbre for the next clicks', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.setTimbre('digital');
    engine.start(P(), 0);
    run(fake, 0.1);
    expect(fake.oscillators[0]?.type).toBe('square');
    expect(fake.oscillators[0]?.frequency.value).toBe(1760);
    engine.dispose();
  });

  it('stop fades out over the fade time, without a cut', () => {
    const fake = new FakeAudioContext();
    const engine = createMetronomeEngine({ ctx: fake.asContext() });
    engine.start(P(), 0);
    run(fake, 0.2);
    engine.stop();
    expect(masterOf(fake).gain.valueAt(fake.currentTime + FADE.outSec)).toBeCloseTo(0, 5);
    engine.dispose();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar (núcleo; manter `trackGain`, `resume`/`GIVE_UP`, `visibilitychange` e `dispose` do arquivo atual)**

```ts
// apps/web/src/metronome/metronomeEngine.ts (núcleo novo)
import { GainSchedule } from '../pad/padGainModel';
import { type ClickSpec, clickSpec, DETENT, type Timbre } from './clickSpec';
import { type Anchor, createBeatScheduler, LOOKAHEAD_SEC, type BeatScheduler, tempoPeriod, type Tempo } from './beats';
import { type Pattern, subdivisionSteps } from './pattern';

export const FADE = { inSec: 0.05, outSec: 0.08, volumeSec: 0.03 };
export const TICK_MS = 25;
export const GIVE_UP_MS = 3000;

export interface MetronomeEngine {
  start(pattern: Pattern, startTime: number): Anchor;
  /** Muda o padrão ao vivo. Devolve a âncora nova; `null` se não está tocando. */
  update(pattern: Pattern): Anchor | null;
  setVolume(volume: number): void;
  setTimbre(timbre: Timbre): void;
  playDetent(): void;
  stop(): void;
  dispose(): void;
}

export interface MetronomeEngineDeps {
  ctx: AudioContext;
  onGiveUp?: () => void;
}

// trackGain(...) e clamp01: iguais ao arquivo atual.

export function createMetronomeEngine({ ctx, onGiveUp }: MetronomeEngineDeps): MetronomeEngine {
  const master = ctx.createGain();
  master.connect(ctx.destination);
  const masterAuto = trackGain(master.gain, 1);

  let volumeSquared = 1;
  let timbre: Timbre = 'wood';
  let running = false;
  let disposed = false;
  let scheduler: BeatScheduler | null = null;
  let tickTimer: ReturnType<typeof setTimeout> | null = null;
  let giveUpTimer: ReturnType<typeof setTimeout> | null = null;

  /** Um clique: onda do timbre, ataque de 2 ms e queda até `decay`, com a frequência descendo. */
  function click(time: number, spec: ClickSpec): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = spec.wave;
    osc.frequency.setValueAtTime(spec.freq, time);
    osc.frequency.exponentialRampToValueAtTime(Math.max(55, spec.freq * 0.42), time + spec.decay);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(spec.peak, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + spec.decay);
    osc.connect(gain);
    gain.connect(master);
    osc.start(time);
    osc.stop(time + spec.decay + 0.006);
  }

  function scheduleTempo(tempo: Tempo, pattern: Pattern): void {
    const period = tempoPeriod(pattern.bpm, pattern.denominator);
    for (const step of subdivisionSteps(pattern.subdivision)) {
      const time = tempo.time + step.offset * period;
      if (!step.main) click(time, clickSpec(timbre, tempo.accent, true));
      else if (tempo.accent !== 0) click(time, clickSpec(timbre, tempo.accent, false));
    }
  }

  function tick(): void {
    tickTimer = null;
    if (!running || !scheduler) return;
    const now = ctx.currentTime;
    const pattern = scheduler.anchor().pattern;
    for (const tempo of scheduler.takeUntil(now + LOOKAHEAD_SEC, now)) scheduleTempo(tempo, pattern);
    tickTimer = setTimeout(tick, TICK_MS);
  }

  // clearTimers, clearGiveUp, pageHidden, ensureRunning, onStateChange, onVisibilityChange:
  // iguais ao arquivo atual (ciclo de vida, resume e GIVE_UP_MS).

  return {
    start(pattern, startTime) {
      if (disposed) return { start: startTime, pattern };
      clearTimers();
      const now = ctx.currentTime;
      masterAuto.pin(now);
      masterAuto.setValueAtTime(0, now);
      masterAuto.linearRampToValueAtTime(volumeSquared, now + FADE.inSec);
      scheduler = createBeatScheduler(startTime, pattern);
      running = true;
      ensureRunning();
      tick();
      return scheduler.anchor();
    },
    update(pattern) {
      if (!scheduler || !running || disposed) return null;
      return scheduler.retime(pattern);
    },
    setVolume(volume) {
      volumeSquared = clamp01(volume) ** 2;
      if (!running || disposed) return;
      const now = ctx.currentTime;
      masterAuto.pin(now);
      masterAuto.linearRampToValueAtTime(volumeSquared, now + FADE.volumeSec);
    },
    setTimbre(next) {
      timbre = next;
    },
    playDetent() {
      if (!running || disposed) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = DETENT.wave;
      osc.frequency.setValueAtTime(DETENT.fromHz, now);
      osc.frequency.exponentialRampToValueAtTime(DETENT.toHz, now + DETENT.decaySec);
      gain.gain.setValueAtTime(DETENT.peak, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + DETENT.decaySec);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + DETENT.decaySec + 0.001);
    },
    stop() {
      if (!running) return;
      running = false;
      clearTimers();
      scheduler = null;
      const now = ctx.currentTime;
      masterAuto.pin(now);
      masterAuto.linearRampToValueAtTime(0, now + FADE.outSec);
    },
    dispose() {
      // igual ao arquivo atual
    },
  };
}
```

Nota para quem implementa: o `ensureRunning` e as funções de ciclo de vida já existem no arquivo atual; só o `click`, `scheduleTempo`, `tick` e a API nova mudam. `CLICK`, `accentHz` e `beatHz` saem do arquivo: os testes antigos que liam `1500`/`1000` são reescritos acima.

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): motor com padrão, ao vivo, timbres e clique mecânico (issue 166)`.

---

### Tarefa 10: Luz da cifra e da Banda, e preferência de movimento (G3)

**Files:**
- Rewrite: `apps/web/src/metronome/useBeatLight.ts`, `apps/web/src/metronome/useBeatLight.test.tsx`
- Create: `apps/web/src/metronome/useReducedMotion.ts`, `apps/web/src/metronome/useReducedMotion.test.ts`

- [ ] **Step 1: Testes**

```ts
// apps/web/src/metronome/useReducedMotion.test.ts
import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useReducedMotion } from './useReducedMotion';

describe('useReducedMotion', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is false without matchMedia (jsdom) and follows the query when there is one', () => {
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
    vi.stubGlobal('matchMedia', (q: string) => ({
      matches: q === '(prefers-reduced-motion: reduce)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    const { result: on } = renderHook(() => useReducedMotion());
    expect(on.current).toBe(true);
  });
});
```

```tsx
// apps/web/src/metronome/useBeatLight.test.tsx (casos novos)
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useBeatLight } from './useBeatLight';
import type { Anchor } from './beats';

const anchor: Anchor = {
  start: 0,
  pattern: { bpm: 120, numerator: 4, denominator: 4, accents: [3, 1, 1, 1], subdivision: 'quarter' },
};

describe('useBeatLight (issue 166)', () => {
  // rAF controlado pelo teste: `frame()` executa o próximo quadro.
  let frame: (() => void) | null = null;
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
      frame = cb;
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('writes the flash level on each frame when flashing is enabled', () => {
    const light = { current: document.createElement('span') };
    let t = 0;
    renderHook(() => useBeatLight({ anchor, active: true, enabled: true, now: () => t, light }));
    t = 0;
    frame?.();
    expect(Number(light.current.style.opacity)).toBeCloseTo(1);
    t = 0.2;
    frame?.();
    expect(Number(light.current.style.opacity)).toBe(0);
  });

  it('leaves the light at rest when flashing is disabled (flash off or reduced motion)', () => {
    const light = { current: document.createElement('span') };
    renderHook(() =>
      useBeatLight({ anchor, active: true, enabled: false, now: () => 0, light }),
    );
    expect(light.current.style.opacity).toBe('');
  });

  it('marks the current block in the beats container (no flash, only a marker)', () => {
    const beats = { current: document.createElement('div') };
    for (let i = 0; i < 4; i += 1) beats.current.appendChild(document.createElement('span'));
    renderHook(() =>
      useBeatLight({
        anchor,
        active: true,
        enabled: false,
        now: () => 0.6,
        light: { current: null },
        beats,
        markChildren: true,
      }),
    );
    frame?.();
    expect(beats.current.children[1]?.getAttribute('data-current')).toBe('true');
    expect(beats.current.children[0]?.getAttribute('data-current')).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar**

```ts
// apps/web/src/metronome/useReducedMotion.ts
import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

function query(): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(QUERY)
    : null;
}

/** `prefers-reduced-motion: reduce`. Sem matchMedia (testes), vale `false`. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => query()?.matches ?? false);
  useEffect(() => {
    const mq = query();
    if (!mq) return;
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}
```

```ts
// apps/web/src/metronome/useBeatLight.ts
import { useEffect, type RefObject } from 'react';
import { type Anchor, flashLevel, tempoIndexAt } from './beats';

export interface UseBeatLightOptions {
  anchor: Anchor | null;
  /** Tocando (a luz só anda com o clique ligado). */
  active: boolean;
  /** Piscar: "Piscar no tempo" ligado e sem reduzir movimento. Desligado, a luz fica em repouso. */
  enabled: boolean;
  /** Relógio do AudioContext, no mesmo eixo de `anchor.start`. */
  now: () => number;
  light: RefObject<HTMLElement | null>;
  /** Opcional: recebe `data-beat` (tempo no compasso) e, com `markChildren`, `data-current` no filho atual. Não pisca. */
  beats?: RefObject<HTMLElement | null>;
  markChildren?: boolean;
}

/** Atualiza luz e marcadores a cada quadro, direto no DOM (sem re-render a 60 fps). */
export function useBeatLight({ anchor, active, enabled, now, light, beats, markChildren }: UseBeatLightOptions): void {
  useEffect(() => {
    if (!active || anchor === null) return;
    const lightEl = light.current;
    const beatsEl = beats?.current ?? null;
    let frame = 0;

    const paint = () => {
      const t = now();
      if (lightEl && enabled) lightEl.style.opacity = String(flashLevel(anchor, t));
      const index = tempoIndexAt(anchor, t);
      if (beatsEl && index >= 0) {
        const beatInBar = index % anchor.pattern.numerator;
        beatsEl.dataset.beat = String(beatInBar);
        if (markChildren) {
          Array.from(beatsEl.children).forEach((child, i) => {
            if (i === beatInBar) child.setAttribute('data-current', 'true');
            else child.removeAttribute('data-current');
          });
        }
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);

    return () => {
      cancelAnimationFrame(frame);
      if (lightEl) lightEl.style.opacity = '';
      if (beatsEl) {
        delete beatsEl.dataset.beat;
        Array.from(beatsEl.children).forEach((child) => child.removeAttribute('data-current'));
      }
    };
  }, [active, anchor, enabled, now, light, beats, markChildren]);
}
```

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): luz com limite de piscar e preferência de movimento (issue 166)`.

---

### Tarefa 11: Hook do motor (`useMetronome.ts`) (G4)

**Files:**
- Rewrite: `apps/web/src/metronome/useMetronome.ts`
- Rewrite: `apps/web/src/metronome/useMetronome.test.tsx`

Mantém: criação do contexto dentro do toque, `requestPlaybackAudioSession`, `release`, `fail`, `stop` com `RELEASE_DELAY_MS`, `onGiveUp`, `useWakeLock`, `readMetronomeVolume`, `METRONOME_VOLUME_KEY`, `METRONOME_ERROR`, `START_DELAY_SEC`, `DEFAULT_VOLUME = 0.6`. Muda: o padrão entra no `toggle(pattern)`, a âncora sai no estado, e há `update`, `setMuted` e `setTimbre`.

- [ ] **Step 1: Testes (casos novos; os antigos de criação do contexto e volume seguem com `toggle(P120)` no lugar de `toggle()`)**

```tsx
// casos novos em apps/web/src/metronome/useMetronome.test.tsx
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FakeAudioContext } from '../pad/testing/fakeAudio';
import type { Pattern } from './pattern';
import { useMetronome, METRONOME_VOLUME_KEY } from './useMetronome';

const P120: Pattern = { bpm: 120, numerator: 4, denominator: 4, accents: [3, 1, 1, 1], subdivision: 'quarter' };
const fakeEngine = () => ({
  start: vi.fn((p: Pattern, at: number) => ({ start: at, pattern: p })),
  update: vi.fn((p: Pattern) => ({ start: 0.05, pattern: p })),
  setVolume: vi.fn(),
  setTimbre: vi.fn(),
  playDetent: vi.fn(),
  stop: vi.fn(),
  dispose: vi.fn(),
});

describe('useMetronome (pattern)', () => {
  it('starts with the pattern given to toggle and exposes the anchor', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));
    expect(engine.start).toHaveBeenCalledWith(P120, 0.05);
    expect(result.current.anchor).toEqual({ start: 0.05, pattern: P120 });
  });

  it('update changes the pattern live and refreshes the anchor', async () => {
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.toggle(P120));
    await waitFor(() => expect(result.current.status).toBe('playing'));
    const next = { ...P120, bpm: 90 };
    act(() => result.current.update(next));
    expect(engine.update).toHaveBeenCalledWith(next);
    expect(result.current.anchor?.pattern.bpm).toBe(90);
  });

  it('mute sets the engine to 0 and keeps the saved volume', async () => {
    const storage = { getItem: vi.fn(() => '0.4'), setItem: vi.fn() };
    const fake = new FakeAudioContext();
    const engine = fakeEngine();
    const { result } = renderHook(() =>
      useMetronome({
        timbre: 'wood',
        storage,
        createContext: () => fake.asContext(),
        loadEngine: () => Promise.resolve({ createMetronomeEngine: () => engine }),
      }),
    );
    act(() => result.current.setMuted(true));
    expect(result.current.muted).toBe(true);
    expect(result.current.volume).toBeCloseTo(0.4);
    expect(storage.setItem).not.toHaveBeenCalledWith(METRONOME_VOLUME_KEY, '0');
  });
});
```

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar (esqueleto; o restante é o hook atual com as mudanças listadas)**

```ts
// apps/web/src/metronome/useMetronome.ts (pontos novos)
import type { Timbre } from './clickSpec';
import type { Anchor } from './beats';
import type { Pattern } from './pattern';

export interface UseMetronomeOptions {
  timbre: Timbre;
  storage?: Pick<Storage, 'getItem' | 'setItem'>;
  createContext?: () => AudioContext;
  loadEngine?: () => Promise<{ createMetronomeEngine: typeof createMetronomeEngine }>;
}

export interface UseMetronome {
  status: MetronomeStatus;
  /** Âncora da luz e dos tempos (relógio do AudioContext). `null` quando não toca. */
  anchor: Anchor | null;
  volume: number;
  muted: boolean;
  now: () => number;
  /** Liga com o padrão dado (síncrono até criar o AudioContext) ou para se já toca. */
  toggle: (pattern: Pattern) => void;
  /** Muda o padrão tocando, sem parar. Não faz nada se não toca. */
  update: (pattern: Pattern) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setTimbre: (timbre: Timbre) => void;
  playDetent: () => void;
  stop: () => void;
}
```

Regras do hook:
- `toggle(pattern)`: `patternRef` recebe o padrão e o motor é criado com `engine.start(pattern, at)`; `setAnchor(result)`. `createContext` continua chamado **dentro** do toque.
- `update(pattern)`: `const a = engineRef.current?.update(pattern); if (a) setAnchor(a);`.
- `setMuted(m)`: `mutedRef.current = m; setMutedState(m); engineRef.current?.setVolume(m ? 0 : volumeRef.current)`. Não grava no storage.
- `setVolume(v)`: como hoje (persiste o valor bruto; aplica `muted ? 0 : v`).
- `setTimbre(t)`: `timbreRef.current = t; engineRef.current?.setTimbre(t)`. O motor novo recebe `timbreRef.current` logo após `create`.
- `playDetent()`: `engineRef.current?.playDetent()`.
- `stop()`: como hoje e `setAnchor(null)`.
- `release()` e `fail()` zeram `anchor`.

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): hook com padrão, ao vivo e mudo (issue 166)`.

---

### Tarefa 12: Provider e contexto (G4)

**Files:**
- Rewrite: `apps/web/src/metronome/MetronomeContext.ts`
- Rewrite: `apps/web/src/metronome/MetronomeProvider.tsx`
- Rewrite: `apps/web/src/metronome/MetronomeProvider.test.tsx`

- [ ] **Step 1: Testes (os casos a cobrir; escrever um `it` por linha)**

- `toggle plays the manual 100 BPM with no cifra` → `status` vai a `playing`, `pattern.bpm === 100`.
- `toggleFromSong starts following the cifra and marks playingSongId`.
- `a manual BPM survives opening another cifra` (origem manual não para).
- `opening another cifra stops the followed clique` (usa `setTrack`/`openSong`).
- `opening a cifra without BPM stops the followed clique and keeps its BPM as the track`.
- `followTrack ("Usar da cifra") brings the cifra BPM back and keeps playing`.
- `setBpm while playing updates the engine and keeps playing`.
- `reset stops and goes back to 4/4, accents default, quarter and the cifra or 100 BPM`.
- `applyPreset sets the BPM, the meter and the subdivision`.
- `setPrefs with timbre calls setTimbre; tick false makes playDetent a no-op`.
- `renders without a provider as null` (o contexto é `null` fora do provider).

- [ ] **Step 2: Rodar e ver falhar.**

- [ ] **Step 3: Implementar (contexto e provider)**

```ts
// apps/web/src/metronome/MetronomeContext.ts
import { createContext, useContext } from 'react';
import type { Anchor } from './beats';
import type { Pattern, Denominator, Subdivision } from './pattern';
import type { MetronomePrefs } from './prefs';
import type { Preset } from './presets';
import type { MetronomeStatus } from './useMetronome';
import type { TrackInfo } from './tempoState';

export type { TrackInfo } from './tempoState';
/** Compatibilidade com a #160 (mesmo tipo). */
export type MetronomeTrack = TrackInfo;

export interface MetronomeContextValue {
  status: MetronomeStatus;
  anchor: Anchor | null;
  pattern: Pattern;
  origin: 'cifra' | 'manual';
  track: TrackInfo | null;
  /** Música cuja cifra ligou o clique (luz da cifra). `null` se ligado pela Banda ou parado. */
  playingSongId: string | null;
  manualBpm: number;
  volume: number;
  muted: boolean;
  prefs: MetronomePrefs;
  now: () => number;
  /** Liga/para com o padrão atual (Banda). */
  toggle: () => void;
  /** Cifra: segue a cifra e liga/para. */
  toggleFromSong: (track: TrackInfo) => void;
  /** Cifra aberta: informa a música atual (não liga). */
  setTrack: (track: TrackInfo) => void;
  /** Cifra aberta com BPM (`undefined`: sem BPM). Para se o clique segue outra música. */
  openSong: (songId: string, bpm: number | undefined) => void;
  setBpm: (bpm: number) => void;
  followTrack: () => void;
  setNumerator: (numerator: number) => void;
  setDenominator: (denominator: Denominator) => void;
  cycleAccent: (index: number) => void;
  setSubdivision: (subdivision: Subdivision) => void;
  applyPreset: (preset: Preset) => void;
  reset: () => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setPrefs: (patch: Partial<MetronomePrefs>) => void;
  playDetent: () => void;
  /** Blocos de acento do padrão atual (para o painel e as folhas). */
  accents: readonly number[];
}

export const MetronomeContext = createContext<MetronomeContextValue | null>(null);

/** Null fora do provider (como `usePad`). */
export function useMetronomeContext(): MetronomeContextValue | null {
  return useContext(MetronomeContext);
}
```

Regras do provider (`MetronomeProvider.tsx`):
- Estado: `tempo` (`TempoState`), `shape` (`Shape`), `prefs`, `started` (`Started | null`). Refs espelham o estado: `tempoRef`, `shapeRef`, `startedRef`. Um `commit(t, s)` atualiza refs e estado juntos (lido de forma síncrona pelos toques).
- `pattern()` = `buildPattern(tempoRef.current, shapeRef.current)`.
- `applyLive(t, s)`: `commit(t, s)`; se o status é `playing`, `metronome.update(buildPattern(t, s))`.
- `stopIfLeft(songId, bpm)`: se `leftSong(startedRef.current, {songId, bpm})`, zera `startedRef` e `started`, chama `metronome.stop()`.
- `setTrack(track)`: `stopIfLeft(track.songId, track.bpm)`; se o track mudou, `applyLive(withTrack(tempoRef.current, track), shapeRef.current)`.
- `openSong(songId, bpm)`: `stopIfLeft(songId, bpm)`; se `bpm === undefined` e o track é a mesma música, `applyLive(withTrack(tempo, null), shape)`.
- `toggle()`: se `status` é `playing` ou `loading`: zera `started` e `metronome.stop()`; senão `startedRef = startedFrom(tempoRef.current)`, `setStarted`, `metronome.toggle(pattern())`.
- `toggleFromSong(track)`: se tocando, mesmo que `toggle` com `stop`; senão `t = withFollow(withTrack(tempoRef.current, track))`, `commit(t, shapeRef.current)`, `startedRef = startedFrom(t)`, `metronome.toggle(buildPattern(t, shapeRef.current))`.
- `setBpm(bpm)`: `applyLive(withManualBpm(...), shape)`; se `startedRef.current`, `startedRef = startedFrom(t)` (vira manual, não para ao trocar de cifra).
- `followTrack()`: `t = withFollow(tempo)`; `applyLive(t, shape)`; se tocando, `startedRef = startedFrom(t)`.
- `setNumerator(n)`: `shape' = {...shape, numerator: n, accents: resizeAccents(shape.accents, n)}`, `applyLive`.
- `setDenominator(d)`: `shape' = {...shape, denominator: d}`, `applyLive`.
- `cycleAccent(i)`: `accents[i] = cycleAccent(accents[i])`, `applyLive`.
- `setSubdivision(s)`: `applyLive`.
- `applyPreset(p)`: `t = withManualBpm(tempo, p.bpm)`; `s = { numerator: p.numerator, denominator: p.denominator, accents: [...p.accents], subdivision: p.subdivision }`; `applyLive(t, s)`; sincroniza `startedRef` como em `setBpm`.
- `reset()`: `halt()` (zera started) e `metronome.stop()`; `commit(withReset(tempo), DEFAULT_SHAPE)` (sem `applyLive`: o motor já parou).
- `setVolume(v)`: `metronome.setVolume(v)`. `setMuted(m)`: `metronome.setMuted(m)`.
- `setPrefs(patch)`: `p' = {...prefs, ...patch}`; `setPrefsState(p')`; `writePrefs(storage, p')`; se `patch.timbre`, `metronome.setTimbre(p'.timbre)`.
- `playDetent()`: se `prefs.tick`, `metronome.playDetent()`.
- Efeito: `if (status === 'error') { startedRef.current = null; setStarted(null) }` (como hoje).
- `playingSongId = status === 'playing' && started?.follow ? started.songId : null`.
- `storage = localStorageOrUndefined(window)` (de `pwa/installPolicy.ts`), passado ao hook e a `readPrefs`/`writePrefs`.
- O `value` vai num `useMemo` com todas as dependências.

- [ ] **Step 4: Rodar e ver passar.** Commit: `feat(metronome): provider com origem, padrão e presets (issue 166)`.

---

### Tarefa 13: Blocos de acento (`AccentBlocks.tsx`) (G5)

**Files:**
- Create: `apps/web/src/metronome/AccentBlocks.tsx`, `apps/web/src/metronome/AccentBlocks.test.tsx`

Props: `{ accents: readonly Accent[]; onCycle(index: number): void; beatsRef?: RefObject<HTMLDivElement | null>; label?: string }`.

Renderiza `<div role="group" aria-label={label ?? 'Acentos do compasso'} ref={beatsRef} className="met-blocks">` com um `<button type="button" className="met-block is-{forte|medio|normal|mudo}" aria-label="Tempo N: forte. Toque para mudar">`, uma por acento. O texto visível é o número do tempo (1, 2, …); o contorno `[data-current='true']` é marcado por `useBeatLight` (`markChildren`), sem variação de luminosidade. Nomes: 3 forte, 2 médio, 1 normal, 0 mudo. Alvo mínimo 44 px. Os blocos quebram linha (`flex-wrap`) para 16 tempos.

Testes: renderiza N botões; o aria-label muda com o acento; clicar chama `onCycle(index)`; o grupo tem o rótulo dado; sem `beatsRef` não quebra.

---

### Tarefa 14: Roda giratória (`BpmWheel.tsx`) (G5)

**Files:**
- Create: `apps/web/src/metronome/BpmWheel.tsx`, `apps/web/src/metronome/BpmWheel.test.tsx`

Props: `{ bpm: number; onChange(next: number): void; onDetent?(): void }`.

- Elemento externo: `<div role="slider" aria-label="Ajustar o BPM" aria-valuemin={40} aria-valuemax={240} aria-valuenow={bpm} aria-valuetext={`${bpm} BPM`} tabIndex={0} className="met-wheel" />` com `touch-action: none` (no CSS).
- Rotor interno com `ref`; `style.transform = rotate(${deg}deg)` atualizado por ref (sem state a cada toque). Ticks em SVG com `stroke="currentColor"` (sem hex).
- Pointer: `onPointerDown` guarda `{ x, y }` e o ângulo via `WheelSample` (centro = `getBoundingClientRect()`), chama `setPointerCapture`. `onPointerMove` calcula `wheelDeltaDeg(prev, next)`, soma em `accumulate(remainder, delta, DEG_PER_BPM_STEP)`, e para cada passo inteiro chama `onChange(clampBpm(bpmRef.current + steps))` (lê `bpmRef`, não a prop, para não ficar com valor velho no mesmo gesto) e `onDetent?.()`. `onPointerUp` e `onPointerCancel` zeram o gesto.
- Teclado: `ArrowRight` / `ArrowUp` +1 (Shift +10); `ArrowLeft` / `ArrowDown` −1 (Shift −10). `preventDefault`. `onChange` com `clampBpm`. Não há roda do mouse.
- Os botões −1 e +1 ficam fora deste componente, na linha do painel (T21), com 44 px e `aria-label` "Diminuir 1 BPM" e "Aumentar 1 BPM".

Testes: teclado ±1 e ±10 com Shift; limite em 40 e 240; `aria-valuenow` e `aria-valuetext`. Gesto de ponteiro não é testado em jsdom (`PointerEvent` ausente): a matemática está coberta pela Tarefa 4.

---

### Tarefa 15: Folha do BPM (teclado numérico) (`MetronomeBpmSheet.tsx`) (G5)

**Files:**
- Create: `apps/web/src/metronome/MetronomeBpmSheet.tsx`, `apps/web/src/metronome/MetronomeBpmSheet.test.tsx`

Props: `{ open: boolean; bpm: number; onConfirm(bpm: number): void; onClose(): void }`. Segue `viewer/BpmSheet.tsx` (estrutura de `.sheet` com `role="dialog"`, `aria-label="Digitar o BPM"`).

- Visor: `bpm` inicial; teclas `1`…`9`, `0`, e `Apagar` (`aria-label="Apagar"`). Máximo 3 dígitos. Sem vírgula.
- Texto de apoio "Digite entre 40 e 240 BPM".
- `Confirmar`: converte; se fora de 40–240, mostra "Use um valor de 40 a 240." (`role="alert"`) e não fecha. Válido: `onConfirm(n)` e fecha.
- `Cancelar` fecha sem salvar. Esc fecha.

Testes: digita 1,3,2 e confirma → `onConfirm(132)`; 300 mostra a mensagem e não confirma; Apagar; Cancelar.

---

### Tarefa 16: Folha Subdivisão (`SubdivisionSheet.tsx`) (G5)

**Files:**
- Create: `apps/web/src/metronome/SubdivisionSheet.tsx`, `apps/web/src/metronome/SubdivisionSheet.test.tsx`

Props: `{ open: boolean; value: Subdivision; onConfirm(s: Subdivision): void; onClose(): void }`.

- Seis cartões em grade de 3 colunas (`met-option`, 44 px de altura mínima), nome e ícone SVG de `currentColor`. Nomes e ordem: Semínima (`quarter`), Colcheias (`eighth`), Tercina (`triplet`), Semicolcheias (`sixteenth`), Pontuada (`dotted`), Contratempo (`offbeat`). Os SVGs são os da referência, sem cor fixa.
- Escolhido: `aria-pressed="true"` e classe `is-selected`. Escolher só marca; `Confirmar` aplica; `Cancelar` fecha.

Testes: seis opções; marca a escolhida; `Confirmar` devolve a marcada; `Cancelar` não devolve nada.

---

### Tarefa 17: Folha Timbre e tátil (`TimbreSheet.tsx`) (G5)

**Files:**
- Create: `apps/web/src/metronome/TimbreSheet.tsx`, `apps/web/src/metronome/TimbreSheet.test.tsx`

Props: `{ open: boolean; prefs: MetronomePrefs; onPrefs(patch: Partial<MetronomePrefs>): void; onClose(): void }`.

- Quatro cartões de timbre (nome e descrição de `TIMBRES`), `aria-pressed`; escolher chama `onPrefs({ timbre })` na hora.
- Duas linhas `role="switch"` com `aria-checked`, 44 px: "Clique mecânico na roda giratória" (`tick`) e "Piscar no tempo" (`flash`). Tocar chama `onPrefs({ tick: !prefs.tick })` (e `flash`).
- Botão `Concluir` fecha.

Testes: escolher timbre chama `onPrefs`; os dois switches alternam; `Concluir` fecha.

---

### Tarefa 18: Folha Presets (`PresetSheet.tsx`) (G5)

**Files:**
- Create: `apps/web/src/metronome/PresetSheet.tsx`, `apps/web/src/metronome/PresetSheet.test.tsx`

Props: `{ open: boolean; personal: Preset[]; pattern: Pattern; onSave(preset: Preset): void; onDelete(name: string): void; onLoad(preset: Preset): void; onClose(): void }`.

- Lista: primeiro os de fábrica (`FACTORY_PRESETS`), depois os da pessoa. Cada linha: nome, "N BPM · c/d" e botão `Carregar` (44 px). Só os da pessoa têm `Apagar` (`aria-label="Apagar preset {nome}"`).
- Salvar: campo `Nome do preset` com `suggestPresetName(all)` pré-preenchido; botão `Salvar preset atual`. Nome usado: erro "Já existe um preset com esse nome." (`role="alert"`) e não salva. Salvo: `onSave(presetFromPattern(name, pattern))`.
- Apagar: abre `ConfirmDialog` (de `viewer/ConfirmDialog.tsx`; ver a assinatura no arquivo) com título "Apagar preset?" e corpo "“{nome}” sai deste aparelho.", botões "Cancelar" e "Apagar" (vermelho).

Testes: lista de fábrica e da pessoa; salvar com nome novo chama `onSave`; nome repetido (sem diferença de maiúsculas) mostra erro; apagar pede confirmação e só então chama `onDelete`; fábrica sem `Apagar`.

---

### Tarefa 19: Folha Compasso (`CompassoSheet.tsx`) (G6)

**Files:**
- Create: `apps/web/src/metronome/CompassoSheet.tsx`, `apps/web/src/metronome/CompassoSheet.test.tsx`

Depende de T13 (`AccentBlocks`).

Props: `{ open: boolean; numerator: number; denominator: Denominator; accents: readonly Accent[]; onConfirm(v: { numerator: number; denominator: Denominator; accents: Accent[] }): void; onClose(): void }`.

- Tambor: duas colunas. Numerador 1 a 16; denominador de `DENOMINATORS`. Cada coluna tem `▲` e `▼` (44 px, `aria-label` "Mais tempos" / "Menos tempos" e "Denominador anterior" / "Denominador seguinte") e o valor atual. Arraste vertical opcional com `accumulate(…, DRUM_STEP_PX)`; os botões são o caminho obrigatório.
- Ao mudar o numerador, `resizeAccents` ajusta os blocos (o editor mostra os blocos atuais).
- Blocos de acento: `AccentBlocks` com `cycleAccent` local.
- Apoio: "Toque num bloco para mudar o acento". `Confirmar` devolve o estado; `Cancelar` fecha.

Testes: aumentar o numerador de 4 para 5 acrescenta um bloco normal; o denominador segue a ordem 2, 4, 8, 16 e não passa dos limites; `Confirmar` devolve o estado; `Cancelar` não.

---

### Tarefa 20: CSS da aba Banda e da cifra (G5, arquivos disjuntos das anteriores)

**Files:**
- Create: `apps/web/src/ui/redesign-metronome.css`
- Create: `apps/web/src/ui/redesign-metronome.test.ts`
- Modify: `apps/web/src/ui/redesign.css` (apagar o bloco `/* Metrônomo na aba Banda (issue 160)` até `.pad-label {`, sem tocar no resto)
- Delete: `apps/web/src/ui/metronomeCardCss.test.ts`
- Modify: `apps/web/src/ui/themeTokens.test.ts` (acrescentar `redesign-metronome.css` à lista de leitura)
- Modify: `apps/web/src/main.tsx` (`import './ui/redesign-metronome.css';` logo depois de `redesign-ministries.css`)

**Regras do arquivo novo** (com comentários "issue 166", nunca `#NNN`):
- Abas: `.banda-tabs` (pílula, `--color-elevated`, raio 999 px); `.banda-tab` (min-height 44 px, `--color-muted`); `.banda-tab[aria-selected='true']` (`--color-surface` com `--color-text`, peso 700); `.banda-tab-dot` (8 px, `--color-success`).
- Painel: `.met-panel` (espaço vertical de 16 px; largura total).
- Topo: `.met-top` (linha; `.met-reset` 44 px circular; `.met-origin` é o chip, com `--color-elevated` de fundo e `--color-muted` de texto; `.met-preset-btn` 44 px pílula).
- Blocos: `.met-blocks` (flex wrap, gap 6 px); `.met-block` (min 44 px; `is-forte` com `--color-accent` de fundo e `--color-on-accent` de texto; `is-medio` `--color-accent-soft`; `is-normal` `--color-elevated`; `is-mudo` sem fundo com `--color-border-strong`); `.met-block[data-current='true']` com contorno `--color-text` de 2 px (sem luminosidade).
- Trio: `.met-trio` grid `1fr 1fr 2fr` (Tap é o maior); botões 44 px.
- BPM: `.met-bpm` (botão sem borda, número em `ui-monospace` 700); `.met-tempo` em itálico com `--color-muted`.
- Roda: `.met-wheel` (`touch-action: none`, `aspect-ratio: 1`, `--color-surface` com `--color-border-strong`); `.met-rotor` (`will-change: transform`); `.met-ticks` com `--color-border`.
- Rodapé: `.met-dock` (grade: play 64 px, volume flex, "···" 64 px); `.met-play` (`--color-accent` com `--color-on-accent`; Parar com `--color-error`); `.met-play[aria-busy='true']` com opacidade 0,6.
- Luz: `.met-light` 12 px, `--color-accent`, opacidade de repouso 0,35; `display:none` (ou sem atualização) com `prefers-reduced-motion`. **Sem** `transition` e **sem** `animation` na seção.
- Opções: `.met-option` (44 px mínimos, `--color-elevated`; `.is-selected` com `--color-accent-soft` e borda `--color-accent-text`); `.met-switch` (linha de 44 px, `role="switch"`).
- Estados: `.met-error` (`--color-error-soft` de fundo e `--color-error` de texto, `white-space: normal`).
- Folhas: usa `.sheet`, `.sheet-scrim` e `.sheet-actions` já existentes (`redesign-ministries.css`).

**Testes** (`redesign-metronome.test.ts`): sem `#hex` no código (comentários aside); sem `transition` nem `animation` em `.met-light`; `.met-light` com `display: none` ou opacidade de repouso no reduced motion; `.met-block`, `.met-play`, `.met-wheel`, `.banda-tab`, `.met-option`, `.met-switch`, `.met-bpm` com `min-height: 44px` (ou `width`/`height` de 44 px no caso de botões circulares); `.met-wheel` com `touch-action: none`; o arquivo é importado em `main.tsx` depois de `redesign-ministries.css`; `themeTokens.test.ts` lê o arquivo.

---

### Tarefa 21: Painel da aba Metrônomo (`MetronomePanel.tsx`) (G6)

**Files:**
- Create: `apps/web/src/metronome/MetronomePanel.tsx`, `apps/web/src/metronome/MetronomePanel.test.tsx`
- Delete: `apps/web/src/metronome/MetronomeSection.tsx`, `apps/web/src/metronome/MetronomeSection.test.tsx`

Export nomeado `MetronomePanel`. Lê `useMetronomeContext()`; sem provider, não renderiza nada (`null`).

Estrutura, de cima para baixo (textos exatos em pt-BR):

1. **Topo** (`.met-top`): botão circular de reset (`aria-label="Parar e restaurar padrão"`, ícone ×, 44 px) → `reset()`. Chip de origem (`.met-origin`): "Da cifra · {track.title}" com origem cifra; "Manual" com origem manual. Botão "+ Preset" (`aria-label="Gerenciar presets"`) → abre `PresetSheet`.
2. **Blocos**: `AccentBlocks` com `pattern.accents` e `cycleAccent(i)`; `beatsRef` ligado ao `useBeatLight` (`markChildren`, `enabled = prefs.flash && !reducedMotion`, `active = status === 'playing'`). Apoio: "Toque num bloco para mudar o acento".
3. **Trio** (`.met-trio`): "{numerador}/{denominador}" (`aria-label="Fórmula de compasso"`) → `CompassoSheet`; ícone da subdivisão (`aria-label="Subdivisão"`) → `SubdivisionSheet`; "Tap" (`aria-label="Tap tempo"`) → `addTap` + `tapBpm`; a cada cálculo `setBpm`. Tap tem o toque de `tap-active` por 130 ms (classe).
4. **BPM** (`.met-bpm`, botão `aria-label="Digitar o BPM"`): nome italiano (`tempoMarking`), número e a unidade "BPM". Toque → `MetronomeBpmSheet`.
5. **Roda**: linha com `−1` (`aria-label="Diminuir 1 BPM"`), `BpmWheel` (`onChange={setBpm}`, `onDetent={playDetent}`), `+1` (`aria-label="Aumentar 1 BPM"`). Os três em 44 px.
6. **Usar da cifra**: só com origem manual e `track` (`.met-use-song`, 44 px): "Usar da cifra · {track.title} · {track.bpm} BPM" → `followTrack()`.
7. **Estado**: `role="status"`: "Carregando metrônomo…" (loading); com erro, `role="alert"` com `METRONOME_ERROR` e "Tentar de novo" (`toggle`).
8. **Rodapé** (`.met-dock`): play/pause (`aria-label` "Ligar metrônomo" ou "Parar metrônomo", `aria-pressed`, `aria-busy` com loading) → `toggle()`; mudo (`aria-label` "Silenciar metrônomo" ou "Ativar o som do metrônomo") → `setMuted`; rótulo "VOLUME" e o percentual, ou "Mudo" quando mudo; `input type="range"` (`aria-label="Volume do metrônomo"`, 44 px de altura) → `setVolume`; "···" (`aria-label="Timbre e tátil"`) → `TimbreSheet`.

As folhas (`MetronomeBpmSheet`, `CompassoSheet`, `SubdivisionSheet`, `TimbreSheet`, `PresetSheet`) são renderizadas só quando abertas, por um estado `sheet: null | 'bpm' | 'compasso' | 'subdivisao' | 'timbre' | 'presets'`.

Testes: começa em 100 BPM com "Manual" e sem "Usar da cifra"; com `track`, mostra "Da cifra · {título}" e o botão "Usar da cifra"; Ligar/Parar (`aria-pressed`); Tap com dois toques mostra o novo BPM (com `Date.now` falso, ou `now` passado por `performance.now` mockado); volume e mudo; erro com "Tentar de novo"; as folhas abrem pelos botões.

---

### Tarefa 22: Botão do metrônomo na cifra (`MetronomeControl.tsx`) (G6)

**Files:**
- Modify: `apps/web/src/metronome/MetronomeControl.tsx`, `apps/web/src/metronome/MetronomeControl.test.tsx`
- Modify: `apps/web/src/viewer/ViewerPage.bpm.test.tsx` (só os mocks de contexto ganham os campos novos; os `expect` de `openSong` e `setTrack` não mudam)

Props não mudam: `{ songId, title, bpm }`.

- Efeito: `setTrack({ songId, title, bpm })` ao montar e ao mudar (como hoje).
- `playing = metronome.status === 'playing'`; `lit = playing && metronome.playingSongId === songId` (luz e marcação só quando o clique foi ligado por esta cifra).
- Botão (`btn btn-icon`): `aria-label` "Ligar metrônomo" / "Parar metrônomo", `aria-pressed={playing}`, `aria-busy` na carga. Clique: `playing ? metronome.toggle() : metronome.toggleFromSong({ songId, title, bpm })`. Chamada síncrona (iOS).
- Painel (quando `playing`): luz `.metronome-light` com `useBeatLight({ anchor, active: lit, enabled: prefs.flash && !reducedMotion, now, light, beats, markChildren: true })`; "1 2 3 …" com **numerador** de spans (não mais 4 fixos); `VOLUME` e `input type="range"` (`aria-label="Volume do metrônomo"`) → `setVolume`.
- Erro: `role="alert"` com `METRONOME_ERROR` e "Tentar de novo".
- Sem provider: `null` (como hoje).

Testes: ligar pela cifra chama `toggleFromSong`; parar chama `toggle`; a luz só aparece com `playingSongId === songId`; 5 de compasso mostra 5 números; erro e "Tentar de novo".

---

### Tarefa 23: Abas internas da Banda (`BandaTabs.tsx` e `PadPage.tsx`) (G7)

**Files:**
- Create: `apps/web/src/banda/BandaTabs.tsx`, `apps/web/src/banda/BandaTabs.test.tsx`
- Modify: `apps/web/src/pad/PadPage.tsx`, `apps/web/src/pad/PadPage.test.tsx`

`BandaTabs`: `role="tablist"` com `aria-label="Seções da Banda"` e dois `role="tab"`: "Pad" e "Metrônomo". `aria-selected`, `aria-controls="banda-panel"`, ponto `.banda-tab-dot` (`aria-hidden`) quando a seção toca (pad: `padPlaying`; metrônomo: `metronomePlaying`). Clique: `onChange(tab)` e `writeStoredTab`. Setas ←/→ trocam de aba (roving tabindex), para teclado.

`PadPage`:
- Estado da aba: `useState(() => initialBandaTab({ padPlaying, metronomePlaying, stored: readStoredTab(storage) }))`, lido uma vez na montagem.
- Título e eyebrow como hoje (`ScreenHeader`: "Banda", "Fundo musical").
- Abas acima do painel. Painel `role="tabpanel"` com `id="banda-panel"` e `aria-labelledby` da aba ativa.
- Aba Pad: o conteúdo atual da página, **sem** `MetronomeSection`. Rótulos "Pad", "Tons · toque para trocar", "No repertório · tons" como estão.
- Aba Metrônomo: `React.lazy(() => import('../metronome/MetronomePanel').then((m) => ({ default: m.MetronomePanel })))` dentro de `Suspense` com fallback "Carregando metrônomo…" (`role="status"`).
- Remover o `h2` "Metrônomo" e o "Pad" antigo (as abas dão o nome).

Testes: a primeira vez abre em Pad; abre em Metrônomo se só o metrônomo toca; a escolha é lembrada no storage; o ponto verde aparece na aba que toca; o painel do metrônomo aparece após `findByRole('button', { name: 'Ligar metrônomo' })`; o conteúdo de Pad segue igual (testes antigos de pad com o nome da aba "Pad").

---

### Tarefa 24: E2E da aba Banda (G8)

**Files:**
- Modify: `e2e/pad.spec.ts` (a partir da linha da seção `const LIGAR_METRONOMO`)
- `e2e/bpm.spec.ts`: sem mudança de texto (o botão da cifra mantém os rótulos). Confirmar com `git grep` que o comentário de cabeçalho cita o plano da #159 e segue válido.

Mudanças obrigatórias:
- `aba Banda: o metrônomo da última cifra...`: trocar `getByRole('heading', { level: 2, name: 'Pad' })` por `getByRole('tab', { name: 'Pad', exact: true })`; remover "Metrônomo" como heading; "Abra uma cifra com BPM" sai. Sem cifra: `/pad` abre em Pad; clicar em "Metrônomo" mostra o slider `aria-valuenow="100"` e o chip "Manual".
- Ligar na cifra (120), home, Banda → abre em Metrônomo (toca) com `aria-valuenow="120"`, chip "Da cifra · {título}" e "Parar metrônomo". Trocar de música com BPM para o clique (teste existente). Recarregar `/pad` → aba Pad (nada guardado) e Metrônomo mostra 100 "Manual".
- `aba Banda: a música com BPM...`: usar BPM 104 (não 100); abrir a aba Metrônomo; ver "Da cifra · {título}" e `aria-valuenow="104"`; "Ligar metrônomo" com `aria-pressed="false"`.

Teste novo `aba Banda: BPM manual não para ao trocar de cifra e "Usar da cifra" volta`:
1. membro em `/pad`, aba Metrônomo; digitar 132 pelo "Digitar o BPM" → "Confirmar"; "Ligar metrônomo".
2. home → abrir cifra com BPM 120 (`openFromSearch`); a cifra mostra "Parar metrônomo" só se ligada pela cifra (não ligada: "Ligar metrônomo" com `aria-pressed="false"`).
3. Banda: segue tocando em 132 (`aria-valuenow="132"`), chip "Manual", botão "Usar da cifra · {título} · 120 BPM".
4. "Usar da cifra": 120 e chip "Da cifra · {título}"; segue tocando.
5. Parar.

Teste novo `aba Banda: presets pela folha` (no aparelho, sem dado do servidor): salvar "Teste E2E {tag}", carregar um de fábrica, apagar o pessoal com confirmação. Usar `lettersTag()` no nome.

Todos os seletores com `exact: true` quando o nome se repete ("Pad", "Parar").

---

### Tarefa 25: Documentação (G8)

**Files:**
- Modify: `docs/sistema.md` (301 linhas; trocar, não somar)
- Modify: `docs/design-system.md`
- Modify: `docs/superpowers/specs/2026-11-17-pad-design.md` (as duas notas de metrônomo: linha 44 e linha 206, acrescentando "e #166 (aba Metrônomo)")

Mudanças obrigatórias:
- `sistema.md`:
  - linha 19 (Telas, `/busca`, `/pad`): "Banda com as abas Pad e Metrônomo (BPM manual 40 a 240, roda, Tap, compasso, acentos, subdivisões, timbres, presets só no aparelho e volume com mudo)".
  - linha 45 (Visualizador, barra de ações): "Metrônomo (só com BPM; ... segue a origem 'Da cifra' ...)" — trocar pela regra nova em uma frase.
  - linhas 203–206 (Aba Banda): reescrever em 4 linhas, sem "Sem BPM manual".
  - linha 268 (Limites): trocar "compasso 4/4 fixo" por "clique sem arquivo, só verificável no aparelho".
  - linha 290 (Pendências): "Roteiro de teste no celular do metrônomo (#159), da aba Banda (#160) e da aba Metrônomo (#166) pendentes."
  - linha 241: acrescentar "e a aba Metrônomo completa (#166)" ao texto de reabertura.
  - Enxugar 1 linha por bloco alterado para manter ~301.
- `design-system.md`:
  - §5, linha **Andamento (BPM)**: trocar "Acima de 180 BPM a luz pisca só nos tempos pares" por "A luz pisca no máximo 3 vezes por segundo (todo tempo enquanto a taxa cabe; senão só o tempo 1, a cada compasso ou a cada `k` compassos)."
  - §5, linha **Aba Banda**: reescrever descrevendo duas abas (segmento em pílula, ponto verde), a aba Metrônomo (topo, blocos, trio, BPM, roda, rodapé), folhas e alvos 44 px. Remover "Sem BPM manual".
  - §5: novas linhas **Abas da Banda** e **Metrônomo (painel)** (ou dentro da linha Aba Banda; escolher uma).
  - §8: acrescentar a linha "Aba Banda (escuro): `58 · …`, `58b … 58h`; claro `L19`, `L19b`" com os nomes **exatos** dos artboards. Pendência: o orquestrador confirma os nomes no Paper antes desta tarefa (ver Riscos).
  - §2: nenhum token novo (conferir que a tabela segue igual).

Desvio: o Paper já foi atualizado pelo designer (57, 57e, 58 a 58h, L17, L19, L19b; ver Riscos). Esta tarefa não muda o Paper.

---

## Verificação final (antes do PR)

- [ ] `npm test` verde (todos os workspaces).
- [ ] `npm run lint` e `npm run typecheck` verdes.
- [ ] `npm run build` verde; conferir que `MetronomePanel` (com as folhas) está num chunk separado do bundle principal, e que o tamanho do chunk de `/pad` não passou do que o build atual já tinha (anotar os dois números no PR).
- [ ] `npm run test:harness` verde (o repositório roda no CI; localmente é opcional).
- [ ] E2E do CI (Playwright): `e2e/pad.spec.ts` verde (CI do PR).
- [ ] `git diff --stat origin/develop -- apps/web/src/pad/PadProvider.tsx apps/web/src/pad/padEngine.ts` vazio.
- [ ] `git grep -n "Abra uma cifra com BPM\|Metrônomo desligado\|Sem BPM manual\|compasso 4/4 fixo" -- apps e2e docs` sem resultado fora dos planos antigos.
- [ ] `git grep -nE "#[0-9a-fA-F]{3,8}\b" -- apps/web/src/ui/redesign-metronome.css apps/web/src/metronome apps/web/src/banda` sem resultado (a checagem de `#NNN` em comentário também vale).
- [ ] Commit por tarefa na branch; sem push até o orquestrador.

## PR

- Título: `feat(banda): abas Pad e Metrônomo, BPM manual e metrônomo completo (#166)`.
- Corpo em `.github/pull_request_template.md`: `Parte de #84` e `Resolve #166`; o que muda para a pessoa; "teste no celular: sim" com o roteiro abaixo; mudanças em Rules, índices e variáveis: **nenhuma**; o que ficou de fora (ver "Pontos para a pessoa confirmar"); Paper: "Paper atualizado na etapa de design (telas 58–58h, L19, L19b)".
- Base `develop` (`--base develop --draft`), etiqueta `no-site-teste` só quando a fila de teste estiver livre (orquestrador).

## Roteiro de teste no celular

> O site de teste usa os dados de produção: não crie, altere nem apague dados reais além do que o roteiro pede.

**Antes:** site de teste publicado pelo workflow a partir da `main`: `gh workflow run site-teste.yml --ref main -f branch=feat/166-banda-metronomo -f issue=166`. Se o workflow ainda não estiver na `main`, o passo é manual (`docs/deploy.md`). Faixa "TESTE · #166" no topo.

**Dado de teste:** uma música que já tenha BPM (a da #159, por exemplo com 120) e uma com outro BPM. Não criar nem alterar BPM.

**Passos** (Android e iPhone; anotar o resultado de cada passo):

1. Recarregue o site (sem cifra aberta). Abra a aba **Banda**: a primeira vez abre em **Pad**. Toque em **Metrônomo**: mostra **100**, com o nome **Andante** e o chip **Manual**. Toque no número, digite 132 e **Confirmar**: o número muda. Gire a roda e veja o clique mecânico.
2. Toque **Ligar metrônomo** na Banda. Ouça o clique: o tempo 1 é mais forte que os outros. Toque no bloco 2 para mudar o acento; toque **Tap** quatro vezes no ritmo: o BPM muda. Com o clique tocando, nada corta nem repete.
3. Abra a cifra com BPM e ligue pelo botão da barra. Volte à Banda, aba Metrônomo: segue tocando, com o chip **Da cifra · {título}**. Abra **outra** cifra com BPM: o clique para e não liga sozinho. Em **···**, desligue **Piscar no tempo**: a luz não pisca.
4. Ligue o **Pad** junto: ligar e desligar o metrônomo não dá estalo no pad; o volume do metrônomo é separado do pad; **Mudo** e de volta sem estalo. Tela bloqueada: anote se o clique para (limite aceito).
5. Em **Presets**, salve "Teste celular" e carregue um de fábrica; apague "Teste celular" pela confirmação.

**Atenção no aparelho:** chave de silêncio do iPhone (o áudio some); Bluetooth (atraso de 100 a 300 ms); clique que não some ao girar a roda.

## Pontos para a pessoa confirmar

Estas decisões seguem o plano; confirmar só se a pessoa quiser diferente.

1. **Inteiro só** no BPM manual (sem vírgula, como a música). A referência aceita decimal.
2. **Presets de fábrica não apagáveis.** Só os da pessoa saem.
3. **Clique mecânico só com o metrônomo ligado** (não abre contexto de áudio para um tique).
4. **Limite de piscar por taxa de tempos**: em compasso /4 é a regra "até 180 BPM todo tempo, acima só o tempo 1"; em /8 e /16 (e compassos curtos) o limite cai antes, para respeitar as 3 piscadas por segundo.

## Riscos

- **Paper não lido nesta sessão.** O tech-lead não tem a ferramenta do Paper no ambiente de planejamento; medidas, textos e a grade foram tirados da referência e do design system. Antes do QA, o orquestrador compara a tela com 58–58h, L19 e L19b (e confirma os nomes dos artboards para a Tarefa 25). Se algo diverge, é ajuste de CSS e texto, não de lógica.
- **Piscar em compassos não /4**: o desenho foi feito para 4/4; a regra de taxa é mais estrita que a de "180 BPM". Se a pessoa preferir o texto literal, é trocar `flashPlan` e o teste de 3 por segundo (contradiz o limite de WCAG, então não recomendo).
- **Mudança ao vivo** (BPM, compasso, acentos) re-ancora o próximo tempo: testar no aparelho com fone e sem fone.
- **Chunk**: as folhas entram por `lazy`; o build precisa mostrar o chunk separado. Se o `/pad` crescer demais, o painel precisa de outra divisão antes do PR.
- **Testes de frame e de pointer**: a roda e a luz são testadas por matemática pura e por teclado; o arraste real e a luz a 60 fps só no aparelho (já no roteiro).
- **Cifra**: o botão da cifra "para" qualquer clique tocando, mesmo o da Banda; a luz só acende quando a cifra ligou o clique. Decisão registrada; reportar se o QA achar confuso.
- **Tamanho**: este PR é grande (~25 tarefas). Se a revisão apontar pendência de tamanho, o corte natural é: (a) T1–T8 puro e engine; (b) provider e folhas; (c) abas e E2E.
- **Compatibilidade**: `setTrack` e `openSong` mantêm a assinatura (ViewerPage não muda). Os mocks de contexto nos testes da cifra e da Banda precisam dos campos novos (T22, T23).
- **Dados locais**: presets e prefs ficam só no aparelho; não há migração (chaves novas).

## Execução

- Implementação: `frontend-dev` em Haiku, low, por tarefa, na ordem dos grupos. Grupos paralelos rodam com a worktree única (arquivos disjuntos), um por vez se algum dev não puder paralelizar.
- Conferência por tarefa: `code-reviewer` em Haiku, high. Correções em Haiku, medium; depois de duas falhas na mesma tarefa, Sonnet, high.
- Revisão final: `code-reviewer` em Sonnet, high, sobre o PR inteiro. Sem pendência crítica nem importante antes de `revisado`.
- Nenhum subagente faz merge, nenhum escreve na issue; o orquestrador grava a Análise Agêntica com `analise.mjs`.
