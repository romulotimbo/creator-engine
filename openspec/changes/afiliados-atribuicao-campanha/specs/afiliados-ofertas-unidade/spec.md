## ADDED Requirements

### Requirement: Aba Vendas atribui linha sem campanha
Na aba Vendas de `/afiliados/ofertas/[id]`, cada linha com `campanhaId` nulo SHALL oferecer um seletor para vincular a uma campanha da mesma oferta. As opções SHALL listar só as campanhas daquele produto. Ao confirmar, o sistema SHALL gravar `campanhaId` pelo mesmo contrato de `PUT /api/vendas-afiliados/[id]`, recalcular o rollup da campanha, reavaliar as regras e atualizar a cápsula (selo da linha, números da oferta e, se a campanha estiver aberta, números da campanha). Linha já atribuída SHALL mostrar o nome da campanha, sem o seletor. A tela de vendas da conta SHALL continuar permitindo o mesmo vínculo.

#### Scenario: Vincular venda Melara na aba Vendas
- **WHEN** o operador abre `/afiliados/ofertas/{id}?aba=vendas` da Melara e vincula a linha de US$ 54 sem campanha à `Melara-smartadv-jp-dec-2026-LP1`
- **THEN** a linha deixa o selo “sem campanha”, a campanha passa a somar US$ 54 de comissão e o ROI da campanha é recalculado

#### Scenario: Seletor só lista campanhas da oferta
- **WHEN** o operador abre o seletor numa venda da Melara
- **THEN** as opções são só as campanhas do produto Melara, não as da Katori nem as da Pineal XT

#### Scenario: Venda já atribuída
- **WHEN** a linha já tem `campanhaId`
- **THEN** a aba mostra o nome da campanha e não oferece o seletor
