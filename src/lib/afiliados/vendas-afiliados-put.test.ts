import { beforeEach, describe, expect, it, vi } from "vitest"

const { auth, db } = vi.hoisted(() => {
  const auth = vi.fn()
  const db = {
    vendaAfiliado: { findUnique: vi.fn(), update: vi.fn() },
    campanha: { findUnique: vi.fn() },
    contaTrafegoProduto: { findFirst: vi.fn() },
  }
  return { auth, db }
})

vi.mock("@/lib/auth", () => ({ auth: () => auth() }))
vi.mock("@/lib/db", () => ({ db }))
vi.mock("@/lib/afiliados/rollups", () => ({
  recomputeCampanhaRollups: vi.fn(),
  recomputeProdutoRollups: vi.fn(),
}))
vi.mock("@/lib/afiliados/regras", () => ({ avaliarRegrasCampanha: vi.fn() }))

import { PUT } from "@/app/api/vendas-afiliados/[id]/route"
import { recomputeCampanhaRollups, recomputeProdutoRollups } from "@/lib/afiliados/rollups"
import { avaliarRegrasCampanha } from "@/lib/afiliados/regras"

const params = { params: Promise.resolve({ id: "venda-melara" }) }

function jsonPut(body: unknown) {
  return new Request("http://localhost/api/vendas-afiliados/venda-melara", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
}

const vendaMelara = {
  id: "venda-melara",
  contaTrafegoId: "conta-katori",
  produtoId: "prod-melara",
  campanhaId: null,
  valorIdentificador: "gclid-melara",
  valorVenda: { toString: () => "54" },
  valorComissao: { toString: () => "54" },
  data: new Date("2026-12-30T17:08:44Z"),
  createdAt: new Date("2026-12-30T17:08:44Z"),
  updatedAt: new Date("2026-12-30T17:08:44Z"),
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.mockResolvedValue({ user: { id: "u1" } })
  db.vendaAfiliado.findUnique.mockResolvedValue(vendaMelara)
})

describe("PUT /api/vendas-afiliados/[id] atribuição", () => {
  it("recusa campanha da Katori numa venda da Melara", async () => {
    db.campanha.findUnique.mockResolvedValue({
      id: "camp-katori",
      produtoId: "prod-katori",
      contaTrafegoId: "conta-katori",
    })
    const res = await PUT(jsonPut({ campanhaId: "camp-katori" }), params)
    expect(res.status).toBe(422)
    expect(db.vendaAfiliado.update).not.toHaveBeenCalled()
  })

  it("campanha do mesmo produto grava, recalcula rollup e reavalia regras", async () => {
    db.campanha.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => {
      if (where.id === "camp-melara") {
        return { id: "camp-melara", produtoId: "prod-melara", contaTrafegoId: "conta-katori" }
      }
      return null
    })
    db.vendaAfiliado.update.mockResolvedValue({
      ...vendaMelara,
      campanhaId: "camp-melara",
      produto: { id: "prod-melara", nome: "Melara", slug: "melara-air-pillow" },
    })
    const res = await PUT(jsonPut({ campanhaId: "camp-melara" }), params)
    expect(res.status).toBe(200)
    expect(db.vendaAfiliado.update).toHaveBeenCalled()
    expect(recomputeCampanhaRollups).toHaveBeenCalledWith(db, "camp-melara")
    expect(recomputeProdutoRollups).toHaveBeenCalledWith(db, "prod-melara")
    expect(avaliarRegrasCampanha).toHaveBeenCalledWith(db, "camp-melara")
  })
})
