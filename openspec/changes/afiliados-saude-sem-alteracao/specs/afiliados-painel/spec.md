## MODIFIED Requirements

### Requirement: Saúde dos dados
O Painel SHALL listar: linhas não-reconciliadas pendentes, campanha pausada/encerrada com gasto após o dia seguinte à pausa (divergência de gasto), campanha no ar sem atividade há 2 dias, vendas PENDENTE há mais de 30 dias e vendas sem campanha.

A atividade mais recente de uma campanha SHALL ser a maior data entre o último `CampanhaSnapshot.dataSnapshot` e o dia civil (`America/Sao_Paulo`) da última `IndiceCampanhaLinha.capturadaEm` de qualquer índice da campanha. Campanha `TESTANDO` ou `ESCALANDO` SHALL entrar na lista quando essa data for anterior a 2 dias antes do dia atual; sem nenhuma atividade, vale a data de início (ou de criação) da campanha. Cada campanha listada SHALL mostrar a data da atividade mais recente e se ela veio do registro diário ou de um índice. Linhas de índice contam apenas para este item; as regras de teste e escala continuam lendo só `CampanhaSnapshot`.

#### Scenario: Campanha pausada continua gastando
- **WHEN** uma campanha foi pausada no dia D e tem snapshot com gasto > 0 em D+2
- **THEN** o Painel mostra a divergência de gasto apontando a campanha

#### Scenario: Lançamento em índice tira a campanha do alerta
- **WHEN** a campanha está `TESTANDO`, o último snapshot é de 15/12, hoje é 18/12 e há uma linha de índice com `capturadaEm` em 17/12
- **THEN** a campanha não aparece em "sem métrica há 2+ dias"

#### Scenario: Índice antigo não esconde ingestão parada
- **WHEN** a campanha está `ESCALANDO`, o último snapshot é de 14/12, a última linha de índice é de 15/12 e hoje é 18/12
- **THEN** a campanha aparece na lista com "último: 15/12 (índice)"

#### Scenario: Campanha pausada não entra
- **WHEN** a campanha está `PAUSADO` sem snapshot há 10 dias
- **THEN** ela não aparece em "sem métrica há 2+ dias"

## ADDED Requirements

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
