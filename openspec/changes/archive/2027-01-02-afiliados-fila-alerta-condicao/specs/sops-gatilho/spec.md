## MODIFIED Requirements

### Requirement: Execução ligada à oferta e à versão
`ExecucaoSop` SHALL guardar `ofertaDecisaoId`/`produtoId`/`campanhaId`, a versão do SOP seguida e observações por passo. Quando a execução parte de um item da Fila com `tipoAlvo = CAMPANHA`, o sistema SHALL gravar `campanhaId` igual ao `alvoId` desse item. Execução só `em_andamento` NÃO SHALL suprimir o item da Fila.

#### Scenario: SOP revisado depois
- **WHEN** o SOP passa de 2.0.0 para 2.1.0 após uma execução
- **THEN** a execução antiga continua mostrando v2.0.0

#### Scenario: SOP 9 da Melara grava a campanha
- **WHEN** o operador conclui o SOP recomendado a partir do item de fila da campanha `Melara-smartadv-jp-dec-2026-LP1`
- **THEN** a `ExecucaoSop` fica com `campanhaId` dessa campanha

## ADDED Requirements

### Requirement: SOP concluído suprime o alerta até a próxima leitura
Quando o operador conclui o SOP recomendado para a regra de um `ItemFila` de campanha, o sistema SHALL tirar esse item da fila ativa com o mesmo efeito do Adiar de campanha: silêncio até a próxima leitura de gasto ou venda, sem tratar a conclusão como Dispensar. A conclusão SHALL gravar `ExecucaoSop`. Se a leitura seguinte ainda encontrar a condição verdadeira, o item SHALL voltar a `ABERTO`. Se a condição for falsa, o item SHALL ficar `EXPIRADO`. Concluir SOP que não é o recomendado daquela regra NÃO SHALL suprimir o item.

#### Scenario: SOP 5 concluído some até o próximo snapshot
- **WHEN** existe item `ABERTO` `teste.semTracao` e o operador conclui o SOP `5. Destravar campanha (sem tração)` nessa campanha
- **THEN** o item sai da fila ativa e permanece fora até a próxima leitura de gasto ou venda

#### Scenario: SOP em andamento não cala a fila
- **WHEN** a execução do SOP recomendado está `em_andamento`
- **THEN** o item `ABERTO` continua na fila ativa
