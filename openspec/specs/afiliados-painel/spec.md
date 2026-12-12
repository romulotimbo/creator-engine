# afiliados-painel Specification

## Purpose
Painel gerencial do módulo Afiliados (`/afiliados`): retorno do período com ROI confirmado × projetado, ofertas ativas com a Fila, novas ofertas, rotinas e saúde dos dados.
## Requirements
### Requirement: Painel gerencial como home do módulo
`/afiliados` SHALL abrir no Painel, com blocos nesta ordem: Retorno do período, Ofertas ativas (com itens abertos da Fila e ações), Novas ofertas, Rotinas e Saúde dos dados. Períodos: 7d, 30d, mês corrente (padrão) e 90d.

#### Scenario: Operador abre o módulo
- **WHEN** o operador acessa `/afiliados`
- **THEN** vê o retorno do mês corrente antes de qualquer lista de contas ou ofertas

### Requirement: Novas ofertas no Painel
O bloco de novas ofertas SHALL listar no máximo 8 ofertas em fase Garimpo, Análise ou Aprovada. Revisão com `nextReviewAt` no passado ou no instante atual SHALL vir antes. `nextReviewAt` ausente NÃO SHALL contar como revisão vencida. Dentro de cada faixa, a ordem SHALL ser o score, do maior para o menor.

#### Scenario: Aprovada entra no bloco e o corte é oito
- **WHEN** há mais de 8 ofertas em Garimpo, Análise ou Aprovada
- **THEN** o Painel mostra 8, com as de revisão vencida na frente

#### Scenario: Sem data de revisão não é vencida
- **WHEN** uma oferta em Garimpo não tem `nextReviewAt` e outra em Análise tem revisão vencida e score menor
- **THEN** a de revisão vencida aparece primeiro

### Requirement: ROI confirmado e projetado lado a lado
O Painel SHALL exibir ROI confirmado = (comissão APROVADA − gasto) / gasto e ROI projetado = (APROVADA + PENDENTE × taxa − gasto) / gasto, no total e separado por campanhas em teste e em escala. A taxa SHALL ser a aprovação por `plataformaAfil` nos últimos 90 dias sobre vendas resolvidas; com menos vendas resolvidas que `afiliados.taxaAprovacaoAmostraMin`, SHALL usar `afiliados.taxaAprovacaoPadrao`. Regras da Fila NÃO SHALL usar o ROI projetado.

#### Scenario: Plataforma sem histórico
- **WHEN** a plataforma tem 4 vendas resolvidas em 90 dias e o mínimo é 20
- **THEN** o projetado usa a taxa padrão (0,8) e o Painel informa que a taxa é padrão

### Requirement: Saúde dos dados
O Painel SHALL listar: linhas não-reconciliadas pendentes, campanha pausada/encerrada com gasto após o dia seguinte à pausa (divergência de gasto), campanha no ar sem snapshot há 2 dias, vendas PENDENTE há mais de 30 dias e vendas sem campanha.

#### Scenario: Campanha pausada continua gastando
- **WHEN** uma campanha foi pausada no dia D e tem snapshot com gasto > 0 em D+2
- **THEN** o Painel mostra a divergência de gasto apontando a campanha
