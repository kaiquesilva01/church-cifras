# Redesenho da janela Adicionar música e do × do app: plano de implementação (#258)

**Objetivo:** a janela Adicionar música segue a opção C da POC, e todo × que fecha usa o mesmo botão.

| Decisão | Motivo | Quem |
| --- | --- | --- |
| Círculo âmbar de 40 px, 20 px até a busca, alça no topo | opção escolhida na POC | pessoa, 31/12 |
| O mesmo × em todas as telas que fecham com × | pedido no chat | pessoa, 31/12 |
| Alvo de toque de 44 px em volta do disco de 40 px | regra do design system | orquestrador |
| Cores do app, não as do modelo | tokens, com tema claro e escuro | orquestrador |
| × de limpar busca, tirar pessoa e remover linha continuam neutros | não fecham a tela | orquestrador |
| Só CSS no ×, sem mudar o HTML | as telas de outras entregas (#253, #256, #257) recebem o botão sem conflito | orquestrador |

- [x] `ui/redesign-forms.css`, `ui/redesign-install.css`, `ui/redesign-agenda.css`, `ui/styles.css`.
- [x] `setlists/AddSongSheet.tsx` e testes.
- [x] `docs/design-system.md` e `docs/sistema.md`.
