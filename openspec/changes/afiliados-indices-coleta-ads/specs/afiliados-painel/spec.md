## MODIFIED Requirements

### Requirement: Saúde dos dados
O Painel SHALL listar: linhas não-reconciliadas pendentes, campanha pausada/encerrada com gasto após o dia seguinte à pausa (divergência de gasto), campanha no ar sem atividade há 2 dias, vendas PENDENTE há mais de 30 dias e vendas sem campanha.

A atividade mais recente de uma campanha SHALL ser a maior data entre o último `CampanhaSnapshot.dataSnapshot` e o dia civil (`America/Sao_Paulo`) da última `IndiceCampanhaLinha.capturadaEm` com `origem = MANUAL` de qualquer índice da campanha. Linha `origem = COLETA` NÃO SHALL contar como atividade deste item. Campanha `TESTANDO` ou `ESCALANDO` SHALL entrar na lista quando essa data for anterior a 2 dias antes do dia atual; sem nenhuma atividade, vale a data de início (ou de criação) da campanha. Cada campanha listada SHALL mostrar a data da atividade mais recente e se ela veio do registro diário ou de um índice. Linhas de índice contam apenas para este item; as regras de teste e escala continuam lendo só `CampanhaSnapshot`.

#### Scenario: Campanha pausada continua gastando
- **WHEN** uma campanha foi pausada no dia D e tem snapshot com gasto > 0 em D+2
- **THEN** o Painel mostra a divergência de gasto apontando a campanha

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
