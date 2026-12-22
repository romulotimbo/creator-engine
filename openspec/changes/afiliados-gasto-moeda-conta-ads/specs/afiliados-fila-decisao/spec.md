## ADDED Requirements

### Requirement: Expirar teto gerado com gasto BRL tratado como dólar
No deploy desta change, o sistema SHALL marcar como `EXPIRADO` os `ItemFila` `ABERTO` ou `ADIADO` de `teste.tetoComissao` e `teste.alertaFaixaAlta` das campanhas `TESTANDO` cuja conta de tráfego tenha `currencyCode = BRL`. Em seguida as regras SHALL poder reavaliar essas campanhas com o gasto já convertido. Item já `APLICADO`, `DISPENSADO` ou `EXPIRADO` NÃO SHALL ser reaberto.

#### Scenario: Teto falso da Hume Care
- **WHEN** existe `ItemFila` `ABERTO` de `teste.tetoComissao` para a campanha em conta BRL cujo gasto em reais foi comparado como dólar, e o gasto convertido fica abaixo do teto
- **THEN** o item antigo fica `EXPIRADO` e a reavaliação não cria outro item de teto

#### Scenario: Item já dispensado permanece
- **WHEN** um item antigo de teto da mesma campanha já está `DISPENSADO`
- **THEN** o deploy não altera esse item
