## ADDED Requirements

### Requirement: Nome curto editável na ficha
A ficha da oferta SHALL permitir editar `nomeCurto` no formulário de Radar quando existir `OfertaDecisao`, e no formulário de Operação quando existir `ProdutoAfiliado`. Valor vazio SHALL ser gravado como nulo. O Painel SHALL exibir `nomeCurto` quando preenchido e o `nome` quando estiver vazio.

#### Scenario: Gravar nome curto no Radar
- **WHEN** o operador edita o Radar da oferta e grava `nomeCurto = "Pineal XT"`
- **THEN** a ficha e o Painel passam a mostrar `Pineal XT`, com o nome bruto no tooltip

#### Scenario: Produto órfão
- **WHEN** o operador edita a Operação de um produto sem `OfertaDecisao` e grava um nome curto
- **THEN** `ProdutoAfiliado.nomeCurto` é persistido e o Painel usa esse valor
