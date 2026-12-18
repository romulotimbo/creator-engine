import { describe, it, expect } from "vitest"
import { planejarGastoAcumulado, acumuladoAntes, gastoDiarioRecente, GastoAcumuladoInvalidoError, type SnapGasto } from "./gasto-acumulado"

const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`)
const manual = (iso: string, acumulado: number, gasto: number): SnapGasto => ({ dataSnapshot: d(iso), gasto, gastoAcumulado: acumulado })
const ingestao = (iso: string, gasto: number): SnapGasto => ({ dataSnapshot: d(iso), gasto, gastoAcumulado: null })

describe("planejarGastoAcumulado", () => {
  it("primeiro gasto: delta = acumulado", () => {
    expect(planejarGastoAcumulado([], d("2026-08-15"), 250)).toEqual({ gasto: 250, proxima: null })
  })

  it("regravação do mesmo dia ignora a linha antiga", () => {
    const plano = planejarGastoAcumulado([manual("2026-08-15", 250, 250)], d("2026-08-15"), 400)
    expect(plano).toEqual({ gasto: 400, proxima: null })
  })

  it("última data define o total: 100 → 250 grava delta 150", () => {
    const plano = planejarGastoAcumulado([manual("2026-08-01", 100, 100)], d("2026-08-15"), 250)
    expect(plano.gasto).toBe(150)
  })

  it("data intermediária recalcula a leitura seguinte (100/180/250 → 100/80/70)", () => {
    const snaps = [manual("2026-08-01", 100, 100), manual("2026-08-15", 250, 150)]
    const plano = planejarGastoAcumulado(snaps, d("2026-08-10"), 180)
    expect(plano.gasto).toBe(80)
    expect(plano.proxima).toEqual({ dataSnapshot: d("2026-08-15"), gasto: 70 })
  })

  it("rejeita acumulado menor que o anterior", () => {
    const snaps = [manual("2026-08-15", 250, 250)]
    expect(() => planejarGastoAcumulado(snaps, d("2026-08-20"), 200)).toThrow(GastoAcumuladoInvalidoError)
    expect(() => planejarGastoAcumulado(snaps, d("2026-08-20"), 200)).toThrow(/15\/08.*250,00/)
  })

  it("rejeita acumulado maior que o de data posterior", () => {
    const snaps = [manual("2026-08-15", 250, 250)]
    expect(() => planejarGastoAcumulado(snaps, d("2026-08-10"), 300)).toThrow(/maior que o de 15\/08/)
  })

  it("ingestão diária antes da leitura manual conta no acumulado anterior", () => {
    const snaps = [ingestao("2026-08-01", 10), ingestao("2026-08-02", 12)]
    expect(acumuladoAntes(snaps, d("2026-08-05"))).toBe(22)
    expect(planejarGastoAcumulado(snaps, d("2026-08-05"), 50).gasto).toBe(28)
  })

  it("linha de ingestão entre duas leituras entra no delta da seguinte", () => {
    const snaps = [manual("2026-08-01", 100, 100), ingestao("2026-08-12", 20), manual("2026-08-15", 250, 130)]
    const plano = planejarGastoAcumulado(snaps, d("2026-08-10"), 180)
    expect(plano.proxima?.gasto).toBe(50)
  })

  it("arredonda centavos", () => {
    const plano = planejarGastoAcumulado([manual("2026-08-01", 0.1, 0.1)], d("2026-08-02"), 0.3)
    expect(plano.gasto).toBe(0.2)
  })
})

describe("gastoDiarioRecente", () => {
  it("ingestão: o gasto do último dia", () => {
    expect(gastoDiarioRecente([ingestao("2026-08-01", 10), ingestao("2026-08-02", 12)])).toBe(12)
  })
  it("leitura manual: delta ÷ dias desde a anterior", () => {
    expect(gastoDiarioRecente([manual("2026-08-01", 100, 100), manual("2026-08-11", 250, 150)])).toBe(15)
  })
  it("primeira leitura manual não tem base diária", () => {
    expect(gastoDiarioRecente([manual("2026-08-01", 100, 100)])).toBeNull()
  })
})
