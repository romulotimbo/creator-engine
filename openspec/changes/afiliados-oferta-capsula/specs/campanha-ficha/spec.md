## MODIFIED Requirements

### Requirement: Ficha operacional da Campanha
O sistema SHALL exibir uma ficha autenticada da campanha em `/afiliados/ofertas/[id]/campanhas/[campanhaId]`, dentro da cápsula da oferta à qual a campanha pertence (o `[id]` é a `OfertaDecisao` do produto pai ou, quando o produto não tem oferta, o próprio produto), com os dados da `Campanha`: `nomeCampanhaGoogleAds`, `geo`, `estrategia`, `papelConta`, `status`, `budgetDiarioDefinido`, `budgetTesteAlocado`, `contaTrafego` / `nomeContaAds`, `dataInicio` / `dataFim`, `linkPainelGoogleAds`, `moeda`, `linkBridge`, `tipoBridge`, `bridgeObservacoes`, `observacoes`, `motivoEncerramento`, e o produto pai (nome + link para o catálogo). A ficha SHALL exibir também os rollups próprios da campanha (`gastoTotalAcumulado`, `receitaConfirmadaAcumulada`, `roiReal`, `cpaReal`, calculados a partir de vendas confirmadas) como somente leitura, distintos e ao lado dos valores reportados pelo Ads (`CampanhaSnapshot.receitaConfirmada`, rotulado como referência/auditoria). A ficha SHALL permitir editar os campos editáveis via `PATCH /api/afiliados/campanhas/[id]`. A ficha SHALL NOT renderizar cabeçalho de página nem barra de navegação próprios; o título da campanha é um cabeçalho de seção abaixo da cápsula.

#### Scenario: Abrir ficha existente
- **WHEN** o operador autenticado navega para `/afiliados/ofertas/{id}/campanhas/{campanhaId}` de uma campanha persistida da oferta `{id}`
- **THEN** a página mostra a cápsula da oferta e, abaixo, os campos da campanha (incluindo entrada para Observações da Campanha, distinta da bridge), o nome do produto pai, e os dois conjuntos de números (rollup por venda vs. referência do Ads)

#### Scenario: Campanha inexistente
- **WHEN** o `campanhaId` não corresponde a nenhuma `Campanha`
- **THEN** o sistema responde 404

#### Scenario: Campanha de outra oferta na URL
- **WHEN** o operador acessa `/afiliados/ofertas/{A}/campanhas/{campanhaId}` e a campanha pertence à oferta B
- **THEN** o sistema redireciona para `/afiliados/ofertas/{B}/campanhas/{campanhaId}`

#### Scenario: Produto com oferta acessado pelo id do produto
- **WHEN** o operador acessa a campanha usando o id do produto e o produto tem `OfertaDecisao`
- **THEN** o sistema redireciona para a URL com o id da oferta

#### Scenario: Editar budget, status e LP bridge na ficha
- **WHEN** o operador grava `budgetTesteAlocado = 400`, `status = PAUSADO` e `tipoBridge = VSL`
- **THEN** o sistema persiste via PATCH e reexibe os valores salvos

#### Scenario: Encerrar campanha com motivo estruturado
- **WHEN** o operador muda `status` para `ENCERRADO` e seleciona `motivoEncerramento`
- **THEN** o sistema persiste o motivo (Falha de Execução ou Falha de Mercado) junto com o novo status

#### Scenario: Não autenticado
- **WHEN** um visitante sem sessão acessa a ficha ou o PATCH
- **THEN** o sistema rejeita (redirect de auth ou 401)

## ADDED Requirements

### Requirement: Endereço antigo da campanha redireciona para a oferta
`/afiliados/campanhas/[id]` SHALL NOT renderizar a ficha; SHALL redirecionar para `/afiliados/ofertas/[ofertaId]/campanhas/[id]`, onde `ofertaId` é a `OfertaDecisao` do produto pai ou, na falta dela, o id do produto. Links internos que já conhecem a oferta ou o produto SHALL apontar direto para o endereço novo.

#### Scenario: Link antigo vindo da Fila
- **WHEN** o operador clica num item de campanha da Fila que aponta para `/afiliados/campanhas/{id}`
- **THEN** ele chega à campanha aberta dentro da cápsula da oferta dela

#### Scenario: Produto sem oferta
- **WHEN** a campanha pertence a um produto sem `OfertaDecisao`
- **THEN** o redirecionamento usa o id do produto e a cápsula mostra "produto sem Radar"

#### Scenario: Id inexistente no endereço antigo
- **WHEN** `/afiliados/campanhas/{id}` recebe um id que não existe
- **THEN** o sistema responde 404
