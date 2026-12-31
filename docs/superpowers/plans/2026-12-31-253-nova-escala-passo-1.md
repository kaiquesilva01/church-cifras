# Redesenho do passo 1 da Nova escala: plano de implementação (#253)

**Objetivo:** a primeira tela da criação de escala segue o modelo da pessoa. **O passo 2 não muda.**

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Cabeçalho com fechar e subtítulo, sugestões, Data e Horário lado a lado, "Continuar →" | modelo enviado | pessoa, 31/12 |
| Passo 2 intocado: os estilos novos ficam em `.passo-dados`, classe só do passo 1 | "sem alterar em nada a segunda tela" | pessoa, 31/12 |
| Cores do app, não as do modelo | tokens, com tema claro e escuro | orquestrador |
| Uma mensagem de erro por campo, e não uma só no fim | já é assim e diz o que falta; o vermelho no campo vem do modelo | orquestrador |
| "Replicar no mês" fica | o que o modelo não mostra continua como está | pessoa (#236) |
| "Domingo" é o próximo; num domingo, o da semana que vem | nele, "Hoje" já cobre | orquestrador |

- [x] `agenda/QuickPicks.tsx`, `agenda/NovaEscalaSheet.tsx`, `ui/redesign-agenda.css` e testes.
- [x] E2E: erros, atalho, e Data e Horário dentro da folha.
- [x] `docs/design-system.md`.
