## ADDED Requirements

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

## MODIFIED Requirements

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
