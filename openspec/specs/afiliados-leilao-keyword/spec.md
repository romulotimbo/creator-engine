# afiliados-leilao-keyword Specification

## Purpose
TBD - created by archiving change afiliados-leilao-keyword. Update Purpose after archive.
## Requirements
### Requirement: Foto do leilão por oferta, geo e data
O sistema SHALL persistir uma coleta de Keyword Planner ligada a `OfertaDecisao`, com `geo`, `capturadaEm` (dia civil), moeda e os termos devolvidos pelo Planner. Cada termo SHALL guardar palavra, volume mensal médio, concorrência, índice de concorrência, `cpcTopoMin`, `cpcTopoMax`, `contemMarca`, `semente`, `selecionado` e a previsão de 30 dias quando existir. Campo omitido pelo Planner SHALL persistir `null`. O sistema MUST NOT gravar `0` no lugar de ausência. O sistema MUST NOT criar `Termo`, `SerieTermo` nem `IndiceCampanha` a partir desta carga. O sistema MUST NOT escrever no Google Ads.

#### Scenario: Termo com faixa de CPC
- **WHEN** a carga grava a palavra `ergo pillow` com volume `33100`, `cpcTopoMin = 1.20` e `cpcTopoMax = 2.45`
- **THEN** a foto dessa oferta, nesse geo e nessa data, contém essa palavra com esses valores

#### Scenario: CPC ausente não vira zero
- **WHEN** o Planner devolve a palavra com `cpcTopoMin` e `cpcTopoMax` nulos e volume nulo
- **THEN** a linha persiste com esses campos `null`

#### Scenario: Marca proibida continua na foto
- **WHEN** a oferta tem `brandBiddingPermitido = false` e a única palavra com CPC é de marca
- **THEN** a foto guarda essa palavra com `contemMarca = true`, e a projeção dos campos da oferta não usa o CPC dela

### Requirement: Carga idempotente sem criar oferta
O script de carga SHALL ler um JSON no formato da referência (`geradoEm`, `moeda`, `resultados[]` com `ofertaDecisaoId`, `geo`, `ideiasBrutas`, `termosSelecionados`, previsão agregada). `capturadaEm` SHALL ser `geradoEm`. Reexecutar o mesmo arquivo SHALL substituir a foto daquela oferta, geo e data, sem duplicar termos. Um arquivo com `capturadaEm` anterior à foto vigente SHALL gravar a história e MUST NOT alterar `cpcMinimo`, `cpcMaximo`, `cpcMedioEsperado`, `volumeBuscaMensal` nem `keywordsPrioritarias`. Id de oferta inexistente SHALL ser reportado e ignorado, sem criar `OfertaDecisao`.

#### Scenario: Segunda execução no mesmo dia
- **WHEN** o operador roda o script duas vezes com o mesmo arquivo e a mesma oferta
- **THEN** existe uma coleta para aquele `(oferta, geo, capturadaEm)` e os termos são os da segunda execução

#### Scenario: Oferta desconhecida
- **WHEN** `ofertaDecisaoId` não existe no banco
- **THEN** o script não insere oferta nem coleta para esse id e segue para as demais chamadas

### Requirement: Projeção do conjunto elegível na oferta
Ao gravar uma coleta cuja data é a vigente da oferta, o sistema SHALL projetar em `OfertaDecisao` os campos `cpcMinimo`, `cpcMaximo`, `cpcMedioEsperado`, `volumeBuscaMensal` e `keywordsPrioritarias`. O conjunto elegível SHALL ser `termosSelecionados` quando não estiver vazio; caso contrário, as sementes. Se `brandBiddingPermitido` é falso, palavras com `contemMarca` SHALL sair do conjunto. `cpcMinimo` SHALL ser o menor `cpcTopoMin` presente no conjunto, e `cpcMaximo` o maior `cpcTopoMax`. `cpcMedioEsperado` SHALL ser o CPC médio da previsão agregada quando o conjunto veio de `termosSelecionados` e a previsão existe; no fallback de semente, SHALL ser o ponto médio da faixa ponderado pelo volume (duas casas decimais). `volumeBuscaMensal` SHALL ser o maior volume do conjunto, não a soma. `keywordsPrioritarias` SHALL ser os textos do conjunto. O sistema MUST NOT alterar `brandBiddingPermitido`. Conjunto vazio SHALL projetar `null` nos quatro numéricos e lista vazia de keywords.

