# Mapa do sistema — Church Cifras

Resumo do que o app faz hoje, para os agentes de negócio lerem antes de refinar uma issue. Cada PR de entrega atualiza este arquivo; o `code-reviewer` cobra quando faltar. Quando um spec e o código divergem, vale o código e a divergência vai em "Limites conhecidos e pendências". Detalhes: specs em `docs/superpowers/specs/`, [design-system.md](design-system.md), [deploy.md](deploy.md). Fontes: os specs, `design-system.md`, `deploy.md`, `firestore.rules`, `storage.rules`, `firebase.json`, `.github/workflows/deploy.yml` e `site-teste.yml`, `apps/functions/src/index.ts`, `apps/web/src/App.tsx` e `apps/web/src/setlists/dates.ts`.

**Em uma frase:** site de cifras (PDFs com acordes) do ministério de louvor de uma igreja: busca, abre a cifra no celular, troca o tom sobrepondo acordes novos no PDF, monta repertórios de culto e toca um pad ambiente no tom da música. Todo acesso exige login Google e liberação de um admin (quem não foi liberado vê só a tela de acesso); não há link público para as cifras. A única página aberta é a landing page (`/conhecer/`).

Stack: React + TypeScript (`apps/web`), Cloud Functions Node (`apps/functions`), núcleo de acordes (`packages/chords`), sobreposição no PDF (`packages/overlay`), Firebase (Hosting, Auth, Firestore, Storage), monorepo npm. Região `southamerica-east1`.

## Telas

Rotas em `apps/web/src/App.tsx`. Tudo fora de `/login` e da landing page `/conhecer/` exige login e liberação (`RequireAuth`, depois `RequireAccess`); rota desconhecida volta para `/`.

