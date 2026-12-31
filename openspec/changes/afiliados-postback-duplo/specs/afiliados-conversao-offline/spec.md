## MODIFIED Requirements

### Requirement: Exclusão por rede com integração nativa
O sistema SHALL permitir marcar, por configuração declarativa (não detecção automática), redes de afiliado cuja integração nativa com o Google Ads já cobre a conversão — vendas dessas redes SHALL ser excluídas do CSV de upload offline. Venda criada pelo postback da landing (encaminhamento genérico ou receptor MediaScalers) SHALL nascer com `statusUploadAds=ENVIADA` e NÃO SHALL entrar no CSV, porque a conversão já foi enviada ao Ads pelo serviço `*-postback` da landing.

#### Scenario: Rede com integração nativa
- **WHEN** uma `VendaAfiliado` vem de uma rede marcada como integração nativa (ex.: ClickBank)
- **THEN** ela não aparece no CSV de upload offline, mesmo estando `APROVADA`

#### Scenario: Venda MediaScalers do postback já enviada
- **WHEN** uma `VendaAfiliado` `MEDIASCALERS` foi criada pelo receptor de postback com `statusUploadAds=ENVIADA`
- **THEN** ela não aparece no CSV de upload offline

#### Scenario: Venda SmartADV encaminhada pela landing
- **WHEN** uma `VendaAfiliado` `SMARTADV` foi criada pelo encaminhamento da landing Melara com `statusUploadAds=ENVIADA`
- **THEN** ela não aparece no CSV de upload offline
