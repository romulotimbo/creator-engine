import { describe, it, expect, vi } from "vitest"
import {
  PRAZO_ADIAR_MS,
  adiadoAteDesde,
  alvosComTetoDecidido,
  criarItemFilaComDedup,
  despertarFilaAdiada,
  expirarFilaCampanhas,
  itemFilaAcaoSchema,
} from "./fila"

type FakeItem = {
  id: string
  tipoAlvo: string
  alvoId: string
  regra: string
  prioridade: string
  resumo: string
  status: string
  evidencia?: unknown
}

function makeFakeDb() {
  const itens: FakeItem[] = []
  let nextId = 1
  const client = {
    itemFila: {
      findFirst: async ({
        where,
      }: {
        where: { regra: string; tipoAlvo: string; alvoId: string; status: { notIn: string[] } }
      }) =>
        itens.find(
          (i) =>
            i.regra === where.regra &&
            i.tipoAlvo === where.tipoAlvo &&
            i.alvoId === where.alvoId &&
            !where.status.notIn.includes(i.status),
        ) ?? null,
      create: async ({ data }: { data: Omit<FakeItem, "id" | "status"> }) => {
        const item: FakeItem = { id: `i${nextId++}`, status: "ABERTO", ...data }
        itens.push(item)
        return item
      },
    },
  }
  return { client, itens }
}

describe("criarItemFilaComDedup", () => {
  it("cria o primeiro item normalmente", async () => {
    const { client, itens } = makeFakeDb()
    const result = await criarItemFilaComDedup(client, {
      tipoAlvo: "CAMPANHA",
      alvoId: "c1",
      regra: "teste.tetoComissao",
      prioridade: "ALTA",
      resumo: "Teto de teste atingido",
    })
    expect(result.created).toBe(true)
    expect(itens).toHaveLength(1)
  })

  it("não duplica enquanto o item existente não está terminal (dedup por regra/tipoAlvo/alvoId)", async () => {
    const { client, itens } = makeFakeDb()
    await criarItemFilaComDedup(client, {
      tipoAlvo: "CAMPANHA",
      alvoId: "c1",
      regra: "teste.tetoComissao",
      prioridade: "ALTA",
      resumo: "Primeira vez",
    })
    const second = await criarItemFilaComDedup(client, {
      tipoAlvo: "CAMPANHA",
      alvoId: "c1",
      regra: "teste.tetoComissao",
      prioridade: "BAIXA", // tentativa de mudar a prioridade
      resumo: "Segunda vez",
    })
    expect(second.created).toBe(false)
    expect(itens).toHaveLength(1)
    // prioridade não é recalculada pela fila — o item original permanece intacto
    expect(itens[0].prioridade).toBe("ALTA")
    expect(itens[0].resumo).toBe("Primeira vez")
  })

  it("cria um novo item depois que o anterior chega a estado terminal", async () => {
    const { client, itens } = makeFakeDb()
    const first = await criarItemFilaComDedup(client, {
      tipoAlvo: "CAMPANHA",
      alvoId: "c1",
      regra: "teste.tetoComissao",
      prioridade: "ALTA",
      resumo: "Primeira vez",
    })
    itens.find((i) => i.id === first.itemId)!.status = "APLICADO"

    const second = await criarItemFilaComDedup(client, {
      tipoAlvo: "CAMPANHA",
      alvoId: "c1",
      regra: "teste.tetoComissao",
      prioridade: "MEDIA",
      resumo: "Reteste",
    })
    expect(second.created).toBe(true)
    expect(itens).toHaveLength(2)
  })

  it("regras diferentes para o mesmo alvo não colidem", async () => {
    const { client, itens } = makeFakeDb()
    await criarItemFilaComDedup(client, {
      tipoAlvo: "CAMPANHA",
      alvoId: "c1",
      regra: "teste.tetoComissao",
      prioridade: "ALTA",
      resumo: "A",
    })
    await criarItemFilaComDedup(client, {
      tipoAlvo: "CAMPANHA",
      alvoId: "c1",
      regra: "escala.gatilho",
      prioridade: "MEDIA",
      resumo: "B",
    })
    expect(itens).toHaveLength(2)
  })
})

describe("itemFilaAcaoSchema", () => {
  it("aceita adiar/dispensar sem campos extras", () => {
    expect(() => itemFilaAcaoSchema.parse({ acao: "adiar" })).not.toThrow()
    expect(() => itemFilaAcaoSchema.parse({ acao: "dispensar", motivo: "não aplicável" })).not.toThrow()
  })

  it("descarta duração enviada pelo cliente no adiar", () => {
    expect(itemFilaAcaoSchema.parse({ acao: "adiar", horas: 1 })).toEqual({ acao: "adiar" })
  })

  it("confirmar sem ajuste não exige valorAplicado", () => {
    expect(() => itemFilaAcaoSchema.parse({ acao: "confirmar" })).not.toThrow()
  })

  it("confirmar com tipoAjuste exige valorAplicado", () => {
    expect(() => itemFilaAcaoSchema.parse({ acao: "confirmar", tipoAjuste: "BUDGET" })).toThrow()
    expect(() =>
      itemFilaAcaoSchema.parse({ acao: "confirmar", tipoAjuste: "BUDGET", valorAplicado: 500 }),
    ).not.toThrow()
  })
})

