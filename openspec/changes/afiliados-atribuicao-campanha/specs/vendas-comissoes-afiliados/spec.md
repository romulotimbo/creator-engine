## MODIFIED Requirements

### Requirement: Atribuição de venda à campanha por subid
O sistema SHALL usar `Campanha.id` como o próprio valor do subid no lançamento manual — sem tabela de lookup separada. Quando o identificador recebido em `valorIdentificador` corresponder a uma `Campanha.id` existente, o sistema SHALL preencher `VendaAfiliado.campanhaId` automaticamente. No postback MediaScalers e no encaminhamento genérico da landing, o sistema SHALL atribuir a campanha quando o query param `campaign` corresponder a `Campanha.googleAdsCampaignId` de uma campanha da mesma conta (MediaScalers) ou do mesmo produto (encaminhamento genérico). Reenvio do mesmo `txid` com `campaign` casável SHALL atribuir a venda se ela ainda estiver sem `campanhaId`, sem criar segunda linha e sem sobrescrever atribuição já existente. O operador SHALL poder atribuir manualmente uma venda sem campanha na tela de vendas da conta e na aba Vendas da ficha da oferta. A atribuição manual SHALL aceitar somente campanha do mesmo produto da venda (ou, se a venda não tiver produto, campanha da mesma conta). O sistema NÃO SHALL inferir a campanha por produto+conta+janela de data nem por existir uma única campanha no ar — atribuição automática só ocorre por casamento direto de `Campanha.id` ou de `googleAdsCampaignId`; qualquer outro caso fica sem campanha até atribuição manual.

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

#### Scenario: Reenvio atribui venda órfã
- **WHEN** a venda já existe sem `campanhaId` e o reenvio traz `campaign` que casa com uma campanha do mesmo produto
- **THEN** a venda passa a ter essa campanha e o rollup é recalculado

#### Scenario: Vínculo manual recusa campanha de outro produto
- **WHEN** o operador tenta vincular uma venda da Melara a uma campanha da Katori
- **THEN** o sistema recusa e `campanhaId` permanece nulo