#### Scenario: Seleção com previsão
- **WHEN** a coleta vigente tem termos selecionados com CPC e previsão agregada `cpcMedio = 2.46`
- **THEN** `cpcMedioEsperado` da oferta fica `2.46` e `keywordsPrioritarias` lista esses termos selecionados

#### Scenario: Semente com marca permitida
- **WHEN** não há termos selecionados, `brandBiddingPermitido` é verdadeiro e a semente tem `cpcTopoMin = 1.12`, `cpcTopoMax = 3.94` e volume `260`
- **THEN** a oferta fica com `cpcMinimo = 1.12`, `cpcMaximo = 3.94`, `cpcMedioEsperado = 2.53`, `volumeBuscaMensal = 260` e a palavra da semente em `keywordsPrioritarias`

#### Scenario: Bidding de marca proibido
- **WHEN** `brandBiddingPermitido` é falso, não há termo selecionado e a única semente com CPC tem `contemMarca = true` e volume `201000`
- **THEN** a oferta fica com `cpcMinimo`, `cpcMaximo`, `cpcMedioEsperado` e `volumeBuscaMensal` nulos e `keywordsPrioritarias` vazio, e `brandBiddingPermitido` continua falso

#### Scenario: Volume não soma palavras
- **WHEN** o conjunto elegível tem duas palavras com volumes `8100` e `4000`
- **THEN** `volumeBuscaMensal` é `8100`

### Requirement: Um geo para o número da oferta
A projeção SHALL escolher no máximo um geo da data vigente. Se `geoPrioritario` coincidir com um geo cuja coleta tem conjunto elegível não vazio, SHALL usar esse geo. Senão, se exatamente um geo tiver conjunto não vazio, SHALL usar esse geo. Se todos os geos tiverem conjunto vazio, SHALL projetar nulos. Se dois ou mais geos tiverem conjunto não vazio e o prioritário não desempatar, o sistema MUST NOT alterar os cinco campos. A foto de cada geo SHALL permanecer gravada. `GLOBAL` SHALL ser o geo da chamada sem alvo geográfico, sem ser reescrito para outro país.

#### Scenario: Só um país com seleção
- **WHEN** a oferta tem coletas em vários geos e apenas um deles tem conjunto elegível não vazio
- **THEN** a projeção usa esse geo

#### Scenario: Dois países elegíveis sem prioritário
- **WHEN** dois geos têm conjunto elegível não vazio e `geoPrioritario` não coincide com nenhum deles
- **THEN** os cinco campos da oferta permanecem como estavam e as duas fotos existem

#### Scenario: Prioritário desempatado
- **WHEN** `geoPrioritario` é `US` e as coletas de `US` e `CA` têm conjunto não vazio
- **THEN** a projeção usa a coleta `US`

### Requirement: Score acompanha a projeção
Quando a projeção escreve os cinco campos, o sistema SHALL recalcular `scoreCalculado`, `completudeDados` e `scoreBreakdown` com o mesmo algoritmo do Radar, usando os campos de rede já persistidos e o leilão projetado. Quando a projeção não escreve (geo ambíguo ou arquivo mais antigo), o score MUST NOT mudar.

#### Scenario: Rede já preenchida e leilão projetado
- **WHEN** a oferta tem `epcRede` preenchido e a projeção grava `cpcMedioEsperado` não nulo
- **THEN** `completudeDados` fica `COMPLETO` e `scoreCalculado` é o retorno do algoritmo vigente

#### Scenario: Projeção nula não fabrica completude
- **WHEN** a oferta tem dados de rede e a projeção grava CPC e volume nulos
- **THEN** `completudeDados` permanece `PARCIAL`

### Requirement: Leitura da foto vigente
O detalhe autenticado da oferta SHALL expor as coletas da data vigente (uma por geo) e o geo usado na projeção, ou `null` quando não houve projeção. Visitante sem sessão SHALL receber 401 ou redirect de auth. A UI SHALL mostrar as palavras com volume e faixa de CPC e SHALL deixar explícito que o valor é leilão do Planner e que termo de marca com bidding proibido não entra no número da oferta.

#### Scenario: Operador abre a oferta carregada
- **WHEN** o operador autenticado abre o detalhe de uma oferta que tem foto vigente
- **THEN** a interface lista as palavras dessa coleta, inclusive as de marca excluídas da projeção

#### Scenario: Sem sessão
- **WHEN** um visitante sem sessão pede o detalhe da oferta
- **THEN** o sistema rejeita e não devolve a foto

