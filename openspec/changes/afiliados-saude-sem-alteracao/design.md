## Context

A Saúde dos dados do Painel (`src/lib/afiliados/painel.ts`) marca a campanha `TESTANDO`/`ESCALANDO` cujo último `CampanhaSnapshot` tem data anterior a `início do dia UTC de hoje − 2 dias` (`snapshotAtrasado`). A data vem de `campanhaSnapshot.groupBy({ _max: dataSnapshot })`, sem olhar o conteúdo da linha.

Hoje há três origens de `CampanhaSnapshot`: ingestão automática (`gasto` = gasto do dia, `gastoAcumulado` null, dia sem métrica materializado como zero), import CSV e o lançamento manual de gasto acumulado na ficha (`upsertCampanhaGastoSnapshot`). Este último só aceita gasto e copia impressões/cliques/conversões da linha anterior.

Os índices da campanha (`IndiceCampanha` → `IndiceCampanhaLinha`, com `capturadaEm` timestamp e origem `MANUAL`/`COLETA`) guardam métricas acumuladas do Ads por palavra-chave/dispositivo/local/público. São a outra forma de o operador registrar que olhou a campanha, mas o alerta não os vê.

## Goals / Non-Goals

**Goals:**
- Permitir registrar, em um clique a partir do alerta, que a campanha não mudou desde a última leitura, gerando um registro diário verdadeiro.
- Fazer o alerta reconhecer lançamentos nos índices como atividade recente.

**Non-Goals:**
- "Revisei, está tudo certo" sem dado (opção 2 da discussão) — fica para depois, se fizer falta.
- Silenciar/adiar o alerta por prazo.
- Botão "Sem alteração" na ficha da campanha (só no Painel nesta change).
- Fazer as regras de teste/escala lerem os índices.
- Corrigir o carry-forward de métricas do lançamento manual de gasto (inconsistência anterior, registrada em Open Questions).

## Decisions

### 1. "Sem alteração" grava zeros, não repete as métricas anteriores
A linha nova recebe `gasto = 0`, `gastoAcumulado = acumulado até ontem`, `impressoes = 0`, `cliques = 0`, `conversoes = 0`; `ctr`, `cvr`, `cpcMedio`, `cpaReal`, `roiReal`, `receitaConfirmada` e `checkoutsCount` ficam null.
**Por quê:** as regras (ex.: `teste.semTracao`, que soma impressões/cliques dos 2 últimos dias) e a ingestão automática tratam as métricas da linha como **do dia**. "Nada mudou no Ads" = zero de entrega no período. Repetir os números da véspera faria uma campanha parada parecer com tração.
**Alternativa descartada:** reusar `upsertCampanhaGastoSnapshot` (copia as métricas da linha anterior) — contradiz a semântica diária acima.

### 2. Acumulado = soma dos gastos anteriores, validado por `planejarGastoAcumulado`
O valor gravado em `gastoAcumulado` é `acumuladoAntes(snaps, hoje)`; o delta sai `0`. Passar por `planejarGastoAcumulado` mantém a validação de não-diminuição e o recálculo da leitura manual seguinte, embora com data = hoje isso não ocorra na prática.

### 3. Data fixa em hoje (`America/Sao_Paulo`) e nunca sobrescreve
A rota não aceita `dataSnapshot`. Se já existe `CampanhaSnapshot` para `(campanhaId, hoje)`, responde **409** sem escrever: já há leitura do dia, então não há o que "repetir" e não se deve zerar dado real da ingestão.
**Alternativa descartada:** permitir data passada para preencher buracos — abre a porta para zerar dias que a ingestão ainda vai trazer.

### 4. Sem coluna de origem nova
A linha "sem alteração" é reconhecível por `gastoAcumulado` não nulo com `gasto = 0` e `impressoes = 0`. Evita mudança de schema e SQL de produção.
**Alternativa descartada:** `CampanhaSnapshot.origem` — útil para auditoria, mas exige `db push` + SQL no VPS para um ganho pequeno agora.

### 5. Efeitos colaterais iguais ao lançamento manual
Após a escrita: `Campanha.dataUltimaAtualizacao` = hoje (se for a data mais recente), `recomputeProdutoRollups`, `recomputeCampanhaRollups` e `avaliarRegrasCampanha`. A lógica fica em `src/lib/afiliados/snapshot.ts` (`registrarSemAlteracao`), ao lado de `upsertCampanhaGastoSnapshot`.

### 6. Atividade mais recente = max(último snapshot, última linha de índice)
O loader do Painel busca, por campanha, a maior `capturadaEm` entre as `IndiceCampanhaLinha` de seus índices (qualquer tipo, qualquer origem). `capturadaEm` é timestamp: converte-se para o dia civil em `America/Sao_Paulo` (`todayInSaoPaulo(capturadaEm)`) antes de comparar com `dataSnapshot` (que já é dia). `snapshotAtrasado` passa a receber essa data combinada; a regra de 2 dias e o fallback por `dataInicio`/`createdAt` não mudam.
O item expõe `ultimaAtividade` e `origemAtividade: "snapshot" | "indice" | null` para a UI mostrar "último: 17/12 (índice)".

### 7. UI
Cada campanha listada no item ganha um botão "Sem alteração" (componente cliente pequeno). Confirmação simples ("Registrar hoje sem alteração para X? Gasto, impressões e cliques do dia = 0."), `POST`, depois `router.refresh()`. Erro 409/422 mostrado inline na linha.

## Risks / Trade-offs

- [Operador clica "Sem alteração" mas a campanha gastou] → zero entra como dado e pode disparar `teste.semTracao`; a confirmação diz explicitamente que o dia fica com zero; se a ingestão trouxer o dia depois, ela sobrescreve a linha (upsert por `(campanhaId, dataSnapshot)`).
- [Linha de índice antiga com `capturadaEm` retroativo] → conta pela data informada, não pela data de criação; é o comportamento esperado (a medida é daquele dia).
- [Consulta extra no Painel] → uma `findMany` em `IndiceCampanha` com `take: 1` na linha mais recente, restrita às campanhas no ar; volume pequeno.

## Migration Plan

Sem schema nem SQL. Deploy normal pela `main`. Rollback = reverter o commit; linhas "sem alteração" já gravadas são snapshots válidos e podem ficar.

## Open Questions

- O lançamento manual de gasto (`upsertCampanhaGastoSnapshot`) copia impressões/cliques da linha anterior, o que conflita com a leitura diária das regras. Fora do escopo; vale uma change própria.
