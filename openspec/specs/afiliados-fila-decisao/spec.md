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
`ItemFila.status` SHALL ser um de `ABERTO`, `ADIADO`, `APLICADO`, `DISPENSADO`, `EXPIRADO`. O sistema SHALL deduplicar por `(regra, tipoAlvo, alvoId)` enquanto o item existente não estiver em estado terminal (`APLICADO`, `DISPENSADO`, `EXPIRADO`). Depois de `DISPENSADO` em item de campanha, a dedup de episódio SHALL impedir novo item enquanto a condição não tiver caído e voltado. Depois de `APLICADO` ou `EXPIRADO`, a regra SHALL poder criar novo item se a condição estiver verdadeira e não houver supressão vigente de Adiar ou SOP.

#### Scenario: Regra dispara de novo com item já aberto
- **WHEN** a mesma regra dispara novamente para o mesmo `(tipoAlvo, alvoId)` enquanto já existe um `ItemFila` `ABERTO` para essa combinação
- **THEN** o sistema não cria um segundo item — o existente permanece

#### Scenario: Regra dispara de novo após item terminal
- **WHEN** a mesma regra dispara para o mesmo alvo depois que o item anterior foi `APLICADO`
- **THEN** o sistema cria um novo `ItemFila`

#### Scenario: Dispensado não reabre no mesmo episódio
- **WHEN** o item de campanha foi `DISPENSADO` e a condição da regra continua verdadeira na avaliação seguinte
- **THEN** o sistema não cria um novo `ItemFila` para essa combinação

### Requirement: Superfície dupla — fila própria e embed nas fichas
O sistema SHALL expor a fila ativa na tela de fila própria (ordenada por prioridade), na aba Decisões da oferta, no Painel (seção Fila de Decisão do Dia, com ações), no badge de decisões da lista de ofertas e no embed da ficha da campanha (`tipoAlvo`/`alvoId`). Fila ativa SHALL ser o conjunto de `ItemFila` com `status = ABERTO` depois de expirar condição falsa e de despertar adiamentos cuja supressão já terminou. Item de campanha `ADIADO` sem leitura posterior ao cursor SHALL ficar de fora dessas superfícies. Item `radar.curvaAscendente` `ADIADO` com `adiadoAte` no futuro SHALL continuar fora dessas superfícies. O embed da ficha da campanha SHALL permanecer somente leitura. A aba Decisões da oferta, a tela de fila e a Fila de Decisão do Dia no Painel SHALL ter as ações de confirmar, adiar e dispensar.

#### Scenario: Item aparece na ficha da campanha
- **WHEN** existe um `ItemFila` `ABERTO` com `tipoAlvo=CAMPANHA` e `alvoId` de uma campanha
- **THEN** a ficha daquela campanha exibe o item, mesmo sem o operador abrir a tela de fila

#### Scenario: Item dentro do prazo não entra na fila ativa
- **WHEN** existe um `ItemFila` de campanha `ADIADO` ainda sem leitura de gasto ou venda posterior ao Adiar
- **THEN** a tela de fila, a aba Decisões, o Painel, o badge e a ficha da campanha não exibem esse item

#### Scenario: Indicador do Radar segue a fila ativa
- **WHEN** o `ItemFila` `radar.curvaAscendente` de uma oferta está `ADIADO` com `adiadoAte` no futuro
- **THEN** o indicador do Radar para essa oferta fica oculto até o item voltar a `ABERTO`

