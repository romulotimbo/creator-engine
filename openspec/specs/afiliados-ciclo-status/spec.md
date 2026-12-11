# afiliados-ciclo-status Specification

## Purpose
Ciclo de status entre produto e campanhas — pausa automática do produto, reativação conforme a origem da pausa — e a regra `teste.semTracao`.
## Requirements
### Requirement: Pausa automática do produto
Quando a última campanha `TESTANDO`/`ESCALANDO` de um produto `ATIVO` sair do ar (PAUSADO, ENCERRADO ou exclusão), o sistema SHALL mover o produto para `PAUSADO` com `pausaOrigem=AUTOMATICA` e registrar `ProdutoStatusLog`.

#### Scenario: Pausar a última campanha
- **WHEN** o operador pausa a única campanha no ar de um produto ativo
- **THEN** o produto fica PAUSADO com origem AUTOMATICA

### Requirement: Reativação conforme a origem da pausa
Reativar uma campanha de produto pausado automaticamente SHALL reativar o produto. Reativar campanha de produto pausado manualmente SHALL ser recusado com 422. Reativar o produto NÃO SHALL religar campanhas.

#### Scenario: Produto pausado manualmente
- **WHEN** o operador tenta reativar uma campanha de produto pausado manualmente
- **THEN** a API responde 422 pedindo para reativar a oferta primeiro

### Requirement: Regra teste.semTracao
Para campanha `TESTANDO` com pelo menos `teste.semTracao.horasMinimas` horas, cujos 2 snapshots mais recentes dos últimos 2 dias somem 0 impressões ou menos de `teste.semTracao.cliquesMin` cliques, o sistema SHALL abrir item na Fila. Sem snapshots recentes NÃO SHALL disparar. SHALL repetir só 24h após o último ajuste ou item resolvido. Com CPA alvo já no breakeven, SHALL sugerir trocar a estratégia de página ou encerrar, com prioridade ALTA.

#### Scenario: Ingestão parada
- **WHEN** a campanha não tem snapshot nos últimos 2 dias
- **THEN** nenhum item `teste.semTracao` é criado
