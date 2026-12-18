# campanha-ficha Specification

## Purpose
Ficha operacional da Campanha em `/afiliados/campanhas/[id]`: consulta e edição dos dados da campanha, registro de gasto acumulado via snapshot manual, e o catálogo como índice com link para essa ficha.
## Requirements
### Requirement: Ficha operacional da Campanha
O sistema SHALL exibir uma ficha autenticada em `/afiliados/campanhas/[id]` com os dados da `Campanha`: `nomeCampanhaGoogleAds`, `geo`, `estrategia`, `papelConta`, `status`, `budgetDiarioDefinido`, `budgetTesteAlocado`, `contaTrafego` / `nomeContaAds`, `dataInicio` / `dataFim`, `linkPainelGoogleAds`, `moeda`, `linkBridge`, `tipoBridge`, `bridgeObservacoes`, `observacoes`, `motivoEncerramento`, e o produto pai (nome + link para o catálogo). A ficha SHALL exibir também os rollups próprios da campanha (`gastoTotalAcumulado`, `receitaConfirmadaAcumulada`, `roiReal`, `cpaReal`, calculados a partir de vendas confirmadas) como somente leitura, distintos e ao lado dos valores reportados pelo Ads (`CampanhaSnapshot.receitaConfirmada`, rotulado como referência/auditoria). A ficha SHALL permitir editar os campos editáveis via `PATCH /api/afiliados/campanhas/[id]`.

#### Scenario: Abrir ficha existente
- **WHEN** o operador autenticado navega para `/afiliados/campanhas/{id}` de uma campanha persistida
- **THEN** a página mostra os campos da campanha (incluindo entrada para Observações da Campanha, distinta da bridge), o nome do produto pai, e os dois conjuntos de números (rollup por venda vs. referência do Ads)

#### Scenario: Campanha inexistente
- **WHEN** o id não corresponde a nenhuma `Campanha`
- **THEN** o sistema responde 404

#### Scenario: Editar budget, status e LP bridge na ficha
- **WHEN** o operador grava `budgetTesteAlocado = 400`, `status = PAUSADO` e `tipoBridge = VSL`
- **THEN** o sistema persiste via PATCH e reexibe os valores salvos

#### Scenario: Encerrar campanha com motivo estruturado
- **WHEN** o operador muda `status` para `ENCERRADO` e seleciona `motivoEncerramento`
- **THEN** o sistema persiste o motivo (Falha de Execução ou Falha de Mercado) junto com o novo status

#### Scenario: Não autenticado
- **WHEN** um visitante sem sessão acessa a ficha ou o PATCH
- **THEN** o sistema rejeita (redirect de auth ou 401)

### Requirement: Observações da Campanha na ficha
A ficha em `/afiliados/campanhas/[id]` SHALL expor Observações da Campanha como entrada distinta de “Observações da bridge”. Abrir essa entrada SHALL usar o modal amplo de texto puro. A ficha SHALL persistir o texto via `PATCH /api/afiliados/campanhas/[id]` no campo `observacoes`. `bridgeObservacoes` SHALL permanecer no bloco LP da ficha.

#### Scenario: Abrir e gravar pela ficha
- **WHEN** o operador autenticado abre Observações da Campanha na ficha, escreve um plano e salva
- **THEN** o PATCH persiste `observacoes` e reabrir o modal mostra o mesmo texto

#### Scenario: Bridge não recebe o dump
- **WHEN** o operador grava Observações da Campanha
- **THEN** `bridgeObservacoes` não muda

#### Scenario: Campanha sem texto
- **WHEN** `observacoes` é nulo
- **THEN** a ficha ainda oferece abrir o editor, em estado vazio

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

### Requirement: Checkout como campo de CampanhaSnapshot
O sistema SHALL exibir `checkoutsCount` (acumulado por campanha × dia, três estados: real/manual/não coletado) na ficha, ao lado do gasto. Quando o `ConversionPoint` do produto for `VALID_CC_SUBMIT`, o sistema SHALL tratar `checkoutsCount` como a própria métrica de conversão primária, sem exigir segunda coleta.

#### Scenario: Checkout presente
- **WHEN** `checkoutsCount` acumulado da campanha é maior que zero
- **THEN** a ficha exibe o valor e o alerta de teste (>US$100) considera presença (`> 0`), sem checar qualidade/recência

### Requirement: LP bridge como atributo da campanha
O sistema SHALL tratar landing page bridge como atributo de `Campanha` (`linkBridge`, `tipoBridge` enum fechado `TSL`|`VSL`|`ADVERTORIAL`|`QUIZ`|`REVIEW`|`DIRECT_LINK`|`OUTRO`, `bridgeObservacoes` texto livre), não como entidade própria — cada teste de bridge é uma campanha nova, sem reuso de identidade.

#### Scenario: Duas campanhas testando bridges diferentes
- **WHEN** o mesmo produto tem duas campanhas com `tipoBridge` diferente
- **THEN** cada campanha mantém seu próprio `linkBridge`/`tipoBridge`, comparáveis lado a lado na listagem

### Requirement: Histórico de status da campanha
O sistema SHALL registrar toda mudança de `Campanha.status` em `CampanhaStatusLog` (mesmo formato de `PersonaStatusLog`: status anterior, novo status, timestamp, motivo opcional), exibido na ficha como histórico somente leitura. Isso inclui transições disparadas pelo cascade de `ProdutoAfiliado.status`.

