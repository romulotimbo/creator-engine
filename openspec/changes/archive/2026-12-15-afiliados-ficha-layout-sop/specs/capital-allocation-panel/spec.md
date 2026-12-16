## MODIFIED Requirements

### Requirement: Capital allocation widget in Afiliados module
O módulo de Afiliados SHALL exibir o widget agregado em `/afiliados/configuracao`, com os dados de `getActiveCapitalAllocation()`, mostrando capital total, alocado (planejado dos testes no ar), gasto (realizado, inclusive pausados), livre, % consumido, lista de alocações e o bloco de alertas só quando houver `alerts`. O widget SHALL NOT aparecer no Radar nem no modal de uma oferta. Configurar o portfólio SHALL continuar disponível a partir desse widget.

#### Scenario: Widget em Configuração
- **WHEN** o operador abre `/afiliados/configuracao`
- **THEN** o widget exibe `totalAvailableCapital`, `totalAllocated`, `totalSpent`, `totalFree`, `pctConsumed` e as alocações

#### Scenario: Radar não mostra o widget
- **WHEN** o operador abre `/afiliados/radar`
- **THEN** o widget de capital não está na página

#### Scenario: Widget is not per-offer
- **WHEN** o operador visualiza o modal de uma oferta
- **THEN** o widget de capital NÃO está embutido nesse modal

#### Scenario: Alerta some quando não há decisão pendente
- **WHEN** o único produto com gasto > budget está `PAUSADO` ou só tem campanhas `PAUSADO`/`ENCERRADO` ou já tem `ItemFila` terminal `teste.tetoComissao`
- **THEN** o widget NÃO exibe o bloco “Orçamento estourado sem decisão”

#### Scenario: Capital ainda não configurado
- **WHEN** não há `OrcamentoPeriodo` nem `PortfolioConfig`
- **THEN** o widget mostra capital `0` e CTA para configurar (não quebra a página)
