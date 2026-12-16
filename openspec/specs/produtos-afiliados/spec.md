# produtos-afiliados Specification

## Purpose
Catálogo de produtos/ofertas afiliadas (ProdutoAfiliado) com associação N:N a contas de tráfego, suporte a metadados de vínculo (tracking, ativo) e listagem isolada por hub.
## Requirements
### Requirement: Catálogo de ProdutoAfiliado
O sistema SHALL permitir cadastrar produtos/ofertas afiliadas com nome, slug único, plataforma afiliada (ex.: Braip, Monetizze), preço opcional, percentual de comissão opcional, links de checkout e LP (até 2048 caracteres cada) e status.

#### Scenario: Criar produto
- **WHEN** usuário autenticado cria um ProdutoAfiliado com dados válidos
- **THEN** o sistema persiste o produto no catálogo

#### Scenario: Slug de produto duplicado
- **WHEN** usuário tenta criar produto com slug já existente
- **THEN** o sistema rejeita com erro de validação

#### Scenario: Editar produto
- **WHEN** usuário atualiza preço, comissão ou links de um produto
- **THEN** o sistema persiste as alterações e mantém os vínculos com ContaTrafego

#### Scenario: Editar links longos
- **WHEN** usuário atualiza `linkLanding` e `linkCheckout` com URLs de rastreio maiores que 50 caracteres
- **THEN** ambos os links são persistidos por completo

### Requirement: Associação N:N ContaTrafego ↔ Produto
O sistema SHALL permitir associar o mesmo ProdutoAfiliado a uma ou mais ContaTrafego, e uma ContaTrafego a vários produtos, para cobrir testes de estratégia/mercado com contas distintas.

#### Scenario: Associar produto à conta de tráfego
- **WHEN** usuário associa um produto existente à ContaTrafego atual
- **THEN** o sistema cria o vínculo e o produto aparece na seção Produtos do hub

#### Scenario: Mesmo produto em duas contas
- **WHEN** o mesmo ProdutoAfiliado é associado às ContaTrafego A e B
- **THEN** ambas listam o produto sem duplicar o registro do catálogo

#### Scenario: Desassociar produto
- **WHEN** usuário remove o vínculo produto↔ContaTrafego
- **THEN** o produto deixa de aparecer no hub daquela conta e permanece no catálogo (salvo exclusão explícita do produto)

### Requirement: Campos de vínculo por conta
O sistema SHALL permitir metadados opcionais no vínculo ContaTrafego↔Produto (ex.: link de tracking específico da conta, flag ativo), sem alterar os dados canônicos do produto no catálogo.

#### Scenario: Link de tracking por conta
- **WHEN** usuário define link de tracking no vínculo de um produto a uma ContaTrafego
- **THEN** o sistema persiste o link no vínculo e NÃO sobrescreve o link canônico do produto

### Requirement: Listagem de produtos no hub
O sistema SHALL exibir, na seção Produtos do hub da ContaTrafego, apenas produtos associados àquela conta, com plataforma afiliada e status do vínculo.

#### Scenario: Hub sem produtos
- **WHEN** ContaTrafego não possui produtos associados
- **THEN** a seção exibe estado vazio com CTA para criar ou associar produto

### Requirement: Catálogo navega para a ficha da campanha
A listagem do Catálogo SHALL tratar cada campanha da sub-lista expandida como link para `/afiliados/campanhas/[id]`. Após criar campanha pelo `+ Campanha` no modal do produto, o sistema SHALL abrir a ficha da campanha criada. O catálogo permanece o índice; a consulta/edição detalhada e o registro de gasto vivem na ficha.

#### Scenario: Clique na linha expandida
- **WHEN** o operador expande um produto com campanhas e clica numa campanha
- **THEN** a aplicação navega para `/afiliados/campanhas/{id}` dessa campanha

#### Scenario: Create redireciona para a ficha
- **WHEN** o operador cria uma campanha com nome Ads e geo no modal do produto
- **THEN** o sistema persiste a `Campanha` e navega para a ficha correspondente

#### Scenario: Produto sem campanhas
- **WHEN** o produto não tem campanhas
- **THEN** o expand continua mostrando estado vazio com CTA para criar no Editar; não há ficha órfã

### Requirement: Entrada ao comparativo de campanhas do produto
O catálogo SHALL oferecer, por produto que tenha ao menos uma campanha, navegação para o comparativo de vigentes das campanhas daquele produto. O comparativo NÃO SHALL incluir campanhas de outros produtos.

#### Scenario: Produto com duas campanhas
- **WHEN** o operador está no catálogo num produto com duas campanhas e abre o comparativo
- **THEN** a aplicação mostra as duas campanhas lado a lado com as vigentes alinhadas

