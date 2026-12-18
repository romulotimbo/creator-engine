import { describe, it, expect } from "vitest"
import { campanhaGastoSnapshotSchema } from "@/lib/afiliados"
import { upsertCampanhaGastoSnapshot, CampanhaNotFoundError, GastoAcumuladoInvalidoError, startOfDayUtc } from "./snapshot"
import type { PrismaClient } from "@prisma/client"

function day(iso: string): Date {
  return startOfDayUtc(new Date(`${iso}T00:00:00.000Z`))
}

function makeFakeDb(opts: { campanhaId?: string; produtoId?: string; budget?: number | null } = {}) {
  const campanhaId = opts.campanhaId ?? "c1"
  const produtoId = opts.produtoId ?? "p1"
  const snaps: Array<{
    id: string
    campanhaId: string
    dataSnapshot: Date
    gasto: number
    gastoAcumulado?: number | null
    receitaConfirmada: number | null
    conversoes: number | null
  }> = []
  let produtoUpdate: Record<string, unknown> | null = null
  let campanhaUpdate: Record<string, unknown> | null = null
  let nextId = 1

  const keyOf = (cid: string, d: Date) => `${cid}|${d.toISOString().slice(0, 10)}`

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const client: any = {
    campanha: {
      findUnique: async ({ where: { id } }: { where: { id: string } }) =>
        id === campanhaId
          ? {
              id: campanhaId,
              produtoId,
              status: "PAUSADO", // não-TESTANDO — regras de teste não rodam nestes testes de snapshot manual
              gastoTotalAcumulado: null,
              produto: { comissaoValor: null },
              snapshots: snaps
                .filter((s) => s.campanhaId === campanhaId)
                .map((s) => ({
                  gasto: s.gasto,
                  receitaConfirmada: s.receitaConfirmada,
                  conversoes: s.conversoes,
                  dataSnapshot: s.dataSnapshot,
                  checkoutsCount: null,
                })),
            }
          : null,
      update: async ({ data }: { data: Record<string, unknown> }) => {
        // recomputeCampanhaRollups também chama campanha.update (gastoTotalAcumulado etc.) —
        // só rastreia a atualização de dataUltimaAtualizacao pra não quebrar a asserção existente.
        if ("dataUltimaAtualizacao" in data) campanhaUpdate = data
        return { id: campanhaId, ...data }
      },
      findMany: async () => [
        {
          snapshots: snaps
            .filter((s) => s.campanhaId === campanhaId)
            .map((s) => ({
              gasto: s.gasto,
              receitaConfirmada: s.receitaConfirmada,
              conversoes: s.conversoes,
              dataSnapshot: s.dataSnapshot,
            })),
        },
      ],
    },
    vendaAfiliado: {
      findMany: async () => [] as Array<{ valorComissao: number }>,
    },
    campanhaSnapshot: {
      findUnique: async ({
        where: { campanhaId_dataSnapshot },
      }: {
        where: { campanhaId_dataSnapshot: { campanhaId: string; dataSnapshot: Date } }
      }) => {
        const k = keyOf(campanhaId_dataSnapshot.campanhaId, campanhaId_dataSnapshot.dataSnapshot)
        return snaps.find((s) => keyOf(s.campanhaId, s.dataSnapshot) === k) ?? null
      },
      findMany: async ({ where: { campanhaId: cid } }: { where: { campanhaId: string } }) =>
        snaps
          .filter((s) => s.campanhaId === cid)
          .sort((a, b) => a.dataSnapshot.getTime() - b.dataSnapshot.getTime())
          .map((s) => ({ dataSnapshot: s.dataSnapshot, gasto: s.gasto, gastoAcumulado: s.gastoAcumulado ?? null })),
      update: async ({
        where: { campanhaId_dataSnapshot },
        data,
      }: {
        where: { campanhaId_dataSnapshot: { campanhaId: string; dataSnapshot: Date } }
        data: { gasto: number }
      }) => {
        const k = keyOf(campanhaId_dataSnapshot.campanhaId, campanhaId_dataSnapshot.dataSnapshot)
        const row = snaps.find((s) => keyOf(s.campanhaId, s.dataSnapshot) === k)
        if (!row) throw new Error("snapshot inexistente")
        row.gasto = data.gasto
        return row
      },
      findFirst: async ({
        where: { campanhaId: cid, dataSnapshot: filtroData },
        orderBy,
      }: {
        where: { campanhaId: string; dataSnapshot?: { lt: Date } }
        orderBy?: { dataSnapshot: "asc" | "desc" }
      }) => {
        const list = snaps.filter(
          (s) => s.campanhaId === cid && (!filtroData || s.dataSnapshot.getTime() < filtroData.lt.getTime()),
        )
        list.sort((a, b) => a.dataSnapshot.getTime() - b.dataSnapshot.getTime())
        if (orderBy?.dataSnapshot === "desc") list.reverse()
        return list[0] ?? null
      },
      upsert: async ({
        where: { campanhaId_dataSnapshot },
        create,
        update,
      }: {
        where: { campanhaId_dataSnapshot: { campanhaId: string; dataSnapshot: Date } }
        create: {
          campanhaId: string
          dataSnapshot: Date
          gasto: number
          gastoAcumulado?: number | null
          receitaConfirmada?: number | null
          conversoes?: number | null
        }
        update: { gasto: number; gastoAcumulado?: number | null }
      }) => {
        const k = keyOf(campanhaId_dataSnapshot.campanhaId, campanhaId_dataSnapshot.dataSnapshot)
        const existing = snaps.find((s) => keyOf(s.campanhaId, s.dataSnapshot) === k)
        if (existing) {
          existing.gasto = update.gasto
          existing.gastoAcumulado = update.gastoAcumulado ?? null
          return existing
        }
        const row = {
          id: `s${nextId++}`,
          campanhaId: create.campanhaId,
          dataSnapshot: create.dataSnapshot,
          gasto: create.gasto,
          gastoAcumulado: create.gastoAcumulado ?? null,
          receitaConfirmada: create.receitaConfirmada ?? null,
          conversoes: create.conversoes ?? null,
        }
        snaps.push(row)
        return row
      },
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(client),
    produtoAfiliado: {
      findUnique: async () => ({ budgetTesteAlocado: opts.budget ?? 1000 }),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        produtoUpdate = data
        return data
      },
    },
  }

  return {
    client: client as unknown as PrismaClient,
    snaps,
    getProdutoUpdate: () => produtoUpdate,
    getCampanhaUpdate: () => campanhaUpdate,
  }
}

