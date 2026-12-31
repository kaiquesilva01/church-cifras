# Indisponibilidade registrada pelo admin (#263)

**Objetivo:** o admin do ministério registra a indisponibilidade de outra pessoa. Pedido da pessoa em 31/12/2026.

## Regras

- `createdBy` é sempre quem grava. A pessoa registra a própria; o admin, a de quem é membro do ministério.
- O admin edita e remove só o que ele mesmo registrou, e enquanto for admin. O que a pessoa registrou é só dela.
- A pessoa vê que foi o admin e pode editar (só o motivo do dia já gravado) e remover.
- Membro comum continua registrando só para si.
- Sem dado novo: `createdBy` já existia. Sem migração: os registros atuais têm `createdBy == memberId`.

## Tarefas

1. `firestore.rules` e `tests/rules/agenda.rules.test.ts`: criar, mudar e remover pelas regras acima; lote de 31 dias.
2. `agendaApi.saveUnavailability`: `createdBy` opcional nas datas novas.
3. `groupPeriods`: separa cartões por autor.
4. Folha: seletor "Pessoa" para o admin; avisos de data repetida e de escala são os da pessoa escolhida.
5. Tela: editar e remover no cartão da equipe que o admin registrou; selos de autoria; erros na seção do cartão.
6. E2E, `docs/sistema.md` e `docs/design-system.md`.

## Ordem de publicação

O deploy publica Rules e interface juntas. Se a interface chegar antes, o servidor nega e a folha mostra o erro.

## Fora

Avisar a pessoa por push; um admin mudar o que outro admin registrou.
