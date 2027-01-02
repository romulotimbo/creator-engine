-- Fila: alerta só com condição verdadeira (openspec: afiliados-fila-alerta-condicao).
-- Idempotente: rodar em banco EXISTENTE **antes** do deploy da app.
--   psql -U romulo_db_user -d personal_db -f prisma/sql/28-afiliados-fila-alerta-condicao.sql
-- Em dev, `prisma db push` já cria as colunas.
--
-- 1) Cursor de leitura e fim de episódio em ItemFila.
-- 2) ADIADO de campanha passa a oculto até a próxima leitura (cursor = leitura vigente).
-- 3) Expira teste.tetoComissao ABERTO/ADIADO quando a campanha já tem venda APROVADA/PENDENTE.

SET search_path TO creator_engine;

ALTER TABLE "ItemFila" ADD COLUMN IF NOT EXISTS "leituraCursor" TIMESTAMP(3);
ALTER TABLE "ItemFila" ADD COLUMN IF NOT EXISTS "episodioEncerradoEm" TIMESTAMP(3);

UPDATE "ItemFila" i
   SET "leituraCursor" = GREATEST(
         (SELECT MAX(s."updatedAt") FROM "CampanhaSnapshot" s WHERE s."campanhaId" = i."alvoId"),
         (SELECT MAX(v."updatedAt") FROM "VendaAfiliado" v WHERE v."campanhaId" = i."alvoId")
       ),
       "adiadoAte" = NULL
 WHERE i.status = 'ADIADO'
   AND i."tipoAlvo" = 'CAMPANHA';

UPDATE "ItemFila" i
   SET status = 'EXPIRADO',
       "resolvidoEm" = COALESCE(i."resolvidoEm", NOW())
 WHERE i.regra = 'teste.tetoComissao'
   AND i."tipoAlvo" = 'CAMPANHA'
   AND i.status IN ('ABERTO', 'ADIADO')
   AND EXISTS (
     SELECT 1
       FROM "VendaAfiliado" v
      WHERE v."campanhaId" = i."alvoId"
        AND v.status IN ('APROVADA', 'PENDENTE')
   );
