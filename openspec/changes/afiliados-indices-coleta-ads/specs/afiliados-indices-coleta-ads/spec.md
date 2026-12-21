## ADDED Requirements

### Requirement: Snapshot aceita os quatro eixos do experimento
O payload `schema_version: "1.0.0"` de `POST /api/afiliados/ingestao/ads-snapshot` SHALL aceitar, em cada campanha, os blocos opcionais `keywords[]`, `devices[]`, `locations[]` e `audiences[]`. Cada item SHALL trazer identidade Ads, `status`, `bid_modifier` (nulo quando o Ads não tiver modificador) e métricas acumuladas (`average_cpc`, `clicks`, `impressions`, `conversions_value`, `cost_per_conversion`). Palavra-chave SHALL trazer `text` e `match_type`. Dispositivo SHALL trazer `device`. Local SHALL trazer `name`. Público SHALL trazer `family` (`AUDIENCE` | `GENDER` | `AGE_RANGE` | `INCOME_RANGE` | `PARENTAL_STATUS`) e `name`. Campo extra desconhecido SHALL continuar ignorado. JSON com bloco presente e item inválido SHALL responder 422.

#### Scenario: Payload 1.0.0 sem eixos continua válido
- **WHEN** o n8n envia o snapshot 1.0.0 só com `daily_metrics[]`, como hoje
- **THEN** o sistema processa campanha, snapshots e changes e não altera índices

#### Scenario: Keyword sem match_type
- **WHEN** um item de `keywords[]` vem sem `match_type`
- **THEN** o sistema responde 422 e não grava índices dessa execução

### Requirement: Recursos dos eixos em resources_collected
O coletor SHALL declarar em `resources_collected` cada eixo efetivamente consultado: `keyword_view`, `device`, `location_view`, `audience_view`, `gender_view`, `age_range_view`, `income_range_view`, `parental_status_view`. Recurso ausente SHALL degradar aquele eixo para `Não coletado`. O sistema NÃO SHALL criar, atualizar nem marcar `EXCLUIDO` índices de um eixo cujo recurso não veio. Recurso presente com lista vazia SHALL significar campanha sem aquele critério.

#### Scenario: Sem keyword_view
- **WHEN** o snapshot chega sem `keyword_view` em `resources_collected` e a campanha já tem 8 palavras-chave
- **THEN** as 8 identidades e vigentes permanecem intactas

#### Scenario: location_view vazio
- **WHEN** `location_view` está em `resources_collected` e `locations[]` da campanha vem `[]`
- **THEN** locais vigentes dessa campanha passam a `EXCLUIDO`

### Requirement: Janela vitalícia dos índices
As métricas dos quatro eixos SHALL ser o acumulado desde o início da campanha até `window.end_date` (D-1 no job diário). O sistema NÃO SHALL gravar no vigente o recorte de um único dia. `daily_metrics[]` da campanha SHALL permanecer no grão diário.

#### Scenario: Job diário D-1
- **WHEN** o job diário envia `daily_metrics` só de D-1 e `keywords[]` com cliques acumulados 62
- **THEN** o vigente da palavra-chave fica com `cliques = 62`, não com os cliques só de D-1

### Requirement: Espelho da campanha casada
Para cada campanha casada cuja conta veio com `sync_ok: true`, e para cada eixo cujo recurso foi coletado, o sistema SHALL espelhar o Ads: criar identidade ausente no Creator Engine; casar identidade existente pela chave natural; inserir linha `origem=COLETA` com status Ads, lance % derivado de `bid_modifier` e métricas acumuladas. A coleta NÃO SHALL alterar `validadoVisualmente` nem `negativado`. A coleta NÃO SHALL apagar identidade. Conta com `sync_ok: false` NÃO SHALL alterar índices dessa conta. Campanha não casada NÃO SHALL criar índice.

#### Scenario: Keyword só no Ads
- **WHEN** o Ads traz `keto gummies` / `EXACT` e a campanha ainda não tem essa identidade
- **THEN** o sistema cria a palavra-chave com `validadoVisualmente = false`, `negativado = false` e uma linha `COLETA`

#### Scenario: Keyword já cadastrada
- **WHEN** a ficha já tem `keto gummies` / `EXATA` e o Ads devolve a mesma chave com cliques novos
- **THEN** a identidade permanece, nasce linha `COLETA` e as flags manuais não mudam

#### Scenario: Conta em timeout
- **WHEN** a conta chega com `sync_ok: false`
- **THEN** nenhum índice dessa conta é criado, atualizado nem marcado `EXCLUIDO`

#### Scenario: Reenvio com a mesma foto
- **WHEN** a vigente `COLETA` já tem o mesmo status, lance e métricas que o payload acabou de trazer
- **THEN** o sistema não insere outra linha nesse índice

### Requirement: Critério sumido vira EXCLUIDO
Quando o recurso do eixo foi coletado e uma identidade vigente dessa campanha não aparece no payload (ou aparece `REMOVED`), o sistema SHALL inserir linha `COLETA` com `status = EXCLUIDO`, copiando lance e métricas da vigente anterior. A identidade, o histórico e as flags SHALL permanecer. O sistema NÃO SHALL tratar essa linha como o `DELETE` de palavra-chave.

#### Scenario: Keyword removida no Ads
- **WHEN** a campanha tem `keto gummies` / `EXATA` vigente `ATIVO` e o payload coletado não traz essa chave
- **THEN** a vigente passa a `EXCLUIDO`, a identidade continua listável no histórico e a chave natural segue ocupada

### Requirement: Agregar o mesmo critério em vários grupos
A identidade no Creator Engine NÃO SHALL incluir grupo de anúncio. Quando o Ads devolver o mesmo critério em mais de um grupo, o sistema SHALL somar cliques, impressões, `conversions_value` e custo; CPC SHALL ser custo ÷ cliques (nulo se cliques = 0); custo de conversão SHALL ser custo ÷ conversões quando houver conversões. Status SHALL ser `ATIVO` se algum grupo estiver `ENABLED`, senão `PAUSADO` se algum estiver `PAUSED`, senão `EXCLUIDO`. Lance % SHALL ser o do grupo com mais impressões; empate SHALL ficar com o maior `bid_modifier`.

#### Scenario: Mesma keyword em dois grupos
- **WHEN** `keto gummies` / `EXACT` tem 10 cliques num grupo e 5 noutro
- **THEN** o vigente da campanha mostra `cliques = 15`

### Requirement: Coletor n8n consulta os eixos
O workflow n8n `aCeAdsCollect26` SHALL consultar a Google Ads API v26 para os quatro eixos na janela vitalícia até D-1, montar os blocos do snapshot e declarar os recursos coletados. Daily, Weekly e Manual SHALL continuar chamando o mesmo Collect+POST. O Creator Engine NÃO SHALL chamar o Google Ads. Falha ao coletar um eixo SHALL omitir esse recurso de `resources_collected` e registrar erro no payload, sem impedir o snapshot da campanha.

#### Scenario: Keyword_view falha e campaign segue
- **WHEN** a consulta de `keyword_view` falha e a de `campaign` funciona
- **THEN** o POST chega sem `keyword_view` em `resources_collected`, os snapshots diários gravam e os índices de palavra-chave não mudam

### Requirement: Sem escrita no Google Ads
A coleta de índices SHALL ser somente leitura no Ads. O sistema NÃO SHALL pausar critério, alterar `bid_modifier` nem criar keyword a partir da ficha.

#### Scenario: Espelho não muta o Ads
- **WHEN** a ingestão grava linha `COLETA` com lance `+20%`
- **THEN** nenhuma chamada de mutate ao Google Ads é feita
