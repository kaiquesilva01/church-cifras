# Avisar quem foi escalado: plano de implementação (#229)

**Objetivo:** quem entra numa escala recebe um push no celular e vê, na aba Escala, que há algo a responder.

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Push e indicação na aba Escala | pedido direto | pessoa, 30/12 |
| Gatilho na criação da atribuição, com espera de 10 s; a última do momento avisa por todas | "Replicar no mês" mandaria um push por data; adicionar e remover por engano não pode avisar | orquestrador |
| Marca por atribuição em `avisosEnviados` | reentrega não duplica, e a última avisa pelas anteriores mesmo se ela própria foi removida; remover e escalar de novo avisa de novo | orquestrador |
| Quem se escala não recebe push, mas vê o contador | mesmo critério do repertório novo; a resposta continua faltando | orquestrador |
| Só aparelhos do app de produção | a atribuição não guarda a origem, e o site de teste usa os mesmos dados | orquestrador |
| Contador ao vivo de escalas (não de funções) sem resposta, na barra e em Minha Escala | some sozinho quando a pessoa responde; funciona sem avisos ativos | orquestrador |

- [x] Functions: `push/newAssignment.ts`, `push/assignmentDeps.ts`, `push/assignmentTrigger.ts` e testes.
- [x] Web: `agenda/PendingSchedules.tsx`, `watchMyAssignments`, `BottomNav`, `AgendaPage`, texto dos Avisos e testes.
- [x] E2E: contador aparece e some; aviso marcado uma vez.
- [x] `docs/sistema.md` e `docs/design-system.md`.

Sem mudança em Rules nem índices: a consulta de grupo e o índice composto são os de Minha Escala.
