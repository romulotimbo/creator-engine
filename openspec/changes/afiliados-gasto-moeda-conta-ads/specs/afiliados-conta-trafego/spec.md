## MODIFIED Requirements

### Requirement: Moeda e fuso da conta Google Ads
`ContaTrafego` SHALL ter `currencyCode` e `timeZone` opcionais. A ingestão AdLoop SHALL preenchê-los a partir de `accounts[].currency_code` e `accounts[].time_zone` quando a conta casar por `googleAdsCustomerId`. O operador SHALL poder corrigir os dois campos na Configuração. O Painel SHALL converter gasto e comissão em BRL para USD pela PTAX de venda antes de somar. O gasto Ads SHALL usar `currencyCode` da conta como moeda, mesmo quando `Campanha.moeda` divergir. Sem cotação, o valor em BRL NÃO SHALL entrar no total em dólar.

#### Scenario: AdLoop informa USD e São Paulo
- **WHEN** chega sync da conta `8424308084` com `currency_code: "USD"` e `time_zone: "America/Sao_Paulo"`
- **THEN** a `ContaTrafego` correspondente fica com esses dois valores

#### Scenario: Contas em fusos diferentes
- **WHEN** uma conta está em `America/Sao_Paulo` e outra em `America/New_York`
- **THEN** a data do snapshot de cada campanha segue o fuso da própria conta, sem normalizar tudo para um único fuso na ingestão

#### Scenario: Conta BRL vence moeda USD da campanha
- **WHEN** a conta está com `currencyCode = BRL` e a campanha com `moeda = USD`
- **THEN** o Painel converte o gasto dessa campanha pela PTAX, como BRL
