## MODIFIED Requirements

### Requirement: discoverySource field on OfertaDecisao
`OfertaDecisao` SHALL ter um campo `discoverySource` (String, nullable, enum-like) que registra a origem da descoberta da oferta. Valores permitidos: `search_from`, `network_direct`, `glimpse`, `keyword_planner`, `indicacao`, `flowspy`, `outro`.

#### Scenario: Set discovery source on creation
- **WHEN** o operador cria uma oferta informando `discoverySource = "network_direct"`
- **THEN** o valor é persistido no campo

#### Scenario: Set FlowSpy as discovery source
- **WHEN** o operador cria ou edita uma oferta informando `discoverySource = "flowspy"`
- **THEN** o valor é persistido e retornado na API com rótulo **FlowSpy** na UI

#### Scenario: Discovery source is optional
- **WHEN** uma oferta é criada sem `discoverySource`
- **THEN** o campo fica `null` — sem erro, sem valor default forçado

#### Scenario: Field accepts only allowed values
- **WHEN** o operador tenta salvar `discoverySource = "instagram_dm"` (valor não mapeado)
- **THEN** o sistema retorna erro de validação Zod indicando que o valor não é permitido

#### Scenario: No business logic derived from discoverySource
- **WHEN** `discoverySource` é definido ou alterado
- **THEN** nenhuma outra ação é disparada — o campo é apenas uma tag para futuras agregações analíticas

### Requirement: origem_descoberta como coluna e filtro no Radar
A tabela do Radar SHALL expor `discoverySource` como coluna (default oculta, ligável no toggle) e como filtro (“só o que veio do Planejador”, “indicação”, “FlowSpy”, etc.), usando os valores permitidos: `search_from`, `network_direct`, `glimpse`, `keyword_planner`, `indicacao`, `flowspy`, `outro`.

#### Scenario: Filtrar por keyword_planner
- **WHEN** o operador seleciona origem `keyword_planner`
- **THEN** apenas ofertas com `discoverySource = "keyword_planner"` são listadas

#### Scenario: Filtrar por flowspy
- **WHEN** o operador seleciona origem `flowspy`
- **THEN** apenas ofertas com `discoverySource = "flowspy"` são listadas

#### Scenario: Coluna visível após toggle
- **WHEN** o operador liga a coluna Origem
- **THEN** cada linha exibe o rótulo da origem (ou vazio se `null`)

#### Scenario: Null não quebra o filtro “todas”
- **WHEN** o filtro de origem está em “todas”
- **THEN** ofertas com `discoverySource = null` continuam visíveis