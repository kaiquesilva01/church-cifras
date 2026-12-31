# Funções prontas em ministério novo: plano de implementação (#245)

**Objetivo:** todo ministério novo nasce com seis funções da escala.

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Ministro(a), Backing Vocal, Baixista, Baterista, Guitarrista, Tecladista | pedido direto, com a tela de exemplo | pessoa, 31/12 |
| Só ministérios novos | "para os novos ministérios cadastrados" | pessoa, 31/12 |
| Na mesma transação de `createMinistry` | ministério e funções nascem juntos ou não nascem | orquestrador |
| O admin pode excluir e ajustar | são funções comuns, sem marca especial | orquestrador |

- [x] Testes de `createMinistry`; `defaultRoles.ts`; `docs/sistema.md`.
