## ADDED Requirements

### Requirement: Moeda da ficha não assume USD
O campo Moeda da ficha SHALL abrir com o valor persistido de `Campanha.moeda`. Se estiver vazio, o campo SHALL ficar vazio (placeholder permitido). Salvar cadastro com o campo vazio SHALL gravar `null`, nunca `"USD"` só pelo padrão visual. Quando a campanha não tiver moeda e a conta tiver `currencyCode`, a ficha SHALL poder pré-preencher com o código da conta.

#### Scenario: Salvar cadastro sem moeda
- **WHEN** `Campanha.moeda` é nulo, o operador abre a ficha e salva o cadastro sem preencher Moeda
- **THEN** o PATCH grava `moeda` nulo, não `USD`

#### Scenario: Conta BRL pré-preenche moeda vazia
- **WHEN** a campanha não tem moeda e a conta está com `currencyCode = BRL`
- **THEN** o campo Moeda pode abrir como `BRL`

## MODIFIED Requirements

### Requirement: Quatro listas vigentes na ficha
A ficha da campanha SHALL exibir as vigentes de palavra-chave, dispositivo, local e público daquela campanha: status, CPC, cliques, impressões, vendas/conversões, custo de conversão, ajuste de lance (%). Palavra-chave SHALL incluir texto, correspondência, `validadoVisualmente` e `negativado`. Local e público SHALL incluir ROI da vigente. Os três dispositivos SHALL aparecer mesmo com métricas nulas. Público SHALL listar audiência e demografia em linhas separadas, com o rótulo de família. Status, lance e métricas SHALL refletir a vigente, inclusive quando a origem for `COLETA`. CPC, vendas/conversões e custo de conversão SHALL ser exibidos em USD: valor em BRL SHALL converter pela PTAX de venda de `window.reference_date` da última coleta (ou a última PTAX disponível); a moeda SHALL ser `ContaTrafego.currencyCode` quando preenchido, com `Campanha.moeda` só como fallback; sem cotação, o valor BRL NÃO SHALL ser mostrado como dólar e a ficha SHALL avisar. A ficha SHALL deixar explícito que lance, status e métricas vêm do Google Ads (somente leitura) e que as métricas do índice são acumulado Ads, distintos do rollup por venda. `validadoVisualmente` e `negativado` SHALL permanecer julgamento manual.

#### Scenario: Ficha com palavra-chave e trio de dispositivos
- **WHEN** a campanha tem uma palavra-chave vigente e os três dispositivos
- **THEN** a ficha lista a palavra-chave e as três linhas de dispositivo com o lance vigente de cada

#### Scenario: Sem locais nem públicos
- **WHEN** a campanha não tem índices `LOCAL` nem `PUBLICO`
- **THEN** a ficha mostra estado vazio nesses blocos e ainda lista os dispositivos

#### Scenario: Conta BRL converte na ficha
- **WHEN** a vigente tem `vendasConversao = 550` em campanha BRL e a PTAX de venda da data de referência é 5,50
- **THEN** a ficha mostra US$ 100,00 nessa coluna e a linha continua gravada em BRL

#### Scenario: Sem PTAX não finge dólar
- **WHEN** a campanha é BRL e não há PTAX disponível
- **THEN** a ficha não apresenta o valor BRL como dólar e mostra aviso de cotação ausente

#### Scenario: Conta BRL com campanha marcada USD
- **WHEN** a conta tem `currencyCode = BRL`, a campanha tem `moeda = USD`, a vigente tem `vendasConversao = 550` e a PTAX da data de referência é 5,50
- **THEN** a ficha mostra US$ 100,00 nessa coluna
