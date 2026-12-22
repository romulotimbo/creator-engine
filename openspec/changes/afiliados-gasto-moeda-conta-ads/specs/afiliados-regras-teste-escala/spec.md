## MODIFIED Requirements

### Requirement: Teto de teste por faixa de comissão
O sistema SHALL calcular o teto de gasto de uma campanha `TESTANDO` como 100% do valor da comissão do produto, em qualquer faixa. Comissão e gasto acumulado SHALL ser comparados em USD: valor em BRL SHALL ser convertido pela PTAX de venda do dia (ou a última disponível). A moeda do gasto SHALL ser `ContaTrafego.currencyCode` quando preenchido; `Campanha.moeda` SHALL ser só fallback. `Campanha.moeda = USD` NÃO SHALL fazer gasto BRL entrar na comparação como dólar. Sem cotação para um valor em BRL, a regra NÃO SHALL disparar teto com esse valor tratado como dólar. Quando o gasto acumulado em USD atingir o teto, o sistema SHALL gerar um `ItemFila` de diagnóstico.

#### Scenario: Comissão dentro da faixa uniforme
- **WHEN** a comissão do produto é US$60 e o gasto acumulado da campanha chega a US$60
- **THEN** o sistema gera um `ItemFila` de teto de teste para aquela campanha

#### Scenario: Comissão acima de US$100
- **WHEN** a comissão do produto é US$250 e o gasto acumulado chega a US$100
- **THEN** o sistema não gera o `ItemFila` de teto

#### Scenario: Comissão 250 e gasto 250
- **WHEN** a comissão do produto é US$250 e o gasto acumulado chega a US$250
- **THEN** o sistema gera o `ItemFila` de teto citando US$ 250.00

#### Scenario: Conta BRL com campanha marcada USD
- **WHEN** a conta é BRL, a campanha está com `moeda = USD`, o gasto acumulado é R$ 514,38, a comissão é US$ 360 e a PTAX converte esse gasto para cerca de US$ 90
- **THEN** a regra não gera `ItemFila` de teto

### Requirement: Alerta de faixa acima de US$100
O sistema SHALL gerar um `ItemFila` de alerta (separado do teto final) quando a comissão em USD for maior que US$100, o gasto acumulado em USD estiver em pelo menos 50% do teto (100% da comissão) e ainda não houver checkout, sem o teto ter sido atingido. O gasto acumulado SHALL usar a mesma moeda da conta Ads definida no teto de teste.

#### Scenario: Alerta antes do teto
- **WHEN** comissão = US$300, gasto acumulado = US$150 e checkouts = 0
- **THEN** o sistema gera um `ItemFila` de alerta, distinto e mais cedo que o item de teto final

#### Scenario: Sem alerta abaixo de 50% da comissão
- **WHEN** comissão = US$300, gasto acumulado = US$140 e checkouts = 0
- **THEN** o sistema não gera o alerta de faixa alta

#### Scenario: Gasto BRL abaixo de 50% depois da PTAX
- **WHEN** comissão = US$360, a conta é BRL, o gasto acumulado em reais converte para menos de US$180 e checkouts = 0
- **THEN** o sistema não gera o alerta de faixa alta