#### Scenario: Ação no Painel
- **WHEN** o operador confirma um item `ABERTO` na Fila de Decisão do Dia
- **THEN** o item fica `APLICADO` e some da fila ativa do Painel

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
Para `ItemFila` que não seja de campanha com leitura de gasto ou venda — em particular `radar.curvaAscendente` — o sistema SHALL, ao receber `acao: "adiar"` num item não-terminal, gravar `status = ADIADO` e `adiadoAte` igual ao instante do servidor mais 48 horas. O sistema SHALL ignorar qualquer duração enviada pelo cliente. Enquanto `adiadoAte` estiver no futuro, o item SHALL permanecer fora da fila ativa e SHALL continuar bloqueando a dedup por `(regra, tipoAlvo, alvoId)`. Na leitura da fila ativa, o sistema SHALL promover a `ABERTO` com `adiadoAte` nulo todo `ADIADO` de oferta cujo `adiadoAte` é nulo ou já venceu, antes de montar a lista, e SHALL devolver esse mesmo registro. Um novo Adiar nesse registro SHALL recomeçar as 48 horas. Item de campanha NÃO SHALL usar este prazo de 48 horas.

#### Scenario: Adiar tira o item da fila ativa
- **WHEN** o operador adia um `ItemFila` `ABERTO` `radar.curvaAscendente`
- **THEN** o item fica `ADIADO` com `adiadoAte` 48 horas à frente e deixa de aparecer na fila própria, na aba Decisões da oferta, no Painel, no badge de decisões e no Radar

#### Scenario: Regra não duplica durante o prazo
- **WHEN** a mesma regra dispara de novo para o mesmo `(tipoAlvo, alvoId)` enquanto o item de oferta está `ADIADO` com `adiadoAte` no futuro
- **THEN** o sistema não cria um segundo `ItemFila`

#### Scenario: O mesmo item volta depois de 48 horas
- **WHEN** uma leitura da fila ativa ocorre com `adiadoAte` já vencido num item `radar.curvaAscendente`
- **THEN** esse registro passa a `ABERTO` com `adiadoAte` nulo, preserva id, evidência, prioridade e `createdAt`, e volta à fila ativa

#### Scenario: Adiar de novo recomeça o prazo
- **WHEN** o operador adia um item `radar.curvaAscendente` que já voltou a `ABERTO`
- **THEN** `adiadoAte` passa a ser 48 horas a partir desse clique

#### Scenario: Adiado antigo sem prazo desperta na leitura
- **WHEN** existe `ItemFila` de oferta `ADIADO` com `adiadoAte` nulo e uma leitura da fila ativa roda
- **THEN** esse registro passa a `ABERTO` com `adiadoAte` nulo e entra na fila ativa

#### Scenario: Cliente não escolhe a duração
- **WHEN** o PATCH de adiar de um item `radar.curvaAscendente` inclui um campo de duração além de `acao: "adiar"`
- **THEN** o servidor grava 48 horas a partir do próprio relógio

#### Scenario: Item de campanha não usa 48 horas
- **WHEN** o operador adia um `ItemFila` `tipoAlvo = CAMPANHA`
- **THEN** o sistema não grava `adiadoAte` 48 horas à frente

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

### Requirement: Leitura de gasto ou venda
Leitura de gasto ou venda de uma campanha SHALL ser a escrita de `CampanhaSnapshot` (ingestão, lançamento manual ou “Sem alteração”) ou de `VendaAfiliado` dessa campanha (postback, lançamento manual ou vínculo de `campanhaId`). Abrir o Painel, a fila, a ficha ou a aba Decisões NÃO SHALL contar como leitura. Gravar `AjusteCampanha` NÃO SHALL contar como leitura. O sistema SHALL guardar, por campanha, o instante da leitura mais recente usada como relógio da supressão.

#### Scenario: Refresh do Painel não é leitura
- **WHEN** o operador abre `/afiliados` e nenhuma snapshot nem venda da campanha foi gravada desde o último Adiar
- **THEN** o item de campanha adiado continua fora da fila ativa

#### Scenario: Sem alteração é leitura
- **WHEN** o operador registra “Sem alteração” na campanha depois de adiar o item
- **THEN** essa escrita conta como leitura de gasto e a supressão do Adiar termina