describe("alvosComTetoDecidido", () => {
  it("devolve só campanhas com teto terminal", async () => {
    const client = {
      itemFila: {
        findMany: async () => [{ alvoId: "c1" }],
      },
    }
    const set = await alvosComTetoDecidido(client, ["c1", "c2"])
    expect(set.has("c1")).toBe(true)
    expect(set.has("c2")).toBe(false)
  })
})

describe("adiadoAteDesde", () => {
  it("recomeça 48h a partir do clique", () => {
    const primeiro = new Date("2026-12-15T12:00:00.000Z")
    const segundo = new Date("2026-12-17T15:30:00.000Z")
    expect(adiadoAteDesde(primeiro).getTime() - primeiro.getTime()).toBe(PRAZO_ADIAR_MS)
    expect(adiadoAteDesde(segundo).getTime() - segundo.getTime()).toBe(PRAZO_ADIAR_MS)
    expect(adiadoAteDesde(segundo).getTime()).not.toBe(adiadoAteDesde(primeiro).getTime())
  })
})

describe("despertarFilaAdiada", () => {
  type Row = { id: string; status: string; adiadoAte: Date | null; tipoAlvo: string }

  function banco(rows: Row[]) {
    return {
      itemFila: {
        updateMany: async ({
          where,
          data,
        }: {
          where: { status: string; tipoAlvo: string; OR: Array<{ adiadoAte: null } | { adiadoAte: { lte: Date } }> }
          data: { status: string; adiadoAte: null }
        }) => {
          for (const row of rows) {
            if (row.status !== where.status) continue
            if (row.tipoAlvo !== where.tipoAlvo) continue
            const venceu = where.OR.some((clause) =>
              clause.adiadoAte === null
                ? row.adiadoAte == null
                : row.adiadoAte != null && row.adiadoAte.getTime() <= clause.adiadoAte.lte.getTime(),
            )
            if (venceu) {
              row.status = data.status
              row.adiadoAte = data.adiadoAte
            }
          }
        },
      },
      rows,
    }
  }

  it("desperta vencido e sem prazo de oferta; futuro permanece ADIADO", async () => {
    const now = new Date("2026-12-15T15:00:00.000Z")
    const { itemFila, rows } = banco([
      { id: "vencido", status: "ADIADO", adiadoAte: new Date("2026-12-15T14:59:00.000Z"), tipoAlvo: "OFERTA" },
      { id: "exato", status: "ADIADO", adiadoAte: now, tipoAlvo: "OFERTA" },
      { id: "sem-prazo", status: "ADIADO", adiadoAte: null, tipoAlvo: "OFERTA" },
      { id: "futuro", status: "ADIADO", adiadoAte: new Date("2026-12-17T15:00:00.000Z"), tipoAlvo: "OFERTA" },
      { id: "aberto", status: "ABERTO", adiadoAte: null, tipoAlvo: "OFERTA" },
      { id: "campanha", status: "ADIADO", adiadoAte: null, tipoAlvo: "CAMPANHA" },
    ])
    await despertarFilaAdiada({ itemFila }, now)
    expect(rows.find((r) => r.id === "vencido")).toMatchObject({ status: "ABERTO", adiadoAte: null })
    expect(rows.find((r) => r.id === "exato")).toMatchObject({ status: "ABERTO", adiadoAte: null })
    expect(rows.find((r) => r.id === "sem-prazo")).toMatchObject({ status: "ABERTO", adiadoAte: null })
    expect(rows.find((r) => r.id === "futuro")).toMatchObject({
      status: "ADIADO",
      adiadoAte: new Date("2026-12-17T15:00:00.000Z"),
    })
    expect(rows.find((r) => r.id === "aberto")).toMatchObject({ status: "ABERTO", adiadoAte: null })
    expect(rows.find((r) => r.id === "campanha")).toMatchObject({ status: "ADIADO", adiadoAte: null })
  })
})

describe("criarItemFilaComDedup com item adiado", () => {
  it("não cria outro item enquanto o existente está ADIADO", async () => {
    const { client, itens } = makeFakeDb()
    const first = await criarItemFilaComDedup(client, {
      tipoAlvo: "CAMPANHA",
      alvoId: "c1",
      regra: "teste.tetoComissao",
      prioridade: "ALTA",
      resumo: "Primeira vez",
    })
    itens.find((i) => i.id === first.itemId)!.status = "ADIADO"
    const second = await criarItemFilaComDedup(client, {
      tipoAlvo: "CAMPANHA",
      alvoId: "c1",
      regra: "teste.tetoComissao",
      prioridade: "ALTA",
      resumo: "Durante o prazo",
    })
    expect(second.created).toBe(false)
    expect(second.itemId).toBe(first.itemId)
    expect(itens).toHaveLength(1)
  })
})

describe("expirarFilaCampanhas", () => {
  it("marca ABERTO/ADIADO como EXPIRADO", async () => {
    const updateMany = vi.fn()
    await expirarFilaCampanhas({ itemFila: { updateMany } }, ["c1", "c2"])
    expect(updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tipoAlvo: "CAMPANHA",
          alvoId: { in: ["c1", "c2"] },
          status: { in: ["ABERTO", "ADIADO"] },
        }),
        data: expect.objectContaining({ status: "EXPIRADO" }),
      }),
    )
  })

  it("não toca o banco com lista vazia", async () => {
    const updateMany = vi.fn()
    await expirarFilaCampanhas({ itemFila: { updateMany } }, [])
    expect(updateMany).not.toHaveBeenCalled()
  })
})
