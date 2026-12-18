## Why

O item "campanha no ar sem métrica há 2+ dias" da Saúde dos dados existe para provocar a revisão da campanha, mas hoje só some quando chega uma linha nova de `CampanhaSnapshot`. Dois casos deixam o alerta aceso depois que o operador já revisou:

- o operador conferiu no Google Ads e nada mudou (gasto, impressões e cliques iguais à última leitura) — não há como registrar isso;
- o operador lançou métricas nos índices da campanha (palavra-chave, dispositivo, local, público) — essa escrita vai para `IndiceCampanhaLinha` e o alerta não a enxerga (caso real: Hume Health, último registro 15/12 mesmo com impressões lançadas nos índices).

## What Changes

- Nova ação **"Sem alteração"** por campanha no item de Saúde dos dados do Painel: grava o registro diário de hoje (fuso `America/Sao_Paulo`) repetindo o último gasto acumulado — gasto do período `0`, impressões `0`, cliques `0`, conversões `0`. É dado real (a campanha não rodou desde a última leitura), não silenciamento: alimenta as regras como dia sem entrega.
- Nova rota `POST /api/afiliados/campanhas/[id]/snapshots/sem-alteracao`. Recusa (409) se já houver registro na data; nunca sobrescreve uma leitura existente.
- O alerta "sem métrica há 2+ dias" passa a considerar a **atividade mais recente** da campanha: o maior entre a data do último `CampanhaSnapshot` e o dia da última `IndiceCampanhaLinha` (`capturadaEm`) de qualquer índice da campanha. O texto da lista mostra a data e de onde ela veio (registro diário ou índice).
- Linhas de índice contam **só** para a Saúde dos dados; as regras de teste/escala continuam lendo apenas `CampanhaSnapshot`.

## Capabilities

### New Capabilities
<!-- nenhuma -->

### Modified Capabilities
- `afiliados-painel`: a Saúde dos dados passa a usar a atividade mais recente (registro diário ou linha de índice) e ganha a ação "Sem alteração" por campanha.

## Impact

- `src/lib/afiliados/painel.ts` — `snapshotAtrasado` recebe a atividade mais recente; o loader busca também a última linha de índice por campanha; tipo `saude.snapshotsAtrasados` ganha a origem da data.
- `src/lib/afiliados/snapshot.ts` — nova função de escrita "sem alteração" (reusa `planejarGastoAcumulado`, rollups e `avaliarRegrasCampanha`).
- `src/app/api/afiliados/campanhas/[id]/snapshots/sem-alteracao/route.ts` — rota nova (sessão; sem token M2M, sem router Traefik novo).
- `src/app/(dashboard)/afiliados/page.tsx` + componente cliente do botão.
- Testes Vitest em `painel.test.ts` e `snapshot` / `gasto-acumulado`.
- Sem mudança de schema, sem SQL de produção.
