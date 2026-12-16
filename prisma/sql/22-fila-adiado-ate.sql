-- Adiar na fila de decisão (openspec: afiliados-fila-adiar).
-- Idempotente: rodar em banco EXISTENTE **antes** do deploy da app.
--   psql -U romulo_db_user -d personal_db -f prisma/sql/22-fila-adiado-ate.sql
-- Em dev, `prisma db push` já cria a coluna.
-- Sem backfill: ItemFila ADIADO com adiadoAte nulo desperta na próxima leitura.

SET search_path TO creator_engine;

ALTER TABLE "ItemFila" ADD COLUMN IF NOT EXISTS "adiadoAte" TIMESTAMP(3);
