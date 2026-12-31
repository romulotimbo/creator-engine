import { describe, it, expect } from "vitest"
import { parcelaCampanha, totaisOferta } from "./oferta-capsula"
import { campanhaIdDoPath, ofertaIdDoProduto, urlCampanha, urlOferta } from "./urls"

describe("totaisOferta", () => {
  it("sem campanhas: zeros e ROI nulo", () => {
    expect(totaisOferta([])).toEqual({ gasto: 0, comissao: 0, roi: null })
  })

  it("soma campanhas e ignora nulos", () => {
    const t = totaisOferta([
      { gasto: 300, comissao: 450 },
      { gasto: 100, comissao: null },
      { gasto: null, comissao: 50 },
    ])
    expect(t).toEqual({ gasto: 400, comissao: 500, roi: 0.25 })
  })

  it("gasto zero: ROI nulo", () => {
    expect(totaisOferta([{ gasto: 0, comissao: 10 }]).roi).toBeNull()
  })

  it("comissão do produto inclui venda sem campanha; campanha aberta não herda", () => {
    const campanhas = [{ gasto: 37.76, comissao: 0 }]
    const t = totaisOferta(campanhas, 54)
    expect(t.comissao).toBe(54)
    expect(t.roi).toBeCloseTo((54 - 37.76) / 37.76)
    expect(campanhas[0].comissao).toBe(0)
  })
})

describe("parcelaCampanha", () => {
  it("100 de 400 = 25%", () => {
    expect(parcelaCampanha(100, 400)).toBe(0.25)
  })

  it("oferta sem gasto: nula", () => {
    expect(parcelaCampanha(0, 0)).toBeNull()
  })

  it("campanha sem gasto numa oferta com gasto: zero", () => {
    expect(parcelaCampanha(null, 400)).toBe(0)
  })
})

describe("urls", () => {
  it("oferta do produto: OfertaDecisao quando existe, senão o produto", () => {
    expect(ofertaIdDoProduto({ id: "p1", ofertaDecisaoId: "o1" })).toBe("o1")
    expect(ofertaIdDoProduto({ id: "p1", ofertaDecisaoId: null })).toBe("p1")
  })

  it("monta endereços", () => {
    expect(urlCampanha({ campanhaId: "c1", ofertaId: "o1" })).toBe("/afiliados/ofertas/o1/campanhas/c1")
    expect(urlOferta("o1")).toBe("/afiliados/ofertas/o1")
    expect(urlOferta("o1", "campanhas")).toBe("/afiliados/ofertas/o1?aba=campanhas")
  })

  it("lê a campanha aberta do path", () => {
    expect(campanhaIdDoPath("/afiliados/ofertas/o1/campanhas/c1")).toBe("c1")
    expect(campanhaIdDoPath("/afiliados/ofertas/o1")).toBeNull()
  })
})
