## MODIFIED Requirements

### Requirement: Moeda e fuso por conta
O sistema SHALL persistir `currency_code` em `ContaTrafego.currencyCode` e `time_zone` em `ContaTrafego.timeZone`. SHALL gravar em `Campanha.moeda` o `currency_code` da campanha ou, na falta dele, o da conta, quando `Campanha.moeda` estiver vazio **ou** divergir desse código (`R$` equivale a `BRL`). Datas de `daily_metrics[].date` SHALL ser interpretadas no `account_time_zone` da campanha/conta. O snapshot SHALL guardar `cost` na moeda original da conta. A conversão para USD SHALL ocorrer só na leitura (Painel e regras), pela PTAX de venda.

#### Scenario: Duas contas em moedas diferentes
- **WHEN** uma conta está em USD e outra em BRL
- **THEN** os snapshots guardam cada gasto na moeda da conta e o Placar soma tudo em USD depois da PTAX

#### Scenario: Campanha já marcada USD em conta BRL
- **WHEN** a campanha está com `moeda = USD` e o sync traz a conta com `currency_code = BRL`
- **THEN** `Campanha.moeda` passa a `BRL` e os snapshots continuam com o `cost` em BRL

### Requirement: Campos de negócio intocados
A ingestão AdLoop NÃO SHALL alterar `OfertaDecisao`/`ProdutoAfiliado` (`nome`, `nomeCurto`, `comissaoValor`, `scoreCalculado`, `statusDecisao`, `nextReviewAt`, `limiaresOverride`), `VendaAfiliado`, `ItemFila`, `LimiarGlobal` nem `Campanha.status`. SHALL poder atualizar só identidade Ads (`googleAdsCampaignId`, nome bruto se o operador ainda não tiver nome próprio — ver design), budget/CPA observados, `Campanha.moeda` alinhada ao `currency_code` Ads, snapshots e os blocos de compliance/termos/changes.

#### Scenario: Comissão cadastrada permanece
- **WHEN** o produto tem `comissaoValor = 177.41` e chega um snapshot AdLoop da campanha
- **THEN** `comissaoValor` continua `177.41`
