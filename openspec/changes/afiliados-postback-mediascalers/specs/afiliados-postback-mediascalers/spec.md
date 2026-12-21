## ADDED Requirements

### Requirement: Receptor GET do postback MediaScalers
O sistema SHALL expor `GET /api/afiliados/postback/mediascalers` para o segundo postback de parceiro da MediaScalers/Everflow. A rota SHALL aceitar os query params `gclid`, `txid`, `payout`, `currency`, `cta`, `campaign`, `data` e `key`. O postback já registrado em `smartkitchenlab.shop` NÃO SHALL ser alterado por esta capability.

#### Scenario: Postback válido grava a venda
- **WHEN** a Everflow chama a rota com `key` válida, `txid` preenchido e `payout` numérico positivo
- **THEN** o sistema persiste uma `VendaAfiliado` e responde 200

#### Scenario: Health da rota sem token
- **WHEN** a chamada não traz `key` ou a `key` não confere
- **THEN** o sistema responde 403 e não grava venda

### Requirement: Autenticação por token na query
O endpoint SHALL autenticar pelo query param `key` comparado a `AFILIADOS_POSTBACK_TOKEN` via `timingSafeEqual`. Token ausente ou incorreto SHALL responder 403. Token não configurado SHALL responder 503. O sistema NÃO SHALL reutilizar `AFILIADOS_INGEST_TOKEN`, `AFILIADOS_OFFLINE_TOKEN` nem o secret do postback da landing. A Everflow NÃO SHALL precisar enviar header customizado.

#### Scenario: Token não configurado
- **WHEN** `AFILIADOS_POSTBACK_TOKEN` não está definido
- **THEN** o sistema responde 503 sem gravar venda

### Requirement: Validação do payload Everflow
`txid` ausente, vazio ou contendo `{` SHALL responder 400. `payout` ilegível SHALL responder 400. `payout` menor ou igual a zero SHALL responder 200 sem gravar venda. Placeholder de `gclid` (`null`, `none`, `undefined` ou valor com `{`) SHALL ser tratado como gclid ausente, sem rejeitar o postback. `currency` ausente SHALL ser tratado como `USD`.

#### Scenario: Macro não expandida no txid
- **WHEN** a chamada chega com `txid={transaction_id}`
- **THEN** o sistema responde 400 e não grava venda

#### Scenario: Payout zero
- **WHEN** a chamada chega com `payout=0` e `txid` válido
- **THEN** o sistema responde 200 e não grava venda

### Requirement: Persistência idempotente da venda
Cada postback válido SHALL criar `VendaAfiliado` com `origem=WEBHOOK`, `status=APROVADA`, `plataformaAfil=MEDIASCALERS`, `externalId=txid`, `orderId=txid`, `valorComissao=payout`, `valorVenda=payout` enquanto `{sale_amount}` não for enviado, `tipoIdentificador=GCLID` e `valorIdentificador=gclid` quando o gclid existir. A conta SHALL ser a `ContaTrafego` da Katori (`googleAdsCustomerId=2543050570`). O produto SHALL ser o produto Katori vinculado a essa conta. Reenvio do mesmo `txid` NÃO SHALL criar segunda venda e SHALL responder 200. `observacoes` SHALL registrar o slot `cta` quando informado. A `data` da venda SHALL ser o instante do recebimento. O query param opcional `data` (ISO-8601) SHALL prevalecer quando presente, para o reenvio da venda de 20/12/2026 cair no dia civil correto do Painel.

#### Scenario: Reenvio do mesmo txid
- **WHEN** já existe venda `MEDIASCALERS` com `externalId` igual ao `txid` e a Everflow reenvia o postback
- **THEN** continua existindo uma única venda e a resposta é 200

#### Scenario: Primeira venda real reenviada
- **WHEN** o operador reenvia o postback da venda de 20/12/2026 com payout `75` e `data` nesse dia
- **THEN** nasce uma `VendaAfiliado` aprovada com comissão `75` e o Placar de Ontem (em 21/12) passa a somar essa comissão

### Requirement: Atribuição por googleAdsCampaignId
Quando `campaign` estiver preenchido e casar com `Campanha.googleAdsCampaignId` de uma campanha da conta Katori, o sistema SHALL preencher `VendaAfiliado.campanhaId`. `campaign` vazio, placeholder ou sem casamento SHALL deixar `campanhaId` nulo. O sistema NÃO SHALL inferir a campanha por produto, data ou gclid.

#### Scenario: campaignid da worldwide
- **WHEN** o postback traz `campaign` igual ao `googleAdsCampaignId` de `Katori-mediascalers-worldwide-dec-2026-LP1`
- **THEN** a venda fica atribuída a essa campanha e o rollup de receita/ROI dela é recalculado

#### Scenario: Venda de 20/12 sem sub3
- **WHEN** o reenvio da venda de 20/12 chega sem `campaign`
- **THEN** a venda é gravada com `campanhaId` nulo até atribuição manual

### Requirement: Sem segundo upload ao Google Ads
Venda criada por este receptor SHALL nascer com `statusUploadAds=ENVIADA`, porque a conversão já sobe ao Ads pelo postback da landing. O sistema NÃO SHALL chamar a Google Ads API neste fluxo.

#### Scenario: CSV offline ignora a venda do postback
- **WHEN** o CSV de conversões offline é gerado depois de um postback MediaScalers válido
- **THEN** essa venda não aparece no CSV

### Requirement: Rollup e regras depois da gravação
Depois de criar a venda com `campanhaId` preenchido, o sistema SHALL recalcular os rollups da campanha e do produto e SHALL reavaliar as regras da campanha. Venda sem campanha SHALL mesmo assim entrar nos totais do Painel pela `VendaAfiliado`.

#### Scenario: Painel Ontem depois do reenvio atribuído
- **WHEN** a venda de 20/12 está gravada, aprovada e atribuída à campanha worldwide
- **THEN** o Placar de Ontem mostra comissão aprovada maior que zero e o lucro/ROI usam essa comissão

### Requirement: Rota M2M sem Authelia
O Traefik SHALL encaminhar `PathPrefix(/creator-engine/api/afiliados/postback)` ao Creator Engine sem o middleware Authelia, com prioridade maior que o router autenticado da app, no mesmo padrão de `/ingestao` e `/conversoes-offline`.

#### Scenario: Everflow alcança o receptor
- **WHEN** a Everflow dispara o segundo postback contra a URL pública
- **THEN** a requisição chega ao app sem tela de login e o token da query é o único fator de autenticação
