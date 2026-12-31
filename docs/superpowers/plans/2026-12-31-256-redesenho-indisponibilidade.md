# Redesenho da tela de indisponibilidade: plano de implementação (#256)

**Objetivo:** a tela e a folha de indisponibilidade seguem o modelo da pessoa, com período, edição e Desfazer.

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Cartões, botão fixo embaixo, período, editar, Desfazer, sugestões de motivo e avisos | modelo enviado | a pessoa, 31/12 |
| Cada dia continua um documento; o período é gravado num lote e só agrupado na tela | o aviso ao montar a escala consulta por data e segue funcionando, sem migrar dados | orquestrador |
| Rule nova: a própria pessoa muda só o `reason` | "Editar" do modelo; ela já podia apagar e registrar de novo | orquestrador |
| A pessoa da folha é fixa ("Você"); o admin não registra por outros | mudaria quem pode o quê; pergunta feita à pessoa | aberto |
| O aviso não diz "o líder será avisado" | esse aviso não existe | orquestrador |
| Até 31 dias de cada vez | evita erro de digitação no ano | orquestrador |
| Cores do app, não as do modelo | tokens, com tema claro e escuro | orquestrador |

- [x] `firestore.rules` e `tests/rules/agenda.rules.test.ts`.
- [x] `agenda/unavailability.ts`, `agenda/duties.ts`, `agendaApi.saveUnavailability`.
- [x] `agenda/IndisponibilidadePage.tsx`, `agenda/NovaIndisponibilidadeSheet.tsx`, `ui/redesign-agenda.css` e testes.
- [x] E2E `indisponibilidade.spec.ts` e `agenda.spec.ts`; `docs/sistema.md` e `docs/design-system.md`.
