# Fontes substitutas

TTFs livres usadas para repintar acordes transpostos e para o gerador de PDF de texto. Todas são redistribuíveis; os textos integrais das licenças estão em `LICENSES/`.

- `source/*.ttf`: originais completos, sem alterações (fonte da verdade, não são enviados ao navegador).
- `*.ttf` (esta pasta): versões reduzidas geradas por `npm run fonts:subset -w @cifras/overlay` (`scripts/subset-fonts.mjs`, pacote `subset-font`, saída TrueType). São as que o app e o gerador de PDF usam; os nomes de arquivo são os mesmos dos originais.

## Originais (`source/`)

| Arquivo | Origem | Versão | Licença | SHA-256 |
| --- | --- | --- | --- | --- |
| LiberationMono-Bold.ttf | https://github.com/liberationfonts/liberation-fonts/files/7261482/liberation-fonts-ttf-2.1.5.tar.gz (release 2.1.5) | 2.1.5 | SIL OFL 1.1 | bd62a0672d0b9b6710b01df434c80ad54fa5f0835207eb7b17b7a761463067bb |
| LiberationMono-Regular.ttf | idem | 2.1.5 | SIL OFL 1.1 | f2b83c763e8afd21709333370bed4774337fae82267937e2b5aea7e2fbd922c1 |
| LiberationSans-Bold.ttf | idem | 2.1.5 | SIL OFL 1.1 | 788abee4c806d660e8aee46689dd8540cd4bb98da03dcc9d171ce3efd99a9173 |
| LiberationSans-Regular.ttf | idem | 2.1.5 | SIL OFL 1.1 | 76d04c18ea243f426b7de1f3ad208e927008f961dc5945e5aad352d0dfde8ee8 |
| Roboto-Bold.ttf | https://github.com/googlefonts/roboto/releases/download/v2.138/roboto-unhinted.zip | v2.138 | Apache 2.0 | 2ca2b3bfc2c2d43fa8f2b7227982d735fd537ecf113a4c56cc2d292bcc3106c8 |
| Roboto-Regular.ttf | idem | v2.138 | Apache 2.0 | f3edb8058e523f5612bfd99d0745e661568ad85e1b6217bc62f786fabae624c6 |
| RobotoMono-Bold.ttf | https://raw.githubusercontent.com/googlefonts/RobotoMono/7bf0b33178844cc7d0c9915b746ece1be7f46bea/fonts/ttf/RobotoMono-Bold.ttf (googlefonts/RobotoMono, branch main, commit 7bf0b33; última release v3.001) | 3.001 | SIL OFL 1.1 | 3ecf35e5e87accc7578b605d1f5f0bc30d88b195d6807bec8a0c57f6aa95c4db |
| RobotoMono-Regular.ttf | idem (`RobotoMono-Regular.ttf`) | 3.001 | SIL OFL 1.1 | af0bff7599c3df3831755c16e39b3c496df74b8c8d8a1161b14dc8461be17cb4 |
| CifrasSymbols-Regular.ttf | https://raw.githubusercontent.com/google/fonts/76321256001b61f49827d5176183cca77823bea6/ofl/notosansmono/NotoSansMono%5Bwdth%2Cwght%5D.ttf (`google/fonts`, commit 76321256001b61f49827d5176183cca77823bea6; arquivo do repositório `NotoSansMono[wdth,wght].ttf`, renomeado) | Noto Sans Mono 2.014 (name ID 5: `Version 2.014`) | SIL OFL 1.1 | 2cb2adb378a8f574213e23df697050b83c54c27df465a2015552740b2769a081 |

## Reduzidas (esta pasta)

Conjunto de code points mantido por família (`scripts/subset-fonts.mjs`, `scripts/charset.mjs`):

- Oito fontes Cifras, Roboto e RobotoMono (`SUBSET_CHARSET`):
  - `ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789#()/+-°ºø:[]|.,; '`
  - Latin-1: U+00A0–U+00FF
  - aspas tipográficas: `“” ‘ ’ „ ‚` (U+201C/D, U+2018/9, U+201E, U+201A)
  - `–—…` (U+2013, U+2014, U+2026)
- `CifrasSymbols-Regular.ttf` (`SYMBOL_CHARSET`): só `♭` (U+266D) e `♯` (U+266F).

