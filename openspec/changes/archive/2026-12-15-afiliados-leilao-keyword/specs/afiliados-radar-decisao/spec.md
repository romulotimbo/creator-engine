## ADDED Requirements

### Requirement: CPC Ads reflete a projeção do leilão vigente
Depois que a projeção do leilão Keyword Planner grava `cpcMedioEsperado` e `volumeBuscaMensal`, a tabela do Radar SHALL exibir esses valores nas colunas já existentes (CPC Ads e volume). Projeção nula SHALL continuar aparecendo como ausência de dado de Ads, sem mostrar zero. Esta projeção é distinta da importação CSV: o CSV SHALL continuar sem remover CPC manual previamente cadastrado.

#### Scenario: Oferta projetada com CPC
- **WHEN** a projeção gravou `cpcMedioEsperado = 2.46` e a coluna CPC Ads está visível
- **THEN** a linha dessa oferta mostra `2.46`

#### Scenario: Projeção nula
- **WHEN** a projeção gravou `cpcMedioEsperado` nulo
- **THEN** a coluna CPC Ads mostra ausência de dado, o mesmo estado de uma oferta que nunca teve CPC

#### Scenario: CSV não apaga o leilão projetado nem o manual
- **WHEN** o operador importa o CSV de ofertas depois de uma projeção de leilão
- **THEN** `cpcMinimo`, `cpcMaximo`, `cpcMedioEsperado`, `volumeBuscaMensal` e `keywordsPrioritarias` permanecem como estavam antes do CSV

## MODIFIED Requirements

### Requirement: Cálculo Automático de Score de Priorização
O sistema MUST calcular dinamicamente uma pontuação de 0 a 100 para cada oferta com base no EPC normalizado, baixa taxa de refund, tendência de tráfego (30d/60d/90d), valor de comissão e completude dos dados.

#### Scenario: Recálculo de score ao alterar dados
- **WHEN** os dados de uma oferta são alterados via formulário, importação de CSV ou projeção do leilão Keyword Planner
- **THEN** o sistema executa o algoritmo de scoring e atualiza a coluna `scoreCalculado` do registro

#### Scenario: Projeção que não escreve não recalcula
- **WHEN** a carga do leilão guarda a foto mas não altera os campos de leilão da oferta (geo ambíguo ou arquivo mais antigo que o vigente)
- **THEN** `scoreCalculado` permanece o valor anterior
