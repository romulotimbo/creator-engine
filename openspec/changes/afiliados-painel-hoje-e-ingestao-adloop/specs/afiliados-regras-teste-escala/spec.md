## MODIFIED Requirements

### Requirement: Teto de teste por faixa de comissão
O sistema SHALL calcular o teto de gasto de uma campanha `TESTANDO` como 100% do valor da comissão do produto, em qualquer faixa. Comissão e gasto acumulado SHALL ser comparados em USD: valor em BRL SHALL ser convertido pela PTAX de venda do dia (ou a última disponível). Sem cotação para um valor em BRL, a regra NÃO SHALL disparar teto com esse valor tratado como dólar. Quando o gasto acumulado em USD atingir o teto, o sistema SHALL gerar um `ItemFila` de diagnóstico.

#### Scenario: Comissão dentro da faixa uniforme
- **WHEN** a comissão do produto é US$60 e o gasto acumulado da campanha chega a US$60
- **THEN** o sistema gera um `ItemFila` de teto de teste para aquela campanha

#### Scenario: Comissão acima de US$100
- **WHEN** a comissão do produto é US$250 e o gasto acumulado chega a US$100
- **THEN** o sistema não gera o `ItemFila` de teto

#### Scenario: Comissão 250 e gasto 250
- **WHEN** a comissão do produto é US$250 e o gasto acumulado chega a US$250
- **THEN** o sistema gera o `ItemFila` de teto citando US$ 250.00

### Requirement: Alerta de faixa acima de US$100
O sistema SHALL gerar um `ItemFila` de alerta (separado do teto final) quando a comissão em USD for maior que US$100, o gasto acumulado em USD estiver em pelo menos 50% do teto (100% da comissão) e ainda não houver checkout, sem o teto ter sido atingido.

#### Scenario: Alerta antes do teto
- **WHEN** comissão = US$300, gasto acumulado = US$150 e checkouts = 0
- **THEN** o sistema gera um `ItemFila` de alerta, distinto e mais cedo que o item de teto final

#### Scenario: Sem alerta abaixo de 50% da comissão
- **WHEN** comissão = US$300, gasto acumulado = US$140 e checkouts = 0
- **THEN** o sistema não gera o alerta de faixa alta

## ADDED Requirements

### Requirement: Expirar itens da regra antiga de teto
No deploy desta change, o sistema SHALL marcar `EXPIRADO` todo `ItemFila` `ABERTO` ou `ADIADO` com regra `teste.tetoComissao` ou `teste.alertaFaixaAlta`. Itens `APLICADO` ou `DISPENSADO` NÃO SHALL ser alterados. Em seguida o sistema SHALL reavaliar as campanhas `TESTANDO` com a regra nova.

#### Scenario: Gasto abaixo da comissão após o deploy
- **WHEN** existia item aberto de teto porque o gasto chegou a US$100, a comissão é US$177 e o gasto atual é US$120
- **THEN** o item antigo fica `EXPIRADO` e nenhum item novo de teto é criado

#### Scenario: Teto novo já batido
- **WHEN** a comissão é US$177, o gasto é US$180 e o item antigo de teto US$100 estava aberto
- **THEN** o item antigo fica `EXPIRADO` e um item novo de teto é criado citando US$ 177.00
