## ADDED Requirements

### Requirement: Endpoint de snapshot AdLoop
O sistema SHALL expor `POST /api/afiliados/ingestao/ads-snapshot` para o payload `schema_version: "1.0.0"` enviado pelo n8n. O endpoint NÃO SHALL chamar o Google Ads nem o AdLoop. O envelope antigo em `POST /api/afiliados/ingestao` SHALL permanecer aceito.

#### Scenario: Payload válido
- **WHEN** o n8n envia um JSON `schema_version: "1.0.0"` com token válido
- **THEN** o sistema processa contas, campanhas e métricas e responde 200 com o resumo da execução

#### Scenario: Versão desconhecida
- **WHEN** o corpo traz `schema_version` diferente de `1.0.0`
- **THEN** o sistema responde 422 sem persistir métricas

### Requirement: Autenticação pelo token de ingestão existente
O endpoint SHALL autenticar com o header `X-Ingest-Token` comparado a `AFILIADOS_INGEST_TOKEN` via `timingSafeEqual`. Token ausente ou incorreto SHALL responder 401. Token não configurado SHALL responder 503. O sistema NÃO SHALL introduzir `INGEST_API_KEY`.

#### Scenario: Token ausente
- **WHEN** a requisição não traz `X-Ingest-Token` ou o valor não bate
- **THEN** o sistema responde 401 sem processar o corpo

#### Scenario: Token não configurado
- **WHEN** `AFILIADOS_INGEST_TOKEN` não está definido
- **THEN** o sistema responde 503

### Requirement: Validação do contrato 1.0.0
O corpo SHALL conter `schema_version`, `run_id`, `source` (`pipeline`, `provider`, `captured_at`, `status`, `resources_collected`), `window` (`start_date`, `end_date`, `reference_date`), `accounts[]`, `campaigns[]` e `errors[]`. `source.status` SHALL ser `success`, `partial_success` ou `failure`. Cada conta SHALL trazer `customer_id`, `currency_code` e `time_zone`. Cada campanha SHALL trazer `customer_id`, `campaign_id`, `campaign_name` e `daily_metrics[]`. JSON inválido ou campo obrigatório ausente SHALL responder 422.

#### Scenario: Conta sem moeda
- **WHEN** uma conta do payload não traz `currency_code`
- **THEN** o sistema responde 422 e não grava snapshots dessa execução

### Requirement: Casamento sem auto-criação
O sistema SHALL casar cada campanha primeiro por `(ContaTrafego.googleAdsCustomerId, Campanha.googleAdsCampaignId)` quando o id já estiver gravado, e senão por `(googleAdsCustomerId, nomeCampanhaGoogleAds)`. Campanha sem correspondente SHALL ir para `CampanhaNaoReconciliada` com a linha bruta, sem criar `Campanha`. Quando o casamento for pelo nome e o payload trouxer `campaign_id`, o sistema SHALL gravar `Campanha.googleAdsCampaignId` nessa campanha.

#### Scenario: Nome casa e o id ainda está vazio
- **WHEN** a campanha existe com o mesmo nome e `googleAdsCampaignId` nulo, e o payload traz `campaign_id`
- **THEN** o snapshot é gravado e `googleAdsCampaignId` passa a ser o id do Ads

#### Scenario: Campanha desconhecida
- **WHEN** nem o id nem o nome casam com uma `Campanha` da conta
- **THEN** a linha vai para a bandeja de não-reconciliados e nenhuma campanha nova é criada

### Requirement: Upsert idempotente de métrica diária
Cada item de `daily_metrics[]` SHALL fazer upsert de `CampanhaSnapshot` por `(campanhaId, dataSnapshot)`, com `gasto` = `cost` do dia, `impressoes`, `cliques`, `conversoes` e `checkoutsCount` = `checkout_conversions` (null permanece null = não coletado). Reenvio da mesma chave SHALL sobrescrever a linha (last-write-wins). `gastoAcumulado` SHALL ficar null. Depois do upsert o sistema SHALL recalcular rollups e reavaliar as regras da campanha.

#### Scenario: Reenvio do mesmo dia
- **WHEN** já existe snapshot da campanha em 2026-12-18 e chega outro `cost` para essa data
- **THEN** a linha existente é atualizada e não nasce um segundo snapshot

#### Scenario: Checkout não coletado
- **WHEN** `checkout_conversions` vem `null`
- **THEN** `CampanhaSnapshot.checkoutsCount` fica null, distinto de zero

### Requirement: Materialização só com coleta bem-sucedida
Para cada campanha casada cuja conta veio com `sync_ok: true` e cujo recurso `campaign` está em `resources_collected`, o sistema SHALL materializar `CampanhaSnapshot` zerado nos dias de `window` sem linha em `daily_metrics[]` e sem snapshot já persistido. Conta com `sync_ok: false` NÃO SHALL materializar zeros nem apagar snapshots existentes.

