# #271 Destaque do ensaio na folha do repertório

Base: POC `Ensaio__Novo_repertório_.html`, enviada pela pessoa em 31/12/2026.

- O `fieldset` do ensaio vira cartão com borda âmbar, topo com ícone e selo, e rodapé com sino.
- Data e hora com altura fixa e texto centralizado: no iPhone ficava acima do centro.
- Texto de ajuda da POC. A confirmação continua com o resumo do ensaio: "Lembretes agendados para 31/12 às 19:00" daria a entender que o lembrete sai nessa hora.
- O fundo não rola com a folha aberta (pedido da pessoa em 31/12/2026): `useScrollLock`, que prende o `body` e devolve a rolagem ao fechar.
- Só interface: sem mudança em validação, Rules, Functions ou dados.
