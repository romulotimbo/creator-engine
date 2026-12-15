import { describe, it, expect } from "vitest"
import { avaliarSemTracao, resumoSemTracao } from "./sem-tracao"
import { decidirSincronizacaoProduto } from "../pausa-produto"

const d = (s: string) => new Date(`${s}T00:00:00Z`)
const agora = new Date("2026-12-11T12:00:00Z")
const base = {
  status: "TESTANDO",
  inicio: d("2026-12-05"),
  agora,
  horasMinimas: 48,
  cliquesMin: 5,
  ultimaAcao: null,
  cpaAlvoAtual: null,
  cpaAlvoBreakeven: null,
}

describe("avaliarSemTracao", () => {
  it("dispara com zero impressões nos 2 últimos dias", () => {
    const r = avaliarSemTracao({
      ...base,
      snapshots: [
        { dataSnapshot: d("2026-12-09"), impressoes: 0, cliques: 0 },
        { dataSnapshot: d("2026-12-10"), impressoes: 0, cliques: 0 },
      ],
    })
    expect(r).toMatchObject({ disparar: true, impressoes: 0, cliques: 0, noBreakeven: false })
  })

  it("dispara com impressões mas poucos cliques", () => {
    const r = avaliarSemTracao({
      ...base,
      snapshots: [
        { dataSnapshot: d("2026-12-09"), impressoes: 300, cliques: 2 },
        { dataSnapshot: d("2026-12-10"), impressoes: 200, cliques: 1 },
      ],
    })
    expect(r.disparar).toBe(true)
  })

  it("não dispara com tração", () => {
    const r = avaliarSemTracao({
      ...base,
      snapshots: [
        { dataSnapshot: d("2026-12-09"), impressoes: 300, cliques: 3 },
        { dataSnapshot: d("2026-12-10"), impressoes: 200, cliques: 3 },
      ],
    })
    expect(r).toEqual({ disparar: false, motivo: "com_tracao" })
  })

  it("ingestão parada não é campanha travada", () => {
    const r = avaliarSemTracao({ ...base, snapshots: [{ dataSnapshot: d("2026-12-10"), impressoes: 0, cliques: 0 }] })
    expect(r).toEqual({ disparar: false, motivo: "sem_dados_recentes" })
  })

  it("respeita horas mínimas desde o início", () => {
    const r = avaliarSemTracao({ ...base, inicio: d("2026-12-10"), snapshots: [] })
    expect(r).toEqual({ disparar: false, motivo: "cedo_demais" })
  })

  it("ciclo de 24h depois de ajuste", () => {
    const r = avaliarSemTracao({
      ...base,
      ultimaAcao: new Date("2026-12-11T01:00:00Z"),
      snapshots: [
        { dataSnapshot: d("2026-12-09"), impressoes: 0, cliques: 0 },
        { dataSnapshot: d("2026-12-10"), impressoes: 0, cliques: 0 },
      ],
    })
    expect(r).toEqual({ disparar: false, motivo: "ciclo_24h" })
  })

  it("sinaliza breakeven atingido", () => {
    const r = avaliarSemTracao({
      ...base,
      cpaAlvoAtual: 40,
      cpaAlvoBreakeven: 40,
      snapshots: [
        { dataSnapshot: d("2026-12-09"), impressoes: 0, cliques: 0 },
        { dataSnapshot: d("2026-12-10"), impressoes: 0, cliques: 0 },
      ],
    })
    expect(r).toMatchObject({ disparar: true, noBreakeven: true })
  })

  it("só em TESTANDO", () => {
    expect(avaliarSemTracao({ ...base, status: "ESCALANDO", snapshots: [] })).toEqual({ disparar: false, motivo: "fora_de_teste" })
  })
})

describe("resumoSemTracao", () => {
  it("fora do breakeven pede aumento sem termo nem anúncio", () => {
    const texto = resumoSemTracao({ impressoes: 0, cliques: 1, noBreakeven: false })
    expect(texto).toMatch(/CPA/)
    expect(texto).toMatch(/orçamento/)
    expect(texto).not.toMatch(/termo/i)
    expect(texto).not.toMatch(/anúncio/)
    expect(texto).not.toMatch(/estratégia de página/)
  })

  it("no breakeven não pede troca de página", () => {
    const texto = resumoSemTracao({ impressoes: 0, cliques: 0, noBreakeven: true })
    expect(texto).toMatch(/não aumentar o CPA/)
    expect(texto).toMatch(/duplicar/)
    expect(texto).toMatch(/outra conta/)
    expect(texto).toMatch(/Maximizar Cliques/)
    expect(texto).toMatch(/encerrar/)
    expect(texto).not.toMatch(/estratégia de página/)
  })
})

describe("decidirSincronizacaoProduto", () => {
  it("última campanha saindo do ar pausa o produto", () => {
    expect(
      decidirSincronizacaoProduto({ produtoStatus: "ATIVO", pausaOrigem: null, novoStatusCampanha: "PAUSADO", outrasNoAr: 0 }),
    ).toEqual({ acao: "pausar_produto" })
    expect(
      decidirSincronizacaoProduto({ produtoStatus: "ATIVO", pausaOrigem: null, novoStatusCampanha: "ENCERRADO", outrasNoAr: 1 }),
    ).toEqual({ acao: "nenhuma" })
  })

  it("religar campanha destrava só pausa automática", () => {
    expect(
      decidirSincronizacaoProduto({ produtoStatus: "PAUSADO", pausaOrigem: "AUTOMATICA", novoStatusCampanha: "TESTANDO", outrasNoAr: 0 }),
    ).toEqual({ acao: "reativar_produto" })
    expect(
      decidirSincronizacaoProduto({ produtoStatus: "PAUSADO", pausaOrigem: "MANUAL", novoStatusCampanha: "TESTANDO", outrasNoAr: 0 }),
    ).toEqual({ acao: "bloquear" })
    expect(
      decidirSincronizacaoProduto({ produtoStatus: "PAUSADO", pausaOrigem: null, novoStatusCampanha: "ESCALANDO", outrasNoAr: 0 }),
    ).toEqual({ acao: "bloquear" })
    expect(
      decidirSincronizacaoProduto({ produtoStatus: "ARQUIVADO", pausaOrigem: "MANUAL", novoStatusCampanha: "TESTANDO", outrasNoAr: 0 }),
    ).toEqual({ acao: "bloquear" })
  })

  it("produto ativo com campanha voltando ao ar não muda", () => {
    expect(
      decidirSincronizacaoProduto({ produtoStatus: "ATIVO", pausaOrigem: null, novoStatusCampanha: "TESTANDO", outrasNoAr: 0 }),
    ).toEqual({ acao: "nenhuma" })
  })
})
