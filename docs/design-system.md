# Design system — Church Cifras

Fonte única do padrão visual do app. **Toda tela nova ou alterada segue este documento** e **o Paper
é atualizado junto com o código** (seção 9). Se algo aqui ficar diferente do código, corrija os dois.

- **Paper (desenho):** arquivo "Church - Cifras", id `01M7BN04NKJ00S1T4XVC8HRGRS`, página `p-1-0`
  — <https://app.paper.design/file/01M7BN04NKJ00S1T4XVC8HRGRS/p-1-0>
- **Código:** `apps/web/src/ui/` (tokens e estilos), `apps/web/src/ui/redesign*.css`
- **Spec da decisão:** [specs/2026-11-18-redesign-mobile-design.md](superpowers/specs/2026-11-18-redesign-mobile-design.md)

## 1. Princípios

- **Mobile-first** (390 px de referência; testar a 360 px). Desktop só amplia.
- **Dois temas, claro e escuro**, escolhidos pela pessoa (botão sol/lua no cabeçalho das telas raiz). Todo
  componente funciona nos dois; nunca desenhe só um.
- **Âmbar é a cor de ação e de tom**; o resto é neutro. Uma cor forte por tela.
- Informação direto na superfície; cartões só para agrupar (lista, repertório, formulário).
- Alvos de toque de pelo menos 44 px. A área de toque pode ser maior que o visual: `::after` com
  `inset: -4px 0` (pílula de tom e botões do repertório, de 36 px visuais).
- Texto em pt-BR; identificadores de código em inglês.

## 2. Tokens (cores)

Definidos em `ui/styles.css`: `:root` (claro) e `:root[data-theme='dark']` (escuro). **Os dois blocos têm
exatamente os mesmos nomes** (guardado por `themeTokens.test.ts`). Nunca escreva cor fixa (`#hex`/`rgb`) fora
deles; as únicas exceções são o papel branco do PDF (`#ffffff`), o verde da marca WhatsApp (`#25d366`) e
sombras pretas neutras (`rgb(0 0 0 / x%)`).

| Token | Claro | Escuro | Uso |
|---|---|---|---|
| `--color-bg` | `#f4f5f7` | `#0a0b0d` | fundo da página (= `THEME_COLORS` em `lib/theme.ts`) |
| `--color-surface` | `#ffffff` | `#15171b` | cartões, barras, diálogos |
| `--color-surface-active` | `#ffffff` | `#1d2026` | bloco de reprodução aberto ou carregando e faixa de volume (no claro, branco; no escuro, o nível elevado) |
| `--color-elevated` | `#e9ecef` | `#1d2026` | campos, pílulas neutras, botões secundários |
| `--color-text` | `#111318` | `#f5f5f6` | texto principal |
| `--color-muted` | `#52525b` | `#9a9aa2` | texto secundário |
| `--color-faint` | `#71717a` | `#5c5c66` | texto de apoio do repertório: sobretítulo, número da linha, chevron e rótulo dos blocos (no escuro dá cerca de 2,9:1 sobre a superfície; fica por fidelidade ao Paper, e o nome acessível tem o texto completo) |
| `--color-border`, `--color-border-strong` | preto 8% / 14% | branco 8% / 14% | bordas |
| `--color-track` | `#d1d5db` | branco 14% | trilho apagado do controle de volume (o preenchido é `--color-accent`) |
| `--color-accent` | `#d97706` | `#f5a623` | **preenchimento** âmbar: botão de ação, FAB, tom escolhido |
| `--color-accent-text` | `#b45309` | `#f5a623` | âmbar como **texto/ícone pequeno** (contraste; ícone de acesso `.access-mark`) |
| `--color-accent-soft` | âmbar 14% | âmbar 14% | fundo suave de destaque (tom padrão, banner, pad tocando) |
| `--color-accent-border` | `rgb(217 119 6 / 40%)` | `rgb(245 166 35 / 40%)` | borda âmbar 40%: pílula de papel admin (`.role-badge`, `.role-badge--admin`), pílula Aguardando (`.mn-status-pill`), seletor ativo Sim/Membro (`.mn-role-select--active`), ícone da entrada (`.entry-icon`) e borda do ícone de acesso (`.access-mark`) |
| `--color-on-accent` | `#15120a` | `#15120a` | texto sobre `--color-accent` |
| `--color-primary`, `--color-on-primary` | `#111318` / `#fff` | `#fff` / `#0a0b0d` | ação neutra: avatar, chip ativo, botão do login |
| `--color-success`, `--color-success-soft` | `#15803d` | `#34d399` | verde: tom já salvo, "Próximo", ok |
| `--color-error`, `--color-error-soft` | `#dc2626` | `#f87171` | erro, apagar, parar |
| `--color-warn`, `--color-info`, `--color-purple` (cada um com `-soft`: `--color-warn-soft`, `--color-info-soft`, `--color-purple-soft`) | ver `styles.css` | idem | pílulas de status da importação |
| `--color-scrim` | preto 45% | preto 70% | fundo de diálogo |
| `--shadow-accent`, `--shadow-pop` | ver `styles.css` | idem | sombras (FAB e elementos flutuantes) |

Regras de contraste: texto âmbar usa **sempre** `--color-accent-text`; `--color-accent` só como fundo/ícone/
texto grande. Botão âmbar leva texto `--color-on-accent` (escuro) nos dois temas. Verde de texto no claro é
`#15803d` (o `#16a34a` não passa 4,5:1).

Novo token: crie nos **dois** blocos, na mesma mudança, e na tabela acima e no Paper (seção 9).

## 3. Tipografia

- Família: `system-ui` (corpo e títulos) e a pilha mono `ui-monospace, 'SF Mono', Menlo, Consolas, monospace`
  para **tons e acordes** (tile, pílulas, nota do pad, painel Mudar tom). O Paper usa Inter e Roboto Mono
  como aproximação visual.
- Escala: sobretítulo (eyebrow) 11 px, 700, caixa alta, espaçamento 0,08em, cor `--color-muted`; **título de tela**
  2 rem, 800, −0,02em; título de cartão/diálogo 1,125 rem, 800; corpo 15 px; apoio 13 px; microtexto 10–11 px
  (rótulos de aba, selos).
- Pares: peso 800 no título × 400–600 no apoio. Números e tons em mono, 700.

## 4. Forma e espaçamento

