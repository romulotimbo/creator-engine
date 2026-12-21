## MODIFIED Requirements

### Requirement: Índices de campanha com identidade estável
O sistema SHALL persistir índices de uma `Campanha` com `tipo` em `PALAVRA_CHAVE` | `DISPOSITIVO` | `LOCAL` | `PUBLICO`. A chave natural SHALL ser `(campanhaId, tipo, chave, correspondencia)` — `correspondencia` só se aplica a palavra-chave (`EXATA` | `FRASE` | `AMPLA`); nos demais tipos é nula. Palavra-chave SHALL carregar `validadoVisualmente` e `negativado` (booleanos, default false) na identidade, não na linha temporal. Dispositivo `chave` SHALL ser um de `SMARTPHONE` | `TABLET` | `COMPUTADOR`. Local `chave` SHALL ser o nome do local segmentado no Ads. Público `chave` SHALL ser o rótulo de família (`Audiência · …`, `Gênero · …`, `Idade · …`, `Renda · …`, `Parental · …`). Identidade criada pela coleta SHALL nascer com flags falsas. O sistema SHALL rejeitar segundo índice com a mesma chave natural (422).

#### Scenario: Palavra-chave única por correspondência
- **WHEN** a campanha já tem palavra-chave `keto gummies` / `EXATA` e o operador cria outra `keto gummies` / `AMPLA`
- **THEN** as duas identidades persistem

#### Scenario: Palavra-chave duplicada rejeitada
- **WHEN** o operador tenta criar segunda `keto gummies` / `EXATA` na mesma campanha
- **THEN** o sistema rejeita com 422 e não cria índice

#### Scenario: Público de famílias distintas
- **WHEN** a coleta grava `Gênero · Masculino` e `Idade · 45-54` na mesma campanha
- **THEN** as duas identidades `PUBLICO` persistem

### Requirement: Linha temporal append-only e vigente
O sistema SHALL gravar cada alteração de status, lance ou métrica de um índice como **nova linha** (`capturadaEm`, `origem` `MANUAL`|`COLETA`, `status` `ATIVO`|`PAUSADO`|`EXCLUIDO`, `ajusteLancePct`, `cpc`, `cliques`, `impressoes`, `vendasConversao`, `custoConversao`, `roi` opcional). O sistema NÃO SHALL atualizar linha temporal existente. O vigente de um índice SHALL ser a linha de maior `capturadaEm` (empate: `createdAt` mais novo). Métricas na linha SHALL significar acumulado do índice desde o início da campanha (valores Ads na moeda da conta), distintos do rollup por `VendaAfiliado`. `ajusteLancePct` da coleta SHALL ser `(bid_modifier - 1) × 100`; `bid_modifier` ausente SHALL gravar `0`; `bid_modifier = 0` SHALL gravar `-100`. Quando o POST de linha omitir métricas, o sistema SHALL copiar as da vigente anterior. Linha `COLETA` mais nova SHALL prevalecer sobre linha `MANUAL` anterior.

#### Scenario: Troca de lance cria segunda linha
- **WHEN** o índice vigente tem `ajusteLancePct = 10` e o operador grava `15`
- **THEN** o sistema insere linha nova com `15`; a linha com `10` permanece; o vigente passa a ser `15`

#### Scenario: Ajuste sem métricas preserva acumulado
- **WHEN** a vigente tem `cliques = 62` e o operador envia só `ajusteLancePct = 15`
- **THEN** a linha nova tem `ajusteLancePct = 15` e `cliques = 62`

#### Scenario: Coleta mais nova vira vigente
- **WHEN** existe linha `MANUAL` com `ajusteLancePct = 15` e chega linha `COLETA` posterior com `ajusteLancePct = 10`
- **THEN** o vigente é `10`; a linha `15` permanece queryable

#### Scenario: Modificador 1,2 vira +20%
- **WHEN** a coleta lê `bid_modifier = 1.2` num dispositivo
- **THEN** a linha `COLETA` grava `ajusteLancePct = 20`

### Requirement: Flags de palavra-chave não fabricam foto
`PATCH` em `validadoVisualmente` ou `negativado` SHALL persistir só na identidade. O sistema NÃO SHALL inserir linha temporal por essa edição. A coleta de índices NÃO SHALL alterar essas flags. Critério negativo do Ads NÃO SHALL gravar `negativado`.

#### Scenario: Validar visualmente
- **WHEN** o operador marca `validadoVisualmente = true` numa palavra-chave que já tem uma linha
- **THEN** a identidade atualiza e o número de linhas temporais não muda

#### Scenario: Coleta preserva negativado
- **WHEN** a palavra-chave está `negativado = true` e chega linha `COLETA` com métricas novas
- **THEN** `negativado` continua `true`

## ADDED Requirements

### Requirement: Coleta não apaga identidade
A ingestão de índices SHALL marcar vigente `EXCLUIDO` quando o critério some do Ads. O sistema NÃO SHALL executar o `DELETE` de palavra-chave por causa da coleta. Identidade `EXCLUIDO` SHALL continuar ocupando a chave natural.

#### Scenario: Coleta não libera a chave
- **WHEN** a coleta marca `keto gummies` / `EXATA` como `EXCLUIDO`
- **THEN** um POST manual da mesma chave na mesma campanha ainda responde 422