#### Scenario: Produto sem campanha
- **WHEN** o produto não tem campanhas
- **THEN** o catálogo não oferece comparativo (ou o oferece desabilitado); não há tela órfã

### Requirement: Links de LP e checkout aceitam URLs longas
`linkLanding` e `linkCheckout` de `ProdutoAfiliado` SHALL aceitar strings de até 2048 caracteres (vazia persiste como `null`). O limite de 50 caracteres permanece exclusivo do `slug`. Create e update (modal do catálogo e API) SHALL persistir a URL completa.

#### Scenario: URL de checkout maior que 50 caracteres
- **WHEN** o operador grava `linkCheckout` com 80 ou mais caracteres na edição do produto
- **THEN** o sistema persiste a URL integral e a devolve no GET — sem truncar e sem erro de validação de tamanho

#### Scenario: URL de LP maior que 50 caracteres
- **WHEN** o operador grava `linkLanding` com 80 ou mais caracteres
- **THEN** o sistema persiste a URL integral

#### Scenario: Slug continua limitado a 50
- **WHEN** o operador envia `slug` com mais de 50 caracteres
- **THEN** o sistema rejeita com erro de validação (422)

### Requirement: Modal de produto sem import CSV
O modal de criar/editar produto no Catálogo SHALL NOT incluir controle de upload ou botão de importar CSV de campanhas. Criar campanha pelo nome no modal SHALL permanecer disponível. O endpoint de import CSV de campanhas SHALL permanecer disponível fora dessa UI.

#### Scenario: Edição sem importar CSV
- **WHEN** o operador abre Editar em um produto do catálogo
- **THEN** o modal não exibe input de arquivo CSV nem botão "Importar CSV"

### Requirement: Observações do Produto no modal amplo
O catálogo SHALL editar `ProdutoAfiliado.observacoes` no mesmo modal amplo de texto puro usado para Observações da Campanha — não num textarea curto embutido no form do produto. O rótulo SHALL ser Observações do Produto. A persistência continua no create/update já autenticado do produto.

#### Scenario: Editar observações pelo catálogo
- **WHEN** o operador abre Observações do Produto no catálogo, escreve uma particularidade e salva
- **THEN** o sistema persiste em `ProdutoAfiliado.observacoes` e reabrir o modal mostra o mesmo texto

#### Scenario: Form do produto sem textarea curto
- **WHEN** o operador abre criar/editar produto no catálogo
- **THEN** o form não exibe o textarea de duas linhas de observações; a edição desse campo passa pelo modal amplo

### Requirement: Status de presença no catálogo, ortogonal ao estado de campanha
`ProdutoAfiliado.status` SHALL representar presença no catálogo (`ATIVO`|`PAUSADO`|`ARQUIVADO`), não fase de teste — o grão de decisão keep/kill vive em `Campanha.status` (`TESTANDO`|`ESCALANDO`|`PAUSADO`|`ENCERRADO`). Pausar ou encerrar uma campanha NÃO SHALL alterar `ProdutoAfiliado.status` enquanto outra campanha do mesmo produto permanecer `TESTANDO` ou `ESCALANDO`. Quando a que sai é a última nesses dois status, o produto SHALL ir a `PAUSADO` com origem automática, conforme `afiliados-ciclo-status`. A seta inversa (pausa/arquivo do produto ⇒ campanhas ativas pausadas) é o requisito “Pausa de produto cascateia campanhas ativas”. `ProdutoAfiliado.statusOperacional` permanece deprecated, sem drop de coluna, e NÃO SHALL alimentar leitura de capital, alerta ou viabilidade.

#### Scenario: Produto ativo com outra campanha no ar
- **WHEN** um `ProdutoAfiliado` está `ATIVO` e uma de duas campanhas `TESTANDO` passa a `PAUSADO`
- **THEN** o produto continua `ATIVO`

#### Scenario: Produto com múltiplas campanhas em fases diferentes
- **WHEN** um produto tem uma campanha `TESTANDO` e outra `ESCALANDO`
- **THEN** `ProdutoAfiliado.status` permanece `ATIVO`, refletindo só a presença no catálogo — as duas campanhas mantêm seus próprios estados

### Requirement: Pausa de produto cascateia campanhas ativas
Quando o operador grava `ProdutoAfiliado.status` como `PAUSADO` ou `ARQUIVADO`, o sistema SHALL, na mesma transação, transicionar toda `Campanha` daquele produto com `status` `TESTANDO` ou `ESCALANDO` para `PAUSADO` via o mecanismo canônico de mudança de status (grava `CampanhaStatusLog` com motivo indicando pausa/arquivo do produto). Campanhas já `ENCERRADO` ou `PAUSADO` NÃO SHALL ser alteradas. A pausa é registro operacional no Creator Engine — o sistema SHALL NOT escrever no Google Ads.

