import { describe, it, expect } from "vitest"
import { motivoRecomendacao, parseGatilho, rotinaVencida, sopParaRegra } from "./gatilho"
import { CAMPOS_VINCULAVEIS, campoPreenchido, parseValorCampo } from "./campos"

describe("parseGatilho", () => {
  it("lê lista e ignora lixo", () => {
    expect(parseGatilho("fase:ANALISE, regra:reteste ,rotina:SEMANAL,rotina:ANUAL,xpto,evento:CAMPANHA_NOVA")).toEqual([
      { tipo: "fase", valor: "ANALISE" },
      { tipo: "regra", valor: "reteste" },
      { tipo: "rotina", valor: "SEMANAL" },
      { tipo: "evento", valor: "CAMPANHA_NOVA" },
    ])
    expect(parseGatilho(null)).toEqual([])
  })
})

describe("motivoRecomendacao", () => {
  it("fase, regra por prefixo e evento", () => {
    expect(motivoRecomendacao("fase:ANALISE", { fase: "ANALISE", regrasAbertas: [] })).toBe("fase atual")
    expect(motivoRecomendacao("regra:reteste", { fase: "TESTE", regrasAbertas: ["reteste.reduzirCpa"] })).toBe(
      "decisão aberta: reteste.reduzirCpa",
    )
    expect(motivoRecomendacao("regra:reteste", { fase: "TESTE", regrasAbertas: ["retesteX"] })).toBeNull()
    expect(motivoRecomendacao("evento:CAMPANHA_NOVA", { fase: "APROVADA", regrasAbertas: [] })).toBe("ao criar campanha")
    expect(motivoRecomendacao("evento:CAMPANHA_NOVA", { fase: "ESCALA", regrasAbertas: [] })).toBeNull()
  })

  it("regra com sufixo de período (ex.: escala.mensuracaoMensal:2026-12)", () => {
    expect(
      motivoRecomendacao("regra:escala.mensuracaoMensal", { fase: "ESCALA", regrasAbertas: ["escala.mensuracaoMensal:2026-12"] }),
    ).not.toBeNull()
  })
})

describe("sopParaRegra", () => {
  it("prefere o gatilho mais específico", () => {
    const sops = [
      { id: "escalar", gatilho: "fase:ESCALA,regra:escala" },
      { id: "segmento", gatilho: "regra:escala.otimizacaoSegmento" },
    ]
    expect(sopParaRegra(sops, "escala.otimizacaoSegmento:2026-12")?.id).toBe("segmento")
    expect(sopParaRegra(sops, "escala.gatilho")?.id).toBe("escalar")
    expect(sopParaRegra(sops, "teste.tetoComissao")).toBeNull()
  })
})

describe("rotinaVencida", () => {
  const agora = new Date("2026-12-11T15:00:00Z") // sexta
  it("diária vence a cada dia", () => {
    expect(rotinaVencida("DIARIA", new Date("2026-12-11T08:00:00Z"), agora)).toBe(false)
    expect(rotinaVencida("DIARIA", new Date("2026-12-10T23:00:00Z"), agora)).toBe(true)
    expect(rotinaVencida("DIARIA", null, agora)).toBe(true)
  })
  it("semanal começa na segunda", () => {
    expect(rotinaVencida("SEMANAL", new Date("2026-12-07T10:00:00Z"), agora)).toBe(false)
    expect(rotinaVencida("SEMANAL", new Date("2026-12-06T10:00:00Z"), agora)).toBe(true)
  })
  it("mensal começa no dia 1", () => {
    expect(rotinaVencida("MENSAL", new Date("2026-12-01T00:00:00Z"), agora)).toBe(false)
    expect(rotinaVencida("MENSAL", new Date("2026-11-30T10:00:00Z"), agora)).toBe(true)
  })
})

describe("campos vinculados", () => {
  it("converte por tipo", () => {
    expect(parseValorCampo(CAMPOS_VINCULAVEIS["oferta.cpcMedioEsperado"], "2,53")).toBe(2.53)
    expect(parseValorCampo(CAMPOS_VINCULAVEIS["oferta.volumeBuscaMensal"], "33.100")).toBe(33100)
    expect(parseValorCampo(CAMPOS_VINCULAVEIS["oferta.brandBiddingPermitido"], "false")).toBe(false)
    expect(parseValorCampo(CAMPOS_VINCULAVEIS["oferta.keywordsPrioritarias"], "a, b,,c")).toEqual(["a", "b", "c"])
    expect(() => parseValorCampo(CAMPOS_VINCULAVEIS["oferta.cpcMedioEsperado"], "abc")).toThrow()
  })
  it("false conta como preenchido, vazio não", () => {
    expect(campoPreenchido(false)).toBe(true)
    expect(campoPreenchido(0)).toBe(true)
    expect(campoPreenchido("")).toBe(false)
    expect(campoPreenchido([])).toBe(false)
    expect(campoPreenchido(null)).toBe(false)
  })
})
