import { describe, it, expect } from "vitest"
import type { PrismaClient } from "@prisma/client"
import { avaliarRegraTeste, avaliarRegraTesteCampanha, tetoTesteUsd, checkoutsMinimosParaFaixa } from "./teste"

describe("tetoTesteUsd", () => {
  it("100% da comissão em qualquer faixa", () => {
    expect(tetoTesteUsd(40)).toBe(40)
    expect(tetoTesteUsd(60)).toBe(60)
    expect(tetoTesteUsd(100)).toBe(100)
    expect(tetoTesteUsd(177.41)).toBe(177.41)
    expect(tetoTesteUsd(250)).toBe(250)
  })
})

describe("checkoutsMinimosParaFaixa — faixas cumulativas com herança", () => {
  it("≤US$40 não exige checkout", () => {
    expect(checkoutsMinimosParaFaixa(40)).toBe(0)
    expect(checkoutsMinimosParaFaixa(20)).toBe(0)
  })

  it("US$40–60 exige ≥1", () => {
    expect(checkoutsMinimosParaFaixa(41)).toBe(1)
    expect(checkoutsMinimosParaFaixa(60)).toBe(1)
  })

  it("US$60–80 exige ≥2", () => {
    expect(checkoutsMinimosParaFaixa(61)).toBe(2)
    expect(checkoutsMinimosParaFaixa(80)).toBe(2)
  })

  it("US$80–100 herda o mínimo de 2 (sem número próprio declarado)", () => {
    expect(checkoutsMinimosParaFaixa(90)).toBe(2)
    expect(checkoutsMinimosParaFaixa(100)).toBe(2)
  })

  it(">US$100 mantém o mínimo herdado de 2", () => {
    expect(checkoutsMinimosParaFaixa(300)).toBe(2)
  })
})

describe("avaliarRegraTeste", () => {
  it("teto atingido com checkout suficiente", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 60, gastoAcumuladoUsd: 60, checkoutsCount: 1 })
    expect(r.tetoAtingido).toBe(true)
    expect(r.checkoutsSuficientes).toBe(true)
  })

  it("teto atingido sem checkout suficiente — ainda gera o item (evidência, não segundo teto)", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 60, gastoAcumuladoUsd: 60, checkoutsCount: 0 })
    expect(r.tetoAtingido).toBe(true)
    expect(r.checkoutsSuficientes).toBe(false)
  })

  it("gasto abaixo do teto não dispara", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 60, gastoAcumuladoUsd: 30, checkoutsCount: 0 })
    expect(r.tetoAtingido).toBe(false)
  })

  it("comissão 177.41 e gasto 100 não atinge o teto", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 177.41, gastoAcumuladoUsd: 100, checkoutsCount: 0 })
    expect(r.tetoUsd).toBe(177.41)
    expect(r.tetoAtingido).toBe(false)
  })

  it("comissão 250 e gasto 100 não gera teto", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 250, gastoAcumuladoUsd: 100, checkoutsCount: 0 })
    expect(r.tetoAtingido).toBe(false)
  })

  it("comissão 250 e gasto 250 gera teto", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 250, gastoAcumuladoUsd: 250, checkoutsCount: 0 })
    expect(r.tetoAtingido).toBe(true)
    expect(r.tetoUsd).toBe(250)
  })

  it("alerta de faixa alta antes do teto — comissão >100, ≥50% do teto, sem checkout", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 300, gastoAcumuladoUsd: 150, checkoutsCount: 0 })
    expect(r.alertaFaixaAlta).toBe(true)
    expect(r.tetoAtingido).toBe(false)
  })

  it("sem alerta abaixo de 50% do teto", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 300, gastoAcumuladoUsd: 140, checkoutsCount: 0 })
    expect(r.alertaFaixaAlta).toBe(false)
  })

  it("sem alerta quando já há checkout", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 300, gastoAcumuladoUsd: 150, checkoutsCount: 1 })
    expect(r.alertaFaixaAlta).toBe(false)
  })

  it("sem alerta para comissão ≤US$100 (alerta é só faixa alta)", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 80, gastoAcumuladoUsd: 45, checkoutsCount: 0 })
    expect(r.alertaFaixaAlta).toBe(false)
  })

  it("alerta não dispara mais depois que o teto é atingido (evita item duplicado com o de teto)", () => {
    const r = avaliarRegraTeste({ comissaoValorUsd: 300, gastoAcumuladoUsd: 300, checkoutsCount: 0 })
    expect(r.tetoAtingido).toBe(true)
    expect(r.alertaFaixaAlta).toBe(false)
  })
})