#### Scenario: Pausar produto com campanha testando
- **WHEN** o operador altera um produto `ATIVO` com uma campanha `TESTANDO` para `status = PAUSADO`
- **THEN** a campanha passa a `PAUSADO`, o log registra o motivo de pausa do produto, e o produto fica `PAUSADO`

#### Scenario: Campanha encerrada não é tocada
- **WHEN** o produto tem uma campanha `ENCERRADO` e outra `ESCALANDO` e o operador arquiva o produto
- **THEN** a `ESCALANDO` vira `PAUSADO` e a `ENCERRADO` permanece `ENCERRADO` com o `motivoEncerramento` intacto

#### Scenario: Reativar produto não religa campanhas
- **WHEN** o operador volta `ProdutoAfiliado.status` de `PAUSADO` para `ATIVO`
- **THEN** o produto fica `ATIVO` e as campanhas permanecem no status em que estavam (pausadas)

### Requirement: Campanha nova exige produto ATIVO
O sistema SHALL recusar criar `Campanha` (API e modal `+ Campanha`) quando `ProdutoAfiliado.status` não for `ATIVO`.

#### Scenario: Produto pausado recusa campanha nova
- **WHEN** o operador tenta criar campanha num produto `PAUSADO`
- **THEN** o sistema rejeita com erro de validação (422) e nenhuma campanha é criada

#### Scenario: Produto ativo com irmãs pausadas aceita campanha nova
- **WHEN** o produto está `ATIVO` e todas as campanhas existentes estão `PAUSADO` ou `ENCERRADO`
- **THEN** o sistema permite criar uma campanha nova em `TESTANDO`

### Requirement: Limiares de decisão editáveis por produto
O sistema SHALL permitir `ProdutoAfiliado.limiaresOverride` (JSON) para sobrescrever, por chave, os limiares globais de `LimiarGlobal` usados pelas regras de teste/escala/segmento daquele produto.

#### Scenario: Override de piso de comissão
- **WHEN** o operador define um override de `teste.pisoVolumeBuscaMensal` na ficha do produto
- **THEN** as regras daquele produto usam o valor do override em vez do global

### Requirement: Herança da Offer de origem no ProdutoAfiliado
Na conversão Go! (oferta → produto), o sistema SHALL copiar para `ProdutoAfiliado`: `ofertaDecisaoId` (já existente, exposto como link), `conversionPoint`, `tipoProduto`, `vertical` (se o produto passar a ter o campo; senão exibir via join da Offer), `ltvEstimadoRebill`, `scoreCalculado` → `scoreOrigem` (somente leitura daí em diante), `budgetTesteAlocado`, `cpaAlvoBreakeven`, `criterioPausa`, `criterioEscala`, `nextReviewAt`, `domainUsed`, `comissaoValor`. Depois da cópia, budget e critérios de pausa/escala no produto são independentes da Offer.

#### Scenario: Go! copia conversion point e score
- **WHEN** o operador executa “Go! Criar Campanha” em oferta com `conversionPoint = VALID_CC_SUBMIT`, `scoreCalculado = 82` e `budgetTesteAlocado = 500`
- **THEN** o `ProdutoAfiliado` nasce com esses valores, `scoreOrigem = 82`, e o catálogo exibe link clicável de volta ao Radar na oferta de origem

#### Scenario: Score origem não acompanha re-score da Offer
- **WHEN** a Offer é re-scorada para 90 depois do Go!
- **THEN** `ProdutoAfiliado.scoreOrigem` permanece 82

#### Scenario: Critério de pausa editável no produto
- **WHEN** o operador altera `criterioPausa` no produto
- **THEN** o texto do produto muda e `OfertaDecisao.criterioPausa` permanece o original

#### Scenario: Produto sem oferta de origem
- **WHEN** um produto é criado direto no catálogo (sem Go!)
- **THEN** os campos herdados ficam `null` e não há link para o Radar

### Requirement: Status operacional distinto do status comercial
`ProdutoAfiliado` SHALL ter `statusOperacional` (`TESTANDO` | `ESCALANDO` | `PAUSADO` | `ENCERRADO`, nullable até o primeiro teste) independente de `status` comercial (`ATIVO` | `PAUSADO` | `ARQUIVADO`). A listagem do Catálogo SHALL exibir os dois.

#### Scenario: Produto ativo comercialmente mas pausado na operação
- **WHEN** `status = ATIVO` e `statusOperacional = PAUSADO`
- **THEN** o catálogo mostra comercial Ativo e operacional Pausado — sem colapsar os dois num único selo

#### Scenario: Default no Go!
- **WHEN** o produto é criado pelo fluxo Go!
- **THEN** `statusOperacional = TESTANDO` e `status = ATIVO`

