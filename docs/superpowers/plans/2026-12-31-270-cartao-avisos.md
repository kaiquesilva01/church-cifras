# Cartão de avisos: toque imediato em Ativar (#270)

**Objetivo:** a notificação de teste sai mesmo quando o toque em "Ativar" chega no instante em que o cartão aparece.

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Quem marca o "Ativar" em curso é o efeito, ao ver `enabling`, e não o toque | o efeito do status `available` podia rodar depois do toque e encerrar a espera | orquestrador |

- [x] Teste que reproduz a falha, antes da correção.
- [x] `push/AvisosCard.tsx`.
