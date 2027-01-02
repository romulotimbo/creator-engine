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
Reativar uma campanha para `TESTANDO` ou `ESCALANDO` de um produto `PAUSADO` com `pausaOrigem=AUTOMATICA` SHALL reativar o produto e gravar `pausaOrigem` nula. Produto `PAUSADO` com origem `MANUAL` ou nula, e produto `ARQUIVADO`, SHALL recusar essa reativação com 422. Reativar o produto NÃO SHALL religar campanhas. Ao gravar o produto de volta em `ATIVO`, `pausaOrigem` SHALL ficar nula.

#### Scenario: Produto pausado manualmente
- **WHEN** o operador tenta reativar uma campanha de produto pausado manualmente
- **THEN** a API responde 422 pedindo para reativar a oferta primeiro

#### Scenario: Origem desconhecida também bloqueia
- **WHEN** o produto está PAUSADO com `pausaOrigem` nula e o operador tenta reativar uma campanha
- **THEN** a API responde 422 e a campanha não volta ao ar

#### Scenario: Pausa automática reativa o produto e limpa a origem
- **WHEN** o produto está PAUSADO com origem AUTOMATICA e o operador reativa uma campanha para TESTANDO
- **THEN** o produto fica ATIVO e `pausaOrigem` fica nula

### Requirement: Regra teste.semTracao
Para campanha `TESTANDO` com pelo menos `teste.semTracao.horasMinimas` horas desde `dataInicio` (ou `createdAt`, se não houver início), o sistema SHALL abrir item na Fila quando, na janela que começa no início do dia UTC de hoje menos 2 dias, existirem pelo menos 2 snapshots e a soma dos 2 mais recentes for 0 impressões ou menos de `teste.semTracao.cliquesMin` cliques. Com menos de 2 snapshots nessa janela, NÃO SHALL disparar. A repetição do item SHALL seguir a supressão da fila: Adiar ou SOP 5 concluído calam até a próxima leitura de gasto ou venda; Dispensar segura o episódio até a condição cair e voltar. A regra NÃO SHALL impor folga própria de 24h depois do último ajuste ou do último item resolvido. `AjusteCampanha` NÃO SHALL, sozinho, encerrar essa supressão. O breakeven SHALL ser o `valorNovo` do último ajuste `CPA_ALVO` comparado a `cpaAlvoBreakeven`; se um dos dois faltar, não está no breakeven. Fora do breakeven a prioridade SHALL ser MÉDIA e o resumo SHALL pedir aumento gradual de CPA ou orçamento segundo o SOP "5. Destravar campanha (sem tração)", sem orientar negativação de termos nem edição de anúncio. No breakeven a prioridade SHALL ser ALTA, o resumo SHALL dizer para não aumentar o CPA e SHALL apontar duplicação, outra conta, Maximizar Cliques ou encerrar. O resumo NÃO SHALL sugerir trocar a estratégia de página.

#### Scenario: Ingestão parada
- **WHEN** a campanha tem menos de 2 snapshots desde o início do dia UTC de hoje menos 2 dias
- **THEN** nenhum item `teste.semTracao` é criado

#### Scenario: Sem ajuste de CPA não é breakeven
- **WHEN** a campanha está sem tração e não há ajuste `CPA_ALVO`
- **THEN** o item pede aumento e a prioridade é MÉDIA

#### Scenario: Resumo fora do breakeven não manda negativar
- **WHEN** a campanha está sem tração e não está no breakeven
- **THEN** o resumo pede aumento de CPA ou orçamento e não cita termos de pesquisa nem anúncio

#### Scenario: Resumo no breakeven não pede troca de página
- **WHEN** a campanha está sem tração e o CPA alvo já está no breakeven
- **THEN** a prioridade é ALTA, o resumo diz para não aumentar o CPA e não contém "estratégia de página"

#### Scenario: Ajuste sozinho não devolve o alerta
- **WHEN** o operador adiou `teste.semTracao` e em seguida registra ajuste de CPA, sem snapshot nem venda nova
- **THEN** o item continua fora da fila ativa

#### Scenario: Leitura seguinte ainda sem tração
- **WHEN** o SOP 5 foi concluído para a campanha, a supressão valia até a próxima leitura, e o snapshot seguinte ainda mostra falta de tração
- **THEN** o item `teste.semTracao` volta a aparecer na fila

