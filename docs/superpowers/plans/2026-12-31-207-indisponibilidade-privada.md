# Indisponibilidade só para quem deve ver: plano de implementação (#207)

**Objetivo:** ninguém lê a indisponibilidade de um colega (data e motivo), nem fora da tela.

| Decisão | Motivo | Quem |
| --- | --- | --- |
| A própria pessoa lê a dela | é a tela Minha indisponibilidade | issue #207 |
| O admin do ministério lê a de todos | "o admin deve ver todas"; ele monta a escala | pessoa, 30/12 (#195) |
| Sem mudança de tela | membro só consulta por `memberId` próprio; as consultas por data e de todos já são só do admin | orquestrador |

- [x] Testes de Rules com as consultas reais das telas, falhando antes da regra.
- [x] `firestore.rules` e `docs/sistema.md`.
