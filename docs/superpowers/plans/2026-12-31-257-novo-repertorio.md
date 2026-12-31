# #257 Redesenho do Novo repertório

Base: POC `Novo_repertório.html`, enviada pela pessoa em 31/12/2026.

- `SetlistFormDialog` passa de diálogo central a folha (`.sheet.rep-folha`), nos três modos (novo, editar, duplicar).
- "+ Nova escala" vai para a linha do rótulo e fica desabilitada com escala escolhida. Continua abrindo a `NovaEscalaSheet`: a criação rápida da POC só tem título e data, e a escala exige horário.
- Ensaio obrigatório ao criar e duplicar. Na edição segue opcional, senão ninguém corrige o rótulo de um repertório antigo sem ensaio.
- A confirmação do ensaio diz "para quem ativou os avisos": a POC dizia "Lembretes ativados", o que não vale para todos.
- As sugestões de rótulo e os atalhos de ensaio aparecem só nas notas da POC, não na tela dela: ficaram fora.
- Sem mudança em Rules, Functions ou dados.
