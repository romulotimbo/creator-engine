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
O sistema SHALL expor a fila ativa na tela de fila própria (ordenada por prioridade), na aba Decisões da oferta, no Painel, no badge de decisões da lista de ofertas e no embed da ficha da campanha (`tipoAlvo`/`alvoId`). Fila ativa SHALL ser o conjunto de `ItemFila` com `status = ABERTO` depois do despertar dos adiamentos vencidos. Item `ADIADO` com `adiadoAte` no futuro SHALL ficar de fora dessas superfícies. O embed da ficha da campanha SHALL permanecer somente leitura. A aba Decisões da oferta e a tela de fila SHALL continuar com as ações de confirmar, adiar e dispensar.

#### Scenario: Item aparece na ficha da campanha
- **WHEN** existe um `ItemFila` `ABERTO` com `tipoAlvo=CAMPANHA` e `alvoId` de uma campanha
- **THEN** a ficha daquela campanha exibe o item, mesmo sem o operador abrir a tela de fila

#### Scenario: Item dentro do prazo não entra na fila ativa
- **WHEN** existe um `ItemFila` `ADIADO` com `adiadoAte` no futuro para uma campanha
- **THEN** a tela de fila, a aba Decisões, o Painel, o badge e a ficha da campanha não exibem esse item

#### Scenario: Indicador do Radar segue a fila ativa
- **WHEN** o `ItemFila` `radar.curvaAscendente` de uma oferta está `ADIADO` com `adiadoAte` no futuro
- **THEN** o indicador do Radar para essa oferta fica oculto até o item voltar a `ABERTO`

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

### Requirement: Adiar por 48 horas
O sistema SHALL, ao receber `acao: "adiar"` num `ItemFila` não-terminal, gravar `status = ADIADO` e `adiadoAte` igual ao instante do servidor mais 48 horas. O sistema SHALL ignorar qualquer duração enviada pelo cliente. Enquanto `adiadoAte` estiver no futuro, o item SHALL permanecer fora da fila ativa e SHALL continuar bloqueando a dedup por `(regra, tipoAlvo, alvoId)`. Na leitura da fila ativa, o sistema SHALL promover a `ABERTO` com `adiadoAte` nulo todo `ADIADO` cujo `adiadoAte` é nulo ou já venceu, antes de montar a lista, e SHALL devolver esse mesmo registro. Um novo Adiar nesse registro SHALL recomeçar as 48 horas.

#### Scenario: Adiar tira o item da fila ativa
- **WHEN** o operador adia um `ItemFila` `ABERTO`
- **THEN** o item fica `ADIADO` com `adiadoAte` 48 horas à frente e deixa de aparecer na fila própria, na aba Decisões da oferta, no Painel, no badge de decisões e na ficha da campanha

#### Scenario: Regra não duplica durante o prazo
- **WHEN** a mesma regra dispara de novo para o mesmo `(tipoAlvo, alvoId)` enquanto o item está `ADIADO` com `adiadoAte` no futuro
- **THEN** o sistema não cria um segundo `ItemFila`

#### Scenario: O mesmo item volta depois de 48 horas
- **WHEN** uma leitura da fila ativa ocorre com `adiadoAte` já vencido
- **THEN** esse registro passa a `ABERTO` com `adiadoAte` nulo, preserva id, evidência, prioridade e `createdAt`, e volta à fila ativa

#### Scenario: Adiar de novo recomeça o prazo
- **WHEN** o operador adia um item que já voltou a `ABERTO`
- **THEN** `adiadoAte` passa a ser 48 horas a partir desse clique

#### Scenario: Adiado antigo sem prazo desperta na leitura
- **WHEN** existe `ItemFila` `ADIADO` com `adiadoAte` nulo e uma leitura da fila ativa roda
- **THEN** esse registro passa a `ABERTO` com `adiadoAte` nulo e entra na fila ativa

#### Scenario: Cliente não escolhe a duração
- **WHEN** o PATCH de adiar inclui um campo de duração além de `acao: "adiar"`
- **THEN** o servidor grava 48 horas a partir do próprio relógio

