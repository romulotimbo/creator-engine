import { describe, expect, it } from "vitest"
import {
  agregarItensColeta,
  ajusteLancePctDeBidModifier,
  chaveDispositivoDeAds,
  correspondenciaDeMatchType,
  fotoIgual,
  rotuloPublico,
} from "./indices-coleta"

describe("ajusteLancePctDeBidModifier", () => {
  it("nulo vira 0, 1.2 vira 20, 0 vira -100", () => {
    expect(ajusteLancePctDeBidModifier(null)).toBe(0)
    expect(ajusteLancePctDeBidModifier(undefined)).toBe(0)
    expect(ajusteLancePctDeBidModifier(1.2)).toBe(20)
    expect(ajusteLancePctDeBidModifier(0)).toBe(-100)
    expect(ajusteLancePctDeBidModifier(1)).toBe(0)
  })
})

describe("correspondenciaDeMatchType", () => {
  it("mapeia EXACT/PHRASE/BROAD", () => {
    expect(correspondenciaDeMatchType("EXACT")).toBe("EXATA")
    expect(correspondenciaDeMatchType("PHRASE")).toBe("FRASE")
    expect(correspondenciaDeMatchType("BROAD")).toBe("AMPLA")
    expect(correspondenciaDeMatchType("exact")).toBe("EXATA")
  })
})

describe("chaveDispositivoDeAds", () => {
  it("mapeia o trio e ignora CONNECTED_TV/OTHER", () => {
    expect(chaveDispositivoDeAds("MOBILE")).toBe("SMARTPHONE")
    expect(chaveDispositivoDeAds("TABLET")).toBe("TABLET")
    expect(chaveDispositivoDeAds("DESKTOP")).toBe("COMPUTADOR")
    expect(chaveDispositivoDeAds("CONNECTED_TV")).toBeNull()
    expect(chaveDispositivoDeAds("OTHER")).toBeNull()
  })
})

describe("rotuloPublico", () => {
  it("usa família · nome", () => {
    expect(rotuloPublico("GENDER", "Masculino")).toBe("Gênero · Masculino")
    expect(rotuloPublico("AGE_RANGE", "45-54")).toBe("Idade · 45-54")
  })
})

describe("agregarItensColeta", () => {
  it("soma a mesma keyword em dois grupos", () => {
    const foto = agregarItensColeta(
      [
        {
          status: "ENABLED",
          bid_modifier: 1.1,
          clicks: 10,
          impressions: 100,
          average_cpc: 1,
          conversions_value: 0,
          cost: 10,
        },
        {
          status: "PAUSED",
          bid_modifier: 1.3,
          clicks: 5,
          impressions: 40,
          average_cpc: 2,
          conversions_value: 0,
          cost: 10,
        },
      ],
      false,
    )
    expect(foto?.cliques).toBe(15)
    expect(foto?.status).toBe("ATIVO")
    expect(foto?.ajusteLancePct).toBe(10)
    expect(foto?.cpc).toBeCloseTo(20 / 15)
  })
})

describe("fotoIgual", () => {
  it("detecta foto idêntica", () => {
    const a = {
      status: "ATIVO" as const,
      ajusteLancePct: 20,
      cpc: 1.2,
      cliques: 62,
      impressoes: 800,
      vendasConversao: 0,
      custoConversao: null,
      roi: null,
    }
    expect(fotoIgual(a, { ...a })).toBe(true)
    expect(fotoIgual(a, { ...a, cliques: 63 })).toBe(false)
  })
})
