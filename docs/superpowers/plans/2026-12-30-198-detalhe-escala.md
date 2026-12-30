# Abrir a escala: plano de implementação (#198)

**Objetivo:** tocar numa escala e ver a equipe; o admin ajusta a equipe e exclui a escala.

## Decisões

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Fazer antes da #196 e da #197 | é a tela que mostra quem está escalado | pessoa, 30/12 |
| Rota própria `/agenda/:id`, sem abas internas | padrão das telas de detalhe; repertório (#200) e presença (#197) ainda não existem | product-owner, designer |
| Membro lê `members` do próprio ministério | sem isso não vê os nomes; já aceito na #183. Copiar o nome para a atribuição exigiria preencher as antigas e deixaria nomes velhos | orquestrador, com tech-lead |
| Cascata do repertório fica para a #200 | não existe vínculo entre escala e repertório; seria código sem efeito e sem teste real | tech-lead |
| Remover sem confirmação, com Desfazer | ajuste rápido, sem perder alguém por um toque sem querer | designer |
| Órfãs só para o admin | não dizem nada ao membro; o admin pode limpar | designer |
| Não alterar `viewer/` (`ConfirmDialog`, `useFocusTrap`) | servem como estão | orquestrador |

## Arquitetura

- **Leitura:** escala, atribuições, funções e membros juntos; a indisponibilidade é lida à parte, só pelo admin, para
  que a falha dela não derrube a tela.
- **Gravação:** uma por vez, na hora. Na falha, avisa na função e recarrega tudo (outro admin pode ter mudado).
- **Exclusão:** lê a equipe do servidor, apaga escala e atribuições num lote só, relê e limpa quem entrou no meio. Com a
  escala apagada, `validAssignment` nega atribuição nova, então não é preciso mudar as Rules.

## Tarefas (testes antes do código)

- [x] Rules: leitura de `members` entre colegas; atribuição negada em escala apagada; limpeza pelo admin.
- [x] API: `getSchedule`, `listAssignments`, `addAssignment`, `removeAssignment`, `deleteSchedule`.
- [x] `team.ts`, `EscalaPage`, `EscalaRoute`, rota e cartão clicável.
- [x] Aviso "Escala excluída." na Agenda e texto novo em Minha Escala.
- [x] CSS só com tokens, `docs/design-system.md`, `docs/sistema.md`.
- [x] E2E: admin cria, abre, ajusta, desfaz e exclui; membro abre e só vê.

## Fora desta entrega

Presença, contadores e Minha Escala (#197); repertório (#200); editar título e horário; replicação (#196); aviso (#229).
