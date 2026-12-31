# Cartão de avisos: sair da aba durante "Ativando…" (#275)

**Objetivo:** quem toca em "Ativar" e sai da aba recebe a notificação de teste, e o convite se encerra na sessão.

| Decisão | Motivo | Quem |
| --- | --- | --- |
| O desfecho é tratado na resposta da ativação, e não num efeito do cartão | o cartão deixa de existir quando a pessoa sai da aba; também dispensa a marca da #270 | orquestrador |
| O cartão envia o aviso de teste direto pelo serviço | ele já saiu da tela: não há onde mostrar o resultado | orquestrador |
| O convite se encerra na sessão já no toque | quem volta à aba antes do fim não vê "Ativar" de novo nem recebe o teste em dobro | revisão |
| Fechar o pedido de permissão sem responder fica como está | a pessoa pediu só o "Ativando" | pessoa, 31/12 |

- [x] Testes que reproduzem a falha, antes da correção.
- [x] `push/usePushAvisos.ts` e `push/AvisosCard.tsx`.
- [x] `docs/sistema.md`.