### Requirement: Condição falsa expira o item aberto
Quando a avaliação de uma regra de campanha conclui que a condição de disparo é falsa, o sistema SHALL marcar `EXPIRADO` todo `ItemFila` `ABERTO` ou `ADIADO` daquela `(regra, tipoAlvo=CAMPANHA, alvoId)`. Item já terminal NÃO SHALL ser alterado. Essa expiração SHALL ocorrer também quando a avaliação roda na carga do Painel, sem exigir leitura nova.

#### Scenario: Venda derruba o teto aberto
- **WHEN** existe `ItemFila` `ABERTO` `teste.tetoComissao` e a campanha passa a ter `VendaAfiliado` `APROVADA`
- **THEN** esse item fica `EXPIRADO` e some da fila ativa

#### Scenario: Melara com venda não permanece na fila do dia
- **WHEN** a campanha `Melara-smartadv-jp-dec-2026-LP1` tem venda aprovada e gasto acima de uma comissão, e o Painel é aberto
- **THEN** a Fila de Decisão do Dia não mostra item `teste.tetoComissao` dessa campanha

### Requirement: Dispensar segura o episódio até a condição voltar
Ao dispensar um `ItemFila` de campanha, o sistema SHALL gravar `DISPENSADO`. Enquanto a condição daquela regra permanecer verdadeira depois desse dispensar, a avaliação NÃO SHALL criar outro `ItemFila` para a mesma `(regra, tipoAlvo, alvoId)`. Se a condição ficar falsa e depois voltar a ser verdadeira, o sistema SHALL criar um novo `ItemFila`. Refresh do Painel NÃO SHALL contar como a condição ter voltado.

#### Scenario: Dispensar teto sem venda não recria no refresh
- **WHEN** a campanha está sem venda, o gasto já atingiu o teto, o operador dispensa o item e em seguida reabre o Painel sem leitura nova e sem a condição ter caído
- **THEN** nenhum `ItemFila` `teste.tetoComissao` `ABERTO` é criado para essa campanha

#### Scenario: Condição cai e volta depois de dispensar
- **WHEN** o operador dispensou `teste.semTracao`, uma leitura posterior mostra tração, e uma leitura seguinte volta a mostrar falta de tração
- **THEN** o sistema cria um novo `ItemFila` `teste.semTracao` para essa campanha

### Requirement: Adiar de campanha até a próxima leitura
Para `ItemFila` com `tipoAlvo = CAMPANHA`, o sistema SHALL, ao receber `acao: "adiar"`, gravar `status = ADIADO` e o cursor da leitura de gasto ou venda vigente naquela campanha. O sistema NÃO SHALL gravar `adiadoAte = agora + 48h` nesse item e NÃO SHALL criar `ExecucaoSop`. Enquanto não houver leitura posterior a esse cursor, o item SHALL permanecer fora da fila ativa e SHALL bloquear a dedup. Na primeira avaliação depois de uma leitura posterior, o sistema SHALL reavaliar a regra: se a condição continuar verdadeira, o mesmo registro SHALL voltar a `ABERTO`; se a condição for falsa, SHALL ficar `EXPIRADO`. O efeito de silêncio SHALL ser o mesmo de concluir o SOP recomendado daquele item.

#### Scenario: Adiar campanha some até a próxima leitura
- **WHEN** o operador adia um item `ABERTO` de campanha
- **THEN** o item fica `ADIADO`, não aparece na fila ativa, e nenhuma `ExecucaoSop` é criada

#### Scenario: Próxima leitura com condição ainda verdadeira
- **WHEN** o item de campanha está `ADIADO` e chega snapshot ou venda nova com a condição ainda verdadeira
- **THEN** o mesmo registro volta a `ABERTO` e reaparece na fila ativa

#### Scenario: Próxima leitura com condição falsa
- **WHEN** o item de campanha está `ADIADO` e a leitura seguinte torna a condição falsa
- **THEN** o item fica `EXPIRADO` e não volta à fila