`♭` e `♯` **não estão** no conjunto das fontes Cifras: `♭` não existe em nenhuma das oito fontes-fonte, e `♯` existe só nas duas Liberation (Roboto e RobotoMono não o têm). Por isso saem de `CifrasSymbols-Regular.ttf`, fora do charset compartilhado. O teste `subset fonts cover the chord charset` garante o `SUBSET_CHARSET` das oito fontes (glyph ≠ 0 e contorno não vazio, exceto espaços); `symbolFont.test.ts` garante `♭` e `♯` na fonte de símbolos.

| Arquivo | Original (bytes) | Reduzida (bytes) | SHA-256 do original | SHA-256 da reduzida |
| --- | --- | --- | --- | --- |
| LiberationMono-Bold.ttf | 307996 | 31892 | bd62a0672d0b9b6710b01df434c80ad54fa5f0835207eb7b17b7a761463067bb | 7a2f1a45948faf06dce922768d0dffa6f303320634269e3ce84cf7b747f90c7b |
| LiberationMono-Regular.ttf | 319508 | 32008 | f2b83c763e8afd21709333370bed4774337fae82267937e2b5aea7e2fbd922c1 | c79d28d9096ca24c962409f428ddb5ae6fedee5feaf0a4ec6437c92db1dd7a9e |
| LiberationSans-Bold.ttf | 414456 | 35864 | 788abee4c806d660e8aee46689dd8540cd4bb98da03dcc9d171ce3efd99a9173 | c6f218e421fbc1eaf955edecd463c08e4a427051f37008152ad984e64b51b200 |
| LiberationSans-Regular.ttf | 410712 | 37424 | 76d04c18ea243f426b7de1f3ad208e927008f961dc5945e5aad352d0dfde8ee8 | d64bb124facf68911bbeefc13a1c10cc1c84055eec254444b1c8214edad20a20 |
| Roboto-Bold.ttf | 351108 | 30376 | 2ca2b3bfc2c2d43fa8f2b7227982d735fd537ecf113a4c56cc2d292bcc3106c8 | c65176c736edc8e6b3b498e42a0223dfee6eaa658754ef0ca494ee8b8223f274 |
| Roboto-Regular.ttf | 349400 | 30432 | f3edb8058e523f5612bfd99d0745e661568ad85e1b6217bc62f786fabae624c6 | 9029f14d5a506ca9891b174b19c3065db9cb1ba2c1e2f9c5ed0a65da91849bf5 |
| RobotoMono-Bold.ttf | 126680 | 36124 | 3ecf35e5e87accc7578b605d1f5f0bc30d88b195d6807bec8a0c57f6aa95c4db | 737fc876ecc3b25f62e10d96b4cf4f5d0aab7a2109ecbe5e202cac15bc24c100 |
| RobotoMono-Regular.ttf | 125748 | 35532 | af0bff7599c3df3831755c16e39b3c496df74b8c8d8a1161b14dc8461be17cb4 | 40276b29dbe07ca6bddda1ad7dea1f6346e264cf2724722c75e3e700e8d560c5 |
| CifrasSymbols-Regular.ttf | 1708408 | 3288 | 2cb2adb378a8f574213e23df697050b83c54c27df465a2015552740b2769a081 | 758fe784aeab68a936cb06f0fa91f173ae3dff484a23de792b3a023fb57ecbee |

Os hashes das reduzidas valem para a saída do script com `subset-font` 2.9.0 (determinística). Com a regeneração desta entrega, as quatro Liberation, as duas Roboto e as duas RobotoMono mudaram de hash porque ganharam as seis aspas; nenhum caractere foi removido.

### Fonte de símbolos: `CifrasSymbols-Regular.ttf`

