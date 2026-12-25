## MODIFIED Requirements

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
