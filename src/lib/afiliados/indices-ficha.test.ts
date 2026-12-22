import { describe, expect, it } from "vitest"
import { converterIndicesParaFicha, type IndiceSerializado } from "./indices-ficha"
import { moedaDoGastoAds } from "./ptax"

function indice(parcial: Partial<IndiceSerializado["vigente"]> = {}): IndiceSerializado {
  return {
    id: "i1",
    campanhaId: "c1",
    tipo: "LOCAL",
    chave: "Brasil",
    correspondencia: null,
    validadoVisualmente: false,
    negativado: false,
    createdAt: "2026-12-18T00:00:00.000Z",
    updatedAt: "2026-12-18T00:00:00.000Z",
    vigente: {
      id: "l1",
      capturadaEm: "2026-12-18T00:00:00.000Z",
      origem: "COLETA",
      status: "ATIVO",
      ajusteLancePct: 0,
      cpc: 5.5,
      cliques: 10,
      impressoes: 100,
      vendasConversao: 550,
      custoConversao: 55,
      roi: 2,
      createdAt: "2026-12-18T00:00:00.000Z",
      ...parcial,
    },
  }
}

describe("converterIndicesParaFicha", () => {
  it("conta BRL converte pela PTAX e ROI permanece", () => {
    const r = converterIndicesParaFicha([indice()], "BRL", 5.5)
    expect(r.indices[0].vigente?.vendasConversao).toBe(100)
    expect(r.indices[0].vigente?.cpc).toBe(1)
    expect(r.indices[0].vigente?.custoConversao).toBe(10)
    expect(r.indices[0].vigente?.roi).toBe(2)
    expect(r.avisoCotacao).toBeNull()
  })

  it("sem PTAX não finge dólar", () => {
    const r = converterIndicesParaFicha([indice()], "BRL", null)
    expect(r.indices[0].vigente?.vendasConversao).toBeNull()
    expect(r.indices[0].vigente?.cpc).toBeNull()
    expect(r.avisoCotacao).toMatch(/PTAX/)
  })

  it("USD não converte", () => {
    const r = converterIndicesParaFicha([indice()], "USD", 5.5)
    expect(r.indices[0].vigente?.vendasConversao).toBe(550)
  })

  it("conta BRL converte mesmo com campanha marcada USD", () => {
    const moeda = moedaDoGastoAds("BRL", "USD")
    const r = converterIndicesParaFicha([indice()], moeda, 5.5)
    expect(r.indices[0].vigente?.vendasConversao).toBe(100)
  })
})