function makeFakeDb(opts: {
  campanhaId: string
  status: string
  comissaoValor: number | null
  gastoTotalAcumulado: number | null
  checkoutsCount: number | null
  moedaCampanha?: string | null
  currencyCode?: string | null
  ptaxVenda?: number | null
  vendasNaCampanha?: number
}) {
  const itens: Array<{
    id: string
    regra: string
    tipoAlvo: string
    alvoId: string
    prioridade: string
    status: string
    episodioEncerradoEm?: Date | null
    resolvidoEm?: Date | null
  }> = []
  let nextId = 1
  const gasto = opts.gastoTotalAcumulado
  const estado = { vendasNaCampanha: opts.vendasNaCampanha ?? 0 }
  const client = {
    campanha: {
      findUnique: async () => ({
        id: opts.campanhaId,
        status: opts.status,
        moeda: opts.moedaCampanha ?? "USD",
        gastoTotalAcumulado: gasto,
        produto: { comissaoValor: opts.comissaoValor, moeda: "USD" },
        contaTrafego: { currencyCode: opts.currencyCode ?? "USD" },
        snapshots: [{ checkoutsCount: opts.checkoutsCount, gasto, dataSnapshot: new Date("2026-12-18T00:00:00Z") }],
      }),
    },
    campanhaSnapshot: {
      findFirst: async () => ({ updatedAt: new Date("2026-12-18T00:00:00Z") }),
    },
    vendaAfiliado: {
      count: async () => estado.vendasNaCampanha,
      findFirst: async () => null,
    },
    taxaCambioPtax: {
      findUnique: async () =>
        opts.ptaxVenda != null
          ? { data: new Date("2026-12-18T00:00:00Z"), ptaxVenda: opts.ptaxVenda }
          : null,
      findFirst: async () =>
        opts.ptaxVenda != null
          ? { data: new Date("2026-12-18T00:00:00Z"), ptaxVenda: opts.ptaxVenda }
          : null,
      upsert: async () => ({}),
    },
    itemFila: {
      findFirst: async ({
        where,
      }: {
        where: {
          regra: string
          tipoAlvo?: string
          alvoId: string
          status?: string | { notIn: string[] }
          episodioEncerradoEm?: null
        }
      }) =>
        itens.find((i) => {
          if (i.regra !== where.regra || i.alvoId !== where.alvoId) return false
          if (where.tipoAlvo && i.tipoAlvo !== where.tipoAlvo) return false
          if (typeof where.status === "string" && i.status !== where.status) return false
          if (where.status && typeof where.status === "object" && where.status.notIn.includes(i.status)) return false
          if (where.episodioEncerradoEm === null && i.episodioEncerradoEm != null) return false
          return true
        }) ?? null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        const item = { id: `i${nextId++}`, status: "ABERTO", episodioEncerradoEm: null, ...data } as (typeof itens)[number]
        itens.push(item)
        return item
      },
      update: async ({ where: { id }, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const item = itens.find((i) => i.id === id)
        if (item) Object.assign(item, data)
        return item
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { regra: string; alvoId: string; status: { in: string[] } }
        data: Record<string, unknown>
      }) => {
        for (const item of itens) {
          if (item.regra === where.regra && item.alvoId === where.alvoId && where.status.in.includes(item.status)) {
            Object.assign(item, data)
          }
        }
      },
    },
  }
  return { client: client as unknown as PrismaClient, itens, estado }
}

