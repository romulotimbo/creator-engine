# sops-gatilho Specification

## Purpose
SOPs ligados ao ciclo de afiliados: gatilho (fase, regra da Fila, evento, rotina), passo com campo vinculado à oferta, execução versionada e rotinas no Painel.
## Requirements
### Requirement: Gatilho do SOP
`Sop.gatilho` SHALL aceitar lista separada por vírgula de `fase:<Fase>`, `regra:<id ou prefixo>`, `evento:CAMPANHA_NOVA` e `rotina:DIARIA|SEMANAL|MENSAL`. Para `regra:`, o prefixo mais longo que casar com a regra do item SHALL vencer. `evento:CAMPANHA_NOVA` SHALL recomendar só quando a fase é Aprovada ou Teste. SOP é recomendação e NÃO SHALL bloquear mudança de fase.

#### Scenario: Item da Fila com SOP
- **WHEN** existe item aberto `teste.semTracao` e um SOP com `regra:teste.semTracao`
- **THEN** o item na Fila mostra o link para esse SOP na ficha da oferta

#### Scenario: Campanha nova só recomenda em Aprovada ou Teste
- **WHEN** a oferta está em Garimpo e o SOP tem `evento:CAMPANHA_NOVA`
- **THEN** esse SOP não aparece como recomendado para a oferta

### Requirement: Passo com campo vinculado
Passo com `campoVinculado` SHALL mostrar o valor atual da oferta e gravar nele pela rota de edição existente; o passo conta como concluído quando o campo está preenchido. Passo sem campo SHALL ser checkbox manual com observação opcional.

#### Scenario: Gravar CPC pelo SOP
- **WHEN** o operador grava o CPC médio no passo do SOP 2
- **THEN** `OfertaDecisao.cpcMedioEsperado` é atualizado e o passo fica concluído

### Requirement: Execução ligada à oferta e à versão
`ExecucaoSop` SHALL guardar `ofertaDecisaoId`/`produtoId`/`campanhaId`, a versão do SOP seguida e observações por passo. Quando a execução parte de um item da Fila com `tipoAlvo = CAMPANHA`, o sistema SHALL gravar `campanhaId` igual ao `alvoId` desse item. Execução só `em_andamento` NÃO SHALL suprimir o item da Fila.

#### Scenario: SOP revisado depois
- **WHEN** o SOP passa de 2.0.0 para 2.1.0 após uma execução
- **THEN** a execução antiga continua mostrando v2.0.0

#### Scenario: SOP 9 da Melara grava a campanha
- **WHEN** o operador conclui o SOP recomendado a partir do item de fila da campanha `Melara-smartadv-jp-dec-2026-LP1`
- **THEN** a `ExecucaoSop` fica com `campanhaId` dessa campanha

### Requirement: Rotinas no Painel
SOP com gatilho `rotina:` SHALL aparecer no Painel como vencido quando não há execução concluída desde o início do dia (DIARIA), da semana (SEMANAL, segunda) ou do mês (MENSAL), em UTC. A seção Rotina Diária SHALL listar o checklist dos passos da `rotina:DIARIA` (execução do dia, reusando `ExecucaoSop`). `rotina:SEMANAL` e `rotina:MENSAL` SHALL aparecer só como badge compacto (verde OK ou âmbar se vencida), com link para `/sops`.

#### Scenario: Rotina semanal
- **WHEN** a última execução concluída da rotina semanal foi na semana anterior
- **THEN** o badge Semanal fica âmbar e a lista de passos semanais não abre no Painel

#### Scenario: Checklist diário
- **WHEN** a rotina diária está vencida
- **THEN** o Painel mostra os passos da rotina diária para marcar, e o badge Semanal/Mensal permanece no canto

### Requirement: SOP de afiliado não pede persona
Executar um SOP com categoria `AFILIADOS` SHALL NOT pedir persona, nem na biblioteca `/sops` nem na ficha da oferta, e SHALL gravar `personaUsada` nulo. SOP de outra categoria SHALL continuar oferecendo a persona. A coluna `personaUsada` SHALL permanecer. Execução já gravada com slug SHALL continuar exibindo esse slug.

#### Scenario: Executar SOP de afiliado na biblioteca
- **WHEN** o operador executa em `/sops` um SOP da categoria Afiliados
- **THEN** o modal não mostra seletor de persona e a execução fica com `personaUsada` nulo

#### Scenario: SOP de onboarding ainda pede persona
- **WHEN** o operador executa em `/sops` um SOP de categoria Onboarding
- **THEN** o modal oferece a persona e grava o slug escolhido

#### Scenario: Execução antiga conserva o slug
- **WHEN** uma execução de SOP de afiliado já tem `personaUsada` preenchido
- **THEN** o histórico mostra esse slug

### Requirement: SOP concluído suprime o alerta até a próxima leitura
Quando o operador conclui o SOP recomendado para a regra de um `ItemFila` de campanha, o sistema SHALL tirar esse item da fila ativa com o mesmo efeito do Adiar de campanha: silêncio até a próxima leitura de gasto ou venda, sem tratar a conclusão como Dispensar. A conclusão SHALL gravar `ExecucaoSop`. Se a leitura seguinte ainda encontrar a condição verdadeira, o item SHALL voltar a `ABERTO`. Se a condição for falsa, o item SHALL ficar `EXPIRADO`. Concluir SOP que não é o recomendado daquela regra NÃO SHALL suprimir o item.

#### Scenario: SOP 5 concluído some até o próximo snapshot
- **WHEN** existe item `ABERTO` `teste.semTracao` e o operador conclui o SOP `5. Destravar campanha (sem tração)` nessa campanha
- **THEN** o item sai da fila ativa e permanece fora até a próxima leitura de gasto ou venda

#### Scenario: SOP em andamento não cala a fila
- **WHEN** a execução do SOP recomendado está `em_andamento`
- **THEN** o item `ABERTO` continua na fila ativa