#### Scenario: Mudança de status gera log
- **WHEN** o operador muda `Campanha.status` de `TESTANDO` para `ESCALANDO`
- **THEN** o sistema cria uma entrada em `CampanhaStatusLog` com os dois status e o timestamp

#### Scenario: Cascade do produto gera log
- **WHEN** o produto é pausado e a campanha passa de `ESCALANDO` para `PAUSADO`
- **THEN** o sistema cria uma entrada em `CampanhaStatusLog` com motivo de pausa do produto

### Requirement: Log do cascade de pausa do produto
Quando `Campanha.status` muda para `PAUSADO` porque o produto foi pausado ou arquivado, o sistema SHALL gravar `CampanhaStatusLog` com `statusAnterior`, `statusNovo = PAUSADO` e motivo que identifica a origem (pausa ou arquivo do produto). A ficha SHALL exibir essa linha no histórico. A ficha SHALL deixar explícito que a pausa no Creator Engine não pausa a campanha no Google Ads.

#### Scenario: Histórico mostra origem produto
- **WHEN** o operador pausa o produto e a campanha `TESTANDO` vira `PAUSADO`
- **THEN** a ficha lista um log `TESTANDO → PAUSADO` com motivo de pausa do produto

#### Scenario: Aviso de fronteira Ads
- **WHEN** o operador abre a ficha de uma campanha `PAUSADO`
- **THEN** a UI informa que o registro não escreve no Google Ads

### Requirement: Fila de decisão embutida na ficha
A ficha SHALL exibir, somente leitura, os `ItemFila` abertos com `tipoAlvo=CAMPANHA` e `alvoId` daquela campanha.

#### Scenario: Item de fila visível na ficha
- **WHEN** existe um `ItemFila` `ABERTO` para a campanha (ex.: teto de teste atingido)
- **THEN** a ficha exibe o item, com link para confirmá-lo na tela de fila

### Requirement: Quatro listas vigentes na ficha
A ficha em `/afiliados/campanhas/[id]` SHALL exibir as vigentes de palavra-chave, dispositivo, local e público daquela campanha: status, CPC, cliques, impressões, vendas/conversões (U$), custo de conversão (U$), ajuste de lance (%). Palavra-chave SHALL incluir texto, correspondência, `validadoVisualmente` e `negativado`. Local e público SHALL incluir ROI da vigente. Os três dispositivos SHALL aparecer mesmo com métricas nulas. A ficha SHALL deixar explícito que lance e status são registro no Creator Engine (não escrevem no Google Ads) e que as métricas do índice são acumulado Ads, distintos do rollup por venda.

#### Scenario: Ficha com palavra-chave e trio de dispositivos
- **WHEN** a campanha tem uma palavra-chave vigente e os três dispositivos
- **THEN** a ficha lista a palavra-chave e as três linhas de dispositivo com o lance vigente de cada

#### Scenario: Sem locais nem públicos
- **WHEN** a campanha não tem índices `LOCAL` nem `PUBLICO`
- **THEN** a ficha mostra estado vazio nesses blocos e ainda lista os dispositivos

### Requirement: Escrita manual de índice na ficha
A ficha SHALL permitir criar palavra-chave, local e público, editar flags da palavra-chave, e registrar nova linha (status, lance %, métricas opcionais) em qualquer índice existente. Cada gravação de linha SHALL ser append. A UI NÃO SHALL oferecer criar dispositivo extra.

#### Scenario: Operador sobe lance do desktop
- **WHEN** o operador grava `ajusteLancePct = 15` no dispositivo `COMPUTADOR`
- **THEN** a ficha reexibe vigente 15% nesse dispositivo

#### Scenario: Operador adiciona público
- **WHEN** o operador cria público com rótulo `masculino 45-54` e lance `10`
- **THEN** a ficha passa a listar esse público como vigente

### Requirement: Excluir palavra-chave na ficha
A ficha em `/afiliados/campanhas/[id]` SHALL oferecer, no bloco Palavras-chave dos índices do experimento, a ação de excluir cada palavra-chave, na tabela e nos cartões. A ação SHALL pedir confirmação que nomeia o texto e a correspondência e avisa que as linhas daquela palavra-chave saem junto. Cancelar a confirmação SHALL NOT chamar a API. Confirmar SHALL apagar a identidade e a ficha SHALL deixar de listá-la. A ficha SHALL NOT oferecer a mesma ação em dispositivo, local ou público. A ficha SHALL continuar deixando explícito que lance e status são registro no Creator Engine e não escrevem no Google Ads.

#### Scenario: Operador confirma a exclusão
- **WHEN** o operador confirma excluir a palavra-chave `keto gummies` / `EXATA`
- **THEN** a ficha deixa de listar essa palavra-chave e o restante dos índices da campanha permanece

#### Scenario: Operador cancela
- **WHEN** o operador abre a confirmação de excluir `keto gummies` / `EXATA` e cancela
- **THEN** a ficha continua listando essa palavra-chave e nenhuma linha é removida

#### Scenario: Dispositivo não ganha excluir
- **WHEN** o operador olha o bloco Dispositivos
- **THEN** não há ação de excluir o dispositivo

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

