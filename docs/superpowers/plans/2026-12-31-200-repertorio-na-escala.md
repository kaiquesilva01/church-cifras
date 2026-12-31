# Repertório na escala: plano de implementação (#200)

**Objetivo:** ver, criar e ligar o repertório a partir da escala; escolher ou criar a escala a partir do repertório; excluir os dois juntos.

## Decisões

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Abas Equipe e Repertório na tela da escala | regra 5 da #183 | pessoa (#183) |
| "+ Criar repertório deste dia" abre o cadastro com a escala escolhida e volta para a aba | regra 5 da #183 | pessoa (#183) |
| "+ Nova escala" no cadastro do repertório, só para admin, volta com ela escolhida e o resto preenchido | regra 6 da #183; só admin cria escala | pessoa (#183) |
| Excluir a escala apaga o repertório ligado, e o diálogo diz qual | regra 6 da #183, recebida da #198 | pessoa (#183) |
| Telas a partir dos componentes que já existem, sem esperar o Paper | pedido direto | pessoa, 31/12 |
| Repertório do mesmo dia sem escala aparece na aba com "Ligar a esta escala" | acaba com os que faltam antes da #201, sem migração | orquestrador |
| A escala é opcional no formulário | vira obrigatória na #201 | pessoa (#183) |
| Com escala escolhida, a data é a dela e não se edita | as Rules exigem o mesmo dia | orquestrador |
| A lista vem do `SetlistsProvider`, sem leitura nova | ele já assina os repertórios do ministério | orquestrador |

## Arquitetura

- `Setlist.scheduleId?` lido e gravado em `setlistApi` (`createSetlist`, `updateSetlistMeta`, `linkSchedule`).
- `AgendaContext`, montado no `MinistryScope`: API da agenda, ministério, pessoa e se é admin. Sem ministério, `null`.
- `ScheduleField`: escolha da escala no `SetlistFormDialog`, com "+ Nova escala" abrindo a `NovaEscalaSheet` por cima.
- `EscalaRepertorio`: aba com as músicas (abrem a cifra), "Abrir repertório", estado vazio e "Ligar a esta escala".
- `deleteSchedule` apaga também os repertórios com aquele `scheduleId`, lidos do servidor.
- Cartão da Agenda: "N músicas" no lugar de "Sem repertório".

## Tarefas (testes antes do código)

- [x] Rules: as lacunas apontadas na revisão da #199.
- [x] Tipos e `setlistApi`; aviso para o app em cache que muda a data de repertório ligado.
- [x] Contexto da agenda e `ScheduleField`.
- [x] Abas e `EscalaRepertorio`.
- [x] Exclusão junto, com o diálogo.
- [x] Cartão da Agenda.
- [x] E2E, `docs/design-system.md`, `docs/sistema.md`.
- [ ] Teste no celular (`teste-celular-ok`) antes do merge.

## Fora desta entrega

Escala obrigatória (#201); aviso a quem é escalado (#229).
