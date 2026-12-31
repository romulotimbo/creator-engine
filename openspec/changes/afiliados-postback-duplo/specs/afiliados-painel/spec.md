## ADDED Requirements

### Requirement: Venda encaminhada pela landing entra no Placar e nas ofertas ativas
Venda `APROVADA` gravada pelo encaminhamento da landing SHALL entrar no Placar pela `VendaAfiliado.data` e no retorno da oferta ativa quando `produtoId` for o da oferta ou `campanhaId` for de uma campanha dela. Comissão em USD SHALL seguir a moeda do produto e a PTAX já usadas no Painel. O Painel NÃO SHALL usar `CampanhaSnapshot.conversoes` como comissão.

#### Scenario: Placar do mês depois da venda Melara
- **WHEN** a landing da Melara encaminha uma venda aprovada de US$ 54 no mês corrente
- **THEN** o Placar do mês soma essa comissão aprovada e o lucro/ROI usam esse valor

#### Scenario: Oferta ativa Melara
- **WHEN** a Melara está em Teste e a venda de US$ 54 está no ledger com `produtoId` da Melara
- **THEN** o retorno confirmado da oferta ativa inclui essa comissão, mesmo sem `campanhaId`
