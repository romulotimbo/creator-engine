-- Gasto acumulado informado (openspec: afiliados-gasto-acumulado-manual).
-- Idempotente: rodar em banco EXISTENTE **antes** do deploy da app, depois de
-- conferir o diagnóstico (24a-diagnostico-gasto-acumulado.sql).
--   psql -U romulo_db_user -d personal_db -f prisma/sql/24a-diagnostico-gasto-acumulado.sql
--   psql -U romulo_db_user -d personal_db -f prisma/sql/24-gasto-acumulado-manual.sql
-- Em dev, `prisma db push` cria a coluna; o backfill abaixo vale para dev também.
--
-- Antes: a ficha e o CSV gravavam o ACUMULADO em "gasto", e o rollup da
-- campanha somava tudo (100 + 250 = 350). Agora "gasto" é sempre o gasto do
-- período e o acumulado digitado fica em "gastoAcumulado".

SET search_path TO creator_engine;

ALTER TABLE "CampanhaSnapshot" ADD COLUMN IF NOT EXISTS "gastoAcumulado" DECIMAL(14,2);

BEGIN;

-- 1. Backfill: só campanhas cuja série de gasto nunca diminui (acumulado) e que
--    ainda não têm nenhum gastoAcumulado (não foram tocadas pela app nova).
WITH alvo AS (
  SELECT x."campanhaId"
  FROM (
    SELECT
      s."campanhaId",
      s.gasto,
      s."gastoAcumulado",
      LAG(s.gasto) OVER (PARTITION BY s."campanhaId" ORDER BY s."dataSnapshot") AS gasto_anterior
    FROM "CampanhaSnapshot" s
  ) x
  GROUP BY x."campanhaId"
  HAVING COUNT(x."gastoAcumulado") = 0
     AND COUNT(*) FILTER (WHERE x.gasto < x.gasto_anterior) = 0
),
calc AS (
  SELECT
    s.id,
    s.gasto AS acumulado,
    s.gasto - COALESCE(
      LAG(s.gasto) OVER (PARTITION BY s."campanhaId" ORDER BY s."dataSnapshot"),
      0
    ) AS delta
  FROM "CampanhaSnapshot" s
  JOIN alvo a ON a."campanhaId" = s."campanhaId"
  WHERE s.gasto IS NOT NULL
)
UPDATE "CampanhaSnapshot" s
SET "gastoAcumulado" = calc.acumulado,
    gasto = calc.delta
FROM calc
WHERE s.id = calc.id;

-- 2. Rollup da campanha (mesma conta de computeCampanhaRollups):
--    gasto = soma dos períodos; receita = comissões APROVADAS; ROI; CPA por venda.
WITH g AS (
  SELECT "campanhaId", SUM(COALESCE(gasto, 0)) AS gasto
  FROM "CampanhaSnapshot"
  GROUP BY "campanhaId"
),
v AS (
  SELECT "campanhaId", SUM("valorComissao") AS receita, COUNT(*) AS vendas
  FROM "VendaAfiliado"
  WHERE status = 'APROVADA' AND "campanhaId" IS NOT NULL
  GROUP BY "campanhaId"
)
UPDATE "Campanha" c
SET "gastoTotalAcumulado" = g.gasto,
    "receitaConfirmadaAcumulada" = COALESCE(v.receita, 0),
    "roiReal" = CASE WHEN g.gasto > 0 THEN (COALESCE(v.receita, 0) - g.gasto) / g.gasto ELSE NULL END,
    "cpaReal" = CASE WHEN COALESCE(v.vendas, 0) > 0 THEN g.gasto / v.vendas ELSE NULL END
FROM g
LEFT JOIN v ON v."campanhaId" = g."campanhaId"
WHERE c.id = g."campanhaId";

-- 3. Rollup do produto (mesma conta de computeProdutoRollups): gasto = soma do
--    gasto total das campanhas; receita/conversões do snapshot mais recente.
WITH latest AS (
  SELECT DISTINCT ON (s."campanhaId")
    s."campanhaId", s."receitaConfirmada", s.conversoes
  FROM "CampanhaSnapshot" s
  ORDER BY s."campanhaId", s."dataSnapshot" DESC
),
por_produto AS (
  SELECT
    c."produtoId",
    SUM(COALESCE(s.gasto, 0)) AS gasto
  FROM "Campanha" c
  JOIN "CampanhaSnapshot" s ON s."campanhaId" = c.id
  GROUP BY c."produtoId"
),
ref AS (
  SELECT c."produtoId",
         SUM(COALESCE(l."receitaConfirmada", 0)) AS receita,
         SUM(COALESCE(l.conversoes, 0)) AS conversoes
  FROM "Campanha" c
  JOIN latest l ON l."campanhaId" = c.id
  GROUP BY c."produtoId"
)
UPDATE "ProdutoAfiliado" p
SET "gastoTotalAcumulado" = pp.gasto,
    "receitaConfirmadaAcumulada" = r.receita,
    "roiReal" = CASE WHEN pp.gasto > 0 THEN (r.receita - pp.gasto) / pp.gasto ELSE NULL END,
    "cpaReal" = CASE WHEN r.conversoes > 0 THEN pp.gasto / r.conversoes ELSE NULL END
FROM por_produto pp
JOIN ref r ON r."produtoId" = pp."produtoId"
WHERE p.id = pp."produtoId";

COMMIT;
