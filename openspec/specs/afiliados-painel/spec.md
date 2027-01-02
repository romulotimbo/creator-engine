# afiliados-painel Specification

## Purpose
Painel gerencial do módulo Afiliados (`/afiliados`): retorno do período com ROI confirmado × projetado, ofertas ativas com a Fila, novas ofertas, rotinas e saúde dos dados.
## Requirements
### Requirement: Painel gerencial como home do módulo
`/afiliados` SHALL abrir no Painel · Hoje, com seções nesta ordem: Saúde dos dados & Compliance, Placar, Fila de Decisão do Dia + Rotina Diária, Ofertas Ativas, Radar de Oportunidades. A navegação lateral e as abas Painel | Ofertas | Configuração SHALL permanecer. O título da página SHALL ser `Painel · Hoje`.

#### Scenario: Operador abre o módulo
- **WHEN** o operador acessa `/afiliados`
- **THEN** vê a Saúde dos dados no topo, antes do Placar, e não vê a lista de contas

### Requirement: Novas ofertas no Painel
O Radar de Oportunidades SHALL considerar ofertas em fase Garimpo, Análise ou Aprovada. Revisão vencida SHALL usar o `nextReviewAt` da própria unidade exibida (a `OfertaDecisao`, ou o `ProdutoAfiliado` órfão). `nextReviewAt` ausente NÃO SHALL contar como revisão vencida. O contador de revisões vencidas do bloco SHALL contar só as unidades desse mesmo conjunto. Quando a carteira em teste for menor que `afiliados.limiteOfertasEmTeste`, o bloco SHALL listar no máximo 3 ofertas, nesta ordem: revisão vencida, maior score, `brandBiddingPermitido` conhecido, comissão ≥ `afiliados.comissaoAltaUsd`. O nome exibido SHALL ser `nomeCurto` quando preenchido; o nome bruto SHALL ficar no tooltip.

#### Scenario: Contador e coluna batem
- **WHEN** há 2 ofertas em Garimpo/Análise/Aprovada com `nextReviewAt` vencido e outras ofertas em Teste também com revisão vencida
- **THEN** o cabeçalho do Radar diz 2 revisões vencidas e as linhas visíveis dessas duas mostram o selo vencida, nunca `—`

#### Scenario: Sem data de revisão não é vencida
- **WHEN** uma oferta em Garimpo não tem `nextReviewAt` e outra em Análise tem revisão vencida e score menor
- **THEN** a de revisão vencida aparece primeiro

#### Scenario: Carteira cheia recolhe o Radar
- **WHEN** há 5 ofertas em fase Teste e o limite é 5, com 2 revisões vencidas no Radar
- **THEN** o bloco mostra uma linha `Carteira cheia (5/5) · 2 revisões vencidas` com link para Ofertas, sem a tabela expandida

### Requirement: ROI confirmado e projetado lado a lado
O Placar SHALL exibir, em cada janela (Ontem, Últimos 7 dias, Mês atual): Gasto, Comissão aprovada, pendente, estornada e projetada, Lucro líquido (comissão aprovada − gasto), ROI confirmado = (comissão APROVADA − gasto) / gasto, ROI projetado = (APROVADA + PENDENTE × taxa − gasto) / gasto e CPA real = gasto / vendas APROVADA (nulo se não houver venda aprovada). Todos esses totais SHALL ser em USD. Valor em BRL SHALL ser convertido pela PTAX de venda do dia do valor (ou a última PTAX disponível). Sem cotação, o trecho em BRL NÃO SHALL entrar no total e a Saúde SHALL avisar. A taxa SHALL ser a aprovação por `plataformaAfil` nos últimos 90 dias sobre vendas resolvidas; com menos vendas resolvidas que `afiliados.taxaAprovacaoAmostraMin`, SHALL usar `afiliados.taxaAprovacaoPadrao`. Regras da Fila NÃO SHALL usar o ROI projetado. A divisão Em escala SHALL aparecer só quando houver gasto ou comissão em campanhas `ESCALANDO` na janela. CPC médio, CTR e impressões NÃO SHALL aparecer no Placar. Os recortes 30d e 90d SHALL continuar disponíveis como análise, sem substituir as três janelas do Hoje.

