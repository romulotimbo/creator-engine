-- Painel · Hoje + ingestão AdLoop (openspec: afiliados-painel-hoje-e-ingestao-adloop).
-- Idempotente: rodar em banco EXISTENTE **antes** do deploy da app.
--   psql -U romulo_db_user -d personal_db -f prisma/sql/26-afiliados-painel-hoje-adloop.sql
-- Em dev, `prisma db push` cria o schema; este script ainda expira os itens da regra antiga.
--
-- Schema: nomeCurto, moeda/fuso da conta, identidade/entrega Ads, AdsSyncRun,
-- AdsChangeEvent, TaxaCambioPtax. Depois expira ItemFila ABERTO/ADIADO de
-- teste.tetoComissao e teste.alertaFaixaAlta. APLICADO/DISPENSADO ficam.
-- A reavaliação das campanhas TESTANDO roda na app (primeira leitura da Fila/Painel).

SET search_path TO creator_engine;

-- ── Enum StatusColeta.PARCIAL ────────────────────────────────────────────────
ALTER TYPE "StatusColeta" ADD VALUE IF NOT EXISTS 'PARCIAL';

-- ── Colunas novas ────────────────────────────────────────────────────────────
ALTER TABLE "OfertaDecisao" ADD COLUMN IF NOT EXISTS "nomeCurto" TEXT;
ALTER TABLE "ProdutoAfiliado" ADD COLUMN IF NOT EXISTS "nomeCurto" TEXT;

ALTER TABLE "ContaTrafego" ADD COLUMN IF NOT EXISTS "currencyCode" TEXT;
ALTER TABLE "ContaTrafego" ADD COLUMN IF NOT EXISTS "timeZone" TEXT;

ALTER TABLE "Campanha" ADD COLUMN IF NOT EXISTS "googleAdsCampaignId" TEXT;
ALTER TABLE "Campanha" ADD COLUMN IF NOT EXISTS "adsCampaignStatus" TEXT;
ALTER TABLE "Campanha" ADD COLUMN IF NOT EXISTS "adsPrimaryStatus" TEXT;
ALTER TABLE "Campanha" ADD COLUMN IF NOT EXISTS "adsPrimaryStatusReasons" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "Campanha" ADD COLUMN IF NOT EXISTS "adsAdCompliance" JSONB;
ALTER TABLE "Campanha" ADD COLUMN IF NOT EXISTS "adsSearchTermsAudit" JSONB;
ALTER TABLE "Campanha" ADD COLUMN IF NOT EXISTS "adsBudgetObservado" DECIMAL(10,2);
ALTER TABLE "Campanha" ADD COLUMN IF NOT EXISTS "adsTargetCpaObservado" DECIMAL(10,2);

CREATE UNIQUE INDEX IF NOT EXISTS "Campanha_contaTrafegoId_googleAdsCampaignId_key"
  ON "Campanha" ("contaTrafegoId", "googleAdsCampaignId");
CREATE INDEX IF NOT EXISTS "Campanha_googleAdsCampaignId_idx"
  ON "Campanha" ("googleAdsCampaignId");

-- ── AdsSyncRun ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "AdsSyncRun" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "capturedAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "resourcesCollected" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "syncDurationMs" INTEGER,
    "contasOk" INTEGER NOT NULL DEFAULT 0,
    "contasFalha" INTEGER NOT NULL DEFAULT 0,
    "snapshotsUpsertados" INTEGER NOT NULL DEFAULT 0,
    "materializados" INTEGER NOT NULL DEFAULT 0,
    "naoReconciliados" INTEGER NOT NULL DEFAULT 0,
    "changesNovos" INTEGER NOT NULL DEFAULT 0,
    "contas" JSONB,
    "errors" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdsSyncRun_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "AdsSyncRun_runId_key" ON "AdsSyncRun" ("runId");

-- ── AdsChangeEvent ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "AdsChangeEvent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "campanhaId" TEXT,
    "customerId" TEXT NOT NULL,
    "googleAdsCampaignId" TEXT,
    "changedAt" TIMESTAMP(3) NOT NULL,
    "resourceType" TEXT,
    "operation" TEXT,
    "changedFields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "oldValue" TEXT,
    "newValue" TEXT,
    "clientType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AdsChangeEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "AdsChangeEvent_eventId_key" ON "AdsChangeEvent" ("eventId");
CREATE INDEX IF NOT EXISTS "AdsChangeEvent_campanhaId_changedAt_idx" ON "AdsChangeEvent" ("campanhaId", "changedAt");
CREATE INDEX IF NOT EXISTS "AdsChangeEvent_customerId_googleAdsCampaignId_idx" ON "AdsChangeEvent" ("customerId", "googleAdsCampaignId");

DO $$ BEGIN
  ALTER TABLE "AdsChangeEvent" ADD CONSTRAINT "AdsChangeEvent_campanhaId_fkey"
    FOREIGN KEY ("campanhaId") REFERENCES "Campanha"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ── TaxaCambioPtax ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "TaxaCambioPtax" (
    "id" TEXT NOT NULL,
    "data" DATE NOT NULL,
    "ptaxVenda" DECIMAL(12,6) NOT NULL,
    "fonte" TEXT NOT NULL DEFAULT 'BCB',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaxaCambioPtax_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "TaxaCambioPtax_data_key" ON "TaxaCambioPtax" ("data");

-- ── Expirar itens da regra antiga de teto / faixa alta ───────────────────────
UPDATE "ItemFila"
   SET "status" = 'EXPIRADO',
       "resolvidoEm" = COALESCE("resolvidoEm", CURRENT_TIMESTAMP),
       "updatedAt" = CURRENT_TIMESTAMP
 WHERE "status" IN ('ABERTO', 'ADIADO')
   AND "regra" IN ('teste.tetoComissao', 'teste.alertaFaixaAlta');
