import { describe, it, expect } from "vitest"
import type { PrismaClient } from "@prisma/client"
import { converterBrlParaUsd, criarConversorUsd, ehBrl, obterPtaxVenda } from "./ptax"

function makeDb(rows: Array<{ data: Date; ptaxVenda: number }> = []) {
  const store = [...rows]
  const client = {
    taxaCambioPtax: {
      findUnique: async ({ where: { data } }: { where: { data: Date } }) =>
        store.find((r) => r.data.toISOString().slice(0, 10) === data.toISOString().slice(0, 10)) ?? null,
      findFirst: async ({ where }: { where: { data: { lte: Date } } }) => {
        const cand = store
          .filter((r) => r.data.getTime() <= where.data.lte.getTime())
          .sort((a, b) => b.data.getTime() - a.data.getTime())
        return cand[0] ?? null
      },
      upsert: async ({
        where: { data },
        create,
      }: {
        where: { data: Date }
        create: { data: Date; ptaxVenda: number }
      }) => {
        const i = store.findIndex((r) => r.data.toISOString().slice(0, 10) === data.toISOString().slice(0, 10))
        if (i >= 0) store[i] = { data, ptaxVenda: create.ptaxVenda }
        else store.push({ data: create.data, ptaxVenda: create.ptaxVenda })
        return create
      },
    },
  }
  return { client: client as unknown as PrismaClient, store }
}

describe("ptax", () => {
  it("converte BRL pela cotação de venda", () => {
    expect(converterBrlParaUsd(550, 5.5)).toBe(100)
    expect(ehBrl("BRL")).toBe(true)
    expect(ehBrl("USD")).toBe(false)
  })

  it("usa a última cotação no fim de semana", async () => {
    const { client } = makeDb([{ data: new Date("2026-12-18T00:00:00Z"), ptaxVenda: 5.5 }])
    const fetchFn = (async () => ({ ok: true, json: async () => ({ value: [] }) })) as unknown as typeof fetch
    const p = await obterPtaxVenda(client, new Date("2026-12-19T00:00:00Z"), fetchFn)
    expect(p?.ptaxVenda).toBe(5.5)
  })

  it("BRL sem cotação fica de fora do total", async () => {
    const { client } = makeDb()
    const fetchFn = (async () => ({ ok: false, json: async () => ({}) })) as unknown as typeof fetch
    const conv = criarConversorUsd(client, fetchFn)
    expect(await conv.converter(550, "BRL", new Date("2026-12-18T00:00:00Z"))).toBeNull()
    expect(conv.faltouPtax).toBe(true)
    expect(await conv.converter(100, "USD", new Date("2026-12-18T00:00:00Z"))).toBe(100)
  })
})