#### Scenario: Plataforma sem histórico
- **WHEN** a plataforma tem 4 vendas resolvidas em 90 dias e o mínimo é 20
- **THEN** o projetado usa a taxa padrão (0,8) e o Painel informa que a taxa é padrão

#### Scenario: Escala zerada some
- **WHEN** nenhuma campanha `ESCALANDO` tem gasto nem comissão no mês
- **THEN** o Placar não mostra um card Em escala zerado

#### Scenario: Gasto em real entra em dólar
- **WHEN** uma campanha gastou R$ 550 no dia e a PTAX de venda desse dia é 5,50
- **THEN** o Placar soma US$ 100,00 nesse dia, e o snapshot continua gravado em BRL

### Requirement: Saúde dos dados
O Painel SHALL mostrar no topo chips compactos, cada um clicável para o detalhe: Não-reconciliados, Divergência de gasto, Sync n8n/AdLoop, Campanhas sem métrica, Vendas sem campanha, Políticas/Reprovações Ads. Chip sem pendência SHALL ser verde; pendência SHALL ser âmbar; sync atrasado além de `afiliados.syncAtrasoHoras`, `partial_success` ou falha SHALL ser vermelho ou âmbar conforme o design. Recurso opcional não coletado NÃO SHALL pintar o chip de verde OK. Vendas PENDENTE há mais de 30 dias SHALL continuar visíveis no detalhe de vendas.

A atividade mais recente de uma campanha SHALL ser a maior data entre o último `CampanhaSnapshot.dataSnapshot` e o dia civil (`America/Sao_Paulo`) da última `IndiceCampanhaLinha.capturadaEm` com `origem = MANUAL` de qualquer índice da campanha. Linha `origem = COLETA` NÃO SHALL contar como atividade deste item. Campanha `TESTANDO` ou `ESCALANDO` SHALL entrar na lista quando essa data for anterior a 2 dias antes do dia atual; sem nenhuma atividade, vale a data de início (ou de criação) da campanha. Cada campanha listada SHALL mostrar a data da atividade mais recente e se ela veio do registro diário ou de um índice. Linhas de índice contam apenas para este item; as regras de teste e escala continuam lendo só `CampanhaSnapshot`.

O chip Políticas/Reprovações Ads SHALL listar somente campanha com `Campanha.status` `TESTANDO` ou `ESCALANDO`. A campanha entra quando `adsPrimaryStatus` é `LIMITED` ou `NOT_ELIGIBLE`, ou quando `adsAdCompliance.approved_limited_count` > 0, ou quando `adsAdCompliance.disapproved_count` > 0. Campanha `PAUSADO` ou `ENCERRADO` NÃO SHALL entrar no chip nem no detalhe, mesmo com compliance limitado ou reprovado persistido. O recorte SHALL usar o status operacional do Creator Engine, não `adsCampaignStatus` nem `adsPrimaryStatus`. Recurso `ad_group_ad` ausente no último sync SHALL continuar mostrando Não coletado.

#### Scenario: Campanha pausada continua gastando
- **WHEN** uma campanha foi pausada no dia D e tem snapshot com gasto > 0 em D+2
- **THEN** o chip Divergência de gasto fica âmbar e o detalhe aponta a campanha

#### Scenario: Lançamento em índice tira a campanha do alerta
- **WHEN** a campanha está `TESTANDO`, o último snapshot é de 15/12, hoje é 18/12 e há uma linha de índice `MANUAL` com `capturadaEm` em 17/12
- **THEN** a campanha não aparece em "sem métrica há 2+ dias"

#### Scenario: Índice antigo não esconde ingestão parada
- **WHEN** a campanha está `ESCALANDO`, o último snapshot é de 14/12, a última linha de índice `MANUAL` é de 15/12 e hoje é 18/12
- **THEN** a campanha aparece na lista com "último: 15/12 (índice)"

#### Scenario: Coleta diária não conta como índice manual
- **WHEN** a campanha está `TESTANDO`, o último snapshot é de 14/12, a coleta gravou linha `COLETA` em 18/12, não há linha `MANUAL` depois de 14/12 e hoje é 18/12
- **THEN** a campanha aparece em "sem métrica há 2+ dias" com a data do snapshot, não a da coleta