#### Scenario: Conta em timeout
- **WHEN** a conta `8983053415` chega com `sync_ok: false` e `errors[]` de timeout
- **THEN** nenhum snapshot dessa conta é zerado e o log da execução registra a falha parcial

### Requirement: Deduplicação de change events
Cada item de `recent_changes[]` SHALL ser gravado uma única vez por `event_id`. Sem `event_id`, o sistema SHALL usar um hash determinístico de `(customer_id, campaign_id, changed_at, resource_type, operation, changed_fields, old_value, new_value)`. Reenvio do mesmo evento NÃO SHALL criar segunda linha.

#### Scenario: Mesmo event_id duas vezes
- **WHEN** o n8n reenvia `event_id: "evt_20261219_001"`
- **THEN** continua existindo um único registro desse evento

### Requirement: Log de cada execução
O sistema SHALL gravar um `AdsSyncRun` por `run_id` com `captured_at`, `status`, `resources_collected`, duração, contas ok/falha e o resumo de upserts/não-reconciliados. Reenvio do mesmo `run_id` SHALL atualizar o mesmo registro. `RegistroColeta` da fonte `n8n_adloop` / tipo `CAMPANHA_DIARIO` SHALL ser atualizado para o chip de sync.

#### Scenario: partial_success
- **WHEN** o payload chega com `source.status = "partial_success"` e um erro de conta
- **THEN** o `AdsSyncRun` fica `partial_success`, as contas ok são processadas e o chip de sync fica âmbar

### Requirement: Recursos opcionais e degradação
Se `ad_group_ad` não estiver em `resources_collected`, o sistema NÃO SHALL gravar compliance como aprovado e a UI SHALL tratar compliance como `Não coletado`. O mesmo vale para `search_term_view` (termos pendentes) e `change_event` (última edição). Recurso ausente NÃO SHALL aparecer como chip verde OK.

#### Scenario: AdLoop sem change_event
- **WHEN** `resources_collected` não inclui `change_event`
- **THEN** o selo de última edição mostra `Não coletado`, nunca `há Xh` inventado nem OK

### Requirement: Moeda e fuso por conta
O sistema SHALL persistir `currency_code` em `ContaTrafego.currencyCode` e `time_zone` em `ContaTrafego.timeZone`, e `currency_code` da campanha em `Campanha.moeda` quando ainda estiver vazio. Datas de `daily_metrics[].date` SHALL ser interpretadas no `account_time_zone` da campanha/conta. O snapshot SHALL guardar `cost` na moeda original da conta. A conversão para USD SHALL ocorrer só na leitura (Painel e regras), pela PTAX de venda.

#### Scenario: Duas contas em moedas diferentes
- **WHEN** uma conta está em USD e outra em BRL
- **THEN** os snapshots guardam cada gasto na moeda da conta e o Placar soma tudo em USD depois da PTAX

### Requirement: Janela operacional D-1 e backfill
O endpoint SHALL aceitar qualquer `window` válida do contrato 1.0.0. O job diário do n8n SHALL enviar só o dia D-1 (dia Ads já fechado). O job semanal SHALL reenviar a janela maior para revisão retroativa. O chip de sync SHALL considerar o último run diário bem-sucedido.

#### Scenario: Job diário
- **WHEN** o n8n dispara a coleta da manhã
- **THEN** o payload cobre só D-1, sem o dia corrente parcial

### Requirement: Campos de negócio intocados
A ingestão AdLoop NÃO SHALL alterar `OfertaDecisao`/`ProdutoAfiliado` (`nome`, `nomeCurto`, `comissaoValor`, `scoreCalculado`, `statusDecisao`, `nextReviewAt`, `limiaresOverride`), `VendaAfiliado`, `ItemFila`, `LimiarGlobal` nem `Campanha.status`. SHALL poder atualizar só identidade Ads (`googleAdsCampaignId`, nome bruto se o operador ainda não tiver nome próprio — ver design), budget/CPA observados, moeda da campanha se vazia, snapshots e os blocos de compliance/termos/changes.

#### Scenario: Comissão cadastrada permanece
- **WHEN** o produto tem `comissaoValor = 177.41` e chega um snapshot AdLoop da campanha
- **THEN** `comissaoValor` continua `177.41`

### Requirement: Códigos HTTP e corpo de resposta
Sucesso total ou parcial processado SHALL responder 200 com `{ ok, runId, status, snapshotsUpsertados, materializados, naoReconciliados, changesNovos, contas: [{ customerId, syncOk }] }`. 401/503 para token, 422 para contrato, 500 para falha inesperada depois de autenticar. `partial_success` NÃO SHALL ser 5xx: o n8n precisa distinguir falha de transporte de coleta incompleta.

#### Scenario: Coleta parcial
- **WHEN** uma conta falhou e a outra gravou métricas
- **THEN** a resposta é 200 com `status: "partial_success"` e o resumo das duas contas
