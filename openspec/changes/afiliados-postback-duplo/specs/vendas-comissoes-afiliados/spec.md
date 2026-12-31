## MODIFIED Requirements

### Requirement: Gancho para automação futura
O sistema SHALL persistir campos `origem` (default `MANUAL`), `externalId` opcional, `campanhaId` opcional (`onDelete: SetNull`), um par `(tipoIdentificador, valorIdentificador)` substituindo a suposição de um campo `gclid` fixo, e `orderId` opcional em cada venda, para permitir ingestão via postback/webhook e atribuição de campanha sem mudança de modelo destrutiva. O receptor genérico de postback de landing (`GET /api/afiliados/postback`) e o receptor MediaScalers (`GET /api/afiliados/postback/mediascalers`) SHALL gravar `origem=WEBHOOK`. A `plataformaAfil` da venda encaminhada pela landing SHALL ser a do `ProdutoAfiliado` resolvido pelo slug. Adapters específicos de rede que não passem pelo postback da landing permanecem fora de escopo.

#### Scenario: Origem manual explícita
- **WHEN** venda é criada pela UI
- **THEN** `origem` é `MANUAL`, `externalId` pode permanecer nulo, e `campanhaId`/`tipoIdentificador`/`valorIdentificador`/`orderId` ficam nulos se não informados

#### Scenario: Postback MediaScalers grava origem WEBHOOK
- **WHEN** o receptor MediaScalers recebe um postback válido
- **THEN** o sistema persiste `VendaAfiliado` com `origem=WEBHOOK`, `plataformaAfil=MEDIASCALERS` e `externalId` igual ao `txid`

#### Scenario: Postback de landing grava a rede do produto
- **WHEN** a landing da Melara encaminha uma venda válida
- **THEN** o sistema persiste `VendaAfiliado` com `origem=WEBHOOK`, `plataformaAfil=SMARTADV` e `externalId` igual ao `txid`

### Requirement: Atribuição de venda à campanha por subid
O sistema SHALL usar `Campanha.id` como o próprio valor do subid no lançamento manual — sem tabela de lookup separada. Quando o identificador recebido em `valorIdentificador` corresponder a uma `Campanha.id` existente, o sistema SHALL preencher `VendaAfiliado.campanhaId` automaticamente. No postback MediaScalers e no encaminhamento genérico da landing, o sistema SHALL atribuir a campanha quando o query param `campaign` corresponder a `Campanha.googleAdsCampaignId` de uma campanha da mesma conta (MediaScalers) ou do mesmo produto (encaminhamento genérico). O sistema NÃO SHALL inferir a campanha por produto+conta+janela de data — atribuição automática só ocorre por casamento direto de `Campanha.id` ou de `googleAdsCampaignId`; qualquer outro caso fica sem campanha até atribuição manual.

#### Scenario: Subid casa com campanha existente
- **WHEN** uma venda chega com `valorIdentificador` igual ao `id` de uma `Campanha` existente
- **THEN** o sistema preenche `campanhaId` automaticamente com essa campanha

#### Scenario: Subid não casa com nenhuma campanha
- **WHEN** `valorIdentificador` não corresponde a nenhuma `Campanha.id`, ou a rede não devolveu identificador algum
- **THEN** a venda fica com `campanhaId = null` até que o operador atribua manualmente na tela de vendas

#### Scenario: Postback com campaignid casa a campanha Ads
- **WHEN** um postback MediaScalers traz `campaign` igual ao `googleAdsCampaignId` de uma campanha da conta Katori
- **THEN** o sistema preenche `campanhaId` com essa campanha

#### Scenario: Postback sem campaignid fica sem campanha
- **WHEN** um postback MediaScalers chega com `campaign` vazio ou sem casamento
- **THEN** a venda fica com `campanhaId = null` até atribuição manual

#### Scenario: Encaminhamento da landing com campaignid
- **WHEN** a landing encaminha `campaign` igual ao `googleAdsCampaignId` de uma campanha do mesmo produto
- **THEN** o sistema preenche `campanhaId` com essa campanha

#### Scenario: Encaminhamento da landing sem campaignid
- **WHEN** a landing encaminha uma venda sem `campaign`
- **THEN** a venda fica com `produtoId` preenchido e `campanhaId = null` até atribuição manual
