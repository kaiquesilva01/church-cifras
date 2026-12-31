# Escala no repertório, só nas Rules: plano de implementação (#199)

**Objetivo:** as Rules aceitarem `scheduleId` em `ministries/{mid}/setlists`, antes de qualquer tela gravar o campo (#200).

## Decisões

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Campo opcional | repertórios atuais não têm escala; vira obrigatório na #201 | pessoa (#183) |
| A escala precisa existir no mesmo ministério e ser do mesmo dia | vínculo com outro dia não faz sentido, e a data da escala é imutável | orquestrador |
| Só confere quando o vínculo ou a data mudam | com a escala excluída, o repertório segue aceitando músicas | orquestrador |
| `getAfter`, não `get` | a #200 pode criar a escala e o repertório juntos | orquestrador |
| O tipo TypeScript fica para a #200 | nada o usa ainda, e mexer em `setlists/` exige teste no celular | orquestrador |

## Tarefas (testes antes do código)

- [x] `tests/rules/setlists.rules.test.ts`: criar, vincular, trocar, desfazer, data, escala excluída e negativas.
- [x] `firestore.rules`: `validSetlistSchedule` e `keepsSetlistSchedule`.
- [x] `docs/sistema.md`.

## Fora desta entrega

Qualquer tela (#200); obrigatoriedade (#201).