describe("avaliarRegraTesteCampanha (trigger)", () => {
  it("não roda para campanha fora de TESTANDO", async () => {
    const { client, itens } = makeFakeDb({
      campanhaId: "c1",
      status: "ESCALANDO",
      comissaoValor: 60,
      gastoTotalAcumulado: 60,
      checkoutsCount: 0,
    })
    await avaliarRegraTesteCampanha(client, "c1")
    expect(itens).toHaveLength(0)
  })

  it("gera ItemFila de teto quando TESTANDO e teto atingido", async () => {
    const { client, itens } = makeFakeDb({
      campanhaId: "c1",
      status: "TESTANDO",
      comissaoValor: 60,
      gastoTotalAcumulado: 60,
      checkoutsCount: 0,
    })
    await avaliarRegraTesteCampanha(client, "c1")
    expect(itens).toHaveLength(1)
    expect(itens[0].regra).toBe("teste.tetoComissao")
    expect(itens[0].tipoAlvo).toBe("CAMPANHA")
    expect(itens[0].alvoId).toBe("c1")
  })

  it("não duplica o item de teto em avaliações repetidas", async () => {
    const { client, itens } = makeFakeDb({
      campanhaId: "c1",
      status: "TESTANDO",
      comissaoValor: 60,
      gastoTotalAcumulado: 60,
      checkoutsCount: 0,
    })
    await avaliarRegraTesteCampanha(client, "c1")
    await avaliarRegraTesteCampanha(client, "c1")
    expect(itens).toHaveLength(1)
  })

  it("gera o item de alerta de faixa alta separado do teto", async () => {
    const { client, itens } = makeFakeDb({
      campanhaId: "c1",
      status: "TESTANDO",
      comissaoValor: 300,
      gastoTotalAcumulado: 150,
      checkoutsCount: 0,
    })
    await avaliarRegraTesteCampanha(client, "c1")
    expect(itens).toHaveLength(1)
    expect(itens[0].regra).toBe("teste.alertaFaixaAlta")
  })

  it("comissão 177.41 e gasto 100 não gera item de teto", async () => {
    const { client, itens } = makeFakeDb({
      campanhaId: "c1",
      status: "TESTANDO",
      comissaoValor: 177.41,
      gastoTotalAcumulado: 100,
      checkoutsCount: 0,
    })
    await avaliarRegraTesteCampanha(client, "c1")
    expect(itens.filter((i) => i.regra === "teste.tetoComissao")).toHaveLength(0)
  })

  it("conta BRL com campanha USD não trata gasto em real como dólar", async () => {
    const { client, itens } = makeFakeDb({
      campanhaId: "c1",
      status: "TESTANDO",
      comissaoValor: 360,
      gastoTotalAcumulado: 514.38,
      checkoutsCount: 0,
      moedaCampanha: "USD",
      currencyCode: "BRL",
      ptaxVenda: 5.7,
    })
    await avaliarRegraTesteCampanha(client, "c1")
    expect(itens.filter((i) => i.regra === "teste.tetoComissao")).toHaveLength(0)
    expect(itens.filter((i) => i.regra === "teste.alertaFaixaAlta")).toHaveLength(0)
  })

  it("Melara com duas vendas e gasto US$ 78,41 não gera teto", async () => {
    const { client, itens } = makeFakeDb({
      campanhaId: "c1",
      status: "TESTANDO",
      comissaoValor: 54,
      gastoTotalAcumulado: 78.41,
      checkoutsCount: null,
      vendasNaCampanha: 2,
    })
    await avaliarRegraTesteCampanha(client, "c1")
    expect(itens.filter((i) => i.regra === "teste.tetoComissao")).toHaveLength(0)
  })

  it("teto sem venda continua gerando mesmo com checkoutsCount nulo", async () => {
    const { client, itens } = makeFakeDb({
      campanhaId: "c1",
      status: "TESTANDO",
      comissaoValor: 54,
      gastoTotalAcumulado: 78.41,
      checkoutsCount: null,
      vendasNaCampanha: 0,
    })
    await avaliarRegraTesteCampanha(client, "c1")
    expect(itens.filter((i) => i.regra === "teste.tetoComissao")).toHaveLength(1)
  })

  it("venda posterior expira item de teto aberto", async () => {
    const fake = makeFakeDb({
      campanhaId: "c1",
      status: "TESTANDO",
      comissaoValor: 54,
      gastoTotalAcumulado: 78.41,
      checkoutsCount: null,
      vendasNaCampanha: 0,
    })
    await avaliarRegraTesteCampanha(fake.client, "c1")
    expect(fake.itens[0].status).toBe("ABERTO")
    fake.estado.vendasNaCampanha = 1
    await avaliarRegraTesteCampanha(fake.client, "c1")
    expect(fake.itens[0].status).toBe("EXPIRADO")
  })
})
