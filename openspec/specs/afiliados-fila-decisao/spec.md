# afiliados-fila-decisao Specification

## Purpose
Fila de decisão codificada (`ItemFila`) — referência polimórfica fraca, ciclo de vida de 5 estados, prioridade por regra, superfície dupla (fila própria + embed nas fichas).
## Requirements
### Requirement: Modelo ItemFila com referência polimórfica fraca
O sistema SHALL manter `ItemFila` com `tipoAlvo` (`OFERTA`|`CAMPANHA`) e `alvoId` (string, sem foreign key formal), `regra` (identificador da regra que gerou o item), `prioridade` (`ALTA`|`MEDIA`|`BAIXA`, atribuída pela regra geradora, nunca recalculada pela fila), `resumo` (texto), `status` e timestamps. A condição de disparo de cada regra SHALL ser calculada em runtime — o sistema NÃO SHALL persistir a condição, só o ciclo de vida do item já gerado.

#### Scenario: Regra gera item de fila
- **WHEN** uma regra de decisão detecta uma condição de disparo (ex.: teto de teste atingido)
- **THEN** o sistema cria um `ItemFila` com `tipoAlvo=CAMPANHA`, `alvoId` da campanha, `prioridade` definida pela regra e `resumo` textual

### Requirement: Ciclo de vida de 5 estados com dedup
`ItemFila.status` SHALL ser um de `ABERTO`, `ADIADO`, `APLICADO`, `DISPENSADO`, `EXPIRADO`. O sistema SHALL deduplicar por `(regra, tipoAlvo, alvoId)` enquanto o item existente não estiver em estado terminal (`APLICADO`, `DISPENSADO`, `EXPIRADO`).

#### Scenario: Regra dispara de novo com item já aberto
- **WHEN** a mesma regra dispara novamente para o mesmo `(tipoAlvo, alvoId)` enquanto já existe um `ItemFila` `ABERTO` para essa combinação
- **THEN** o sistema não cria um segundo item — o existente permanece

#### Scenario: Regra dispara de novo após item terminal
- **WHEN** a mesma regra dispara para o mesmo alvo depois que o item anterior foi `APLICADO`
- **THEN** o sistema cria um novo `ItemFila`

### Requirement: Superfície dupla — fila própria e embed nas fichas
O sistema SHALL expor os `ItemFila` tanto em uma tela de fila própria (todos os itens não-terminais, ordenados por prioridade) quanto embutidos, somente leitura, na ficha da campanha/oferta correspondente (`tipoAlvo`/`alvoId`).

#### Scenario: Item aparece na ficha da campanha
- **WHEN** existe um `ItemFila` `ABERTO` com `tipoAlvo=CAMPANHA` e `alvoId` de uma campanha
- **THEN** a ficha daquela campanha exibe o item, mesmo sem o operador abrir a tela de fila

### Requirement: Cascade de pausa do produto expira itens abertos
Quando o cascade de pausa/arquivo do produto transiciona uma `Campanha` para `PAUSADO`, o sistema SHALL marcar `EXPIRADO` todo `ItemFila` não-terminal (`ABERTO` ou `ADIADO`) com `tipoAlvo = CAMPANHA` e `alvoId` dessa campanha. Itens já terminais NÃO SHALL ser alterados. Pausar uma campanha isolada na ficha (sem pausar o produto) NÃO SHALL expirar itens de outras campanhas do mesmo produto.

#### Scenario: Pausar produto expira teto aberto
- **WHEN** existe `ItemFila` `ABERTO` `teste.tetoComissao` para a campanha e o operador pausa o produto
- **THEN** esse item fica `EXPIRADO` e some da fila ativa

#### Scenario: Item já aplicado permanece
- **WHEN** o item da campanha já está `APLICADO` e o operador pausa o produto
- **THEN** o status do item permanece `APLICADO`

#### Scenario: Pausar só a campanha na ficha
- **WHEN** o operador pausa uma campanha na ficha sem alterar `ProdutoAfiliado.status`
- **THEN** os `ItemFila` dessa campanha permanecem no ciclo de vida atual (o operador ainda pode confirmá-los ou a regra reavaliar); irmãs não são expiradas

#### Scenario: Reteste gera item novo depois de expirado
- **WHEN** a campanha volta a `TESTANDO` e a regra de teto dispara de novo após um item `EXPIRADO`
- **THEN** o sistema cria um novo `ItemFila` (dedup não bloqueia estado terminal)
