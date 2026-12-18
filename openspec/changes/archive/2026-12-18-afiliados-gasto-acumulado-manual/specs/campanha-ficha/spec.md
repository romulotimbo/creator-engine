## MODIFIED Requirements

### Requirement: Gasto manual via snapshot
O sistema SHALL aceitar na ficha um input de gasto acumulado até uma data (`dataSnapshot`, default = hoje no fuso `America/Sao_Paulo`). O save MUST chamar `POST /api/afiliados/campanhas/[id]/snapshots` com `gasto` ≥ 0 e `dataSnapshot`. Unique `(campanhaId, dataSnapshot)`: data nova cria linha; mesma data substitui. O valor informado MUST ser gravado em `CampanhaSnapshot.gastoAcumulado`, e `CampanhaSnapshot.gasto` MUST receber o gasto do período: valor informado menos a soma de `gasto` dos snapshots da campanha com data anterior. O gasto total da campanha (`Campanha.gastoTotalAcumulado`) SHALL ser igual ao valor informado na data mais recente. O acumulado não pode diminuir: a API MUST rejeitar com 422 um valor menor que o acumulado até a data anterior ou maior que o acumulado informado numa data posterior. Ao gravar uma data que tenha leitura manual posterior, o servidor MUST recalcular o gasto do período dessa leitura seguinte. Após a escrita o servidor MUST chamar `recomputeCampanhaRollups(campanhaId)` e `recomputeProdutoRollups(produtoId)`. A UI do produto continua tratando `gastoTotalAcumulado` como somente leitura. Não há UI de import CSV de campanha nesta capability.

#### Scenario: Primeiro gasto da campanha
- **WHEN** a campanha não tem snapshots e o operador salva gasto `250` em `2026-08-15`
- **THEN** um `CampanhaSnapshot` é criado com `gastoAcumulado = 250` e `gasto = 250`, e o gasto total da campanha é `250`

#### Scenario: Regravação do mesmo dia
- **WHEN** já existe snapshot em `2026-08-15` com acumulado `250` e o operador salva `400` na mesma data
- **THEN** aquele snapshot passa a acumulado `400`, nenhum segundo registro do dia é criado e o gasto total da campanha é `400`

#### Scenario: Última data define o gasto total
- **WHEN** existe snapshot com acumulado `100` em `2026-08-01` e o operador salva `250` em `2026-08-15`
- **THEN** ambos permanecem; o de `2026-08-15` tem `gasto = 150`; o gasto total da campanha é `250`, não `350`

#### Scenario: Data intermediária recalcula a leitura seguinte
- **WHEN** existem acumulados `100` em `2026-08-01` e `250` em `2026-08-15` e o operador salva `180` em `2026-08-10`
- **THEN** `2026-08-10` fica com `gasto = 80`, `2026-08-15` passa a `gasto = 70` e o gasto total continua `250`

#### Scenario: Acumulado menor que o anterior é rejeitado
- **WHEN** existe acumulado `250` em `2026-08-15` e o operador salva `200` em `2026-08-20`
- **THEN** a API responde 422 com mensagem citando a data e o valor anterior, e nenhum snapshot muda

#### Scenario: Acumulado maior que o de data posterior é rejeitado
- **WHEN** existe acumulado `250` em `2026-08-15` e o operador salva `300` em `2026-08-10`
- **THEN** a API responde 422 e nenhum snapshot muda

#### Scenario: Label deixa claro que é acumulado
- **WHEN** o operador abre o bloco de gasto na ficha
- **THEN** o rótulo indica gasto acumulado até a data (total da campanha, não o valor do dia)

#### Scenario: Gasto negativo rejeitado
- **WHEN** o operador envia `gasto < 0`
- **THEN** a API rejeita com 422 e o snapshot não muda

### Requirement: Histórico de snapshots na ficha
A ficha SHALL listar os `CampanhaSnapshot` da campanha em ordem decrescente de `dataSnapshot`, somente leitura, com data, acumulado informado (`gastoAcumulado`; "—" quando a linha veio da ingestão automática) e gasto no período (`gasto`). Após gravar um gasto, a lista MUST refletir o estado do servidor, incluindo o gasto no período recalculado da leitura seguinte.

#### Scenario: Lista após dois saves
- **WHEN** a campanha tem acumulados `100` em `2026-08-01` e `250` em `2026-08-15`
- **THEN** a ficha lista as duas linhas, a mais recente primeiro, com acumulado `250` / período `150` e acumulado `100` / período `100`

#### Scenario: Linha de ingestão automática
- **WHEN** a campanha tem snapshot gravado pela ingestão `CAMPANHA_DIARIO` com `gasto = 12`
- **THEN** a linha mostra acumulado "—" e gasto no período `12`

#### Scenario: Sem snapshots
- **WHEN** a campanha nunca teve gasto gravado
- **THEN** a lista mostra estado vazio e o gasto do produto permanece `null` se for a única campanha sem snapshot

## ADDED Requirements

### Requirement: Palavras-chave recolhíveis nos Índices do experimento
No bloco "Índices do experimento" da ficha `/afiliados/campanhas/[id]`, a lista de palavras-chave SHALL ser exibida em sanfona (recolher/expandir). O cabeçalho da sanfona SHALL mostrar, aberto ou recolhido, o total de palavras-chave e a contagem por status vigente e de negativadas. O formulário de adicionar palavra-chave SHALL ficar visível com a lista recolhida. A lista SHALL começar aberta com até 10 palavras-chave e recolhida acima disso; depois que o operador abre ou fecha, a escolha SHALL ser lembrada por campanha neste navegador. A lista SHALL abrir ao adicionar uma palavra-chave. A sanfona MUST ser operável por teclado e anunciar o estado aberto/fechado a leitores de tela. Dispositivos, Locais e Públicos não mudam.

#### Scenario: Muitas palavras-chave começam recolhidas
- **WHEN** a campanha tem 23 palavras-chave, 2 delas negativadas, e o operador abre a ficha pela primeira vez
- **THEN** a lista de palavras-chave aparece recolhida, o cabeçalho mostra "Palavras-chave (23)" com as contagens por status e "2 negativadas", e o formulário de adicionar está visível

#### Scenario: Poucas palavras-chave começam abertas
- **WHEN** a campanha tem 4 palavras-chave e o operador nunca recolheu a lista dessa campanha
- **THEN** a lista aparece aberta

#### Scenario: Escolha lembrada por campanha
- **WHEN** o operador recolhe a lista de uma campanha com 4 palavras-chave e recarrega a ficha
- **THEN** a lista dessa campanha continua recolhida, e a de outra campanha segue a regra padrão

#### Scenario: Adicionar abre a lista
- **WHEN** a lista está recolhida e o operador adiciona uma palavra-chave com sucesso
- **THEN** a lista abre mostrando a palavra-chave nova e o total do cabeçalho aumenta em 1

#### Scenario: Teclado
- **WHEN** o operador foca o cabeçalho da sanfona e pressiona Enter ou Espaço
- **THEN** a lista alterna entre aberta e recolhida e o estado é exposto como expandido/recolhido
