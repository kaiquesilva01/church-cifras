# Replicar a escala no mês: plano de implementação (#196)

**Objetivo:** ao criar uma escala, criar de uma vez as dos mesmos dias da semana até o fim do mês.

## Decisões

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Datas a partir da escolhida até o fim do mês dela, no mesmo horário | regra 3 da #183 | pessoa (#183) |
| Indisponível em data replicada fica fora só dela | regra 3 da #183 | pessoa (#183) |
| Na data escolhida o indisponível continua, com o aviso | decisão 3-A da #195 | pessoa |
| Quem fica fora aparece por escrito, por data, antes de criar e na confirmação | "nunca silencioso", na #196 | orquestrador |
| Checkbox só aparece quando há outra data no mês | sem outra data não há o que replicar | orquestrador |
| Escalas independentes, sem campo de série | sem mudança nas Rules; ajustar uma não mexe nas outras | orquestrador |
| Todas ou nenhuma: falhou uma, desfaz as anteriores; se não der, diz as datas que ficaram | tentar de novo não pode duplicar em silêncio | orquestrador |
| Uma gravação por escala, e não um lote só | o Firestore limita os documentos consultados pelas Rules em cada lote | orquestrador |

## Tarefas (testes antes do código)

- [x] `replication.ts`: datas, rótulo, equipe por data, criação com desfazer.
- [x] `NovaEscalaSheet`: checkbox e prévia no passo 1; datas no passo 2; `OccurrenceList`.
- [x] `ScheduleCreatedDialog`: resumo por data.
- [x] CSS só com tokens, `docs/design-system.md`, `docs/sistema.md`.
- [x] E2E: replicar com uma pessoa indisponível na segunda data.

## Fora desta entrega

Editar ou excluir em série; avisar que já existe escala na data; aviso a quem é escalado (#229).
