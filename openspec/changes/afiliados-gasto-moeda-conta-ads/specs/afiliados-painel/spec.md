## ADDED Requirements

### Requirement: Moeda do gasto Ads vem da conta
O Painel SHALL converter gasto de `CampanhaSnapshot` para USD usando `ContaTrafego.currencyCode` quando a campanha tiver conta com esse campo preenchido. `Campanha.moeda` SHALL ser só fallback quando a conta ou o `currencyCode` estiver ausente. `Campanha.moeda = USD` NÃO SHALL impedir a conversão de snapshot gravado em BRL. Comissão de venda e `ProdutoAfiliado.comissaoValor` SHALL continuar na moeda do produto.

#### Scenario: Campanha USD em conta BRL
- **WHEN** a conta tem `currencyCode = BRL`, a campanha tem `moeda = USD`, o snapshot do dia é R$ 550 e a PTAX de venda desse dia é 5,50
- **THEN** o Placar e o "Gasto (mês)" da oferta somam US$ 100,00 nesse dia, e o snapshot continua gravado em BRL

#### Scenario: Conta USD permanece dólar
- **WHEN** a conta tem `currencyCode = USD` e o snapshot do dia é 100
- **THEN** o Placar soma US$ 100,00 sem dividir pela PTAX

## MODIFIED Requirements

### Requirement: ROI confirmado e projetado lado a lado
O Placar SHALL exibir, em cada janela (Ontem, Últimos 7 dias, Mês atual): Gasto, Comissão aprovada, pendente, estornada e projetada, Lucro líquido (comissão aprovada − gasto), ROI confirmado = (comissão APROVADA − gasto) / gasto, ROI projetado = (APROVADA + PENDENTE × taxa − gasto) / gasto e CPA real = gasto / vendas APROVADA (nulo se não houver venda aprovada). Todos esses totais SHALL ser em USD. Valor em BRL SHALL ser convertido pela PTAX de venda do dia do valor (ou a última PTAX disponível). A moeda do gasto SHALL seguir `ContaTrafego.currencyCode` quando preenchido. Sem cotação, o trecho em BRL NÃO SHALL entrar no total e a Saúde SHALL avisar. A taxa SHALL ser a aprovação por `plataformaAfil` nos últimos 90 dias sobre vendas resolvidas; com menos vendas resolvidas que `afiliados.taxaAprovacaoAmostraMin`, SHALL usar `afiliados.taxaAprovacaoPadrao`. Regras da Fila NÃO SHALL usar o ROI projetado. A divisão Em escala SHALL aparecer só quando houver gasto ou comissão em campanhas `ESCALANDO` na janela. CPC médio, CTR e impressões NÃO SHALL aparecer no Placar. Os recortes 30d e 90d SHALL continuar disponíveis como análise, sem substituir as três janelas do Hoje.

#### Scenario: Plataforma sem histórico
- **WHEN** a plataforma tem 4 vendas resolvidas em 90 dias e o mínimo é 20
- **THEN** o projetado usa a taxa padrão (0,8) e o Painel informa que a taxa é padrão

#### Scenario: Escala zerada some
- **WHEN** nenhuma campanha `ESCALANDO` tem gasto nem comissão no mês
- **THEN** o Placar não mostra um card Em escala zerado

#### Scenario: Gasto em real entra em dólar
- **WHEN** uma campanha gastou R$ 550 no dia e a PTAX de venda desse dia é 5,50
- **THEN** o Placar soma US$ 100,00 nesse dia, e o snapshot continua gravado em BRL
