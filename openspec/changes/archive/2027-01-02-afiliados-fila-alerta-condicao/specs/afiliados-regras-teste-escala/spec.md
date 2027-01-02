## MODIFIED Requirements

### Requirement: Teto de teste por faixa de comissão
O sistema SHALL calcular o teto de gasto de uma campanha `TESTANDO` como 100% do valor da comissão do produto, em qualquer faixa. Comissão e gasto acumulado SHALL ser comparados em USD: valor em BRL SHALL ser convertido pela PTAX de venda do dia (ou a última disponível). Sem cotação para um valor em BRL, a regra NÃO SHALL disparar teto com esse valor tratado como dólar. O sistema SHALL gerar o `ItemFila` de diagnóstico `teste.tetoComissao` somente quando o gasto acumulado em USD atingir o teto **e** a campanha não tiver nenhuma `VendaAfiliado` com status `APROVADA` ou `PENDENTE`. `checkoutsCount` nulo NÃO SHALL ser tratado como ausência de venda. Com venda no ledger da campanha, a regra NÃO SHALL criar esse item e SHALL expirar o item `ABERTO` ou `ADIADO` já existente.

#### Scenario: Comissão dentro da faixa uniforme
- **WHEN** a comissão do produto é US$60, o gasto acumulado da campanha chega a US$60 e a campanha não tem venda `APROVADA` nem `PENDENTE`
- **THEN** o sistema gera um `ItemFila` de teto de teste para aquela campanha

#### Scenario: Comissão acima de US$100
- **WHEN** a comissão do produto é US$250 e o gasto acumulado chega a US$100
- **THEN** o sistema não gera o `ItemFila` de teto

#### Scenario: Comissão 250 e gasto 250
- **WHEN** a comissão do produto é US$250, o gasto acumulado chega a US$250 e a campanha não tem venda `APROVADA` nem `PENDENTE`
- **THEN** o sistema gera o `ItemFila` de teto citando US$ 250.00

#### Scenario: Teto com venda não gera item
- **WHEN** o gasto da campanha já passou de 100% da comissão e existe `VendaAfiliado` `APROVADA` nessa campanha
- **THEN** o sistema não cria `ItemFila` `teste.tetoComissao`

#### Scenario: Melara com duas vendas
- **WHEN** a campanha `Melara-smartadv-jp-dec-2026-LP1` tem gasto US$ 78,41, comissão do produto US$ 54 e duas vendas aprovadas de US$ 54
- **THEN** a regra de teto não gera item e o SOP 9 não é recomendado por essa regra