- Raios: pílula `999px` (botões, abas, chips, barras); cartões de lista `18px`; cartões grandes
  (repertório, perfil, menu) `24px`; campos `12px`; diálogos `22px`; folha inferior `24px` no topo; tile de tom `13px`.
- Margens laterais da página 16–20 px; espaços entre itens 8, 10, 12, 16 px.
- Barras flutuantes (dock e barra da cifra): 12–16 px das bordas, 16–20 px do fundo, `border-radius` pílula
  (28 px quando a barra quebra em duas linhas), borda `--color-border-strong`, fundo `surface` 92% com blur
  (`-webkit-backdrop-filter` também). Na barra da cifra, 12 px entre os botões e 6 px entre as linhas quando ela
  quebra (`column-gap`/`row-gap`, não um `gap` único); o volume do pad na barra tem 96 px de largura.

## 4a. Estrutura dos estilos

`ui/styles.css` é a base (tokens e componentes antigos). Os arquivos `redesign*.css` refinam por cima e são
importados em `main.tsx` **nesta ordem**: `redesign.css` (cabeçalhos, barra inferior, Mais, Agenda, Banda, listas),
`redesign-cifra.css` (barra de ações e painel Mudar tom), `redesign-setlists.css` (repertórios),
`redesign-forms.css` (login, formulários, diálogos), `redesign-states.css` (alertas, avisos, aviso de
atualização), `redesign-stats.css` (estatísticas), `redesign-install.css` (convites de instalação e de avisos, classe `.convite`, componente `ConviteCard`), `redesign-push.css` (linha de avisos), `redesign-access.css` (`.access-screen` e `.access-exit`: falha de carregamento do `RequireAccess` e Sair), `redesign-ministries.css` (telas de ministério). Área nova → arquivo novo (ou seção dele), importado depois dos existentes, **escopado** pelo
componente (`.song-card .chip`, não `.chip`) e só com tokens. `themeTokens.test.ts` lê todos eles.

Prefixos das telas de ministério (`redesign-ministries.css`): `mn-*` (perfil, títulos de seção, pílula de estado, seletor de papel, esqueleto); `people-*` (Pessoas do ministério: tela, cabeçalho de seção, nota); `person-*` e `request-*` (linhas de pessoa e de pedido; `person-menu-anchor` ancora o menu de papel); `gestao-*` (Gestão: tela, subtítulo, detalhe, folha de edição); `entry-*` (entrada do ministério); `min-tile` (tile do ministério) e `count-badge`, `error-box`, `empty-card` e `sheet` como nos componentes da §5.

## 5. Componentes e padrões

