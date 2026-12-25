## MODIFIED Requirements

### Requirement: Estado de entrega lido do Ads
A ingestão SHALL persistir o último `campaign_status`, `primary_status`, `primary_status_reasons` e o resumo `ad_compliance` da campanha, só para leitura no Painel. O Creator Engine NÃO SHALL alterar esses valores no Google Ads. Sem o recurso `ad_group_ad`, o compliance persistido NÃO SHALL ser marcado como aprovado. Pausar ou encerrar a campanha NÃO SHALL apagar o compliance persistido.

#### Scenario: Anúncio limitado
- **WHEN** a campanha está `TESTANDO`, o payload traz `primary_status: "LIMITED"` e `approved_limited_count: 1`
- **THEN** a oferta ativa mostra `ANÚNCIO LIMITADO/REPROVADO` e o chip de políticas fica âmbar

#### Scenario: Anúncio limitado em campanha pausada
- **WHEN** a campanha está `PAUSADO` e o último compliance persistido tem `approved_limited_count: 1`
- **THEN** o chip de políticas não lista essa campanha e o compliance persistido permanece
