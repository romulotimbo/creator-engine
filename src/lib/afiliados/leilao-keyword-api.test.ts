import { beforeEach, describe, expect, it, vi } from "vitest"

const { auth, db } = vi.hoisted(() => {
  const auth = vi.fn()
  const db = { ofertaDecisao: { findUnique: vi.fn() } }
  return { auth, db }
})

vi.mock("@/lib/auth", () => ({ auth: () => auth() }))
vi.mock("@/lib/db", () => ({ db }))

import { GET } from "@/app/api/afiliados/radar/[id]/route"

const params = { params: Promise.resolve({ id: "of-1" }) }

beforeEach(() => {
  vi.clearAllMocks()
  auth.mockResolvedValue({ user: { id: "u1" } })
})

describe("GET detalhe da oferta", () => {
  it("sem sessão responde 401 e não lê a oferta", async () => {
    auth.mockResolvedValue(null)
    const res = await GET(new Request("http://localhost/api"), params)
    expect(res.status).toBe(401)
    expect(db.ofertaDecisao.findUnique).not.toHaveBeenCalled()
  })

  it("devolve a foto vigente e o geo projetado", async () => {
    db.ofertaDecisao.findUnique.mockResolvedValue({
      id: "of-1",
      brandBiddingPermitido: true,
      geoPrioritario: null,
      leiloesKeyword: [{
        geo: "US",
        capturadaEm: new Date("2026-10-03T00:00:00.000Z"),
        previsaoCpcMedio: 2.46,
        termos: [{
          keyword: "ergo pillow",
          volumeMensal: 33100,
          concorrencia: "MEDIUM",
          indiceConcorrencia: 40,
          cpcTopoMin: 1.2,
          cpcTopoMax: 2.45,
          contemMarca: false,
          semente: true,
          selecionado: true,
          previsaoDias: null,
          previsaoCpcMaxUsado: null,
          previsaoCliques: null,
          previsaoCusto: null,
          previsaoCpcMedio: null,
          previsaoConversoes: null,
          previsaoCpaMedio: null,
        }],
      }],
    })

    const res = await GET(new Request("http://localhost/api"), params)
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.leilao.geoProjetado).toBe("US")
    expect(body.leilao.capturadaEm).toBe("2026-10-03")
    expect(body.leilao.coletas[0].termos[0].entraNaProjecao).toBe(true)
    expect(body.leiloesKeyword).toBeUndefined()
  })
})
