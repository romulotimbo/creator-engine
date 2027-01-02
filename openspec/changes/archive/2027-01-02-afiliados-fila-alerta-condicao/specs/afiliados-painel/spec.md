## ADDED Requirements

### Requirement: Fila do dia respeita condição e supressão
A seção Fila de Decisão do Dia SHALL listar só item `ABERTO` cuja condição da regra ainda é verdadeira e que não está sob supressão vigente de Adiar ou SOP concluído. A carga do Painel SHALL poder expirar item de campanha cuja condição já é falsa. A carga NÃO SHALL contar como leitura de gasto ou venda, NÃO SHALL encerrar Adiar de campanha e NÃO SHALL recriar item `DISPENSADO` enquanto a condição não tiver caído e voltado.

#### Scenario: Dispensar Melara não devolve o teto no refresh
- **WHEN** o item `teste.tetoComissao` da Melara é dispensado e o operador recarrega `/afiliados` sem leitura nova
- **THEN** a Fila de Decisão do Dia não mostra de novo esse alerta

#### Scenario: Painel expira teto com venda
- **WHEN** a Melara tem venda aprovada e ainda existe item `ABERTO` `teste.tetoComissao`, e o operador abre o Painel
- **THEN** esse item fica `EXPIRADO` e não aparece na Fila de Decisão do Dia
