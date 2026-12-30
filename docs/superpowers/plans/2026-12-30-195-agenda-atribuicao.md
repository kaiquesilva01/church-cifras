# Escalar pessoas ao criar a escala: plano de implementação (#195)

Substitui a primeira versão deste plano, cuja implementação foi reprovada na revisão final (chamava uma Cloud
Function inexistente e impedia escalar quem está indisponível).

**Objetivo:** ao criar a escala, o admin escolhe em seguida quem serve em cada função, vê quem está indisponível
naquela data e por quê, e decide. O admin também vê a indisponibilidade de toda a equipe.

## Decisões da pessoa

- **1-A:** escolher as pessoas logo depois dos dados da escala, em duas telas em sequência.
- **2-B:** mostrar ao admin a marca "indisponível" e o motivo.
- **3-A:** aviso visível, mas deixa escalar.
- **A:** o admin vê a indisponibilidade de todos em "Minha indisponibilidade", nesta entrega.
- Avisar quem foi escalado (push e indicação na Escala) fica para depois.

## Arquitetura

- **Sem Cloud Function.** A tela grava pelo SDK com `writeBatch`; as Rules conferem.
- **Rules:** `validAssignment` lê a escala com `getAfter`, para enxergar a que está sendo criada no mesmo lote.
- **Limite medido no emulador:** o Firestore aceita até 20 documentos distintos consultados pelas Rules por lote.
  Cada lote gasta 2 (vínculo do admin e escala) mais as pessoas e funções distintas. `splitAssignments`
  (`agenda/assignments.ts`) divide em até 15 e tira repetidos. A escala vai no primeiro lote; se o servidor
  recusa um seguinte, o cliente apaga a escala e todas as atribuições e repassa o erro.
- **Interface:** uma folha com dois passos (`NovaEscalaSheet`), o passo 2 em `EscalaTeamStep` e o seletor
  `MemberPickerDialog` por cima. Só o último botão grava. Voltar preserva dados e escolhas; trocar a data refaz a
  consulta de indisponibilidade e, havendo conflito, leva o foco ao aviso.
- **Indisponibilidade:** `IndisponibilidadePage` recebe `isAdmin`; a seção da equipe é só leitura, porque as Rules
  só deixam cada pessoa apagar as próprias datas.

## Tarefas (testes antes do código)

- [x] Rules: criação no mesmo lote, data divergente negada, maior lote do cliente aceito, equipe grande num lote só
      negada, desfazer aceito (`tests/rules/agenda.rules.test.ts`).
- [x] `assignments.ts` e `agendaApi.ts`: divisão, gravação, desfazer e consultas de indisponibilidade.
- [x] Folha em dois passos, seletor, aviso, sem conexão, erro de carga e de gravação.
- [x] Indisponibilidade da equipe para o admin.
- [x] CSS só com tokens, `docs/design-system.md` e `docs/sistema.md`.
- [x] E2E: membro registra a data, admin escala com aviso, atribuição conferida no emulador, admin vê a da equipe.

## Fora desta entrega

Abrir a escala, mudar a equipe depois e apagar em cascata (#198); presença (#197); replicação mensal (#196);
Rule de leitura de `unavailability` (#207); aviso a quem foi escalado (issue própria).