- **Origem:** Noto Sans Mono (Noto Project Authors), família `ofl/notosansmono` do `google/fonts`, arquivo `NotoSansMono[wdth,wght].ttf`, no commit `76321256001b61f49827d5176183cca77823bea6`. Versão 2.014 (name ID 5). Copyright (name ID 0): `Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic)`.
- **Licença:** SIL OFL 1.1, texto integral em `LICENSES/NotoSansMono-OFL-1.1.txt` (SHA-256 `cee9892f9f0cc8fe882c9e9537ee6a89621d86ee7ceaf70b02e2b2b1c25c061a`, copiado do `OFL.txt` do mesmo commit, sem alterações).
- **Nome reservado:** a licença não declara Reserved Font Name na linha de copyright; `fsType` 0 (embutível).
- **Renomeada** (D22): família `Cifras Symbols`, PostScript `CifrasSymbols-Regular`. O nome original `NotoSansMono` não aparece nos name IDs 1, 4 e 6 (o `name` 0 e 13 continuam os do original).
- **Por que existe:** `♭` e `♯` não estão nas fontes Cifras (ver acima). Um arquivo só para os dois símbolos dá um mecanismo único para o PDF de texto (`TextWriter`, D10).
- **Só Regular** (D11): acordes em negrito que tenham `♭`/`♯` usam o mesmo arquivo.
- **Avanço medido** (`advanceWidth / unitsPerEm`, no original, `fontTools`, instância padrão): `♭` = 600/1000 = **0,600 em**; `♯` = 600/1000 = **0,600 em**. A célula monoespaçada das Cifras Mono é 0,6001 em.
- **Decisão D17 aplicada:** a diferença para 0,6001 em é de 0,0001 em (menor que 0,05 em), então o glifo é **centralizado na célula** (fórmula em `docs/superpowers/plans/2026-12-30-213-chordwriter-pdf.md` §3.2). Como a diferença é de 0,0001 em, o deslocamento é de 0,00005 em por lado, desprezível.
- **Candidato descartado: Noto Music** (`ofl/notomusic`, mesmo commit, `NotoMusic-Regular.ttf`, SHA-256 `aeb2998c380f5807cda77e1d94e4ac596429cb74d4fffb8da279d4f3144c0eae`). Tem `♭` e `♯`, mas com avanço 0,299 em e 0,325 em: diferença maior que 0,05 em. D17 manda procurar outra fonte de símbolos, e a Noto Sans Mono atendeu ao critério.
- **Limitação:** a fonte original é variável (`wght` 100–900, `wdth` 62,5–100). A reduzida mantém os eixos, mas o PDF usa a instância padrão (peso 400, largura 100), que é a que o `fontkit` lê. Os glifos de `♭` e `♯` são os do estilo regular, como D11 pressupõe.

## Licenças, modificações e nomes reservados

Todas as `*.ttf` desta pasta (fora de `source/`) são **versões modificadas** dos originais: foram reduzidas (subset) por `scripts/subset-fonts.mjs` ao conjunto de code points acima, mantendo os contornos TrueType, as métricas e os registros de copyright e licença (name IDs 0 e 7–14 copiados do original; IDs 1–6 do subset).

- **Roboto (Apache 2.0, §4(b))**: `Roboto-Regular.ttf` e `Roboto-Bold.ttf` aqui foram modificados (reduzidos pelo script e conjunto de caracteres acima). O aviso de licença e de copyright está preservado nos name IDs 0, 13 e 14 e em `LICENSES/Roboto-Apache-2.0.txt`. Nomes mantidos.
- **Roboto Mono (SIL OFL 1.1)**: `RobotoMono-Regular.ttf` e `RobotoMono-Bold.ttf` aqui são versões modificadas (reduzidas pelo mesmo script). `LICENSES/RobotoMono-OFL-1.1.txt` não declara nome reservado, então os nomes foram mantidos; copyright e licença preservados.
- **Liberation (SIL OFL 1.1)**: a licença reserva o nome `Liberation` (e Arimo, Tinos, Cousine). As quatro `Liberation*.ttf` aqui são versões modificadas (reduzidas) e por isso foram **renomeadas**: família `Cifras Mono` / `Cifras Sans`, PostScript `CifrasMono-Bold`, `CifrasSans-Regular` etc. Copyright e licença permanecem nos name IDs 0, 13 e 14. Os nomes de arquivo `Liberation*.ttf` foram mantidos só por compatibilidade com o código. Os originais completos, com nome original, continuam em `source/`.
- **Noto Sans Mono (SIL OFL 1.1), em `CifrasSymbols-Regular.ttf`**: versão modificada (reduzida a `♭` e `♯`) e renomeada para `Cifras Symbols` por D22, porque a regra de renomear vale para qualquer fonte modificada, não só para as reservadas. Copyright e licença permanecem nos name IDs 0 e 13 (e 14). `LICENSES/NotoSansMono-OFL-1.1.txt` é o texto integral da licença, sem alterações.
- `package.json` exporta apenas as `*.ttf` reduzidas (as 8 e `CifrasSymbols-Regular.ttf`); `source/` e `LICENSES/` não fazem parte da superfície pública do pacote.