| Padrão | Como é | Onde no código |
|---|---|---|
| **Cabeçalho de tela** | sobretítulo + título grande à esquerda; botão sol/lua (44 px, círculo) à direita | `ScreenHeader` |
| **Barra inferior** | 5 abas (Músicas, Repertório, Escala, Banda, Mais), pílula flutuante, aba ativa com fundo suave; **só nas 5 telas raiz**. Com o pad ou o metrônomo tocando, **bolinha verde** (`--color-success`, 8 px) no canto do ícone da aba Banda, em qualquer tela com a barra | `BottomNav`, `navTabs.ts` |
| **Telas de detalhe** | tela cheia, sem barra inferior, link `‹ Voltar` (cifra, repertório, cantor, Nova cifra, Importar, Pessoas). O `‹` da cifra volta pelo histórico à tela anterior (mesma busca e aba da Início); sem entrada anterior no app (link direto), vai para `/`. Repertório volta sempre ao repertório | cada página, `useViewerSetlist` |
| **Linha de música** | tile `TOM` (tom padrão) + título/cantor + chevron; pílulas dos tons salvos embaixo (padrão em âmbar suave) | `SongList`, `KeyChips compact` |
| **Cantor** | círculo com 2 iniciais + nome + contagem | `ArtistList`, `ui/initials.ts` |
| **Segmento** | Músicas / Harpa / Cantores em pílula | `HomePage` `.tabs` |
| **Bloco fixo de busca** | no topo ao rolar a lista (`position: sticky`, `z-index` 10, abaixo da barra inferior): na **Início** leva campo + segmento (o card do próximo culto vem logo abaixo); também na janela Adicionar música (cabeçalho `.dialog-head`, que é o próprio topo do `.dialog` rolável). Na tela, fundo `--color-bg` e 8 px de respiro embaixo para o primeiro cartão não ficar cortado colado no bloco. Na janela, o fundo é `--color-surface` (o da própria janela) e há uma borda inferior `--color-border` separando o cabeçalho da lista | `.search-sticky`, `HomePage`, `.dialog-head` |
| **Cartão de repertório** | selo (Próximo verde; Agendado âmbar cheio `--color-accent` com `--color-on-accent`; Realizado cinza, com título, tons e nomes em `--color-muted`), título, prévia de 4 louvores com tom, `+ N` | `SetlistsTab` |
| **Cartão clicável** | o link de um cartão ou de uma linha ocupa o cartão inteiro (`a.stretched-link`, com `::after` cobrindo o `li`, que é `position: relative`). Foco: anel `--color-accent` de 2 px no cartão, sem anel no link (`:has(:focus-visible)`). Pressionado: fundo `--color-elevated` (`:has(:active)`); o Próximo culto não muda de fundo ao toque, para manter o âmbar. Controles dentro do cartão (alça, tom, ✕) têm `position: relative; z-index: 1` e nunca ficam dentro de um link. Vale para o cartão de repertório, o Próximo culto e a linha de música do repertório | `redesign-setlists.css` (bloco "Cartão clicável") |
| **Barra da cifra** | pílula flutuante: WhatsApp (glifo verde; abre a folha de compartilhar do aparelho), **Metrônomo** (só com BPM; ícone de metrônomo, 44 px, `aria-pressed`, "Ligar/Parar metrônomo"), **Pad** (texto; "Pad G" em âmbar tocando), **Mudar tom** (âmbar). Sem download (⬇) e sem ícone de nota musical | `ViewerPage`, `viewer/barIcons.tsx` |
| **Andamento (BPM)** | pílula `N BPM` (mono 700, 28 px, `--color-elevated`) no cabeçalho da cifra, só com BPM. Luz de 12 px em `--color-accent` cuja opacidade segue o relógio do áudio (queda de 120 ms; tempo 1 forte). Com reduzir movimento, "1 2 3 4" estático, com o tempo atual em `--color-accent-text`. Folha **Definir BPM** no padrão `.sheet`. A luz pisca no máximo 3 vezes por segundo (todo tempo enquanto a taxa cabe; senão só o tempo 1, a cada compasso ou a cada `k` compassos). | `ViewerPage`, `metronome/`, `redesign-cifra.css` |
| **PDF em tela cheia** | quadradinho 36 px no canto superior direito da 1ª página (`aria-label="Tela cheia"`; claro: `--color-primary`, escuro: `--color-elevated` com borda); aberto, a folha cobre a tela toda (overlay CSS + Fullscreen API onde existir), rola sozinha e o mesmo botão vira "Sair da tela cheia" (44 px, fixo no canto); Esc também fecha | `PdfFrame`, `.pdf-frame` |
| **Anterior · N de M · Próxima** | pílulas dentro da barra da cifra; avisos de repertório flutuam sem empurrar o PDF | `SetlistBar` |
| **Compartilhar repertório** | botão redondo 48 px no canto inferior esquerdo da tela do repertório (glifo WhatsApp verde, qualquer papel; some em repertório removido). Abre a folha de compartilhar com a lista e o link; sem Web Share (computador) copia e mostra "Link copiado." por alguns segundos | `SetlistPage`, `setlists/shareMessage.ts`, `redesign-setlists.css` |
| **Painel Mudar tom** | folha inferior: 12 tons (salvos em verde, escolhido em âmbar), − ½ / + ½, Cancelar/Confirmar; **sem** stepper − + no cabeçalho | `KeyPanel` |
| **Abas da Banda** | segmento em pílula `.banda-tabs` (`--color-elevated`, raio 999 px) com **Pad** e **Metrônomo**; aba ativa em `--color-surface` com `--color-text`, peso 700; alvos de 44 px; **ponto verde** (`.banda-tab-dot`, 8 px, `--color-success`) na aba que toca. Aba inicial: a que toca (os dois tocando: Metrônomo); senão, a última usada (`cifras.banda.aba.v1`); na primeira vez, Pad. Lida uma vez, ao montar a Banda | `PadPage`, `banda/bandaTab.ts`, `ui/redesign-metronome.css` |
| **Aba Pad (Banda)** | status (card de **112 px fixos**); dica "Toque em um tom para tocar", música/repertório ou aviso de falha; grade de 12 tons (toque toca ou troca com transição; tom atual em âmbar com ATIVO; tom salvo no aparelho com **borda âmbar**); sequência do repertório; Parar; "Tons · toque para trocar"; volume. Origem livre, não para ao trocar de tela | `PadPage`, `PadControl` |
| **Metrônomo (aba da Banda)** | `MetronomePanel`, de cima para baixo: **topo** de 44 px (`space-between`) com reset circular de 44 px com ícone de seta ("Parar e restaurar padrão"); chip de origem `.met-origin`, pílula informativa de 28 px (não é campo e não cresce; "Manual" em `--color-text`, fundo `--color-elevated`, borda de 1 px `--color-border-strong`; "Da cifra · título" em `--color-accent` sobre `--color-accent-soft`, borda `--color-accent-border`); pílula "Preset" de 44 px em `--color-elevated` com borda de 1 px `--color-border-strong` (sem âmbar), círculo de 24 px em `--color-text` com "+" de 12 px em `--color-bg` e rótulo de 14/18 a 600; **blocos de acento** `.met-blocks` (linha centrada, vão de 8 px; cada tempo é um `.met-block` de 66 por 44 px, com uma pilha de 3 barras `.met-bar` de 40 px preenchidas de baixo para cima: forte 3, médio 2, normal 1, mudo 0; barra cheia em `--color-elevated` com borda `--color-border-strong`, vazia transparente; toque cicla; **batida que pisca**: as barras cheias do tempo da vez ficam em `--color-accent`, a mesma cor em todos os tempos; **anel da batida** (`data-current`, marcador de posição que segue o mesmo plano de piscadas, no limite de 3 por segundo: até 180 BPM em 1/4 todo tempo ganha o anel; acima disso só o tempo 1 de cada compasso, ou de cada dois compassos quando nem o compasso cabe; vale com a chave desligada, com reduzir movimento e em tempo mudo, nível 0, que pisca com anel): anel de 2 px em `--color-accent` com offset 0 na coluna, **só como marcador de posição**: some quando o tempo pisca com barras preenchidas (`data-flash` com `data-level` acima de 0), porque aí as barras em accent já marcam o tempo; fora do foco de teclado; **foco de teclado** (`.met-blocks .met-block:focus-visible`) com contorno de 2 px em `--color-accent` e offset de 2 px, para não se confundir com o anel; dica "Toque num bloco para mudar o acento" de 12/16 px, 500, `--color-muted`, centralizada, logo abaixo dos blocos (sem vão; a faixa toda tem 60 px); **trio** `.met-trio` (`1fr 1fr 2fr`, linha de 64 px, vão de 10 px): compasso "n/d" e subdivisão de 52 px (raio 18, borda de 1 px `--color-border-strong`, mono 700 de 20/24); **Tap** de 64 px (raio 20, borda de 1,5 px `--color-accent-border`, fundo `--color-accent-soft`, "TAP" de 28/32 a 800 em `--color-accent`, caixa-alta com vão de 0,14 em, e "toque no ritmo" de 12/16 a 500 em `--color-muted`), o botão maior, que mede o andamento; **mostrador** `.met-display` de 84 px: andamento de 14/18 itálico em `--color-muted`, número do BPM em mono 700 de 48/50 com −0,03 em (`.met-bpm`, toque abre a folha de BPM) e "BPM ✎" de 12/16 a 600 com vão de 0,12 em; "Usar da cifra" e "título · N" em `--color-accent` (`.met-use-song`, 13/16, bloco absoluto à direita, alvo de 44 px) só com origem manual e BPM na cifra; **roda** `.met-wheel`, um SVG de 192 px (viewBox de 192): trilho de 4 px em `--color-border-strong` por fora, em 270°, do canto inferior esquerdo ao inferior direito; arco de valor de 4 px em `--color-accent` com bolinha de 6 px; disco em `--color-surface` com borda de 1,5 px `--color-border-strong`; prato em `--color-elevated`; 48 marcas em `--color-border` e uma covinha, que giram com o gesto (o arco não gira); a covinha fica em `--color-accent` quando toca; `touch-action: none`; entre os botões "−1" e "+1" de 44 px, com ícone de traço, numa linha de 192 px (`space-between`);  **rodapé** `.met-dock` (linha de 56 px, vão de 10 px: ligar de 56 px, círculo em `--color-accent` com triângulo em `--color-on-accent`; tocando, pausa com fundo `--color-error-soft`, borda de erro a 40% e duas barras em `--color-error`; **pílula de volume** `.met-volume-pill` (56 px, raio 999, `--color-elevated`, borda `--color-border-strong`) com o alto-falante como botão de mudo (`.met-mute`, 44 px com margens de −12 px, rótulo fixo "Silenciar o metrônomo" e `aria-pressed` = mudo, sem trocar o rótulo), o rótulo "Volume" e o percentual (ou "Mudo") e o controle deslizante (trilha de 6 px, preenchida em `--color-accent`, bolinha de 18 px; com mudo, vai a 0, sem preenchimento e com a bolinha em `--color-muted`, e mexer nele tira o mudo); "···" de 56 px para timbre e tátil). Os ícones são de traço (`metronome/icons.tsx`, `currentColor`), sem caractere no lugar. Com reduzir movimento, sem piscar. **Erro**: caixa `.met-error` em `--color-error-soft` com "Tentar de novo" de 44 px (`.btn`) e `.metronome-retry` na barra da cifra (`--color-error`) | `metronome/MetronomePanel`, `ui/redesign-metronome.css` |
| **Folhas do metrônomo** | padrão `.sheet` (alça, título 18/800, ações de 46 px, `.sheet-scrim`): **BPM** (teclado numérico, inteiro de 40 a 240; "Aplicar" primário e "Cancelar"); **Compasso** (numerador de 1 a 16; denominador 2, 4, 8 ou 16; tambor com o valor atual em 26 px/700 sobre pílula de 46 px e os vizinhos anterior e seguinte tocáveis em 18 px `--color-muted`; legenda "ACENTO DE CADA TEMPO" em 11/12 px, 700, caixa-alta, e blocos de 60 px); **Subdivisão** (grade de 3 colunas de `.met-option`, 44 px; escolhido com `--color-accent-soft` e borda `--color-accent-text`; Confirmar aplica); **Timbre e tátil** (cartões de timbre aplicados na hora; interruptores `role="switch"` de linha inteira (mín. 44 px; título em negrito e descrição em `--color-muted`; trilho de 52x30 px com bolinha: ligado em `--color-accent` com a bolinha `--color-on-accent`; desligado em `--color-border-strong` com a bolinha `--color-text`; "Clique mecânico na roda" e "Piscar os blocos na batida"); **Presets** (salvos só no aparelho; os de fábrica não apagam, só os da pessoa saem, com lixeira de traço de 18 px em alvo de 44 px na cor `--color-error`) | `metronome/*Sheet.tsx`, `.sheet` em `ui/redesign-ministries.css`. Z-index: as folhas (`.sheet`) ficam em 50; o `.dialog-backdrop` do `ConfirmDialog` fica em 60, acima delas |
| **Aba Mais** | perfil + selo de papel; **Pessoas do ministério** e **Estatísticas do ministério** (admin do ministério), **Importar** (admin do ministério ou da app → importação em lote), **Avisos** (linha de menu com ação e estado; membro e admin), **Gestão** (admin da app, com as telas Ministérios, Admins da app e Estatísticas da app), Sair; sem "Em breve" | `MaisPage` |
| **Linha de menu com ação e estado** | `.menu-row` com ícone à esquerda, título + apoio (muted) no meio e pílula de 44 px à direita. Pílula primária (`.btn-primary`, âmbar) para Ativar; secundária (`--color-elevated`) para Desativar; sem pílula em bloqueado, iPhone fora da tela inicial e sem suporte. Com avisos ativos, segunda linha "Enviar aviso de teste" (texto em `--color-accent-text`). Estados: carregando, pode ativar, ativando, ativa, desativando, bloqueada, iPhone fora da tela inicial, sem suporte, erro (texto muted igual a "pode ativar", com pílula "Tentar de novo"). Ver `src/push/AvisosRow.tsx`, `ui/redesign-push.css` | `AvisosRow`, `redesign-push.css` |
| **Aviso do sistema** | título e corpo; `tag` por repertório e tipo (`setlist-<id>-novo` para o repertório novo, `setlist-<id>-ensaio` para os três lembretes do ensaio, que se substituem; com `renotify`, o aviso que substitui outro alerta de novo; `aviso-teste` para o teste; ver `apps/functions/src/push/newSetlist.ts` e `rehearsal.ts`); badge monocromático (`/icons/badge-96.png`: branco com transparência); ícone da PWA (`/icons/icon-192.png`) | notificação do sistema (`firebase-messaging-sw.js`) |
| **Botões** | secundário: pílula `--color-elevated`; **ação**: pílula âmbar (`.btn-primary`, peso 800); neutro: `--color-primary` (login, chip ativo, avatar) | `styles.css`, `redesign-forms.css` |
| **Campo de busca** | pílula 46 px; × à direita (alvo 44 px, disco 22 px `--color-elevated`, ícone `--color-muted`) só enquanto há texto; limpa pelo mesmo `onChange` e devolve o foco ao campo; o × nativo do `type=search` é escondido | `SearchInput`, `.search-field` |
| **Cartão de escala** | linha da lista da Agenda: bloco de dia e mês à esquerda (`--color-elevated`, 56 px), título em `--color-text` e dia da semana com horário e "Sem repertório" em `--color-muted`; separado por borda inferior `--color-border`; sem link até a tela de detalhe (#198) | `.agenda-card`, `ScheduleCard` |
| **Atalho de cabeçalho** | ícone de 20 px em círculo de 44 px no slot de ações do cabeçalho ("Minha indisponibilidade" para todos, calendário com X — só o X em `--color-error`, o resto em cor de texto; etiqueta "Funções da escala" só admin); cor de texto, sem fundo | `.agenda-icon-link`, `.unavailable-icon-x`, `IndisponibilidadeLink`, `FuncoesGearLink` |
| **Campos** | 46 px, raio 12, rótulo 13 px muted, selo "· lido do PDF" verde. **Campo travado** (`readOnly`, hoje a Data de repertório realizado para membro): mesmo fundo (`--color-surface`), texto em `--color-muted` (`.input[readonly]`, 7,7:1 no claro e 6,4:1 no escuro, AA); segue focável, sem cadeado, e o apoio `.field-help` vai por `aria-describedby`. Campo desabilitado (`:disabled`, enquanto salva) usa o mesmo texto muted | `.input`, `.field`, `redesign-forms.css` |
| **Dia + Hora do ensaio** | `fieldset` com legenda "Hora do ensaio (opcional)" (13 px muted, sem borda); Dia (`type="date"`) e Hora (`type="time"`) lado a lado (proporção 3:2) em `.rehearsal-row`, cada um com rótulo 13 px muted. O × (`.search-clear` + `.rehearsal-clear`: alvo 44 px, disco 22 px `--color-elevated`, ícone `--color-muted`) só aparece enquanto há dia ou hora e limpa os dois. Ajuda embaixo em `.field-help` (13 px muted): "Quem ativou os avisos é lembrado na véspera, no dia e 1 hora antes."; erro de campo só texto | `SetlistFormDialog`, `redesign-forms.css` |
| **Linha do ensaio** | Na tela do repertório: relógio 14 px em `--color-accent-text` (`aria-hidden`) + "Ensaio dom · 22/11 às 18h30" em `--color-text`, peso 500 na tela do repertório (o cartão do Próximo culto usa 400; sempre dia da semana abreviado e data, nunca "hoje" nem "amanhã"; abreviações `dom seg ter qua qui sex sáb`); depois da hora passar, linha e relógio em `--color-muted`. No cartão "Próximo culto", a segunda linha é sempre `--color-muted`, peso 400, sem relógio. Sem hora, nada. A hora se edita no menu ⋯ da tela do repertório, em "Editar data, rótulo e ensaio". | `RehearsalLine`, `redesign-setlists.css` |
| **Blocos de reprodução (repertório)** | Coluna `.playback`: linha `.playback-row` com os sons lado a lado (um som ocupa a largura toda por `flex`), altura 52 px, raio 13. Cada bloco tem o círculo do ícone (34 px, `--color-accent-soft`; pad com três barras, metrônomo com o pêndulo), e o rótulo fica acima do valor (rótulo 11/700 caixa-alta em `--color-faint`; valor em mono 15/700). ■ de 44 px com margem −4 (`.playback-block-stop`, disco de 36 px em `--color-error-soft`, quadrado de 12 px). O toque no corpo abre a faixa de volume (`aria-expanded` e `aria-controls`): alto-falante, nome, controle de 44 px e percentual, em `--color-surface-active`. Carregando tem o visual de aberto; erro com borda `--color-error` e o valor "Falhou" | `PlaybackBlocks`, `redesign-setlists.css` (`.playback`) |
| **Repertório (leitura e organizar)** | Lista única com divisórias (`.setlist-items`, sem cartão por linha): linha de 68 px, número em `--color-faint`, título 16/700, cantor 13 muted; tom em pílula de 44 × 36 px (`--color-accent-soft`, borda `--color-accent-border`, alvo de 44 px pelo `::after`); chevron de 18 px em `--color-faint`. Sem edição (repertório removido ou sem permissão de edição), o tom aparece em texto muted numa caixa de 36 px; música removida mostra ✕ muted no mesmo lugar (`aria-hidden`). Organizar: − de 14 px sobre o disco de 28 px em `--color-error-soft`, alça de 36 × 44 e "Adicionar louvor" tracejado de 56 px. Topo de 54 px com "Voltar" em `--color-text`, Organizar e ⋯ (36 px, com alvo de 44). Adicionar flutuante de 48 px | `SetlistPage`, `SetlistItemRow`, `SortableItems`, `redesign-setlists.css` (`.setlist-page`) |
| **Aviso com Desfazer** | pílula de 48 px fixa no rodapé (16 px das bordas, 28 px do fundo, `--color-elevated`), título em negrito, por 5 s, `role="status"`; pausa com foco e hover; a ação "Desfazer" tem 36 px e alvo de 44 px. Falha ao remover ou desfazer: mesmo lugar, raio 18 (não pílula), borda `--color-error`, `role="alert"` e "Tentar de novo"; sem transição com reduzir movimento | `UndoToast`, `.setlist-alert`, `redesign-setlists.css` |
| **Linha de indisponibilidade (Minha indisponibilidade)** | lista `.funcao-list` com `.funcao-row`; coluna de duas linhas (`.indisp-row-text`): data em `.funcao-row-name` e motivo opcional em `.indisp-reason` (`--color-muted`, 14 px); lixeira `TrashIcon` em `.funcao-trash` (alvo de 44 px, remoção direta, sem confirmação). Para o admin, seção "Indisponibilidade da equipe" abaixo (`.indisp-equipe`): nome, data e motivo, sem lixeira | `agenda/IndisponibilidadePage.tsx`, `ui/redesign-agenda.css`, `ui/menuIcons.tsx` |
| **Folha em dois passos (Nova escala)** | uma só `.sheet`; sobretítulo "Passo N de 2" e título trocam com o passo; passo 1 "Cancelar"/"Continuar", passo 2 "Voltar"/"Criar escala"; voltar preserva o que foi preenchido e escolhido; só grava no fim | `agenda/NovaEscalaSheet.tsx`, `agenda/EscalaTeamStep.tsx` |
| **Chip de pessoa escalada** | pílula de 44 px em `--color-elevated` com nome e ×; o toque remove. Indisponível na data: `--color-warn-soft` e `--color-warn`, com o texto "Indisponível" (nunca só a cor) e um único aviso `.escala-aviso` no topo, que não bloqueia | `.escala-chip`, `.escala-chip--conflito`, `.escala-aviso` |
| **Seletor de pessoa** | `Dialog` no topo com busca por nome, sobre a folha; ★ em `--color-accent` e no início da lista para quem tem a função no perfil; selos "Indisponível nessa data" (âmbar, com o motivo, selecionável) e "Já escalado" (azul, desabilitado) | `agenda/MemberPickerDialog.tsx` |
| **Alternância de lista (Funções)** | `role="switch"` em cada linha (`.funcao-switch`, alvo mínimo 44 px); trilho 52×30 px em `--color-border-strong`, ligado em `--color-accent` com bolinha `--color-on-accent`; estado em `aria-checked` | `agenda/MemberRolesSheet.tsx`, `ui/redesign-agenda.css` |
| **Alertas** | caixa suave vermelha (alerta de página); aviso de sucesso `.notice`; erro de campo só texto | `redesign-states.css` |
| **Diálogos** | cartão 22 px com ações em pílula. **Destrutivo** = Cancelar neutro à esquerda + botão de confirmar vermelho sólido à direita (`--color-error`, texto `--color-on-primary`), ambos 46 px; foco inicial no Cancelar; Escape cancela; sem digitar nada para confirmar. Lista longa (Adicionar música): `.dialog-head` fixo no topo, com título, × `.dialog-close` (`aria-label` "Fechar", alvo 44 px, disco 22 px), busca e filtros; sem botão de rodapé; o `.dialog` é a única rolagem. Essa janela fica presa no topo (`.dialog-backdrop-top`, até 85dvh), para não mudar de lugar com a busca nem cair atrás do teclado. Esc e × fecham. | `.dialog`, `ConfirmDialog`, `.confirm-actions`, `.dialog-head` |
| **Aviso de atualização** | pílula no topo, centralizada, botão âmbar "Atualizar" | `UpdatePrompt` |
| **Convite (cartão do topo da aba Músicas)** | cartão fixo no topo da aba Músicas, só membro e admin, abaixo da barra de status; componente `ConviteCard` (classe `.convite`; título 15 px 800, apoio 13 px muted; "×" com aria-label "Agora não", alvo 44 px e disco 28 px; pílula âmbar de 36 px com alvo 44 px). **Instalar** (`InstallCard`): logo `icons/icon.svg` 48 px, título "Cifras como app", apoio "Abra direto da tela inicial"; Android/Chromium: "Adicionar" abre o diálogo de instalação; iPhone/iPad com Safari: sem botão, apoio "Toque em Compartilhar e depois em Adicionar à Tela de Início". Some no app instalado e em outros navegadores sem o evento. **Avisos** (`AvisosCard`): só no app instalado e com status "disponível"; tile do sino 48 px em `--color-accent-soft` (traço `--color-accent-text`), título "Ative os avisos", apoio "Repertório novo e lembrete do ensaio", pílula "Ativar" (durante o toque: "Ativando…", desabilitada). Os dois nunca aparecem juntos. "×" dispensa por 30 dias, com chave própria em cada convite | `ConviteCard`, `InstallCard`, `AvisosCard`, `pwa/useInstallPrompt.ts`, `ui/redesign-install.css` |
| **Entrada do ministério** (telas 34 a 37: escolha, confirmar pedido, pedido enviado, pedido recusado) | cartão de lista de 24 px com linhas de 72 px (tile, nome, cidade, chevron); diálogo de confirmação sobre o scrim; "Pedido enviado" com ícone de 64 px e cartão do pedido; "Sair" sempre visível. Quem não tem ministério vê só ela, em qualquer rota | `.entry-card`, `.entry-row`, `.entry-footer`, `.entry-alert`, `.entry-icon`, `.entry-sent` em `ui/redesign-ministries.css` (`.access-screen` e `.access-exit`, em `ui/redesign-access.css`, ficam: são a falha de carregamento do `RequireAccess` e o Sair do `SignOutButton`) |
| **Contador** (pedidos pendentes) | pílula âmbar 24 px com número; some com zero; acima de 99 mostra "99+"; `aria-hidden` (o rótulo da linha diz a quantidade) | `.count-badge` em `ui/redesign-ministries.css` |
| **Pílula de papel** | 20 px, raio 6; variantes membro (neutra), admin (âmbar 40% na borda) e admin da app (fundo `--color-primary`); texto sempre visível, nunca só cor | `.role-badge--member`, `.role-badge--admin`, `.role-badge--app` em `ui/redesign-ministries.css` (base `.role-badge` em `ui/redesign.css`) |
| **Pílula de estado** | 22 px, âmbar: "Aguardando", "N pedidos", "1 pedido"; linha sem pedidos reserva 22 px de largura | `.mn-status-pill` em `ui/redesign-ministries.css` |
| **Seletor de papel** | pílula de 36 px visuais com alvo de 44 px (`::before`); neutra (Membro, Não), ativa (Admin, Sim, âmbar) e desabilitada (a própria pessoa, `aria-disabled`, sem chevron); abre `role="menu"` | `.mn-role-select`, `.mn-role-select--active`, `.mn-role-select--disabled`, `.mn-role-select--yesno` (Sim/Não, sem chevron) em `ui/redesign-ministries.css` |
| **Linha de pessoa** | cartão de 18 px com avatar de 44 px (iniciais de `initialsOf`; a própria pessoa com fundo `--color-primary`), nome, e-mail e seletor de papel à direita | `.person-row`, `.person-row-avatar`, `.person-row-avatar--self` em `ui/redesign-ministries.css`; `ui/initials.ts` |
| **Cartão de pedido** | cartão de 18 px com avatar, nome, e-mail, "Pediu em dd/mm" (ou linha de destino na Gestão) e duas pílulas de 44 px: Recusar (neutra) e Aprovar (`.btn-primary`) | `.request-card`, `.request-card-actions`, `.request-card-decline`, `.request-card-approve` em `ui/redesign-ministries.css` |
| **Chip de destino** | "Quer entrar em" + pílula de 26 px com tile mini e "{Ministério} · {Cidade}" (só na Gestão) | `.dest-chip`, `.dest-chip-label` em `ui/redesign-ministries.css`; tile `.min-tile--mini` |
| **Tile do ministério** | quadrado com as 2 iniciais (`initialsOf`: sem "de", "da", "do", "das", "dos", "e"; "Casa de Oração" = CO); tamanhos padrão 44, diálogo 48, compacto 40 e mini 18 | `.min-tile` (`--dialog`, `--compact`, `--mini`) em `ui/redesign-ministries.css`; `ui/initials.ts` |
| **Menu de ação** | pop-over de 216 px (no máximo a largura da tela menos 32 px) colado ao seletor; itens de 44 px; item destrutivo em `--color-error`; fecha com toque fora e Esc; `role="menu"` | `.action-menu`, `.action-menu-item`, `.action-menu-item--danger` em `ui/redesign-ministries.css` |
| **Filtro de ministério (Estatísticas)** | pílula `.stats-filter` com o rótulo "Ministério", o valor e o chevron; abre um `.action-menu` (`.stats-filter-menu`, colado à pílula); fecha com toque fora e Esc, como o menu de ação. Só na Estatísticas da app | `.stats-filter*` em `ui/redesign-stats.css`; `StatsPage` |
| **Ícones de menu** | caixa de 20 px nas linhas de menu (`.menu-icon`, traço 1,9) e chevron de fim de linha de 18 px (traço 2,4) | `MenuIcon` e `CHEVRON` em `ui/menuIcons.tsx`; usados em `MaisPage`, `GestaoPage`, `SongList` e `StatsPage` |
| **Folha e scrim** | folha inferior de 24 px no topo, alça de 40 x 4, título 18/800, ações de 46 px (Cancelar `flex: 1`, primária `flex: 1.5`); fundo atrás em `--color-scrim`; `role="dialog"`, Esc e toque no scrim fecham | `.sheet`, `.sheet-handle`, `.sheet-actions`, `.sheet-scrim` em `ui/redesign-ministries.css`; diálogo de confirmação em `.dialog` |
| **Esqueleto** | blocos `--color-elevated` sem borda (título, linha, tile, avatar, pílula); pulso de 1,2 s, estático com `prefers-reduced-motion`; contêiner com `aria-busy="true"` e "Carregando…" oculto | `.skeleton` e variantes `.skeleton-title`, `.skeleton-line`, `.skeleton-tile`, `.skeleton-avatar`, `.skeleton-pill` em `ui/redesign-ministries.css` |
| **Estados de bloco** | vazio (`.empty-card`, cartão de 18 px; `.empty-card--search`, de 24 px e centralizado; título 15/700 e apoio 13 muted); erro (`.error-box`, caixa `--color-error-soft`, texto em `--color-error`, "Tentar de novo" em `.btn-primary`, na Gestão `.btn btn-primary`, 44 px); sucesso (`.notice`, prefixo "✓"); informativo (caixa `--color-elevated` com borda) | `.empty-card`, `.error-box` em `ui/redesign-ministries.css`; `.notice` em `ui/redesign-states.css` |
| **Tela de estado sem cabeçalho** | tela inteira de "não encontrado" (ex.: repertório, tela 49): "‹ Voltar" no topo, conteúdo centralizado na vertical e alinhado à esquerda, sem barra inferior. Bloco de ícone 64 px com raio 20 px (`--color-elevated`, borda `--color-border-strong`), título 30 px/800 (exceção às telas de estado, sem cabeçalho), apoio 15 px muted, botão `.btn-primary` de largura total. Espaços: ícone→título 16 px, título→texto 8 px, texto→botão 28 px. Corpo sem cartão (sem borda nem fundo; não usar `.empty-card` nem `.empty-card--search`) | `.setlist-not-found`, `.setlist-not-found-body` e `.setlist-not-found-icon` em `ui/redesign-setlists.css`; `SetlistNotFound.tsx` |
| **Títulos de bloco do Mais e da Gestão** | cartão de perfil de 24 px com avatar quadrado de 56 px (`--color-primary`), eyebrow, título de seção 18/800 e contagem em 13 muted | `.mn-profile-card`, `.mn-profile-avatar`, `.section-eyebrow`, `.mn-section-title`, `.section-count` em `ui/redesign-ministries.css` |
| **Faixa de teste** | faixa no topo, só no site de teste (`louvor-hajaluz-teste`): texto "TESTE · #N" (13 px, negrito, centralizado) sobre `--color-warn-soft`, com `--color-warn`; no topo da página, rola com o conteúdo; nunca cobre controles (sem `sticky` nem `fixed`), com `env(safe-area-inset-top)`. Não aparece em produção (sem `VITE_TEST_BANNER`) | `TestBanner`, `.test-banner` |

Textos fixos dos avisos (pt-BR, usar exatamente):

- Linha Avisos: "Receba repertório novo e lembrete do ensaio neste aparelho"; "Ativados neste aparelho"; "Bloqueados no navegador. Libere as notificações nas configurações do site e volte aqui"; "Instale o app na tela inicial para receber avisos" + "No Safari: Compartilhar › Adicionar à Tela de Início"; "Seu navegador não permite avisos"; "Não foi possível ativar os avisos. Tente de novo."; "Aviso de teste enviado. Ele chega em instantes."; "Não foi possível enviar o teste.". Estados transitórios: "Verificando…", "Ativando…", "Desativando…" (texto muted, pílula desabilitada). Pílulas: "Ativar" (primária), "Desativar" (secundária), "Tentar de novo" (primária, em erro) e "Enviar aviso de teste" (segunda linha, com avisos ativos). Erros usam a caixa vermelha de alerta (`.push-alert`); o sucesso do teste usa `.notice`.
- Aviso do sistema: "Novo repertório" / "{rótulo} · {dia} {dd/mm}"; "Ensaio amanhã às {hora}" / "{rótulo} · {dia-sem dd/mm}. Toque para ver os louvores." (24 h antes); "Ensaio hoje às {hora}" / mesmo corpo (08h00 do dia do ensaio, só para ensaio às 11h00 ou depois); "Ensaio em 1 hora" ou "Ensaio em {N} min" / "{rótulo} · {hoje|amanhã} às {hora}. Toque para ver os louvores." (até 60 min antes; N ≥ 59 vira "1 hora"); "Ensaio mudou para {hora}" ou "Ensaio mudou para {dia-sem dd/mm} às {hora}" / "{rótulo} · {dia-sem dd/mm}. Toque para ver os louvores."; "Aviso de teste" / "Está tudo certo. Você vai receber os avisos do Church Cifras neste aparelho.". `{hora}` no formato `18h30`; `{dia-sem dd/mm}` no formato `sáb 21/11`.

Estados obrigatórios por tela: **carregando, vazio, erro**. Ver a tela "Estados e avisos" no Paper.

## 6. Regras de produto que afetam o visual

- Papéis: sem ministério, só a entrada (escolher e pedir ministério); membro troca tom, cria e edita repertórios (não apaga nem muda a data de realizado); admin do ministério faz tudo nos repertórios, sobe cifras e gerencia pedidos e membros; admin da app gerencia ministérios e a app. Controles que o papel não pode usar **não aparecem**.
- Mudar tom: o espaçamento afasta acordes vizinhos; **não** existe aviso de "acorde encosta". Vermelho só
  para o que não coube (vizinho que não é acorde ou margem).
- O PDF é sempre papel branco, inclusive no tema escuro.
- WhatsApp: o botão usa o glifo, mas abre a folha de compartilhar do aparelho (Web Share API).

## 7. Acessibilidade

- Botão só com ícone leva `aria-label` (nome da ação). `aria-current="page"` só para a página atual
  (a pílula de tom padrão na lista usa classe `is-default`, não `aria-current`).
- Foco visível (`:focus-visible` com `--color-accent`), alvos ≥ 44 px, sem informação só por cor. Um elemento com anel de posição (o metrônomo) tem o foco com offset de 2 px, o anel com offset 0: são distinguíveis.
- Cartão clicável (§5): o foco e o pressionado valem para o cartão inteiro (o Próximo culto só tem foco), e o link mantém o nome de hoje. Nenhum botão fica dentro de um link.
- O botão de tema diz para qual tema vai ("Mudar para o tema claro/escuro").

## 8. Paper: mapa das telas

Linha 1 (originais): `01 Músicas`, `02 Repertório`, `03 Busca`, `04 Banda (tocando; bolinha verde na aba)`, `05 Mais (admin)`,
`06 Cifra (overlay)`. Demais: `04b Banda (desligado, layout antigo)`, `04c Banda (desligado, como no app; tons salvos com borda âmbar)`, `05b Mais (membro/visitante; obsoleta: visitante não vê Mais)`, `07 Músicas (membro)`,
`08 Cantores`, `09 Cantor`, `10 Cifra (PDF)`, `10b Cifra (PDF em tela cheia)`, `11 Mudar tom (painel)`, `12 Repertório (editar)`,
`13 Repertório (visitante; obsoleta: visitante não vê repertórios)`, `14 Adicionar louvor`, `15 Tom do item`, `16 Repertório · menu e diálogos`,
`17 Cifra no repertório`, `18 Cifra · menu admin`, `19 Admin · editar e apagar`, `20 Login`, `21 Nova cifra`,
`22 Nova cifra · escolher / erro`, `23 Importar em lote`, `24 Pessoas`, `25 Estados e avisos`,
`28 · Músicas · convite para instalar`, `29 · Músicas · convite para instalar (iPhone)`, `32 · Músicas · convite para ativar avisos`, `30 · Avisos · estados`, `31 · Aviso do sistema`, `33 · Visitante sem acesso` (obsoleta: a entrada agora é a 34, Escolha seu ministério).
Pacote dos ministérios (escuro): `34 Escolha seu ministério`, `35 Confirmar pedido`, `36 Pedido enviado`, `37 Pedido recusado`, `38 Mais (membro)`, `39 Mais (admin do ministério)`, `40 Mais (admin da app e da Haja Luz)`, `41 Pessoas do ministério`, `42 Gestão`, `43 Ministérios`, `44 Novo ministério`, `45 Ministério (detalhe)`, `46 Estatísticas da app`, `47 Estatísticas do ministério`, `48 Admins da app`, `49 Repertório não encontrado`, `50 Ministérios · estados`.
**Tema claro:** `L1 Músicas`, `L2 Repertório`, `L3 Cifra`, `L4 Mudar tom`, `L5 Banda tocando (bolinha verde na aba)`, `L6 Mais (admin)`,
`L7 · Músicas · convite para instalar (claro)`, `L8 · Músicas · convite para instalar (iPhone, claro)`, `L9 · Avisos · estados (claro)`, `L10 · Músicas · convite para ativar avisos (claro)`, `L11 · Mais (membro, claro)`, `L12 · Mais (admin do ministério, claro)`, `L13 · Mais (admin da app e da Haja Luz, claro)`, `L16 · Banda (claro)` (substituída), `L17 · Banda · aba Pad (claro)`, `L18` (substituída), `L19 · Metrônomo (claro)`, `L19b · folha de timbre (claro)`
(tokens `--color-light-*`; o Paper não troca variáveis por artboard, então o claro são artboards próprios).

Cifra com BPM e metrônomo (só escuro; a cifra não é tela raiz, então sem `L14`/`L15`): `51 · Cifra com BPM`, `52 · Cifra · metrônomo ligado`, `52b · Cifra · metrônomo ligado (reduzir movimento)`, `53 · Definir BPM (folha: válido, com Remover)`, `53b · Definir BPM (folha: inválido)`.
Aba Banda (escuro, atual): `57 · Banda · aba Pad`, `57e · Banda · aba Pad (pad tocando)`, `58 · Metrônomo, tocando`, `58b · desligado`, `58c · Folha de BPM`, `58d · Folha de compasso`, `58e · Folha de subdivisão`, `58f · Folha de timbre e tátil`, `58g · Folha de presets`, `58h · Estados`. `04`, `04b`, `04c` e `L5` são o layout anterior ao cartão do metrônomo; `54`, `55`, `57b` a `57h` (exceto `57e`) e `L16` foram substituídas (ver as telas acima).
Numeração nova continua a sequência; telas claras seguem `L<n>`.

Repertório, modos leitura e organizar (#171): telas `12g` a `12m` (escuro, com estados em `12l` e membro em `12m`) e `L20` (claro).

## 9. Fluxo: Paper sempre em dia

1. **Antes** de implementar uma tela nova ou mudar uma existente, veja/atualize o desenho no Paper
   (agente `designer`, MCP `paper`). Tokens novos entram no Paper (`create_tokens`/`set_tokens`) e aqui.
2. **No mesmo PR** do código, o Paper tem que refletir o resultado final (escuro **e** claro quando a tela
   é uma das raiz). Marque no PR o que foi atualizado.
3. Nome do artboard: `NN · Nome` (e `L<n> · Nome (claro)`); posição em grade (colunas de 470 px, linhas de 944 px).
   Conferir com `get_screenshot` e chamar `finish_working_on_nodes`.
4. Para ler valores do Paper no código use `get_jsx`/`get_tokens` (nunca medir em screenshot).
5. Se o Paper MCP estiver indisponível (limite, offline): escreva no PR "Paper pendente: <o que>" e atualize
   assim que possível; não deixe virar esquecimento.
6. Decisões de produto de tela (ex.: o que cada papel vê) ficam registradas aqui na seção 5/6.

## 10. Checklist de PR de UI

- [ ] Só tokens (sem cor fixa); claro **e** escuro conferidos
- [ ] Estados vazio, carregando, erro (e quem não tem ministério) tratados
- [ ] Alvos ≥ 44 px, `aria-label` nos botões de ícone, 360 px sem rolagem horizontal
- [ ] Padrão das seções 4–5 seguido; estilo novo escopado no `redesign*.css` certo
- [ ] Paper atualizado (escuro e claro) e este documento ajustado se o padrão mudou
