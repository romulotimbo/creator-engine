-- Foto do leilão Keyword Planner (oferta × geo × dia) e termos.
-- Idempotente: rodar em banco EXISTENTE.
--   psql -U romulo_db_user -d personal_db -f prisma/sql/19-leilao-keyword.sql
-- Em dev, `prisma db push` já cria estes objetos.
-- Não altera colunas de OfertaDecisao. Não é SerieTermo nem IndiceCampanha.

SET search_path TO creator_engine;

CREATE TABLE IF NOT EXISTS "LeilaoKeywordColeta" (
    "id" TEXT NOT NULL,
    "ofertaDecisaoId" TEXT NOT NULL,
    "geo" TEXT NOT NULL,
    "capturadaEm" DATE NOT NULL,
    "moeda" TEXT,
    "languageConstant" TEXT,
    "geoTargetConstant" TEXT,
    "brandBiddingPermitido" BOOLEAN NOT NULL,
    "previsaoDias" INTEGER,
    "previsaoCpcMaxUsado" DECIMAL(10,4),
    "previsaoCliques" DECIMAL(14,4),
    "previsaoCusto" DECIMAL(14,4),
    "previsaoCpcMedio" DECIMAL(10,4),
    "previsaoConversoes" DECIMAL(14,4),
    "previsaoCpaMedio" DECIMAL(14,4),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LeilaoKeywordColeta_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "LeilaoKeywordTermo" (
    "id" TEXT NOT NULL,
    "coletaId" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "volumeMensal" INTEGER,
    "concorrencia" TEXT,
    "indiceConcorrencia" INTEGER,
    "cpcTopoMin" DECIMAL(10,4),
    "cpcTopoMax" DECIMAL(10,4),
    "contemMarca" BOOLEAN NOT NULL DEFAULT false,
    "semente" BOOLEAN NOT NULL DEFAULT false,
    "selecionado" BOOLEAN NOT NULL DEFAULT false,
    "previsaoDias" INTEGER,
    "previsaoCpcMaxUsado" DECIMAL(10,4),
    "previsaoCliques" DECIMAL(14,4),
    "previsaoCusto" DECIMAL(14,4),
    "previsaoCpcMedio" DECIMAL(10,4),
    "previsaoConversoes" DECIMAL(14,4),
    "previsaoCpaMedio" DECIMAL(14,4),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeilaoKeywordTermo_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "LeilaoKeywordColeta_ofertaDecisaoId_geo_capturadaEm_key"
  ON "LeilaoKeywordColeta"("ofertaDecisaoId", "geo", "capturadaEm");

CREATE INDEX IF NOT EXISTS "LeilaoKeywordColeta_ofertaDecisaoId_capturadaEm_idx"
  ON "LeilaoKeywordColeta"("ofertaDecisaoId", "capturadaEm");

CREATE UNIQUE INDEX IF NOT EXISTS "LeilaoKeywordTermo_coletaId_keyword_key"
  ON "LeilaoKeywordTermo"("coletaId", "keyword");

CREATE INDEX IF NOT EXISTS "LeilaoKeywordTermo_coletaId_idx"
  ON "LeilaoKeywordTermo"("coletaId");

DO $$ BEGIN
  ALTER TABLE "LeilaoKeywordColeta" ADD CONSTRAINT "LeilaoKeywordColeta_ofertaDecisaoId_fkey"
    FOREIGN KEY ("ofertaDecisaoId") REFERENCES "OfertaDecisao"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LeilaoKeywordTermo" ADD CONSTRAINT "LeilaoKeywordTermo_coletaId_fkey"
    FOREIGN KEY ("coletaId") REFERENCES "LeilaoKeywordColeta"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
