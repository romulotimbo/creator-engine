-- Visão gerencial de Afiliados (openspec: afiliados-visao-gerencial).
-- Idempotente: rodar em banco EXISTENTE **antes** do deploy da app.
--   psql -U romulo_db_user -d personal_db -f prisma/sql/20-afiliados-visao-gerencial.sql
-- Em dev, `prisma db push` já cria estes objetos.
--
-- F2: origem da pausa do produto + histórico de status do produto.
-- F4: SOP com gatilho, passo com campo vinculado, execução ligada à oferta/campanha.
-- Nada é apagado; colunas novas são todas opcionais.

SET search_path TO creator_engine;

-- ── Enums ────────────────────────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE "OrigemPausa" AS ENUM ('MANUAL', 'AUTOMATICA');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ADD VALUE IF NOT EXISTS é idempotente (PG ≥ 12).
ALTER TYPE "CategoriaSop" ADD VALUE IF NOT EXISTS 'AFILIADOS';
ALTER TYPE "TipoBridge" ADD VALUE IF NOT EXISTS 'POPUP_COOKIE';

-- ── F2: ProdutoAfiliado.pausaOrigem + ProdutoStatusLog ───────────────────────
ALTER TABLE "ProdutoAfiliado" ADD COLUMN IF NOT EXISTS "pausaOrigem" "OrigemPausa";

-- Produtos já pausados antes desta mudança: origem desconhecida conta como
-- MANUAL (religar campanha fica bloqueado até reativar a oferta — o lado seguro).
UPDATE "ProdutoAfiliado"
   SET "pausaOrigem" = 'MANUAL'
 WHERE "status" IN ('PAUSADO', 'ARQUIVADO') AND "pausaOrigem" IS NULL;

CREATE TABLE IF NOT EXISTS "ProdutoStatusLog" (
    "id" TEXT NOT NULL,
    "produtoId" TEXT NOT NULL,
    "statusAnterior" "StatusProdutoAfiliado",
    "statusNovo" "StatusProdutoAfiliado" NOT NULL,
    "origem" "OrigemPausa" NOT NULL,
    "motivo" TEXT,
    "data" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProdutoStatusLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ProdutoStatusLog_produtoId_data_idx" ON "ProdutoStatusLog"("produtoId", "data");

DO $$ BEGIN
  ALTER TABLE "ProdutoStatusLog" ADD CONSTRAINT "ProdutoStatusLog_produtoId_fkey"
    FOREIGN KEY ("produtoId") REFERENCES "ProdutoAfiliado"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── F4: SOPs com gatilho ─────────────────────────────────────────────────────
ALTER TABLE "Sop" ADD COLUMN IF NOT EXISTS "gatilho" TEXT;
ALTER TABLE "SopPasso" ADD COLUMN IF NOT EXISTS "campoVinculado" TEXT;

ALTER TABLE "ExecucaoSop" ADD COLUMN IF NOT EXISTS "ofertaDecisaoId" TEXT;
ALTER TABLE "ExecucaoSop" ADD COLUMN IF NOT EXISTS "produtoId" TEXT;
ALTER TABLE "ExecucaoSop" ADD COLUMN IF NOT EXISTS "campanhaId" TEXT;
ALTER TABLE "ExecucaoSop" ADD COLUMN IF NOT EXISTS "versaoSop" TEXT;
ALTER TABLE "ExecucaoSop" ADD COLUMN IF NOT EXISTS "observacoes" JSONB;

CREATE INDEX IF NOT EXISTS "ExecucaoSop_ofertaDecisaoId_idx" ON "ExecucaoSop"("ofertaDecisaoId");
CREATE INDEX IF NOT EXISTS "ExecucaoSop_produtoId_idx" ON "ExecucaoSop"("produtoId");
CREATE INDEX IF NOT EXISTS "ExecucaoSop_campanhaId_idx" ON "ExecucaoSop"("campanhaId");