#### Scenario: Campanha pausada não entra
- **WHEN** a campanha está `PAUSADO` sem snapshot há 10 dias
- **THEN** ela não aparece em "sem métrica há 2+ dias"

#### Scenario: Sync atrasado
- **WHEN** o último `AdsSyncRun` bem-sucedido tem mais de 26 horas e o limiar é 26
- **THEN** o chip Sync n8n/AdLoop não fica verde

#### Scenario: Compliance não coletado
- **WHEN** o último sync não trouxe `ad_group_ad` em `resources_collected`
- **THEN** o chip Políticas/Reprovações Ads mostra Não coletado, não OK

#### Scenario: Campanha pausada com anúncio limitado sai do chip
- **WHEN** a campanha está `PAUSADO`, `adsPrimaryStatus` é `PAUSED` e `adsAdCompliance.approved_limited_count` é 1
- **THEN** o chip Políticas/Reprovações Ads não lista essa campanha

#### Scenario: Campanha no ar com anúncio limitado entra no chip
- **WHEN** a campanha está `TESTANDO` e `adsAdCompliance.approved_limited_count` é 1
- **THEN** o chip Políticas/Reprovações Ads fica âmbar e o detalhe aponta a campanha

#### Scenario: Campanha encerrada não entra no chip de políticas
- **WHEN** a campanha está `ENCERRADO` e `adsAdCompliance.disapproved_count` é 1
- **THEN** o chip Políticas/Reprovações Ads não lista essa campanha

#### Scenario: Reativar campanha limitada reacende o chip
- **WHEN** a campanha volta de `PAUSADO` para `TESTANDO` e o último `adsAdCompliance.approved_limited_count` continua 1
- **THEN** o chip Políticas/Reprovações Ads fica âmbar e o detalhe aponta a campanha

### Requirement: Registrar "sem alteração" pelo Painel
Cada campanha listada em "sem métrica há 2+ dias" SHALL ter a ação "Sem alteração", que chama `POST /api/afiliados/campanhas/[id]/snapshots/sem-alteracao` (sessão obrigatória; 401 sem sessão; 404 se a campanha não existe). A rota MUST gravar um `CampanhaSnapshot` na data de hoje em `America/Sao_Paulo` com `gastoAcumulado` igual à soma de `gasto` dos snapshots anteriores da campanha, `gasto = 0`, `impressoes = 0`, `cliques = 0`, `conversoes = 0` e as demais métricas nulas. Se já existir snapshot da campanha nessa data, a rota MUST responder 409 sem alterar nada. Após a escrita o servidor MUST atualizar `Campanha.dataUltimaAtualizacao`, recalcular os rollups da campanha e do produto e reavaliar as regras da campanha. A UI MUST pedir confirmação informando que o dia fica com gasto, impressões e cliques zerados e, após sucesso, recarregar o Painel.

#### Scenario: Campanha sem mudança sai do alerta
- **WHEN** a campanha tem acumulado `120` em 15/12, hoje é 18/12 e o operador confirma "Sem alteração"
- **THEN** é criado o snapshot de 18/12 com acumulado `120`, gasto no período `0`, impressões `0` e cliques `0`, e a campanha sai da lista

#### Scenario: Gasto total não muda
- **WHEN** o operador registra "Sem alteração" numa campanha com gasto total `120`
- **THEN** `Campanha.gastoTotalAcumulado` continua `120`

#### Scenario: Já existe registro hoje
- **WHEN** a ingestão já gravou o snapshot de hoje e o operador aciona "Sem alteração"
- **THEN** a API responde 409, o snapshot existente fica intacto e a UI mostra que já há leitura do dia

#### Scenario: Campanha sem nenhum snapshot
- **WHEN** a campanha nunca recebeu snapshot e o operador aciona "Sem alteração"
- **THEN** é criado o snapshot de hoje com acumulado `0` e gasto no período `0`

