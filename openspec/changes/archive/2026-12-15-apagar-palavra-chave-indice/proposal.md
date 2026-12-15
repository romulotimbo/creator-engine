## Why

No bloco Palavras-chave dos índices do experimento, o operador consegue adicionar uma palavra-chave e só consegue depois registrar linha ou mudar flags. Uma palavra lançada com texto ou correspondência errados permanece na ficha e ocupa a chave natural `(campanha, texto, correspondência)`, então o mesmo par não pode ser relançado.

## What Changes

- A ficha da campanha ganha exclusão da identidade `PALAVRA_CHAVE`: some da lista e as linhas temporais daquela identidade somem junto.
- A exclusão libera a chave natural. O operador pode cadastrar de novo o mesmo texto e a mesma correspondência.
- A ação é registro só no Creator Engine. Não escreve no Google Ads e não altera lance, status nem palavra-chave na conta.
- Status `EXCLUIDO` na linha vigente continua sendo estado do experimento (append-only). Não substitui apagar a identidade lançada por engano.
- Dispositivo, local e público ficam sem exclusão.

## Capabilities

### New Capabilities

Nenhuma.

### Modified Capabilities

- `afiliados-indices-campanha`: exclusão autenticada da identidade `PALAVRA_CHAVE` e das linhas dela, distinta do status `EXCLUIDO` e sem escrita no Google Ads.
- `campanha-ficha`: o bloco Palavras-chave oferece apagar a identidade, com confirmação, e a lista deixa de mostrá-la.

## Impact

- **API:** `DELETE /api/afiliados/campanhas/[id]/indices/[indiceId]` só para `tipo = PALAVRA_CHAVE` daquela campanha. `IndiceCampanhaLinha` cai em cascade (já modelado). Sem coluna nova e sem SQL de produção.
- **UI:** `CampanhaIndicesPanel` na ficha `/afiliados/campanhas/[id]`, tabela e cartões do bloco Palavras-chave. O comparativo do produto deixa de alinhar a identidade apagada.
- **Glossário:** `CONTEXT.md`, entrada Palavra-chave (índice de campanha) — apagar a identidade não é marcar a linha como `EXCLUIDO`.
- **Fora:** apagar dispositivo, local ou público; apagar `Termo`, `SerieTermo` ou termo do leilão; sincronizar a exclusão com o Google Ads; editar texto ou correspondência no lugar (o caminho é apagar e cadastrar de novo).