| Rota | Tela | Quem acessa | O que faz |
| --- | --- | --- | --- |
| `/conhecer/` | Landing page (#279) | qualquer um | Página pública separada do app (`apps/web/conhecer/index.html` e `src/landing/`), sem React nem Firebase: apresenta escala, repertório, cifra, pad e metrônomo numa história guiada pela rolagem: um celular preso na tela mostra um culto de exemplo, que reage à rolagem e ao toque (nada é gravado; `story.ts` conduz `demo.ts`). Em tela baixa ou sem JavaScript, vira página corrida. O pad toca um trecho público de 20 s (`src/landing/audio/pad-demo.m4a`, 216 KB, baixado só no primeiro toque; um tom gravado, os outros 11 por velocidade), única exceção à regra de não versionar áudio; os loops do app seguem só no Storage. Traz também perguntas e respostas. Ainda sem link no app, com `noindex` e sem assinatura. `/conhecer` redireciona para cá. Nome e endereço só em `build/landing.ts`; fora do precache e do fallback do service worker |
| `/login` | Login | qualquer um | Entrar com Google. Abrir um link sem estar logado leva ao login e, depois, volta ao destino |
| `/` | Início | membro e admin do ministério | Cartão "Próximo culto"; abas Músicas, Harpa, Cantores e Repertórios; busca; "＋ Nova cifra" só admin (do ministério ou da app); "＋ Novo repertório" para membro e admin do ministério; convites da aba Músicas (ver PWA) |
| `/agenda` | Escala | membro e admin (criar escala só admin) | Lista de escalas (dia, título, dia da semana e horário; e quantos louvores tem o repertório ligado, ou "Sem repertório"); tocar abre a escala. "＋ Nova escala" só admin, em dois passos: título (com sugestões de nome para tocar), data e horário (obrigatórios) e depois quem vai servir em cada função (opcional), por seção, com várias pessoas de uma vez, "Repetir última equipe" (preenche só as funções vazias) e "+ Nova função". Ao criar, um resumo leva à escala já em edição. Quem está indisponível na data aparece marcado, com o motivo, e gera um aviso que não impede escalar. Só grava no fim. "Replicar para todos os [dia]s deste mês" cria uma escala em cada data seguinte do mês, com a mesma equipe e horário; quem está indisponível em uma delas fica fora só dela, e a tela diz quem e quando antes e depois de criar. O cartão das escalas de hoje em diante conta a presença (confirmados, pendentes e, se houver, ausentes). Aba Minha Escala: as escalas de hoje em diante em que a pessoa serve, com "Confirmar presença" e "Marcar ausente" em cada função pendente. Cabeçalho: Funções (admin) e Minha indisponibilidade (todos) |
| `/pad` | Banda | membro e admin | Banda com as abas Pad (grade de 12 tons, volume e parar) e Metrônomo (BPM manual 40 a 240, roda, Tap, compasso, acentos, subdivisões, timbres, presets só no aparelho e volume com mudo) |
| `/mais` | Mais | conforme o papel | Perfil e papel no ministério; Pessoas do ministério e Estatísticas do ministério (admin do ministério); Importar (admin do ministério; admin da app que não é admin do ministério, no card Aplicativo); Avisos (membro e admin); Gestão (admin da app); Sair |
| `/cantores/:artistId` | Cantor | membro e admin | Músicas do cantor, com filtro próprio |
| `/musicas/:songId` | Visualizador | membro e admin | Cifra em PDF, atalhos dos tons salvos, barra de ações, Mudar tom |
| `/repertorios/:id` | Repertório | membro e admin do ministério | Louvores com tom; leitura é o modo padrão para todos. "Organizar" (só quem edita) traz remover com Desfazer por 5 s, tom e alça; editar data, rótulo e ensaio (membro não muda a data de realizado), compartilhar; blocos Pad e Tempo aparecem enquanto algum som toca. Id inexistente ou de outro ministério: "Repertório não encontrado" (`SetlistNotFound`) |
| `/nova` | Nova cifra | admin do ministério ou da app | Upload de PDF com formulário |
| `/pessoas` | Pessoas do ministério | admin do ministério | Pedidos pendentes (aprovar ou recusar), membros (tornar admin ou membro; remover com confirmação); contador de pedidos |
| `/estatisticas` | Estatísticas do ministério | admin do ministério | Só o ranking do ministério |
| `/importar` | Importar em lote | admin do ministério ou da app | Vários PDFs de uma vez (pensada para computador) |
| `/agenda/:id` | Escala (detalhe) | qualquer membro do ministério | Abas Equipe e Repertório (`?aba=repertorio`). Repertório: os louvores ligados à escala (tocar abre a cifra) e "Editar repertório"; sem nenhum, "+ Criar repertório deste dia" (já ligado) e "Ligar a esta escala" para os do mesmo dia sem escala; qualquer membro. Equipe abre lendo: título, data, horário e a equipe nas seções Voz & Liderança e Banda, com o ícone da função e o selo de presença de cada pessoa; "Compartilhar" gera o texto para WhatsApp (sem presença nem indisponibilidade); cartão "Sua participação" para quem está escalado, com os botões de resposta enquanto pendente e a escala não passou. O admin toca em Editar para adicionar uma ou mais pessoas por função (gravação imediata; indisponível aparece com o motivo e pode ser escalado), remover com Desfazer, criar função e excluir a escala com a equipe, com confirmação. Só o admin vê indisponibilidade e atribuições órfãs ("Saiu do ministério", "Função excluída") |
| `/agenda/funcoes` | Funções da Escala | admin do ministério | Cadastra e exclui funções, escolhe a seção e o ícone de cada uma e marca as funções de cada membro. Entrada pelo cabeçalho da Escala (#194) |
| `/agenda/indisponibilidade` | Minha indisponibilidade | qualquer membro | Registra, edita e remove (com Desfazer) as próprias datas em que a pessoa não pode se apresentar: um dia ou um período de até 31 dias, com motivo opcional (até 120 caracteres). Avisa se a data já está registrada ou tem escala, e marca as datas em que a pessoa está escalada. O admin do ministério vê também a da equipe (nome, função, data, motivo e quem está na escala), com busca a partir de 6 registros; registra para outra pessoa, escolhida na folha, e edita ou remove só o que ele mesmo registrou. A pessoa vê "Registrada pelo admin" e pode editar ou remover. Entrada pelo cabeçalho da Escala (#194) |
| `/gestao`, `/gestao/ministerios`, `/gestao/ministerios/:id`, `/gestao/admins`, `/gestao/estatisticas` | Gestão | admin da app | Ministérios (criar; editar nome e cidade), admins da app, Estatísticas da app (cards e filtro por ministério) |
| qualquer rota | Entrada (pasta `apps/web/src/ministries/entry`) | logado sem ministério e sem ser admin da app | Escolher o ministério, confirmar o pedido, "Pedido enviado" (cancelar) ou "Pedido recusado" (escolher de novo); Sair. Aprovado, o app abre sem sair e entrar; a URL não muda |
| `/` (primeira vez) | Onboarding (pasta `apps/web/src/onboarding`) | membro e admin do ministério, uma vez por conta, inclusive quem já era membro | Boas-vindas com as funções do app; o membro marca as próprias funções e o admin vê atalhos para preparar o ministério; avisos ou instalação, conforme o aparelho; próxima escala e próximo culto. "Pular" encerra em qualquer passo. Só abre quando a sessão começa por uma aba da barra inferior: link direto (cifra, repertório, aviso) abre o destino. Enquanto lê a conta, mostra "Preparando o app…", com "Abrir o app" depois de 4 s; falha ou demora (12 s) abre o app, e no site de teste a tela diz o motivo (#280) |

Barra inferior (Músicas, Repertório, Escala, Banda, Mais) só nas 5 telas raiz; as de detalhe e formulários são tela cheia com `‹ Voltar`. Botão sol/lua escolhe tema claro/escuro (lembrado no aparelho; sem escolha, segue o sistema).

### Início e busca

- Músicas: filtra por título ou cantor, em memória, sem acento nem maiúscula. A lista leve de `songs` é carregada uma vez, com cache persistente do Firestore.
- Harpa: músicas cujo cantor é "Harpa" (hinos). Ficam só na seção Harpa, fora de Músicas e Cantores.
- Cantores: lista A–Z com contagem; filtra só por cantor; tocar abre a tela do cantor.
- Busca por letra: com 3 ou mais caracteres, a seção "Na letra" mostra músicas em que todas as palavras aparecem na letra, com trecho destacado. Vale nas abas Músicas e Harpa da Início; não vale em Cantores, na aba Repertórios nem no seletor de músicas do repertório. Letras baixam em segundo plano; enquanto carregam, "Na letra" mostra esqueletos; se falharem, a seção some.
- A letra é extraída do PDF no navegador, no upload; só o primeiro envio de uma música nova a grava.

### Visualizador (cifra)

- Cabeçalho com música, cantor, tom e, se a música tem BPM, a pílula **N BPM**; PDF em papel branco (também no tema escuro), com botão de tela cheia.
- Atalhos dos tons salvos (o padrão em âmbar).
- Barra de ações: WhatsApp (abre a folha de compartilhar do aparelho com o PDF do tom exibido; some se o navegador não compartilha arquivo), **Metrônomo** (só com BPM; liga o clique com o BPM da cifra, origem "Da cifra"; luz no tempo, no máximo 3 piscadas por segundo; "Da cifra" para ao abrir outra cifra, ao mudar o BPM dela ou ao perder o BPM; "Manual" continua), **Pad** (liga/desliga o pad do tom exibido), **Mudar tom** (todo membro).
- Mudar tom: painel inferior com 12 tons (salvos em verde, escolhido em âmbar), ± ½ tom, Cancelar/Confirmar. A prévia é instantânea (só redesenha uma camada sobre o PDF). Se o tom já existe, Confirmar apenas abre; senão gera o PDF no navegador, envia e abre o novo tom.
- Transposição parte sempre de um PDF feito à mão, nunca de um gerado. Só os acordes e o tom no título (`(X)` ou `Tom: X`) mudam; layout e letra não. Acorde novo que encosta no seguinte empurra o seguinte para a direita, deixando dois espaços (em cadeia, nunca para a esquerda). Vermelho só para o que não coube (vizinho que não é acorde ou margem); não há aviso de "acorde encosta".
- Aberta pelo repertório (`?repertorio=&item=`): abre no tom do item e mostra "‹ Anterior · N de M · Próxima ›" (navega por `replace`). Trocar o tom na cifra não altera o repertório e mostra "Tom do repertório: X · Voltar ao X".

### Repertórios

- Um repertório (de um ministério) = data do culto + rótulo (1–60 caracteres) + até 40 itens ordenados (`songId` + tom). Pode haver mais de um no mesmo dia; a mesma música pode repetir (a UI avisa).
- Ensaio (obrigatório ao criar e duplicar, só no formulário: as Rules aceitam sem; opcional na edição, para os gravados sem ele): dia de 7 dias antes do culto até o próprio dia do culto, inclusive, e hora em Brasília; grava `rehearsalAt`. Limpar apaga o campo. Duplicar não copia a hora. Fica em cartão próprio na folha do repertório; com ela aberta, a página de fundo não rola.
- Padrão de criação: próximo dia que seja quinta ou domingo; rótulo padrão é o dia da semana. Duplicar copia os itens com ids novos.
- Aba Repertórios: "Próximos" (data crescente) e "Recentes" (decrescente, só não expirados). Cores: Agendado com o selo em âmbar cheio; Realizado todo em cinza; Próximo segue o selo verde. Cartão "Próximo culto" no topo do Início (data mais próxima, hoje incluído). O cartão mostra o ensaio em segunda linha muted; sem hora, nada. A linha do ensaio sempre traz dia da semana e data (`Ensaio sáb · 21/11 às 18h30`), nunca "hoje" nem "amanhã".
- Toque em qualquer ponto do cartão de repertório, do Próximo culto ou da linha de música abre o repertório ou a cifra (exceto música removida); tom (quem edita, em leitura e em Organizar), alça e remover têm função própria. Item de música apagada aparece como "Música removida" e é pulado na navegação. Tom do item que deixou de existir aparece riscado e a cifra abre no padrão com aviso.
- Repertório novo grava `origin`: `teste` só quando o host é `louvor-hajaluz-teste.web.app` (o `teste` de `SITE_BASE`); `producao` no resto, inclusive localhost. Criar (nova ou duplicar) grava pelo host atual; editar não muda.
- Modos (#171): leitura é o padrão para todos (sem alça nem remover; quem edita troca o tom tocando na pílula). "Organizar" (botão para membro e admin do ministério; "Concluir" volta à leitura) traz alça de seis pontos com arrastar ou ↑/↓ (o foco segue o item), trocar o tom (entre os salvos da música), remover com Desfazer por 5 s (o foco vai à alça do item que voltou) e adicionar pela folha de busca (entra no fim, no tom feito à mão; músicas sem PDF desabilitadas; "já está" nas repetidas). Pelo menu ⋯ (membro e admin), "Editar data, rótulo e ensaio". A janela Adicionar música fica presa no topo da tela (poucos resultados não caem atrás do teclado) e tem o × no cabeçalho (fica no topo ao rolar, com busca e filtros; sem botão de rodapé); a alça do topo também fecha ao toque. No filtro Tudo, Músicas e Harpa aparecem numa lista só, sem títulos (músicas primeiro); os chips Músicas e Harpa mostram o título da seção. Membro vê Organizar e ⋯ como o admin; Apagar só em repertório que não está realizado (data de hoje em diante).
- Tempo real: mudança de outra pessoa mostra o banner "O repertório foi alterado. Atualizar"; a tela só muda se a pessoa aceitar (inclusive o tom da cifra aberta). O primeiro snapshot do cache não gera banner.
- Compartilhar: botão WhatsApp (canto inferior esquerdo, qualquer papel) com título, data, louvores com tom e o link; sem Web Share, copia e avisa "Link copiado.". Expira 30 dias depois da data do culto (TTL do Firestore); o cliente também esconde os expirados.

### Upload e importação em lote

- Upload (admin do ministério ou da app; membro só gera tom): escolher PDF, o navegador lê título, cantor, tom (título, linha `Tom:` ou nome do arquivo) e conta acordes; o formulário permite editar e inverter música/cantor. 0 acordes = "fora do padrão", bloqueia. Sem tom no PDF, o sistema sugere um e pede confirmação; o tom confirmado é a referência.
- Casos pela identidade da música (`titleNormalized + artistId`): música nova cria música + tom feito à mão; música existe com tom novo adiciona o tom; tom existe e é gerado, o feito à mão substitui; tom existe e é feito à mão, bloqueia (admin apaga antes).
- Importação em lote (admin): tabela por arquivo (`pronto`, `já existe — novo tom`, `substitui gerado`, `conflito`, `fora do padrão`), campos editáveis, "Importar prontos", relatório CSV dos que não entraram, fila com concorrência limitada.

### Administração

- Admin da app apaga um tom, apaga a música inteira, corrige título e cantor (só metadados; o título impresso no PDF não muda). Não pode apagar o último tom feito à mão enquanto existirem tons gerados.
- Gerenciar › Definir BPM / Editar BPM (admin do ministério ou da app): folha de 40 a 220, "Remover BPM". O BPM é do catálogo global (vale para todos os ministérios).
- Avisos (membro e admin): ativar e desativar os avisos neste aparelho e enviar aviso de teste; quem não tem ministério não vê.
- Estatísticas da app (admin da app): cards de tons e músicas (feitos à mão × gerados), armazenamento dos PDFs de `songs/` (o pad fica de fora), top 10 cifras, e filtro de ministério (pílula com menu, que reusa `.action-menu`). Estatísticas do ministério (admin do ministério): só o ranking. "Uso" = a música estar em repertório já fechado (ver "Functions e jobs").

### Padrões de UI que valem para toda tela

- Mobile-first (390 px; testar 360 px), alvos de 44 px, só tokens de cor, dois temas, Paper no mesmo PR (ver `docs/design-system.md`). Estados obrigatórios: carregando, vazio, erro (quem não tem ministério vê só a entrada). Controles que o papel não pode usar não aparecem.

## Papéis e permissões

Três papéis. O do ministério fica em `ministries/{mid}/members/{uid}.role` (`member`/`admin`); o de admin da app em `users/{uid}.appAdmin`. Quem não tem ministério e não é admin da app não passa do gate `RequireAccess` (só a entrada).

| Papel | Pode |
| --- | --- |
| Sem ministério (e não admin da app) | Só a entrada: escolher ministério e pedir entrada |
| Membro do ministério | Ver repertórios do ministério, cifras, busca, pad, Escala e compartilhar; criar, editar e duplicar repertórios do ministério; apagar e mudar a data só dos que não estão realizados; Mudar tom; receber avisos do ministério; registrar, editar e remover a própria indisponibilidade; marcar as próprias funções |
| Admin do ministério | + apagar e mudar a data de repertório realizado; subir cifra (feita à mão), importar em lote, substituir tom gerado; Pessoas do ministério (pedidos, admins, remoção); ranking do ministério; registrar indisponibilidade para outra pessoa |
| Admin da app | + apagar tom ou música, corrigir título e cantor; criar e editar ministérios; promover admin da app; Gestão e estatísticas gerais. Vê o catálogo mesmo sem ministério; repertórios só dos ministérios de que é membro, e edita onde é membro ou admin |

- Primeiro admin da app: e-mails em `ADMIN_EMAILS`, só no primeiro login e com e-mail verificado. Depois, admins da app são promovidos e rebaixados em Gestão (`setAppAdmin`); papéis de ministério mudam em Pessoas do ministério. Mudança de papel só vale para escritas depois do refresh do token (o cliente força `refreshToken()` quando o claim diverge, com esperas de 1 a 16 s).
- Claims `appAdmin`, `hasMinistry` e `canUploadSong`, gravados sempre os três juntos (`apps/functions/src/ministries/claims.ts`; `setCustomUserClaims` troca o objeto inteiro). Não há mais `role`: as Rules não têm fallback. `canUploadSong` vale no tom feito à mão (Rules de `arrangements`); `hasMinistry` e `appAdmin` valem no catálogo, nos ministérios, nos pads e no Storage.
- Leitura exige vínculo com um ministério ou ser admin da app: logado sem ministério não lê nada. Só o provedor Google fica ativo no Auth (sem e-mail/senha nem anônimo). Segurança vale no backend (Rules e Functions), não só na interface. Pad e compartilhamento são locais ao aparelho e liberados a membro e admin; o pad não sincroniza entre pessoas.

## Dados

### Firestore (`firestore.rules`)

Leitura: membro do ministério (pelo documento do ministério) ou admin da app, exceto `users` (cada um lê o próprio; admin da app lê todos) e `unavailability` (ver a linha). Escrita pelo cliente só onde indicado.

| Coleção | Campos principais | Escrita pelo cliente |
| --- | --- | --- |
| `users/{uid}` | `displayName`, `email`, `photoURL`, `appAdmin` (booleano; admin da app), `createdAt` | nenhuma (só Functions) |
| `users/{uid}/state/onboarding` | `version`, `step`, `done`, `updatedAt` (andamento do onboarding; a conclusão também fica no `localStorage`, chave `cifras.onboarding.v1`) | a própria pessoa lê, cria e muda (#280) |
| `songs/{songId}` | `title`, `titleNormalized`, `artistId` (slug), `artistName`, `keys` (tons salvos, mantido por função), `handmadeKeys`, `bpm` (opcional, inteiro de 40 a 220; gravado só por `updateSongBpm`), `createdBy`, `createdAt`, `updatedAt` | só `create` por membro/admin, sem `bpm`; sem update nem delete |
| `songs/{songId}/arrangements/{slug}` | `key` (um dos 24 tons), `storagePath`, `source` (`handmade`/`generated`), `derivedFromKey` (só gerado), `writer` (`upload`/`overlay`), `chordCount`, `collisions`, `createdBy`, `createdAt` | só `create` por membro/admin; sem update nem delete |
| `songLyrics/{songId}` | `text` (1–20.000 caracteres), `createdBy`, `createdAt` | só `create` por membro/admin, com a música existindo na mesma operação |
| `setlists/{setlistId}` (raiz, legado; removida em #137 pelo `cleanup:legacy`) | campos antigos de repertório (`date`, `label`, `items[]`, `expiresAt`, `rehearsalAt`, `origin`) | nenhuma: as Rules negam tudo; os documentos somem com o script (até lá, ainda existem em produção) |
| `ministries/{mid}` | `name`, `nameNormalized`, `city`, `createdBy/At` (`hajaluz` é a Haja Luz) | nenhuma; leitura para logado |
| `ministries/{mid}/members/{uid}` | `uid`, `role` (`member`/`admin` do ministério), `roles` (ids de função que a pessoa exerce), campos de exibição | só o campo `roles` (lista de até 30 ids de função), pelo admin do ministério ou pela própria pessoa no seu documento (#280); create e delete seguem fechados; leem a própria pessoa, os membros do mesmo ministério (nomes da equipe na escala, #198) e o admin da app. Consulta de grupo: a pessoa lista os próprios vínculos filtrando por `uid` |
| `ministries/{mid}/roles/{roleId}` | `name` (1 a 40), `section` (`voz`/`banda`) e `icon` (17 ids fixos), opcionais, `createdBy`, `createdAt`; `roleId` = nome normalizado (minúsculo, sem acento, `-` no lugar de espaço e pontuação) | create e delete só admin do ministério; update só de `section` e `icon`, pelo mesmo admin (renomear é apagar e criar); membro lê |
| `ministries/{mid}/unavailability/{memberId}_{date}` | `memberId`, `date`, `reason` (opcional, até 120), `createdBy`, `createdAt` | create, update (só o `reason`) e delete pela própria pessoa (`memberId` = uid); o admin do ministério cria para quem é membro (`createdBy` = uid dele) e só muda ou apaga o que ele criou (#263); lê só a própria pessoa e o admin do ministério (#207) |
| `ministries/{mid}/schedules/{sid}` | `title` (1 a 80), `date` (imutável), `time` (HH:mm), `createdBy`, `createdAt` | create, update (só título e horário) e delete só admin; membro lê |
| `ministries/{mid}/schedules/{sid}/assignments/{memberId}_{roleId}` | `memberId`, `roleId`, `ministryId`, `scheduleId`, `date` (cópias da escala, para índice), `status` (`pending`/`confirmed`/`absent`), `statusAt`, `createdBy`, `createdAt` | admin cria (com `pending`), junto com a escala ou depois, e apaga; `status`/`statusAt` só a própria pessoa, de `pending` para `confirmed` ou `absent`; membro lê a escala; consulta de grupo por `memberId` só devolve as próprias, e só enquanto a pessoa continuar membro do ministério (`ministryId` da cópia) |
| `ministries/{mid}/requests/{uid}` | `uid`, `status` (`pending`/`rejected`…), campos de exibição | nenhuma; lê como `members`, inclusive a consulta de grupo filtrada pelo próprio `uid` |
| `ministries/{mid}/setlists/{id}` | repertórios do ministério (mesmas regras de `validSetlist`); é a fonte da interface | create por membro ou admin; update por admin, ou membro se o repertório não está realizado ou a data não muda; delete por admin, ou membro se não realizado; membro lê. `scheduleId` (opcional, #199): id de uma escala do mesmo ministério e do mesmo dia, conferido quando o vínculo ou a data mudam (#200: escolhido no formulário ou ligado pela aba da escala). |
| `setlistUsage/{setlistId}` | `date`, `songIds`, `countedAt`, `ministryId` (gravado pela contagem nova; os antigos foram preenchidos pela migração #135) | nenhuma; só Admin SDK (negado por padrão) |
| `pushDevices/{sha256(token)}` | `uid`, `token`, `origin` (`producao`/`teste`), `createdAt`, `lastSeenAt` | nenhuma; cliente não lê (só Functions) |
| `config/push` | `enabled` (interruptor dos avisos; sem o doc, liga; só o booleano `false` desliga, a string `"false"` não) | nenhuma; só Admin SDK e console |
| `avisosEnviados/{setlistId}_novo` | `setlistId`, `tipo` (`novo`), `createdAt`, `expiresAt` (o maior valor entre agora + 60 dias e o `expiresAt` do repertório; marca do aviso de repertório novo) | nenhuma; só Functions |
| `avisosEnviados/{setlistId}_{vespera\|dia\|perto}_{rehearsalAtMs}` | `setlistId`, `tipo` (`vespera`/`dia`/`perto`), `rehearsalAt`, `createdAt`, `expiresAt` (mesma regra do repertório novo); marca dos lembretes do ensaio (#102, #121) | nenhuma; só Functions |
| `avisosEnviados/escala_{scheduleId}_{memberId}_{roleId}_{createdAtMs}` | `scheduleId`, `tipo` (`escala`), `createdAt`, `expiresAt` (60 dias); marca do aviso a quem foi escalado (#229) | nenhuma; só Functions |

- `slug` do tom = tom com `#` trocado por `s` (id do documento). Um tom existe uma vez por música; quem gerar o mesmo tom depois recebe "já existe" e o sistema abre o existente.
- Tom gerado exige que `derivedFromKey` seja um tom feito à mão da mesma música e do mesmo modo (maior/menor); `writer` gerado é sempre `overlay`.
- Não há coleção de cantores: a lista é derivada de `songs` no cliente (`artistId` = nome normalizado: minúsculas, sem acento nem pontuação, espaços colapsados).
- `setlists.items[].id` é um UUID do item (não da música). As Rules não validam o conteúdo de cada item nem se a música existe; o cliente tolera itens inválidos.
- `songs`, `arrangements` e `songLyrics` são imutáveis para o cliente; edição e exclusão passam por Functions.
- `pushDevices`, `avisosEnviados` e `config/*` são fechados ao cliente (deny-all); só Functions leem e gravam.
- TTL do Firestore em `setlists.expiresAt` (com índice ascendente; por grupo, cobre também `ministries/*/setlists`) e em `avisosEnviados.expiresAt` (sem índice de campo). `setlistUsage` não pode ter TTL. Índices de grupo: `members.uid` (recálculo de claims), `requests.uid` e `requests.status` (pedidos), `setlists.date` (estatísticas) e `setlists.rehearsalAt` (lembretes de ensaio). Índices compostos novos: `assignments` (`memberId`, `ministryId`, `date`; grupo) para Minha Escala e `unavailability` (`memberId`, `date`) para a lista da pessoa.
- `expiresAt` (fim do dia da data + 30 dias, fuso `America/Sao_Paulo`) é calculado pelo cliente (`apps/web/src/setlists/dates.ts`); `firestore.rules` só confere que é um timestamp. Nada no servidor impede um valor errado.
- Contrato de `rehearsalAt` (#100): limpar é `deleteField()` (ou omitir o campo num `setDoc`); `null` é negado. Trocar `date` exige um `rehearsalAt` novo ou `deleteField()` na mesma gravação, pois o antigo é revalidado contra a nova janela. O instante é montado no fuso America/Sao_Paulo, sem horário de verão, não no fuso do aparelho.

## Functions e jobs

Todas exportadas por `apps/functions/src/index.ts` (algumas definidas em submódulos, como `songs/keys.ts` e `stats/`), região `southamerica-east1`. Chamadas `onCall` conferem o papel pelos guards de `apps/functions/src/auth/guards.ts` (`requireAppAdmin`, `requireMinistryMember`, `requireUploader`, `requireCatalogContributor`).

| Função | Gatilho | Papel | Faz |
| --- | --- | --- | --- |
| `onUserCreated` | Auth (criação de usuário) | automático | Cria `users/{uid}` (`appAdmin`, nome, e-mail, foto, data) e define os claims `appAdmin`, `hasMinistry` e `canUploadSong`; `appAdmin` só para e-mail verificado em `ADMIN_EMAILS` no primeiro login; sem papel global |
| `requestMinistryAccess`, `cancelMinistryRequest` | callable | logado (cancela só o próprio pedido) | Pede entrada num ministério; cancela o pedido |
| `approveMinistryRequest`, `rejectMinistryRequest`, `setMinistryMemberRole`, `removeMinistryMember` | callable | admin do ministério ou da app | Aprova ou recusa pedidos; muda papel ou remove membro; não deixa o ministério sem admin |
| `createMinistry`, `updateMinistry`, `setAppAdmin` | callable | admin da app | Cria e edita ministério (o novo já nasce com seis funções da escala: Ministro(a), Backing Vocal, Baixista, Baterista, Guitarrista e Tecladista; os que já existiam não mudam, #245); promove ou rebaixa admin da app |
| `onArrangementWritten` | Firestore | automático | Mantém `songs.keys` e `handmadeKeys` sincronizados |
| `replaceArrangement` | callable | admin do ministério ou da app (`requireUploader`) | Troca um tom gerado por um feito à mão recém-enviado; recusa se o existente é feito à mão |
| `discardUpload` | callable | membro, admin | Apaga arquivo enviado e ainda não referenciado; só o autor do upload |
| `updateSongMeta` | callable | admin da app | Corrige título/cantor e recalcula `titleNormalized`/`artistId`; recusa identidade já usada; não altera PDFs |
| `updateSongBpm` | callable | admin do ministério ou da app (`requireUploader`) | Grava o BPM (inteiro de 40 a 220) ou apaga com `null`; recusa outro valor com `invalid-argument`; não altera outros campos |
| `deleteArrangement` | callable | admin da app | Apaga um tom e o arquivo; recusa apagar o último feito à mão se houver gerados |
| `deleteSong` | callable | admin da app | Apaga música, tons, arquivos e `songLyrics`; idempotente |
| `getStats` | callable | admin da app (geral) ou admin do ministério (ranking do seu) | Conta repertórios fechados (idempotente); devolve `{ general, ministry }`. Com `scope: 'ministry'` e `ministryId` devolve só o ranking (sem o geral nem a contagem de fechados); o cliente usa isso na troca de filtro. Padrão `'all'` |
| `countSetlistUsage` | agendada, todo dia 04:00 (`America/Sao_Paulo`) | automático | Grava `setlistUsage` dos repertórios fechados |
| `registerDevice` | callable | membro, admin | Grava o aparelho para os avisos (`pushDevices/{sha256(token)}`); o mesmo token mantém um registro |
| `unregisterDevice` | callable | qualquer logado | Apaga o aparelho do próprio chamador (logout); idempotente |
| `sendTestPush` | callable | membro, admin | Envia "Aviso de teste" só aos aparelhos do chamador; ignora o interruptor; responde `{ sent, failed, pruned }` (só contagens; `pruned` são aparelhos apagados por token morto) |
| `onMinistrySetlistWritten` | Firestore (`ministries/{ministryId}/setlists/{setlistId}`) | automático | Avisa "Novo repertório" aos aparelhos de membros e admins daquele ministério quando o repertório chega a 4 louvores; uma vez por repertório (marca em `avisosEnviados`); não avisa quem gravou; só aparelhos da mesma origem; respeita `config/push` |
| `sendRehearsalReminders` | agendada, a cada minuto (`America/Sao_Paulo`); lê o grupo `setlists` | automático | Avisa o ensaio com horário em até 24 h: "Ensaio amanhã às HHhMM" (24 h antes), "Ensaio hoje às HHhMM" (08h00 do dia, ensaio às 11h00 ou depois) e "Ensaio em N min" / "Ensaio em 1 hora" (até 60 min antes, retroativo); uma vez por horário, a membros e admins, inclusive quem gravou; só aparelhos da mesma origem; respeita `config/push` |
| `onAssignmentCreated` | Firestore (`ministries/{ministryId}/schedules/{scheduleId}/assignments/{assignmentId}`, criação) | automático | Avisa a pessoa escalada (#229), só nos aparelhos dela, pelo app de produção; não avisa quem se escalou; respeita `config/push` |
| `health` | callable | qualquer chamada | Verificação de saúde |

Avisos (push): o auxiliar `sendToDevices` (`apps/functions/src/push/send.ts`) envia em lotes de 500 mensagens, usa o link da origem de cada aparelho, ignora o aparelho de quem não é membro do ministério do repertório, apaga o de quem não tem ministério nenhum, poda só tokens inválidos e respeita `config/push` quando pedido. O gatilho do repertório novo é `onMinistrySetlistWritten` (regra abaixo); o lembrete do ensaio é `sendRehearsalReminders` (regra abaixo).

Regras de contagem de uso:

- Repertório de data `D` conta a partir de `D + 2`; antes disso, mexer no repertório do dia do culto não distorce o ranking.
- Uma vez por música por repertório (mesmo em tons diferentes); dois cultos no mesmo dia contam duas vezes. Depois de contado, o uso fica congelado; repertório apagado antes de fechar não conta.

Regra do aviso de repertório novo:

- Sai quando `items.length` passa de 3 ou menos para 4 ou mais, ou quando o repertório nasce com 4 ou mais (por exemplo, ao duplicar); com menos de 4 louvores nunca avisa.
- Só repertório criado a partir de 22/11/2026 (00:00, Brasília) pode avisar; os criados antes nunca avisam, então não há marca a preencher para os antigos. Sem `createdAt` legível, também não avisa.
- A marca `avisosEnviados/{setlistId}_novo` é criada antes do envio; esvaziar e encher o repertório de novo não avisa outra vez.
- Falha de envio só entra no log; não reenvia. Com `config/push.enabled === false`, a marca é criada e o aviso não sai; religar não manda depois.

Regra dos lembretes do ensaio:

- Agendada a cada minuto; consulta `setlists` com `rehearsalAt` em (agora, agora + 24 h]. Marcas só são lidas quando há aviso devido.
- Três avisos, cada um numa faixa: véspera (ensaio em (agora + 24 h − 10 min, agora + 24 h]); no dia (agora entre 08h00 e 08h10 de Brasília, ensaio no mesmo dia às 11h00 ou depois); 1 hora (ensaio em (agora, agora + 60 min]; é o único retroativo). Todos com a tag `setlist-{id}-ensaio`, que substitui o aviso anterior no aparelho e alerta de novo (`renotify`).
- Uma vez por horário: `avisosEnviados/{setlistId}_{tipo}_{rehearsalAtMs}` é criada antes do envio. Marca antiga `perto` vale para o aviso de 1 hora.
- Horário mudou: se a marca de maior `createdAt` entre as marcas de ensaios ainda futuros (véspera, dia e 1 hora; marcas `agora` e de repertório novo não contam) é de outro horário, o título vira `Ensaio mudou para HHhMM` (mesmo dia) ou `Ensaio mudou para dom 22/11 às HHhMM`. Horas e datas em Brasília (America/Sao_Paulo, sem horário de verão); sem `rehearsalAt`, ou com a hora passada, não avisa.

Regra do aviso a quem foi escalado (#229):

- Espera 10 s depois de criada a atribuição. Removida ou respondida nesse tempo, não entra no aviso; se veio outra para a mesma pessoa no mesmo ministério, só a última avisa, por todas as dos últimos 10 min ainda sem marca (uma marca por atribuição, então nenhuma é avisada duas vezes). Assim, "Replicar no mês" manda um aviso só.
- Uma escala: "Você está na escala", com função, título, dia e hora, e abre a escala (outra função na mesma escala, depois, avisa de novo citando todas). Várias: "Você está em N escalas", com as datas, e abre Minha Escala.
- Só escalas de hoje em diante, sem resposta e com função existente. Remover alguém da escala não avisa. Falha de envio só entra no log.
- No app, com ou sem avisos ativos: o número de escalas sem resposta (de hoje em diante, no ministério atual) aparece ao vivo na aba Escala da barra inferior e em Minha Escala, e some quando a pessoa responde.

### Deploy e produção (`docs/deploy.md`)

- Produção `louvor-hajaluz` (`https://louvor-hajaluz.web.app`). O deploy a cada push em `main` publica Hosting, Functions, Rules e índices; o Hosting só sai pelo workflow. Site de teste `louvor-hajaluz-teste` (faixa "TESTE · #N"), com Rules e Functions de produção, publicado só pelo workflow "Site de teste" a partir da `main`. Plano Blaze; `apps/functions/.npmrc` (`legacy-peer-deps=true`) é obrigatório; `ADMIN_EMAILS` e `VITE_FIREBASE_*` são variáveis do GitHub; o bucket precisa de CORS (`cors.json`).

## Storage, pad e PWA

### Storage (`storage.rules`)

| Caminho | Leitura | Escrita |
| --- | --- | --- |
| `songs/{songId}/{tom}-{fileId}.pdf` | quem tem ministério ou é admin da app (claim `hasMinistry` ou `appAdmin`) | só criação: `application/pdf`, até 10 MB, sem sobrescrever, metadado `uploadedBy` igual ao uid. Quem sobe cifra (tom feito à mão) é checado no documento do tom (`canUploadSong`, Rules de `arrangements`) |
| `pads/{versão}/{arquivo}` (convenção: `.m4a`; a regra não restringe nome nem extensão) | quem tem ministério ou é admin da app | ninguém (só script administrativo com Admin SDK) |
| qualquer outro | negado | negado |

- PDFs são imutáveis (substituir grava arquivo novo em outro caminho e apaga o antigo), então o cache de 1 ano é seguro. Os PDFs gerados embutem as fontes completas, não em subset (ficam bem maiores).

### Pad ambiente

- Base sustentada no tom da cifra aberta (não é a música em si), que segue o tom salvo exibido, nunca a prévia do Mudar tom. Um só timbre; 12 loops (um por nota) de ~1 MB, em `pads/v1/`. Tom menor toca o relativo maior (Am toca C); bemóis mapeiam para sustenidos.
- Liga/desliga pelo botão **Pad** da cifra, pela aba Banda ou pelos blocos do repertório. Volume de 0 a 100 % (padrão 60 %), lembrado no aparelho. Sempre com fade: nunca estalo nem corte; começa pelo início do arquivo (crescimento de ~3,5 s). Troca de tom faz transição cruzada; mesmo tom não reinicia.
- Continua ao navegar entre cifras e telas; para só ao tocar em Pad de novo (ou Parar), ao sair da conta ou fechar o app. Com o pad ou o metrônomo tocando, a aba Banda ganha uma bolinha verde na barra inferior. Mantém a tela acesa (Wake Lock); bloquear a tela à mão pode parar o pad (limite aceito).
- Carrega sob demanda (nada no login), com pré-carga em segundo plano (tom exibido e, em repertório, os tons dos itens) e cache do PWA (`CacheFirst`, `cifras-pads`). Falha de download mostra "Pad indisponível · tentar de novo" e a cifra segue. Os áudios nunca vão para o git nem para o Hosting.

### Aba Banda

Duas abas em pílula: **Pad** (como antes; bolinha verde na barra inferior quando toca) e **Metrônomo** (origem "Da cifra · título" ou "Manual"; blocos de acento, roda com o BPM, Tap, andamento e compasso; rodapé com ligar, volume e "···" para as folhas de BPM, compasso, subdivisão, timbre e tátil, presets). Aba inicial: a que toca (os dois tocando: Metrônomo); senão, a última usada; na primeira vez, Pad. Continua entre telas; para ao tocar em Parar, ao sair da conta ou fechar o app. Erro: "Tentar de novo".

### PWA e desempenho

- App instalável na tela inicial, com service worker do app shell e aviso "Atualizar" quando há versão nova.
- Avisos (push, #99): `firebase-messaging-sw.js` é gerado no build com a config do Firebase e escopo `/firebase-cloud-messaging-push-scope` (padrão do SDK), separado do SW de cache (Workbox, `registerType: "prompt"`, sem mudança). Usa os scripts compat do `firebase` na mesma versão, vindos do gstatic. O app revalida o token ao abrir (membro ou admin com avisos ativos): regrava o registro só se o token mudou ou se tem mais de 7 dias. O chunk do SDK de mensagens fica fora do precache. Com o app aberto, o próprio SW também mostra o aviso (o SDK sozinho o esconderia). No iPhone, os avisos só funcionam com o app instalado na tela inicial (iOS 16.4+). O registro deste aparelho fica no `localStorage`, chave `cifras.push.v1` (token e `registeredAt`); Desativar e Sair apagam a chave.
- Convites na aba Músicas (só membro e admin), com o mesmo cartão (`ConviteCard`). Instalar: no Android/Chromium o `beforeinstallprompt` é guardado já no carregamento e "Adicionar" abre o diálogo (recusar conta como "Agora não"); no iPhone e iPad com Safari, a instrução de Compartilhar; some no app instalado. Ative os avisos: só no app instalado, com o estado "disponível"; "Ativar" usa o mesmo fluxo da aba Mais e, no sucesso, manda um aviso de teste, mesmo que a pessoa saia da aba durante "Ativando…". Os dois nunca aparecem juntos. "Agora não" dispensa por 30 dias, com chaves próprias no `localStorage` (`cifras.installCard.v1` e `cifras.avisosCard.v1`); sem armazenamento, volta a cada carga.
- PDFs com cache imutável; code splitting por rota; `pdf.js` e `pdf-lib` carregados sob demanda só no visualizador e no upload. Meta: abrir uma cifra já visitada em menos de 1 s no celular; troca de tom na prévia em menos de 100 ms. Sem modo offline completo (só cache do app e dos arquivos já usados).

## Não-objetivos decididos

Cada item aponta para o spec e a seção de origem. Para reabrir um deles, o dono do produto decide.

| Não-objetivo | Origem |
| --- | --- |
| Editor de cifras no sistema (o PDF continua sendo feito no Google Docs) | [design principal](superpowers/specs/2026-11-13-church-cifras-design.md) §3 |
| Modo offline completo (só cache do app e dos arquivos) | [design principal](superpowers/specs/2026-11-13-church-cifras-design.md) §3 e [pad](superpowers/specs/2026-11-17-pad-design.md) §3 |
| OCR/PDF escaneado, PDF fora do padrão, upload de DOCX | [design principal](superpowers/specs/2026-11-13-church-cifras-design.md) §3 |
| Comentários | [design principal](superpowers/specs/2026-11-13-church-cifras-design.md) §3; [repertórios](superpowers/specs/2026-11-16-repertorios-design.md) §3 |
| Anotações por louvor; link público, exportar o repertório em um PDF ou imprimir | [repertórios](superpowers/specs/2026-11-16-repertorios-design.md) §3 |
| Histórico de versões ou "desfazer" no repertório; gesto de deslizar para trocar de cifra; permissões por repertório | [repertórios](superpowers/specs/2026-11-16-repertorios-design.md) §3 |
| Tocar a música em si, mixer, equalizador, efeitos, escolha de timbre | [pad](superpowers/specs/2026-11-17-pad-design.md) §3 e §8 |
| Camadas de som; sincronizar o pad entre aparelhos | [pad](superpowers/specs/2026-11-17-pad-design.md) §3 |
| Tela de administração de pads (envio só por script) | [pad](superpowers/specs/2026-11-17-pad-design.md) §3 |
| Tocar o pad com a tela bloqueada (controle de mídia do sistema) | [pad](superpowers/specs/2026-11-17-pad-design.md) §5.6 e §8 |
| Link público da cifra ou envio por `wa.me`/texto sem anexar o PDF | [compartilhar PDF](superpowers/specs/2026-11-17-compartilhar-pdf-design.md) "Não-objetivos" |
| Fallback de download onde o navegador não compartilha arquivo (o botão some) | [compartilhar PDF](superpowers/specs/2026-11-17-compartilhar-pdf-design.md) "Não-objetivos" |
| Encolher fonte, quebrar linha ou mexer em letra ao afastar acordes | [espaçamento de acordes](superpowers/specs/2026-11-16-espacamento-acordes-design.md) "Não objetivos" |
| Tolerância a erro de digitação, ranking por relevância, busca por acorde, edição manual da letra | [busca por letra](superpowers/specs/2026-11-19-busca-por-letra-design.md) "Fora de escopo e anti-metas" |
| Busca por letra em Cantores, na aba Repertórios e no seletor de músicas do repertório (por ora) | [busca por letra](superpowers/specs/2026-11-19-busca-por-letra-design.md) "Fora de escopo e anti-metas" |
| Link público do repertório (sem login) | [compartilhar repertório](superpowers/specs/2026-11-19-compartilhar-repertorio-design.md) "Fora de escopo" |
| Estatísticas por tom, por pessoa ou por abertura da cifra; gráficos, exportação, filtro de período; histórico anterior ao deploy | [estatísticas](superpowers/specs/2026-11-19-estatisticas-admin-design.md) "Não-objetivos" |
| Mudança de regra de negócio no redesign (só visual) | [redesign mobile](superpowers/specs/2026-11-18-redesign-mobile-design.md) §1 |

Notificação push estava nesta lista como "Notificação push, escala de músicos/líder, comentários" ([repertórios](superpowers/specs/2026-11-16-repertorios-design.md) §3). Foi reaberta pela [#85](https://github.com/kaiquesilva01/church-cifras/issues/85), em 21/11/2026: a base dos avisos está nas Functions (`registerDevice`, `unregisterDevice`, `sendTestPush`); a tela está na #99. Escala de músicos/líder foi reaberta pela [#183](https://github.com/kaiquesilva01/church-cifras/issues/183), em 29/12/2026: módulo de Agenda e Escala (indisponibilidade, funções, vínculo com Repertório). Comentários continuam fora. Metrônomo e andamento também saíram da lista: reabertos pela [#84](https://github.com/kaiquesilva01/church-cifras/issues/84) em 30/11/2026 (BPM e clique na cifra, #159; a aba Metrônomo completa, #166).

Anti-objetivos que valem em qualquer entrega (falham mesmo que "funcione"):

- Transposição que altere algo além dos acordes e do tom no título, ou que desloque um acorde da sílaba. [design principal](superpowers/specs/2026-11-13-church-cifras-design.md) §3
- Trocar texto em negrito que não é acorde (ex.: `Intro:`) ou deixar acorde sem trocar sem avisar. [design principal](superpowers/specs/2026-11-13-church-cifras-design.md) §3
- Abrir uma cifra lenta a ponto de atrapalhar o louvor (meta: menos de 1 s). [design principal](superpowers/specs/2026-11-13-church-cifras-design.md) §3
- A lista do repertório mudar sozinha na tela de quem lê; perder um louvor por edição concorrente; abrir um tom diferente do item sem avisar; o repertório sumir antes do fim do dia do culto. [repertórios](superpowers/specs/2026-11-16-repertorios-design.md) §3
- Estalo ao ligar, desligar, trocar tom ou mudar volume do pad; cortar o início do pad; o pad tocar sozinho ou atrasar a cifra. [pad](superpowers/specs/2026-11-17-pad-design.md) §3
- Contar o mesmo repertório duas vezes nas estatísticas; um não-admin ler estatísticas ou `setlistUsage`. [estatísticas](superpowers/specs/2026-11-19-estatisticas-admin-design.md) "Anti-objetivos"

## Limites conhecidos e pendências

### Limites aceitos

- Adicionar música (#182): no celular (iPhone e Android), com lista longa e teclado aberto, os últimos itens podem exigir rolar a tela ou fechar o teclado.
- Avisos (#99): sem horário de silêncio na v1; com o modo foco do aparelho ligado, o aviso fica silenciado; a descoberta é só pela aba Mais. Desativar apaga o registro local antes da resposta do servidor. Se o app fecha nesses até 5 s com rede ruim, o aparelho pode seguir recebendo avisos; recuperação: Ativar e depois Desativar, ou bloquear as notificações do site. Corridas muito estreitas entre Ativar, Desativar, a revalidação ao abrir e o teste (sub-segundo, em rede lenta) podem deixar servidor e aparelho fora de sincronia; a próxima revalidação ou a poda da #98 corrige.
- Avisos (#99): "Tentar de novo" recarrega a linha e volta a "Ativar" (o pedido de permissão no Safari exige novo toque): um toque a mais depois de falha. "Enviar aviso de teste" vale para todos os aparelhos da conta; com outro aparelho ativo, este pode mostrar "enviado" mesmo tendo sido podado. O registro local não guarda a conta. Se a sessão acaba sem Sair e outra pessoa entra no mesmo aparelho, a linha mostra "Ativados" para ela e a conta anterior segue recebendo neste aparelho até a revalidação (7 dias) ou um toque em Desativar.
- Edições do repertório vão ao servidor uma de cada vez; com rede muito ruim, as seguintes esperam a anterior terminar.
- Troca de tom por sobreposição: o texto antigo dos acordes continua no conteúdo do PDF gerado, sob a camada desenhada (copiar texto traz o acorde velho). A abordagem de reescrever o conteúdo (`RewriteWriter`) segue só em esqueleto.
- Corridas de escrita: renomear ou criar músicas ao mesmo tempo pode gerar duas com a mesma identidade (`titleNormalized + artistId`), resolvido pelo admin à mão; BPM (#158), se dois admins gravarem, vale o último, sem bloqueio.
- Papel novo só vale depois do refresh do token; o cliente força o refresh quando o claim diverge do vínculo (sem isso, até cerca de 1 h).
- Ministérios: cifra subida por admin da app sem ministério fica sem `createdInMinistry`; PDF pode ficar órfão no Storage se o cliente falhar entre o upload e a gravação do tom (`discardUpload` cobre o caso comum). O filtro de destinatários do aviso de repertório novo tem só testes unitários, sem E2E. O aparelho só é apagado sem ministério nenhum (quem troca segue com os avisos do atual); a migração (#135) criou pedidos pendentes para os antigos visitantes.
- A guarda de `ministryIdOf` ignora documentos da raiz `setlists` até o `cleanup:legacy` rodar em produção; depois é só defesa.
- As Rules de `setlists` não iteram sobre `items`: não validam cada item nem a existência da música (risco aceito: membro e admin escrevem). O padrão de `date` confere formato, mês 1–12 e dia 1–31; aceita 31/02; o cliente valida.
- Pad: bloquear a tela à mão pode parar o áudio, sobretudo no iOS. Wake Lock cobre o resto. Só 12 loops de um timbre. Metrônomo (issue 159, issue 166): iOS com a chave de silêncio ligada não toca; tela bloqueada pode parar o clique; Bluetooth atrasa 100 a 300 ms; clique sem arquivo, só verificável no aparelho. Em 390x844 o painel cabe sem rolar (566 px, 350 px úteis; a 360x640 rola, medida a refazer); acento mudo ainda pisca a 0,5; sem teclado físico na folha de BPM (só o teclado em tela); preset não salvo se o localStorage falhar.
- Estatísticas: se o agendador ficasse parado por mais de cerca de 28 dias, repertórios expirariam sem contagem. Repertório já contado e depois re-datado não é contado de novo.
- O TTL do Firestore pode demorar um dia ou mais para apagar (o cliente já esconde os expirados); acervo acima de cerca de 2.000 músicas pede revisão da busca em memória.
- `origin` é conferido só na forma, e `rehearsalAt` na forma e contra a janela do `date`: a Rules não confere se a origem é a do site que gravou (protege contra engano, não contra abuso). O token de aparelho fica no Firestore, fechado ao cliente.
- Quem perde o acesso (ou nunca foi liberado) mantém no aparelho o que já estava em cache (PDFs, pads e a lista de cifras); as Rules barram só as leituras novas.
- Verificação em aparelho real (Android e iPhone) é manual: o áudio do pad, o compartilhamento de arquivo e a tela bloqueada não são verificáveis em CI.
- Data, rótulo e ensaio do repertório são last-write-wins quando a folha de edição está aberta em dois aparelhos: ao abrir, ela parte do estado mais novo do servidor e não acompanha mudanças feitas depois; quem salva por último vence.
- A tela do repertório e o cartão "Próximo culto" calculam o estado muted (já passou da hora) no momento em que abrem; sem atualização ao vivo enquanto ficam abertos.
- Convites da aba Músicas: o de instalação não chega a Firefox Android nem a outros navegadores sem `beforeinstallprompt`, e no iPhone só o Safari recebe a instrução (Chrome e Firefox do iOS ficam sem convite; quem instalou e abre o Safari vê a instrução até dispensar). O de avisos depende do app instalado (no iPhone, iOS 16.4+) e se encerra na sessão no toque em "Ativar", no "×" ou em Desativar na aba Mais; volta na próxima abertura do app se ainda estiver disponível.
- Aviso de repertório novo: se o envio falha depois de criada a marca, o aviso se perde (não há reenvio); com `config/push.enabled === false`, a marca é criada mesmo assim e religar o interruptor não avisa esse repertório. Repertório que chega a 4 louvores com data inválida não recebe aviso (não acontece na prática: cliente e Rules validam a data).
- Repertório (#171): Desfazer volta o item logo depois do vizinho anterior; se outra pessoa já removeu esse vizinho, o item volta ao início do repertório.
- Lembretes do ensaio: até 1 min de atraso (cron). Se a função ficar parada por mais de 10 min, o aviso da véspera ou do dia daquela janela se perde. Falha de envio depois da marca perde o aviso (sem reenvio); com `config/push.enabled === false`, nada sai. Sem horário de silêncio na v1 (decisão da #85). A → B → A não reenvia o horário já avisado, mas pode enviar um tipo ainda não enviado para A; o "mudou" chega no próximo aviso devido.
- Ranking do ministério lê `setlistUsage`, preenchido pelo job das 04:00: pode ficar com até cerca de um dia de atraso.
- Escala e funções (#191, #192): as Rules não conferem a normalização de acento do `roleId` nem cada item de `members.roles` (o Firestore não itera lista), nem na lista que a própria pessoa grava (#280). O cliente grava só ids de função existentes; a lista tem no máximo 30 itens.
- Seção e ícone da função (#236): função criada antes dos campos usa um palpite pelo nome (ex.: "Baixo" é Banda com ícone de baixo; nome desconhecido é Banda com nota musical) até o admin escolher em Funções. "Repetir última equipe" olha até cinco escalas anteriores, pula quem saiu e não copia a presença.
- Leitura de `members` (#198): qualquer membro lê o documento inteiro dos colegas do mesmo ministério (nome, e-mail, foto, papel e funções), não só o nome que a tela mostra. Aceito pela pessoa na #183.
- Indisponibilidade (#193, #256, #263): cada dia é um documento, e a tela junta em um cartão os dias seguidos com o mesmo motivo e registrados pela mesma pessoa (até 31 por cartão); por isso, dois registros vizinhos iguais aparecem como um período. Ninguém é avisado quando alguém escalado registra a data, nem quando o admin registra uma para alguém. Um admin não muda o que outro admin registrou. Se a pessoa remove uma data registrada pelo admin e desfaz, ou acrescenta dias a ela, o registro novo é dela, e o admin deixa de poder mudá-lo. Datas passadas podem ser registradas; a mensagem "já registrada" também cobre outra negação do servidor, como a perda de vínculo. O id só tem ASCII (letras sem decomposição, como ß e ø, viram `-`); excluir uma função não apaga as atribuições dela (não há cascata) nem a tira de `members.roles`, então ela segue marcada até ser desmarcada.
- Excluir uma escala (#198): o cliente lê a equipe do servidor, apaga tudo num lote e confere de novo, para levar quem outro admin escalou nesse meio-tempo. As Rules não impedem apagar só a escala: outro cliente poderia deixar atribuições órfãs, que nenhuma tela mostra. O repertório ligado à escala vai no mesmo lote (#200), e a confirmação diz qual é.
- Escalar pessoas (#195, #198): ao criar a escala ou depois, na tela dela. As Rules **não** conferem a indisponibilidade: o aviso é só da tela, por decisão da pessoa (o admin pode escalar mesmo assim). O Firestore aceita até 20 documentos consultados pelas Rules por lote, então equipes com mais de 15 pessoas e funções distintas vão em mais de um lote; se o servidor recusa um deles, o app apaga o que gravou; se a conexão cai entre os lotes e o app é fechado, a escala pode ficar incompleta. Criar, abrir, ajustar e excluir exigem conexão; se ela cai durante a gravação, o app espera a resposta do servidor. Quem é escalado ainda não recebe aviso.
- Replicar no mês (#196): cada data vira uma escala independente, sem ligação entre elas: ajustar ou excluir uma não muda as outras. O mês é o da data escolhida, e só entram as datas depois dela. Na data escolhida o indisponível continua escalado, com o aviso; nas replicadas ele fica fora. A indisponibilidade é lida ao entrar no passo da equipe: registro feito depois disso não conta. O app não confere se já existe escala na data. As escalas são gravadas uma a uma; se uma falha, o app apaga as anteriores e, se nem isso consegue, diz em quais datas ficou escala (exceção: numa equipe de mais de um lote, a data que falhou pode ficar incompleta sem aviso, como na criação de uma só); se o app é fechado no meio, as já gravadas ficam.
- Ministério novo (#245): o spec de ministérios (2026-11-23) diz que ele nasce vazio; hoje nasce sem membros, mas com seis funções da escala.
- Repertório ligado à escala (#199): as Rules não impedem dois repertórios na mesma escala nem apagam o vínculo quando a escala é excluída; o repertório continua aceitando músicas, mas mudar a data dele exige trocar ou tirar a escala. A escala é opcional até a #201. Um app aberto desde antes da #200 não conhece o campo: mudar a data de um repertório ligado falha nele até recarregar.
- Presença (#197): cada função é respondida uma vez (as Rules só aceitam sair de `pending`); para mudar, um admin remove e adiciona a pessoa de novo. Remover e desfazer também volta a pendente. Só a tela impede responder depois da data; as Rules não conferem. Se o servidor recusa a resposta porque a escala mudou, a tela relê e diz o que vale. Os contadores contam atribuições, não pessoas (quem serve em duas funções conta duas vezes), incluem quem saiu do ministério, deixam de fora função excluída e custam uma leitura por função e por pessoa escalada nas escalas futuras a cada abertura da aba Agenda. Ver ou responder a presença exige conexão.
- Agenda (#194): a Busca com o filtro Tudo (músicas, cantores e Harpa juntos) saiu; a Início tem Músicas, Cantores, Harpa e "Na letra", e `/busca` antigo cai em `/`. A lista mostra todas as escalas, inclusive as passadas, em ordem crescente (a confirmar com o dono do produto). Título e horário não se editam pela interface, embora a Rule já permita ao admin; a data é imutável.
- Os PDFs reais do acervo não vão para o git (letras com direitos autorais; repositório público). A CI usa PDFs sintéticos; a amostra real é pequena, então a importação em lote serve de teste em massa.
- Busca e extração de cifra do Cifra Club rodam no navegador, pelo Jina Reader (`r.jina.ai`, modo HTML): serviço gratuito de terceiros, sem contrato nem chave, e ponto único de falha hoje (os quatro proxies HTML de reserva da extração não funcionam). A busca depende do formato da página de busca do Cifra Club, que pode mudar sem aviso.

### Pendências abertas

- Aprovação de ouvido dos 12 loops do pad pelo dono do produto (spec do pad §9). O envio dos loops ao Storage de produção é feito por script, por quem tem a credencial.
- Preenchimento das letras das músicas enviadas antes da busca por letra: `npm run lyrics:backfill` (`deploy.md` §12), rodado pelo dono do produto depois do deploy. Até lá só as músicas novas são achadas por letra.
- Limpeza de dados (`cleanup:legacy`, `deploy.md` §20) pendente até o "sim" da pessoa: some a raiz `setlists` e o campo `role` de `users`. Depois dela, voltar ao código anterior ao #136 não funciona.
- O Paper não mostra o chip Harpa nas telas 03b e 03c da busca por letra (spec da busca por letra).
- Avisos (push, #85): a tela fica na aba Mais (#99) e só aparece com `VITE_FIREBASE_MESSAGING_SENDER_ID` e `VITE_FIREBASE_VAPID_KEY` no build (`apps/web/src/lib/env.ts`).
- Roteiro de teste no celular do metrônomo (#159), da aba Banda (#160) e da aba Metrônomo (#166) pendentes.
- Passos manuais únicos de `deploy.md`: TTL e índice de `setlists` (§10), job do Cloud Scheduler e `setlistUsage` sem TTL (§11), autorizar o domínio e o CORS do site de teste (§13), job do Cloud Scheduler dos lembretes e teste no aparelho do ensaio (§16), índices de grupo e conferência do pacote de ministérios (§19).
- Termos de uso e `robots.txt` do Cifra Club ainda não verificados (R8): cobre busca e extração; precisa estar resolvido antes do release, fora desta entrega.

### Divergências entre spec e código (o código vale)

- Cantor "Harpa" / aba Harpa: existe no app (`catalog/search.ts`, `HomePage`) e na busca por letra, e o spec da [busca por letra](superpowers/specs/2026-11-19-busca-por-letra-design.md) descreve o filtro e a aba Harpa; nenhum spec define o critério, que no código é o cantor se chamar "Harpa".
- Barra da cifra: o spec de compartilhar PDF fala em `⬇ PDF` + `↗` + `Mudar tom`; o redesign (§2) lista ⬇ (ícone), WhatsApp, **Pad** e **Mudar tom**; só o design system ("Sem download") e o código não têm o botão de download.
- Aba Banda: o redesign (§2) diz "Sem escolha manual de nota"; o design system e `PadPage.tsx` têm grade de 12 tons em que o toque liga o pad ou troca o tom.
- Aba Mais: o spec do redesign (§2) deixa Importar em cinza "Em breve"; o código liga Importar (admin) a `/importar`. Pessoas (músicos) saiu da aba; Pessoas do ministério, Estatísticas do ministério e Gestão aparecem conforme o papel (spec do pacote §5.2).
- Subir cifra: o spec do pacote (§3) diz que só admin sobe; o `create` de PDF no Storage aceita qualquer membro. O bloqueio vale no tom feito à mão (Rules de `arrangements`, `canUploadSong`).
- Pad ao sair da cifra: o spec do pad (§3 item 5) diz que fora do repertório o pad sai com fade; a tabela do §5.2 do mesmo spec e o design system dizem que ele continua tocando e para pela aba Banda. Vale a segunda leitura.
- Funções do spec principal: `onSongDeleted` foi substituída pela callable `deleteSong`; há ainda `getStats`, `countSetlistUsage` e `health`, que o spec principal não lista.