describe("campanhaGastoSnapshotSchema", () => {
  it("aceita gasto zero e data opcional", () => {
    expect(campanhaGastoSnapshotSchema.parse({ gasto: 0 }).gasto).toBe(0)
    expect(campanhaGastoSnapshotSchema.parse({ gasto: 250, dataSnapshot: "2026-08-15" }).gasto).toBe(250)
  })

  it("rejeita gasto negativo", () => {
    expect(() => campanhaGastoSnapshotSchema.parse({ gasto: -1 })).toThrow()
  })
})

describe("upsertCampanhaGastoSnapshot", () => {
  it("404 conceitual quando a campanha não existe", async () => {
    const { client } = makeFakeDb()
    await expect(
      upsertCampanhaGastoSnapshot(client, "missing", { gasto: 10, dataSnapshot: day("2026-08-15") }),
    ).rejects.toBeInstanceOf(CampanhaNotFoundError)
  })

  it("primeiro gasto cria snapshot e rollup", async () => {
    const fake = makeFakeDb()
    const result = await upsertCampanhaGastoSnapshot(fake.client, "c1", {
      gasto: 250,
      dataSnapshot: day("2026-08-15"),
    })
    expect(result.created).toBe(true)
    expect(fake.snaps).toHaveLength(1)
    expect(fake.snaps[0].gasto).toBe(250)
    expect(fake.getCampanhaUpdate()).toEqual({ dataUltimaAtualizacao: day("2026-08-15") })
    expect(fake.getProdutoUpdate()).toMatchObject({ gastoTotalAcumulado: 250 })
  })

  it("regravação do mesmo dia substitui o snapshot e o rollup", async () => {
    const fake = makeFakeDb()
    await upsertCampanhaGastoSnapshot(fake.client, "c1", { gasto: 250, dataSnapshot: day("2026-08-15") })
    const result = await upsertCampanhaGastoSnapshot(fake.client, "c1", {
      gasto: 400,
      dataSnapshot: day("2026-08-15"),
    })
    expect(result.created).toBe(false)
    expect(fake.snaps).toHaveLength(1)
    expect(fake.snaps[0].gasto).toBe(400)
    expect(fake.getProdutoUpdate()).toMatchObject({ gastoTotalAcumulado: 400 })
  })

  it("última data define o gasto total: 100 → 250 grava delta 150, total 250", async () => {
    const fake = makeFakeDb()
    await upsertCampanhaGastoSnapshot(fake.client, "c1", { gasto: 100, dataSnapshot: day("2026-08-01") })
    await upsertCampanhaGastoSnapshot(fake.client, "c1", { gasto: 250, dataSnapshot: day("2026-08-15") })
    expect(fake.snaps).toHaveLength(2)
    const ultimo = fake.snaps.find((s) => s.dataSnapshot.getTime() === day("2026-08-15").getTime())
    expect(ultimo).toMatchObject({ gasto: 150, gastoAcumulado: 250 })
    expect(fake.getProdutoUpdate()).toMatchObject({ gastoTotalAcumulado: 250 })
  })

  it("data intermediária recalcula a leitura seguinte e mantém o total", async () => {
    const fake = makeFakeDb()
    await upsertCampanhaGastoSnapshot(fake.client, "c1", { gasto: 100, dataSnapshot: day("2026-08-01") })
    await upsertCampanhaGastoSnapshot(fake.client, "c1", { gasto: 250, dataSnapshot: day("2026-08-15") })
    await upsertCampanhaGastoSnapshot(fake.client, "c1", { gasto: 180, dataSnapshot: day("2026-08-10") })
    const porDia = Object.fromEntries(fake.snaps.map((s) => [s.dataSnapshot.toISOString().slice(0, 10), s.gasto]))
    expect(porDia).toEqual({ "2026-08-01": 100, "2026-08-10": 80, "2026-08-15": 70 })
    expect(fake.getProdutoUpdate()).toMatchObject({ gastoTotalAcumulado: 250 })
    // data no passado não recua dataUltimaAtualizacao
    expect(fake.getCampanhaUpdate()).toEqual({ dataUltimaAtualizacao: day("2026-08-15") })
  })

  it("acumulado menor que o anterior é rejeitado e nada muda", async () => {
    const fake = makeFakeDb()
    await upsertCampanhaGastoSnapshot(fake.client, "c1", { gasto: 250, dataSnapshot: day("2026-08-15") })
    await expect(
      upsertCampanhaGastoSnapshot(fake.client, "c1", { gasto: 200, dataSnapshot: day("2026-08-20") }),
    ).rejects.toBeInstanceOf(GastoAcumuladoInvalidoError)
    expect(fake.snaps).toHaveLength(1)
  })

  it("gasto manual em data nova herda receita do snapshot CSV anterior", async () => {
    const fake = makeFakeDb()
    fake.snaps.push({
      id: "csv1",
      campanhaId: "c1",
      dataSnapshot: day("2026-08-01"),
      gasto: 250,
      receitaConfirmada: 800,
      conversoes: 4,
    })
    const result = await upsertCampanhaGastoSnapshot(fake.client, "c1", {
      gasto: 400,
      dataSnapshot: day("2026-08-15"),
    })
    expect(result.created).toBe(true)
    expect(fake.snaps).toHaveLength(2)
    const latest = fake.snaps.find((s) => s.id !== "csv1")
    expect(latest?.gasto).toBe(150)
    expect(latest?.gastoAcumulado).toBe(400)
    expect(latest?.receitaConfirmada).toBe(800)
    expect(latest?.conversoes).toBe(4)
    expect(fake.getProdutoUpdate()).toMatchObject({
      gastoTotalAcumulado: 400,
      receitaConfirmadaAcumulada: 800,
    })
    expect(result.rollups.roiReal).toBeCloseTo((800 - 400) / 400)
  })
})
