-- Diagnóstico ANTES de rodar 24-gasto-acumulado-manual.sql (somente leitura).
-- openspec: afiliados-gasto-acumulado-manual.
--   psql -U romulo_db_user -d personal_db -f prisma/sql/24a-diagnostico-gasto-acumulado.sql
--
-- Lista cada campanha com snapshots e diz se o backfill vai converter o gasto
-- dela de "acumulado" para "gasto do período":
--   CONVERTE  → série de gasto nunca diminui (cara de acumulado da ficha/CSV)
--   MANTEM    → série diminui em algum dia (cara de gasto diário da ingestão)
--   JA_FEITO  → já tem gastoAcumulado preenchido (nada a fazer)
-- Confira as campanhas MANTEM: se alguma for de entrada manual com um valor
-- digitado errado, corrija o valor na ficha antes do backfill.

SET search_path TO creator_engine;

WITH serie AS (
  SELECT
    s."campanhaId",
    s."dataSnapshot",
    s.gasto,
    -- via jsonb: funciona antes da migração, quando a coluna ainda não existe
    to_jsonb(s) ->> 'gastoAcumulado' AS "gastoAcumulado",
    LAG(s.gasto) OVER (PARTITION BY s."campanhaId" ORDER BY s."dataSnapshot") AS gasto_anterior
  FROM "CampanhaSnapshot" s
)
SELECT
  c."nomeCampanhaGoogleAds"                              AS campanha,
  COUNT(*)                                               AS snapshots,
  MIN(serie."dataSnapshot")                              AS primeira,
  MAX(serie."dataSnapshot")                              AS ultima,
  SUM(serie.gasto)                                       AS soma_atual,
  (ARRAY_AGG(serie.gasto ORDER BY serie."dataSnapshot" DESC))[1] AS gasto_ultima_data,
  COUNT(*) FILTER (WHERE serie.gasto < serie.gasto_anterior)     AS quedas,
  CASE
    WHEN COUNT(serie."gastoAcumulado") > 0 THEN 'JA_FEITO'
    WHEN COUNT(*) FILTER (WHERE serie.gasto < serie.gasto_anterior) = 0 THEN 'CONVERTE'
    ELSE 'MANTEM'
  END                                                    AS backfill
FROM serie
JOIN "Campanha" c ON c.id = serie."campanhaId"
GROUP BY c.id, c."nomeCampanhaGoogleAds"
ORDER BY backfill, c."nomeCampanhaGoogleAds";
