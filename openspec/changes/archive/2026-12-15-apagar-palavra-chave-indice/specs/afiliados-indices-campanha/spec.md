## ADDED Requirements

### Requirement: Apagar palavra-chave lançada por engano
O sistema SHALL apagar a identidade `IndiceCampanha` quando o operador autenticado envia `DELETE` em `/api/afiliados/campanhas/[id]/indices/[indiceId]`, o índice pertence à campanha da URL e `tipo = PALAVRA_CHAVE`. O sistema SHALL apagar junto todas as `IndiceCampanhaLinha` dessa identidade. Depois da exclusão, a chave natural `(campanhaId, PALAVRA_CHAVE, chave, correspondencia)` SHALL ficar livre. O sistema NÃO SHALL escrever no Google Ads. O sistema NÃO SHALL tratar status de linha `EXCLUIDO` como esta exclusão.

#### Scenario: Palavra-chave e linhas somem
- **WHEN** o operador autenticado apaga a palavra-chave `keto gummies` / `EXATA` que tem duas linhas
- **THEN** a identidade e as duas linhas deixam de existir e a leitura de vigentes dessa campanha não lista essa palavra-chave

#### Scenario: A mesma chave pode ser cadastrada de novo
- **WHEN** o operador apaga `keto gummies` / `EXATA` e em seguida cria de novo `keto gummies` / `EXATA` na mesma campanha
- **THEN** o sistema persiste a nova identidade e não responde 422 de duplicata

#### Scenario: Outro tipo não apaga
- **WHEN** o operador envia `DELETE` num índice `DISPOSITIVO`, `LOCAL` ou `PUBLICO` dessa campanha
- **THEN** o sistema responde 422 e o índice permanece

#### Scenario: Índice de outra campanha
- **WHEN** o `indiceId` não pertence à campanha da URL
- **THEN** o sistema responde 404 e não apaga índice nenhum

#### Scenario: Sem sessão
- **WHEN** um visitante sem sessão envia o `DELETE`
- **THEN** o sistema responde 401 e não apaga

#### Scenario: Status EXCLUIDO não remove a identidade
- **WHEN** o operador grava uma linha com `status = EXCLUIDO` numa palavra-chave
- **THEN** a identidade permanece, a chave natural continua ocupada e a vigente passa a ser essa linha