### Requirement: Datas de teste e de atualização de dados
`ProdutoAfiliado` SHALL ter `dataInicioTeste` (DateTime, nullable, editável; auto-preenchida com `min(Campanha.dataInicio)` na criação da primeira campanha) e `dataUltimaAtualizacaoDados` (somente leitura, `max` dos snapshots).

#### Scenario: Primeira campanha define início
- **WHEN** a primeira campanha é criada com `dataInicio = 2026-08-01`
- **THEN** `dataInicioTeste` do produto passa a 2026-08-01 se ainda era `null`

#### Scenario: CSV atualiza a data dos dados
- **WHEN** um snapshot com `dataSnapshot = 2026-08-14` é importado
- **THEN** `dataUltimaAtualizacaoDados = 2026-08-14`

### Requirement: Ficha operacional do Catálogo
A UI do Catálogo SHALL exibir, por produto: link da oferta origem, vertical/tipo, conversion point, LTV estimado, score origem, moeda, sub-lista de contas Ads (via campanhas), domínio(s) em uso, datas de início/atualização, status operacional, `budgetTesteAlocado`, `cpaAlvoBreakeven`, rollups (`gastoTotalAcumulado`, `cpaReal`, `receitaConfirmadaAcumulada`, `roiReal`, `% budget consumido`), `nextReviewAt`, critérios de pausa/escala.

#### Scenario: Conversion points diferentes não são tratados iguais
- **WHEN** o catálogo lista um produto `SALE` e outro `VALID_CC_SUBMIT`
- **THEN** cada um exibe o conversion point correspondente na ficha/listagem

#### Scenario: CPA alvo visível
- **WHEN** `cpaAlvoBreakeven` foi copiado ou calculado (`comissaoValor / (margemDesejadaPct/100)`)
- **THEN** o valor aparece na ficha financeira do produto

#### Scenario: Percentual de budget consumido
- **WHEN** `gastoTotalAcumulado = 400` e `budgetTesteAlocado = 1000`
- **THEN** a ficha mostra 40% de budget consumido

### Requirement: comissaoValor e cpaAlvoBreakeven no produto
`ProdutoAfiliado` SHALL persistir `comissaoValor` (Decimal, copiado da Offer) e `cpaAlvoBreakeven`. Se `cpaAlvoManual` é false (default), o sistema recalcula `cpaAlvoBreakeven = comissaoValor / (margemDesejadaPct/100)` com `margemDesejadaPct` default 100. Override manual seta `cpaAlvoManual = true` e não é sobrescrito pelo recálculo.

#### Scenario: Cálculo default de breakeven
- **WHEN** `comissaoValor = 83` e `margemDesejadaPct = 100` e `cpaAlvoManual = false`
- **THEN** `cpaAlvoBreakeven = 83`

#### Scenario: Override manual
- **WHEN** o operador grava `cpaAlvoBreakeven = 50` explicitamente
- **THEN** `cpaAlvoManual = true` e um recálculo posterior por mudança de comissão NÃO altera 50

### Requirement: Campos financeiros de rollup visíveis e não editáveis
A UI e a API de edição do produto MUST tratar `gastoTotalAcumulado`, `receitaConfirmadaAcumulada`, `roiReal`, `cpaReal` e `dataUltimaAtualizacaoDados` como somente leitura.

#### Scenario: Formulário não oferece input de ROI
- **WHEN** o operador abre a edição do produto
- **THEN** ROI, gasto e receita acumulados aparecem como texto/indicadores, sem campos editáveis

### Requirement: Catálogo com busca, ordenação e colunas
A lista em `/afiliados/produtos` SHALL buscar por nome, rede e vertical, ordenar por qualquer coluna visível (clique alterna crescente/decrescente, vazios sempre no fim) e escolher colunas, com a preferência guardada no navegador. O nome de um produto com `ofertaDecisaoId` SHALL abrir `/afiliados/ofertas/{ofertaDecisaoId}`. Produto sem oferta SHALL abrir a página do produto. A sub-lista de campanhas e o link para a ficha da campanha SHALL permanecer.

#### Scenario: Nome do produto abre a ficha da oferta
- **WHEN** o operador clica no nome de um produto que veio de uma oferta do Radar
- **THEN** a aplicação abre a ficha dessa oferta

#### Scenario: Produto sem Radar abre a página do produto
- **WHEN** o operador clica no nome de um produto com `ofertaDecisaoId` nulo
- **THEN** a aplicação abre `/afiliados/produtos/{id}`

#### Scenario: Colunas do catálogo sobrevivem ao recarregar
- **WHEN** o operador oculta uma coluna e recarrega `/afiliados/produtos`
- **THEN** a coluna continua oculta

