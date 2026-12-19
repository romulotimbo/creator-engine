## MODIFIED Requirements

### Requirement: Superfície dupla — fila própria e embed nas fichas
O sistema SHALL expor a fila ativa na tela de fila própria (ordenada por prioridade), na aba Decisões da oferta, no Painel (seção Fila de Decisão do Dia, com ações), no badge de decisões da lista de ofertas e no embed da ficha da campanha (`tipoAlvo`/`alvoId`). Fila ativa SHALL ser o conjunto de `ItemFila` com `status = ABERTO` depois do despertar dos adiamentos vencidos. Item `ADIADO` com `adiadoAte` no futuro SHALL ficar de fora dessas superfícies. O embed da ficha da campanha SHALL permanecer somente leitura. A aba Decisões da oferta, a tela de fila e a Fila de Decisão do Dia no Painel SHALL ter as ações de confirmar, adiar e dispensar.

#### Scenario: Item aparece na ficha da campanha
- **WHEN** existe um `ItemFila` `ABERTO` com `tipoAlvo=CAMPANHA` e `alvoId` de uma campanha
- **THEN** a ficha daquela campanha exibe o item, mesmo sem o operador abrir a tela de fila

#### Scenario: Item dentro do prazo não entra na fila ativa
- **WHEN** existe um `ItemFila` `ADIADO` com `adiadoAte` no futuro para uma campanha
- **THEN** a tela de fila, a aba Decisões, o Painel, o badge e a ficha da campanha não exibem esse item

#### Scenario: Indicador do Radar segue a fila ativa
- **WHEN** o `ItemFila` `radar.curvaAscendente` de uma oferta está `ADIADO` com `adiadoAte` no futuro
- **THEN** o indicador do Radar para essa oferta fica oculto até o item voltar a `ABERTO`

#### Scenario: Ação no Painel
- **WHEN** o operador confirma um item `ABERTO` na Fila de Decisão do Dia
- **THEN** o item fica `APLICADO` e some da fila ativa do Painel

## ADDED Requirements

### Requirement: Checklist rápido no teto de teste
Antes de confirmar um `ItemFila` `teste.tetoComissao`, a UI SHALL exigir dois checks: (a) termos limpos, não contaminados; (b) ciência de que a pausa no Google Ads é manual. Sem os dois checks, confirmar NÃO SHALL enviar o PATCH. O SOP 9 SHALL continuar recomendado, nunca bloqueante além desses checks de UI. O Creator Engine NÃO SHALL pausar a campanha no Ads.

#### Scenario: Confirmar teto sem checklist
- **WHEN** o operador clica Confirmar num item `teste.tetoComissao` sem marcar os dois checks
- **THEN** o item permanece `ABERTO` e a UI pede o checklist

#### Scenario: Confirmar teto com checklist
- **WHEN** os dois checks estão marcados e o operador confirma
- **THEN** o PATCH segue o fluxo atual de confirmar e o app não chama o Google Ads

### Requirement: Selo de edição recente na fila
Item da Fila cuja campanha tenha `change_event` nas últimas 24 horas SHALL exibir selo âmbar `Última edição: há Xh`. Sem o recurso `change_event` coletado, o selo SHALL ser `Não coletado`.

#### Scenario: Edição há 6 horas
- **WHEN** o último change event da campanha foi há 6 horas
- **THEN** o item no Painel mostra `Última edição: há 6h`
