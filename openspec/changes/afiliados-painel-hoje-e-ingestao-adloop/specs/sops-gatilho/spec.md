## MODIFIED Requirements

### Requirement: Rotinas no Painel
SOP com gatilho `rotina:` SHALL aparecer no Painel como vencido quando não há execução concluída desde o início do dia (DIARIA), da semana (SEMANAL, segunda) ou do mês (MENSAL), em UTC. A seção Rotina Diária SHALL listar o checklist dos passos da `rotina:DIARIA` (execução do dia, reusando `ExecucaoSop`). `rotina:SEMANAL` e `rotina:MENSAL` SHALL aparecer só como badge compacto (verde OK ou âmbar se vencida), com link para `/sops`.

#### Scenario: Rotina semanal
- **WHEN** a última execução concluída da rotina semanal foi na semana anterior
- **THEN** o badge Semanal fica âmbar e a lista de passos semanais não abre no Painel

#### Scenario: Checklist diário
- **WHEN** a rotina diária está vencida
- **THEN** o Painel mostra os passos da rotina diária para marcar, e o badge Semanal/Mensal permanece no canto
