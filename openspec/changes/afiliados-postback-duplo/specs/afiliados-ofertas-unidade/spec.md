## ADDED Requirements

### Requirement: Comissão da oferta soma vendas do produto
A comissão aprovada e o ROI confirmado da oferta, na lista `/afiliados/ofertas` e na faixa de números da cápsula, SHALL somar `VendaAfiliado.valorComissao` com `status=APROVADA` e `produtoId` do produto da oferta, inclusive vendas ainda sem `campanhaId`. O gasto da oferta SHALL continuar vindo dos rollups de campanha. Números da campanha aberta SHALL continuar no grão da campanha (só vendas atribuídas a ela). Venda sem campanha NÃO SHALL inflar o rollup de uma campanha específica.

#### Scenario: Melara com venda ainda sem campanha
- **WHEN** a Melara tem gasto de campanha e uma venda aprovada de US$ 54 com `produtoId` da Melara e `campanhaId` nulo
- **THEN** a lista e a cápsula mostram comissão aprovada US$ 54 e o ROI usa essa comissão

#### Scenario: Campanha aberta não herda venda sem atribuição
- **WHEN** a cápsula está com a campanha da Melara aberta e a venda de US$ 54 ainda não tem `campanhaId`
- **THEN** a comissão da oferta inclui os US$ 54 e a comissão da campanha permanece só com as vendas atribuídas a ela
