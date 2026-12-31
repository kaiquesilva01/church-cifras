# Redesenho da escala: plano de implementação (#236)

**Objetivo:** a tela da escala e o passo 2 da criação seguem a prova de conceito do dono do produto, e cada função tem um ícone.

## Decisões

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Seguir o modelo; o que ele não mostra fica como está | "Pode seguir exatamente como o do modelo" | pessoa, 30/12 |
| Presença, "Sua participação", motivo da indisponibilidade, Desfazer e excluir continuam | não estão no modelo | pessoa, 30/12 |
| Ícone escolhido por função, numa lista fixa | pedido da pessoa; id validado nas Rules, sem imagem enviada | pessoa, 30/12 |
| Seção e ícone são campos opcionais, com palpite pelo nome | as funções já cadastradas aparecem certas sem migração | orquestrador |
| O nome da função continua fixo | ele é o id; renomear é apagar e criar (#192) | orquestrador |
| Cores do modelo viram tokens: voz em âmbar, banda em azul | dois temas, sem cor nova | orquestrador |
| Indisponível em vermelho também no chip | igual ao seletor e à tela da escala | orquestrador |
| O texto compartilhado leva só função e nome | presença e motivo não saem do app | orquestrador |
| "Repetir última equipe" preenche só funções vazias e não copia a presença | não desfaz o que já foi escolhido; quem volta responde de novo | orquestrador |

## Arquitetura

- **Dados:** `roles/{id}` ganha `section` e `icon`. As Rules aceitam os dois ao criar e deixam o admin do ministério
  mudar só eles. `roleLook.ts` guarda rótulos, palpite e agrupamento.
- **Tela da escala:** um estado `editing` alterna leitura e edição; quem vem de "Continuar editando" já entra editando.
- **Seletor:** várias pessoas de uma vez; na tela da escala, uma gravação por pessoa, em sequência; se uma falha, a tela relê.
- **Criação:** grava no fim, como antes; `createScheduleWithAssignments` devolve o id para abrir a escala.
- Sem mudança em índices ou Functions.

## Tarefas

- [x] Rules: criar com seção e ícone, mudar só os dois, recusar valor fora da lista.
- [x] API, `roleLook`, `lastTeam`, `scheduleText`, `shortDate`.
- [x] Ícones, iniciais, escolha de seção e ícone em Nova função e em Funções.
- [x] Seletor, passo 2, "Escala criada!".
- [x] Tela da escala: leitura, edição, compartilhar.
- [x] CSS só com tokens, `docs/design-system.md`, `docs/sistema.md`.
- [x] E2E do fluxo inteiro e da troca de ícone; capturas nos dois temas, em 320 px e no desktop.

## Fora desta entrega

Editar título e horário de uma escala; reordenar funções; aviso a quem é escalado (#229); repertório (#200).