### Requirement: Ofertas ativas enriquecidas
Cada oferta em Teste ou Escala SHALL mostrar: nome curto (nome bruto no tooltip), fase, gasto ÷ teto de teste com marcas em 50–60% e 100% do teto da regra (`tetoTesteUsd` = 100% da comissão em USD), checkouts (`checkoutsCount` null = não coletado), selo 7D nos primeiros 7 dias da campanha, status de entrega (`OK`, `0 IMPRESSÕES · Xd`, `SEM MÉTRICA Xd`, `ANÚNCIO LIMITADO/REPROVADO`, ou `Não coletado`) e selo `Última edição: há Xh` quando houver `change_event` nas últimas 24h. Comissão ≥ `afiliados.comissaoAltaUsd` SHALL ganhar badge. A barra SHALL usar o mesmo teto da regra `teste.tetoComissao`. A seção NÃO SHALL exibir taxa de avanço nesta change.

#### Scenario: Campanha nova sem métrica
- **WHEN** a campanha está `TESTANDO` há 1 dia e ainda não tem snapshot
- **THEN** o status de entrega é distinto de `0 IMPRESSÕES` e de `SEM MÉTRICA 2d`

#### Scenario: Zero impressões com coleta em dia
- **WHEN** o snapshot de ontem existe com `impressoes = 0` e a campanha está no ar
- **THEN** o status mostra `0 IMPRESSÕES` com a quantidade de dias, não `SEM MÉTRICA`

#### Scenario: Edição nas últimas 24h
- **WHEN** há `change_event` da campanha há 6 horas
- **THEN** a linha mostra o selo âmbar `Última edição: há 6h`

### Requirement: Consistência do teto no alerta
O resumo e a evidência de `teste.tetoComissao` SHALL usar `ProdutoAfiliado.comissaoValor` e `tetoTesteUsd` (= 100% da comissão), ambos em USD após PTAX quando a moeda for BRL. A UI do Painel SHALL exibir o mesmo teto. Se `comissaoValor` estiver ausente, a regra NÃO SHALL disparar e a barra SHALL mostrar comissão ausente.

#### Scenario: Comissão 177.41
- **WHEN** a comissão do produto é 177.41 e o gasto acumulado chega a 100
- **THEN** o item da Fila de teto não é gerado e a barra marca cerca de 56% de US$ 177.41

#### Scenario: Comissão 177.41 e gasto 177.41
- **WHEN** a comissão do produto é 177.41 e o gasto acumulado chega a 177.41
- **THEN** o item da Fila cita teto US$ 177.41 e a barra marca 100%

### Requirement: Estados vazios e degradação
Sem ofertas ativas, o Painel SHALL mostrar estado vazio na seção 4. Sem itens abertos, a Fila do dia SHALL dizer que não há decisão pendente. Falha ao carregar o Painel SHALL mostrar erro, sem números parciais inventados. Dado AdLoop ausente SHALL degradar para `Não coletado` no campo correspondente.

#### Scenario: Nenhuma decisão hoje
- **WHEN** não há `ItemFila` `ABERTO`
- **THEN** a coluna da Fila mostra estado vazio e a Rotina Diária continua visível

### Requirement: Fila do dia respeita condição e supressão
A seção Fila de Decisão do Dia SHALL listar só item `ABERTO` cuja condição da regra ainda é verdadeira e que não está sob supressão vigente de Adiar ou SOP concluído. A carga do Painel SHALL poder expirar item de campanha cuja condição já é falsa. A carga NÃO SHALL contar como leitura de gasto ou venda, NÃO SHALL encerrar Adiar de campanha e NÃO SHALL recriar item `DISPENSADO` enquanto a condição não tiver caído e voltado.

#### Scenario: Dispensar Melara não devolve o teto no refresh
- **WHEN** o item `teste.tetoComissao` da Melara é dispensado e o operador recarrega `/afiliados` sem leitura nova
- **THEN** a Fila de Decisão do Dia não mostra de novo esse alerta

#### Scenario: Painel expira teto com venda
- **WHEN** a Melara tem venda aprovada e ainda existe item `ABERTO` `teste.tetoComissao`, e o operador abre o Painel
- **THEN** esse item fica `EXPIRADO` e não aparece na Fila de Decisão do Dia

