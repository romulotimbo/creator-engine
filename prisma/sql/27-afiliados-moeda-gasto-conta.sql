-- Moeda do gasto Ads = conta (openspec: afiliados-gasto-moeda-conta-ads).
-- Idempotente: rodar em banco EXISTENTE depois do deploy da app (a leitura
-- nova já usa currencyCode; este script alinha o dado e expira teto falso).
--   psql -U romulo_db_user -d personal_db -f prisma/sql/27-afiliados-moeda-gasto-conta.sql
--
-- 1) Campanha.moeda passa a ser o currencyCode da conta quando diverge
--    (R$ / REAL equivalem a BRL; o valor gravado fica o código da conta).
-- 2) Expira ItemFila ABERTO/ADIADO de teste.tetoComissao e
--    teste.alertaFaixaAlta das campanhas TESTANDO em conta BRL.
--    APLICADO / DISPENSADO / EXPIRADO ficam. A reavaliação roda na app.

SET search_path TO creator_engine;

UPDATE "Campanha" c
   SET "moeda" = ct."currencyCode",
       "updatedAt" = CURRENT_TIMESTAMP
  FROM "ContaTrafego" ct
 WHERE c."contaTrafegoId" = ct.id
   AND ct."currencyCode" IS NOT NULL
   AND (
     c.moeda IS NULL
     OR (
       CASE
         WHEN UPPER(TRIM(c.moeda)) IN ('BRL', 'R$', 'REAL') THEN 'BRL'
         WHEN UPPER(TRIM(c.moeda)) IN ('USD', 'US$', 'DOLAR', 'DÓLAR') THEN 'USD'
         ELSE UPPER(TRIM(c.moeda))
       END
     ) <> (
       CASE
         WHEN UPPER(TRIM(ct."currencyCode")) IN ('BRL', 'R$', 'REAL') THEN 'BRL'
         WHEN UPPER(TRIM(ct."currencyCode")) IN ('USD', 'US$', 'DOLAR', 'DÓLAR') THEN 'USD'
         ELSE UPPER(TRIM(ct."currencyCode"))
       END
     )
     OR (
       UPPER(TRIM(ct."currencyCode")) = 'BRL'
       AND UPPER(TRIM(c.moeda)) IN ('R$', 'REAL')
     )
   );

UPDATE "ItemFila" i
   SET "status" = 'EXPIRADO',
       "resolvidoEm" = COALESCE(i."resolvidoEm", CURRENT_TIMESTAMP),
       "updatedAt" = CURRENT_TIMESTAMP
  FROM "Campanha" c
  JOIN "ContaTrafego" ct ON ct.id = c."contaTrafegoId"
 WHERE i."tipoAlvo" = 'CAMPANHA'
   AND i."alvoId" = c.id
   AND i."status" IN ('ABERTO', 'ADIADO')
   AND i."regra" IN ('teste.tetoComissao', 'teste.alertaFaixaAlta')
   AND c.status = 'TESTANDO'
   AND UPPER(TRIM(ct."currencyCode")) IN ('BRL', 'R$', 'REAL');
