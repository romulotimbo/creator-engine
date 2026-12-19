## ADDED Requirements

### Requirement: Identidade Google Ads da campanha
`Campanha` SHALL ter `googleAdsCampaignId` opcional, único por `contaTrafegoId` quando preenchido. A ingestão AdLoop SHALL gravá-lo no primeiro casamento. O operador NÃO precisa preenchê-lo à mão para a ingestão antiga por nome continuar funcionando.

#### Scenario: Id gravado no primeiro sync
- **WHEN** a campanha casa pelo nome e o payload traz `campaign_id: "21456789012"`
- **THEN** `googleAdsCampaignId` fica `21456789012` e o próximo sync casa pelo id mesmo se o nome no Ads mudar

### Requirement: Estado de entrega lido do Ads
A ingestão SHALL persistir o último `campaign_status`, `primary_status`, `primary_status_reasons` e o resumo `ad_compliance` da campanha, só para leitura no Painel. O Creator Engine NÃO SHALL alterar esses valores no Google Ads. Sem o recurso `ad_group_ad`, o compliance persistido NÃO SHALL ser marcado como aprovado.

#### Scenario: Anúncio limitado
- **WHEN** o payload traz `primary_status: "LIMITED"` e `approved_limited_count: 1`
- **THEN** a oferta ativa mostra `ANÚNCIO LIMITADO/REPROVADO` e o chip de políticas fica âmbar
