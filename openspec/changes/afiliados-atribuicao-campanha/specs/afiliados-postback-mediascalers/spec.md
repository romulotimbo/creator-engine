## MODIFIED Requirements

### Requirement: Persistência idempotente da venda
Cada postback válido SHALL criar `VendaAfiliado` com `origem=WEBHOOK`, `status=APROVADA`, `plataformaAfil=MEDIASCALERS`, `externalId=txid`, `orderId=txid`, `valorComissao=payout`, `valorVenda=payout` enquanto `{sale_amount}` não for enviado, `tipoIdentificador=GCLID` e `valorIdentificador=gclid` quando o gclid existir. A conta SHALL ser a `ContaTrafego` da Katori (`googleAdsCustomerId=2543050570`). O produto SHALL ser o produto Katori vinculado a essa conta. Reenvio do mesmo `txid` NÃO SHALL criar segunda venda e SHALL responder 200. Se a venda existente estiver sem `campanhaId` e o reenvio trouxer `campaign` que case com `Campanha.googleAdsCampaignId` de uma campanha da conta Katori, o sistema SHALL preencher `campanhaId` e recalcular rollups/regras, sem sobrescrever atribuição já existente. `observacoes` SHALL registrar o slot `cta` quando informado. A `data` da venda SHALL ser o instante do recebimento. O query param opcional `data` (ISO-8601) SHALL prevalecer quando presente, para o reenvio da venda de 20/12/2026 cair no dia civil correto do Painel.

#### Scenario: Reenvio do mesmo txid
- **WHEN** já existe venda `MEDIASCALERS` com `externalId` igual ao `txid` e a Everflow reenvia o postback
- **THEN** continua existindo uma única venda e a resposta é 200

#### Scenario: Primeira venda real reenviada
- **WHEN** o operador reenvia o postback da venda de 20/12/2026 com payout `75` e `data` nesse dia
- **THEN** nasce uma `VendaAfiliado` aprovada com comissão `75` e o Placar de Ontem (em 21/12) passa a somar essa comissão

#### Scenario: Reenvio tardio atribui campanha
- **WHEN** a venda MediaScalers existe sem `campanhaId` e o reenvio traz `campaign` da worldwide
- **THEN** a venda fica atribuída a essa campanha e continua única

### Requirement: Atribuição por googleAdsCampaignId
Quando `campaign` estiver preenchido e casar com `Campanha.googleAdsCampaignId` de uma campanha da conta Katori, o sistema SHALL preencher `VendaAfiliado.campanhaId`. `campaign` vazio, placeholder ou sem casamento SHALL deixar `campanhaId` nulo. Reenvio com `campaign` casável SHALL atribuir venda ainda sem campanha. O sistema NÃO SHALL inferir a campanha por produto, data ou gclid.

#### Scenario: campaignid da worldwide
- **WHEN** o postback traz `campaign` igual ao `googleAdsCampaignId` de `Katori-mediascalers-worldwide-dec-2026-LP1`
- **THEN** a venda fica atribuída a essa campanha e o rollup de receita/ROI dela é recalculado

#### Scenario: Venda de 20/12 sem sub3
- **WHEN** o reenvio da venda de 20/12 chega sem `campaign`
- **THEN** a venda é gravada com `campanhaId` nulo até atribuição manual
