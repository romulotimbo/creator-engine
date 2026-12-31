## ADDED Requirements

### Requirement: Landing ecoa o campaign id no encaminhamento
O `script.js` da landing SHALL gravar o id da campanha Google Ads no clique (`gad_campaignid` e, se presente, `campaignid`) e SHALL enviá-lo à rede no parâmetro `sub3` da URL da oferta. A URL de postback cadastrada na rede SHALL devolver esse valor (`{sub3}` ou macro equivalente da rede). O serviço `*-postback` SHALL ler `campaign` ou `sub3`, persistir o valor junto do `txid` e encaminhá-lo ao Creator Engine no query param `campaign`. Placeholder, vazio ou valor com `{` SHALL ser tratado como ausente. A ausência de campaign id NÃO SHALL impedir o upload ao Ads nem a gravação da comissão no ledger.

#### Scenario: Clique Melara com gad_campaignid
- **WHEN** o visitante chega em `/jp/melara/` com `gad_campaignid=24673433945` e converte
- **THEN** o postback da landing encaminha `campaign=24673433945` ao Creator Engine

#### Scenario: Rede ainda sem eco de sub3
- **WHEN** a conversão chega à landing sem campaign id
- **THEN** a venda entra no ledger com `produtoId` preenchido e `campanhaId` nulo

### Requirement: Atribuição tardia no reenvio
Se já existir `VendaAfiliado` com o mesmo `(plataformaAfil, externalId)` e `campanhaId` nulo, e o reenvio trouxer `campaign` que case com `Campanha.googleAdsCampaignId` de uma campanha do mesmo produto, o sistema SHALL preencher `campanhaId`, recalcular rollups e reavaliar as regras da campanha, sem criar segunda venda. Se a venda já tiver `campanhaId`, o reenvio NÃO SHALL sobrescrever a atribuição. Reenvio sem casamento SHALL responder 200 e manter `campanhaId` nulo.

#### Scenario: Retry com campaign depois da venda órfã
- **WHEN** a venda Melara já existe sem campanha e a landing reencaminha o mesmo `txid` com `campaign=24673433945`
- **THEN** a venda fica atribuída à campanha `Melara-smartadv-jp-dec-2026-LP1` e continua única

#### Scenario: Reenvio não troca campanha já vinculada
- **WHEN** a venda já está atribuída e o reenvio traz outro `campaign`
- **THEN** `campanhaId` permanece o valor anterior

## MODIFIED Requirements

### Requirement: Validação e idempotência do encaminhamento
`txid` ausente, vazio ou contendo `{` SHALL responder 400. `payout` ilegível SHALL responder 400. `payout` menor ou igual a zero SHALL responder 200 sem gravar. Placeholder de click id (`null`, `none`, `undefined` ou valor com `{`) SHALL ser tratado como ausente. `currency` ausente SHALL ser tratado como `USD`. Reenvio do mesmo `(plataformaAfil do produto, txid)` SHALL responder 200 sem criar segunda venda. Se a venda existente estiver sem `campanhaId` e o reenvio trouxer `campaign` casável, o sistema SHALL atribuir conforme a atribuição tardia. `data` ISO-8601 opcional SHALL prevalecer sobre o instante do recebimento.

#### Scenario: Duplicata
- **WHEN** a landing reencaminha um `txid` já gravado para o mesmo produto/rede
- **THEN** continua existindo uma única venda e a resposta é 200

#### Scenario: Payout zero
- **WHEN** o encaminhamento chega com `payout=0` e `txid` válido
- **THEN** o sistema responde 200 e não grava venda

### Requirement: Atribuição opcional por googleAdsCampaignId
Quando `campaign` estiver preenchido e casar com `Campanha.googleAdsCampaignId` de uma campanha do mesmo produto, o sistema SHALL preencher `campanhaId`. Sem casamento, `campanhaId` SHALL ficar nulo. O sistema NÃO SHALL inferir a campanha por produto, data, gclid ou por existir uma única campanha no ar.

#### Scenario: campaignid casa
- **WHEN** o encaminhamento traz `campaign` igual ao `googleAdsCampaignId` da campanha `Melara-smartadv-jp-dec-2026-LP1`
- **THEN** a venda fica atribuída a essa campanha e o rollup dela é recalculado

#### Scenario: Sem campaignid
- **WHEN** o encaminhamento da Melara chega sem `campaign`
- **THEN** a venda entra com `produtoId` da Melara e `campanhaId` nulo

### Requirement: Retry do encaminhamento
Se o Creator Engine falhar, a landing SHALL persistir o `txid` pendente de ledger, inclusive o `campaign` quando houver, e SHALL retentar o encaminhamento. Duplicata no Ads (txid já processado no SQLite da landing) SHALL mesmo assim tentar o ledger, para recuperar falha anterior do Creator Engine.

#### Scenario: Retry depois do CE voltar
- **WHEN** o Ads aceitou a conversão, o primeiro encaminhamento falhou e o Creator Engine volta
- **THEN** o retry grava a venda uma única vez

### Requirement: Contrato documentado para produto novo
O repositório SHALL documentar o postback duplo como passo obrigatório ao criar produto/LP nova: URL da rede continua apontando só para a landing; a landing sobe ao Ads e encaminha ao `GET /api/afiliados/postback` com `produto=<slug>`, token do CE e `campaign` quando o clique e a rede o devolverem. A documentação SHALL listar as env da landing (`CREATOR_ENGINE_POSTBACK_URL`, `CREATOR_ENGINE_POSTBACK_TOKEN`, `CREATOR_ENGINE_PRODUTO_SLUG`), o eco de `sub3` na URL de postback da rede e o checklist de smoke (403 sem key, payout 0, venda sintética, duplicata, encaminhamento com `campaign`).

#### Scenario: Lançar oferta nova
- **WHEN** um produto novo ganha landing e postback
- **THEN** o guia manda configurar o envio duplo e o eco de `sub3` antes de ativar o postback na rede, sem criar rota nova no Creator Engine
