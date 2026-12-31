import { describe, expect, it } from "vitest"
import type { PrismaClient } from "@prisma/client"
import { assertCampanhaDaVenda, resolveCampanhaId } from "./venda-campanha"

function clientComCampanhas(
  campanhas: Array<{ id: string; produtoId: string; contaTrafegoId: string | null }>,
): PrismaClient {
  return {
    campanha: {
      findUnique: async ({ where }: { where: { id: string } }) =>
        campanhas.find((c) => c.id === where.id) ?? null,
    },
  } as unknown as PrismaClient
}

describe("resolveCampanhaId (lançamento manual)", () => {
  it("continua casando Campanha.id", async () => {
    const client = clientComCampanhas([
      { id: "camp-manual", produtoId: "prod-melara", contaTrafegoId: "conta-katori" },
    ])
    await expect(resolveCampanhaId(client, { valorIdentificador: "camp-manual" })).resolves.toBe("camp-manual")
    await expect(resolveCampanhaId(client, { valorIdentificador: "gclid-nao-e-campanha" })).resolves.toBeNull()
  })
})

describe("assertCampanhaDaVenda", () => {
  const client = clientComCampanhas([
    { id: "camp-melara", produtoId: "prod-melara", contaTrafegoId: "conta-katori" },
    { id: "camp-katori", produtoId: "prod-katori", contaTrafegoId: "conta-katori" },
  ])

  it("aceita campanha do mesmo produto", async () => {
    await expect(
      assertCampanhaDaVenda(client, {
        campanhaId: "camp-melara",
        produtoId: "prod-melara",
        contaTrafegoId: "conta-katori",
      }),
    ).resolves.toEqual({ ok: true })
  })

  it("recusa campanha de outro produto na conta compartilhada", async () => {
    await expect(
      assertCampanhaDaVenda(client, {
        campanhaId: "camp-katori",
        produtoId: "prod-melara",
        contaTrafegoId: "conta-katori",
      }),
    ).resolves.toEqual({ ok: false, error: "Campanha não pertence ao produto da venda" })
  })

  it("sem produto na venda, aceita só campanha da mesma conta", async () => {
    await expect(
      assertCampanhaDaVenda(client, {
        campanhaId: "camp-melara",
        produtoId: null,
        contaTrafegoId: "conta-katori",
      }),
    ).resolves.toEqual({ ok: true })
    await expect(
      assertCampanhaDaVenda(client, {
        campanhaId: "camp-melara",
        produtoId: null,
        contaTrafegoId: "outra-conta",
      }),
    ).resolves.toEqual({ ok: false, error: "Campanha não pertence à conta da venda" })
  })

  it("campanha inexistente é recusada", async () => {
    await expect(
      assertCampanhaDaVenda(client, {
        campanhaId: "nao-existe",
        produtoId: "prod-melara",
        contaTrafegoId: "conta-katori",
      }),
    ).resolves.toEqual({ ok: false, error: "Campanha não encontrada" })
  })
})
