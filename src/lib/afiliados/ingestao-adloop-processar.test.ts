import { describe, it, expect } from "vitest"
import type { PrismaClient } from "@prisma/client"
import { processarAdloopSnapshot } from "./ingestao-adloop-processar"
import { parseAdloopSnapshot } from "./ingestao-adloop"
import fixture from "./fixtures/adloop-snapshot-1.0.0.json"

type Snap = {
  id: string
  campanhaId: string
  dataSnapshot: Date
  gasto: number | null
  checkoutsCount: number | null
  [k: string]: unknown
}

function dateKey(d: Date) {
  return d.toISOString().slice(0, 10)
}

function payload() {
  const parsed = parseAdloopSnapshot(fixture)
  if (!parsed.ok) throw new Error(parsed.error)
  return parsed.payload
}

function makeFakeDb() {
  const contas = [
    { id: "conta-usd", googleAdsCustomerId: "8424308084", currencyCode: null as string | null, timeZone: null as string | null },
    { id: "conta-brl", googleAdsCustomerId: "8983053415", currencyCode: null as string | null, timeZone: null as string | null },
  ]
  const campanhas = [
    {
      id: "camp-a",
      contaTrafegoId: "conta-usd",
      nomeCampanhaGoogleAds: "Campanha A",
      googleAdsCampaignId: null as string | null,
      moeda: null as string | null,
      status: "PAUSADO",
      produtoId: "prod1",
      gastoTotalAcumulado: null as number | null,
      adsAdCompliance: null as unknown,
      adsPrimaryStatus: null as string | null,
      produto: { comissaoValor: 177.41 },
    },
    {
      id: "camp-lim",
      contaTrafegoId: "conta-usd",
      nomeCampanhaGoogleAds: "Campanha Limitada",
      googleAdsCampaignId: null as string | null,
      moeda: "USD" as string | null,
      status: "PAUSADO",
      produtoId: "prod1",
      gastoTotalAcumulado: null as number | null,
      adsAdCompliance: null as unknown,
      adsPrimaryStatus: null as string | null,
      produto: { comissaoValor: 90 },
    },
    {
      id: "camp-to",
      contaTrafegoId: "conta-brl",
      nomeCampanhaGoogleAds: "Campanha Timeout",
      googleAdsCampaignId: "30000000001",
      moeda: "USD" as string | null,
      status: "PAUSADO",
      produtoId: "prod1",
      gastoTotalAcumulado: 10 as number | null,
      adsAdCompliance: null as unknown,
      adsPrimaryStatus: null as string | null,
      produto: { comissaoValor: 50 },
    },
  ]
  const snaps: Snap[] = [
    {
      id: "old-to",
      campanhaId: "camp-to",
      dataSnapshot: new Date("2026-12-18T00:00:00Z"),
      gasto: 10,
      checkoutsCount: 1,
    },
  ]
  const naoReconciliados: Array<Record<string, unknown>> = []
  const changes: Array<Record<string, unknown>> = []
  const runs: Array<Record<string, unknown>> = []
  const coletas: Array<Record<string, unknown>> = []
  let nextId = 1

  const client = {
    contaTrafego: {
      findMany: async ({ where }: { where: { googleAdsCustomerId: { in: string[] } } }) =>
        contas.filter((c) => where.googleAdsCustomerId.in.includes(c.googleAdsCustomerId)),
      update: async ({ where: { id }, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const c = contas.find((x) => x.id === id)!
        Object.assign(c, data)
        return c
      },
    },
    campanha: {
      findFirst: async ({
        where,
      }: {
        where: { contaTrafegoId: string; googleAdsCampaignId?: string; nomeCampanhaGoogleAds?: string }
      }) => {
        return (
          campanhas.find((c) => {
            if (c.contaTrafegoId !== where.contaTrafegoId) return false
            if (where.googleAdsCampaignId) return c.googleAdsCampaignId === where.googleAdsCampaignId
            if (where.nomeCampanhaGoogleAds) return c.nomeCampanhaGoogleAds === where.nomeCampanhaGoogleAds
            return false
          }) ?? null
        )
      },
      findUnique: async ({ where: { id } }: { where: { id: string } }) => {
        const c = campanhas.find((x) => x.id === id)
        if (!c) return null
        return {
          ...c,
          snapshots: snaps
            .filter((s) => s.campanhaId === id)
            .map((s) => ({
              gasto: s.gasto,
              receitaConfirmada: null,
              conversoes: null,
              dataSnapshot: s.dataSnapshot,
              checkoutsCount: s.checkoutsCount,
            })),
        }
      },
      findMany: async () => [],
      update: async ({ where: { id }, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const c = campanhas.find((x) => x.id === id)!
        Object.assign(c, data)
        return c
      },
    },
    campanhaSnapshot: {
      findMany: async ({
        where,
      }: {
        where: { campanhaId: string; dataSnapshot?: { gte: Date; lte: Date } }
      }) =>
        snaps.filter((s) => {
          if (s.campanhaId !== where.campanhaId) return false
          if (!where.dataSnapshot) return true
          return (
            s.dataSnapshot.getTime() >= where.dataSnapshot.gte.getTime() &&
            s.dataSnapshot.getTime() <= where.dataSnapshot.lte.getTime()
          )
        }),
      upsert: async ({
        where: { campanhaId_dataSnapshot },
        create,
        update,
      }: {
        where: { campanhaId_dataSnapshot: { campanhaId: string; dataSnapshot: Date } }
        create: Record<string, unknown>
        update: Record<string, unknown>
      }) => {
        const existing = snaps.find(
          (s) =>
            s.campanhaId === campanhaId_dataSnapshot.campanhaId &&
            dateKey(s.dataSnapshot) === dateKey(campanhaId_dataSnapshot.dataSnapshot),
        )
        if (existing) {
          Object.assign(existing, update)
          return existing
        }
        const row = { id: `s${nextId++}`, ...create } as Snap
        snaps.push(row)
        return row
      },
      createMany: async ({ data }: { data: Record<string, unknown>[] }) => {
        for (const d of data) snaps.push({ id: `s${nextId++}`, ...d } as Snap)
        return { count: data.length }
      },
    },
    campanhaNaoReconciliada: {
      findFirst: async ({
        where,
      }: {
        where: {
          fonte: string
          googleAdsCustomerId: string
          nomeCampanhaGoogleAds: string
          resolvidoEm: null
        }
      }) =>
        naoReconciliados.find(
          (r) =>
            r.fonte === where.fonte &&
            r.googleAdsCustomerId === where.googleAdsCustomerId &&
            r.nomeCampanhaGoogleAds === where.nomeCampanhaGoogleAds &&
            r.resolvidoEm == null,
        ) ?? null,
      update: async ({ where: { id }, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const row = naoReconciliados.find((r) => r.id === id)
        if (row) Object.assign(row, data)
        return row
      },
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const row = { id: `nr${nextId++}`, resolvidoEm: null, ...data }
        naoReconciliados.push(row)
        return row
      },
    },
    adsChangeEvent: {
      findUnique: async ({ where: { eventId } }: { where: { eventId: string } }) =>
        changes.find((c) => c.eventId === eventId) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        changes.push(data)
        return data
      },
    },
    adsSyncRun: {
      upsert: async ({
        where: { runId },
        create,
        update,
      }: {
        where: { runId: string }
        create: Record<string, unknown>
        update: Record<string, unknown>
      }) => {
        const existing = runs.find((r) => r.runId === runId)
        if (existing) {
          Object.assign(existing, update)
          return existing
        }
        runs.push({ ...create })
        return create
      },
    },
    registroColeta: {
      upsert: async ({
        create,
        update,
      }: {
        create: Record<string, unknown>
        update: Record<string, unknown>
      }) => {
        if (coletas[0]) Object.assign(coletas[0], update)
        else coletas.push({ ...create })
        return coletas[0]
      },
    },
    vendaAfiliado: {
      findMany: async () => [],
      count: async () => 0,
    },
    itemFila: {
      findFirst: async () => null,
      create: async () => ({ id: "if1" }),
    },
    limiarGlobal: { findUnique: async () => null },
    produtoAfiliado: { findUnique: async () => ({ limiaresOverride: null }) },
    termo: { findMany: async () => [] },
    serieTermo: { findMany: async () => [] },
    segmentoCampanhaSnapshot: { findMany: async () => [] },
    ajusteCampanha: { findFirst: async () => null },
    campanhaStatusLog: { findFirst: async () => null },
    portfolioConfig: { findUnique: async () => null },
  }

  return { client: client as unknown as PrismaClient, contas, campanhas, snaps, naoReconciliados, changes, runs, coletas }
}

describe("processarAdloopSnapshot", () => {
  it("casa por nome, grava o id, checkout null e moeda da conta", async () => {
    const db = makeFakeDb()
    const resumo = await processarAdloopSnapshot(db.client, payload())
    expect(resumo.status).toBe("partial_success")
    expect(db.campanhas[0].googleAdsCampaignId).toBe("21456789012")
    expect(db.contas[0].currencyCode).toBe("USD")
    expect(db.contas[0].timeZone).toBe("America/Sao_Paulo")
    const dia = db.snaps.find((s) => s.campanhaId === "camp-a" && dateKey(s.dataSnapshot) === "2026-12-18")
    expect(dia?.gasto).toBe(21.8)
    expect(dia?.checkoutsCount).toBeNull()
    expect(db.campanhas[0].produto.comissaoValor).toBe(177.41)
  })

  it("reenvio do mesmo dia não duplica snapshot nem change_event", async () => {
    const db = makeFakeDb()
    await processarAdloopSnapshot(db.client, payload())
    const snapsAntes = db.snaps.filter((s) => s.campanhaId === "camp-a").length
    const changesAntes = db.changes.length
    await processarAdloopSnapshot(db.client, payload())
    expect(db.snaps.filter((s) => s.campanhaId === "camp-a")).toHaveLength(snapsAntes)
    expect(db.changes).toHaveLength(changesAntes)
    expect(db.runs).toHaveLength(1)
    const naoAntes = db.naoReconciliados.length
    await processarAdloopSnapshot(db.client, payload())
    expect(db.naoReconciliados).toHaveLength(naoAntes)
  })

  it("timeout da conta não zera snapshots existentes", async () => {
    const db = makeFakeDb()
    await processarAdloopSnapshot(db.client, payload())
    const timeout = db.snaps.filter((s) => s.campanhaId === "camp-to")
    expect(timeout).toHaveLength(1)
    expect(timeout[0].gasto).toBe(10)
  })

  it("campanha desconhecida vai para não-reconciliados sem criar Campanha", async () => {
    const db = makeFakeDb()
    db.campanhas.splice(0, db.campanhas.length)
    const resumo = await processarAdloopSnapshot(db.client, payload())
    expect(resumo.naoReconciliados).toBeGreaterThan(0)
    expect(db.naoReconciliados.length).toBeGreaterThan(0)
    expect(db.campanhas).toHaveLength(0)
  })

  it("sem ad_group_ad não grava compliance como aprovado", async () => {
    const db = makeFakeDb()
    const p = payload()
    p.source.resources_collected = ["campaign"]
    await processarAdloopSnapshot(db.client, p)
    expect(db.campanhas[0].adsAdCompliance).toBeNull()
    expect(db.changes).toHaveLength(0)
  })

  it("grava LIMITED quando o recurso de campanha veio", async () => {
    const db = makeFakeDb()
    await processarAdloopSnapshot(db.client, payload())
    expect(db.campanhas[1].adsPrimaryStatus).toBe("LIMITED")
  })

  it("campanha USD em conta BRL alinha moeda e preserva comissão", async () => {
    const db = makeFakeDb()
    expect(db.campanhas[2].moeda).toBe("USD")
    await processarAdloopSnapshot(db.client, payload())
    expect(db.campanhas[2].moeda).toBe("BRL")
    expect(db.campanhas[2].produto.comissaoValor).toBe(50)
    expect(db.contas[1].currencyCode).toBe("BRL")
  })
})
