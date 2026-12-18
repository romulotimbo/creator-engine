## Why

Na ficha da campanha (`/afiliados/campanhas/[id]`) o operador grava o **gasto acumulado até a data** — o formulário e a spec `campanha-ficha` dizem isso. Mas o rollup da campanha (`computeCampanhaRollups`) **soma todos os snapshots**, porque foi desenhado para a ingestão automática, que grava gasto **diário**. Resultado: quem informa 100 em 01/12 e 250 em 15/12 vê gasto total 350 em vez de 250, e o erro contamina ROI, CPA, regras de teste/reteste (teto de gasto) e a Oferta, que soma `Campanha.gastoTotalAcumulado`.

## What Changes

- O valor digitado na ficha (e o do import CSV, que a spec já define como acumulado) passa a ser guardado como **acumulado informado** em uma coluna nova do `CampanhaSnapshot`; o campo `gasto` continua sendo o **gasto do período** (delta desde a leitura anterior), derivado na escrita.
- Com isso o gasto total da campanha = valor informado na data mais recente, e todos os leitores que somam `gasto` por período (Painel, mensuração mensal, gasto após pausa, segmentos) continuam corretos sem mudança.
- Gravar um acumulado menor que o da data anterior (ou maior que o da data seguinte) é rejeitado com 422 — o acumulado não pode diminuir.
- Regravar ou inserir uma data no meio do histórico recalcula o delta da leitura seguinte.
- Rollup do produto deixa de usar "gasto do snapshot mais recente de cada campanha" e passa a somar o gasto total de cada campanha (mesmo número para entrada manual; corrige o caso de ingestão diária).
- Leitores que usavam `snapshots[0].gasto` como "gasto total" passam a usar o acumulado da campanha.
- Histórico de snapshots na ficha mostra as duas colunas: acumulado informado e gasto do período.
- **Índices do experimento — palavras-chave em sanfona:** a lista de palavras-chave do bloco "Índices do experimento" (ficha da campanha) passa a poder ser recolhida e expandida. O cabeçalho recolhido mostra a contagem e um resumo (ativas, pausadas, negativadas), o formulário "Adicionar" continua visível, e a escolha fica lembrada por campanha. Facilita a leitura quando a oferta acumula muitas palavras-chave.
- Backfill dos snapshots manuais existentes (hoje com valor acumulado em `gasto`) via SQL idempotente.

## Capabilities

### New Capabilities

_(nenhuma)_

### Modified Capabilities

- `campanha-ficha`: "Gasto manual via snapshot" — o valor informado é acumulado e vira o gasto total da campanha; validação de monotonicidade; delta derivado. "Histórico de snapshots na ficha" — exibe acumulado e gasto do período. Novo requisito "Palavras-chave recolhíveis nos Índices do experimento" (sanfona).
- `campanha-afiliado`: "CampanhaSnapshot append-only por data" e "Import CSV de performance escopado ao produto" — CSV grava acumulado + delta; "Rollups automáticos no ProdutoAfiliado" — gasto do produto = soma do gasto total de cada campanha; "Alerta de orçamento estourado" — usa o gasto total da campanha, não o do último snapshot.

## Impact

- **Schema:** `CampanhaSnapshot.gastoAcumulado Decimal? @db.Decimal(14,2)` (nullable; nulo nas linhas da ingestão automática). SQL prod novo em `prisma/sql/` (coluna + backfill), rodar no VPS antes do merge na `main`.
- **Código:** `src/lib/afiliados/snapshot.ts` (`upsertCampanhaGastoSnapshot`), `src/lib/afiliados/rollups.ts` (`computeProdutoRollups`), `src/app/api/afiliados/produtos/[id]/campanhas/import-csv/route.ts`, `src/app/api/afiliados/campanhas/[id]/snapshots/route.ts` (422 de monotonicidade), ficha `src/app/(dashboard)/afiliados/campanhas/[id]/` (página + `CampanhaFichaClient.tsx`), `src/app/(dashboard)/afiliados/produtos/page.tsx` e `src/app/api/produtos-afiliados/route.ts` (leem `snapshots[0].gasto`).
- **UI dos índices:** `src/components/afiliados/campanha-indices-panel.tsx` (bloco Palavras-chave) e CSS do cabeçalho da sanfona em `src/app/globals.css`. Sem mudança de API ou schema.
- **Testes:** `snapshot.test.ts`, `rollups.test.ts` e os que montam fixtures de snapshot.
- **Não muda:** ingestão automática (`/api/afiliados/ingestao`) continua gravando gasto diário em `gasto`, sem `gastoAcumulado`.
