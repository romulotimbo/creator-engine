import { describe, it, expect } from "vitest"
import type { PrismaClient } from "@prisma/client"
import {
  converterBrlParaUsd,
  criarConversorUsd,
  ehBrl,
  moedaCampanhaDivergente,
  moedaDoGastoAds,
  moedaInicialFicha,
  obterPtaxVenda,
} from "./ptax"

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

  it("conta BRL vence campanha marcada USD", () => {
    expect(moedaDoGastoAds("BRL", "USD")).toBe("BRL")
    expect(moedaDoGastoAds(null, "USD")).toBe("USD")
    expect(moedaDoGastoAds("USD", "BRL")).toBe("USD")
  })

  it("R$ equivale a BRL na divergência", () => {
    expect(moedaCampanhaDivergente("R$", "BRL")).toBe(false)
    expect(moedaCampanhaDivergente("USD", "BRL")).toBe(true)
    expect(moedaCampanhaDivergente(null, "BRL")).toBe(true)
  })

  it("ficha abre moeda persistida, senão a da conta, senão vazio", () => {
    expect(moedaInicialFicha("USD", "BRL")).toBe("USD")
    expect(moedaInicialFicha(null, "BRL")).toBe("BRL")
    expect(moedaInicialFicha(null, null)).toBe("")
  })

  it("conta BRL + campanha USD converte 550 / 5,50 = 100", async () => {
    const { client } = makeDb([{ data: new Date("2026-12-18T00:00:00Z"), ptaxVenda: 5.5 }])
    const conv = criarConversorUsd(client)
    const moeda = moedaDoGastoAds("BRL", "USD")
    expect(await conv.converter(550, moeda, new Date("2026-12-18T00:00:00Z"))).toBe(100)
  })

  it("conta USD não divide pela PTAX", async () => {
    const { client } = makeDb([{ data: new Date("2026-12-18T00:00:00Z"), ptaxVenda: 5.5 }])
    const conv = criarConversorUsd(client)
    const moeda = moedaDoGastoAds("USD", "USD")
    expect(await conv.converter(100, moeda, new Date("2026-12-18T00:00:00Z"))).toBe(100)
  })
})
